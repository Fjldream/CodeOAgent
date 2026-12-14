// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
import { HttpError } from './shared.ts';

function limit(name: string, value: string | undefined) {
  if (value == null || value === '') return 0;
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new Error(name + ' 需为非负安全整数');
  }
  return Number(value);
}

export function modelLimits(env: NodeJS.ProcessEnv = process.env) {
  return {
    calls: limit('KF_AGENT_MODEL_CALL_LIMIT', env.KF_AGENT_MODEL_CALL_LIMIT),
    tokens: limit('KF_AGENT_MODEL_TOKEN_LIMIT', env.KF_AGENT_MODEL_TOKEN_LIMIT),
  };
}

function counters() {
  return { requests: 0, active: 0, peak: 0, completed: 0, failed: 0, blocked: 0,
    promptTokens: 0, completionTokens: 0, missingUsage: 0, elapsedMs: 0 };
}

// The catalog gateway has its own capacity. A queued request has not been sent
// yet, so cancellation here consumes neither a model call nor a token receipt.
export function modelQueue(max: number) {
  let active = 0, waited = 0, waitMs = 0;
  const queue = new Set<() => void>();
  function acquire(signal: AbortSignal) {
    return new Promise<() => void>((resolve, reject) => {
      signal.throwIfAborted();
      const start = performance.now();
      const cancel = () => {
        queue.delete(admit);
        reject(signal.reason);
      };
      const admit = () => {
        if (queue.delete(admit)) waitMs += Math.round(performance.now() - start);
        signal.removeEventListener('abort', cancel);
        active++;
        let released = false;
        resolve(() => {
          if (released) return;
          released = true;
          active--;
          const next = queue.values().next().value;
          next?.();
        });
      };
      if (!max || active < max) return admit();
      waited++;
      queue.add(admit);
      signal.addEventListener('abort', cancel, {once:true});
    });
  }
  return {acquire, stats: () => ({max, queued:queue.size, waited, waitMs})};
}
export const catalogQueue = modelQueue(limit('KF_AGENT_MODEL_IN_FLIGHT', process.env.KF_AGENT_MODEL_IN_FLIGHT));
const totals = counters();
const failures = new Map<string, number>();
export const modelStats = () => ({...totals, ...catalogQueue.stats(), errors:Object.fromEntries(failures)});

// Only retain the counters. Discard partial, oversized or unrecognised receipts.
function receiptParser(stream: boolean) {
  let buffer = '', oversized = false;
  let receipt: { prompt: number; completion: number } | undefined;
  function parse(text: string) {
    try {
      const usage = JSON.parse(text)?.usage;
      if (!usage) return;
      const {prompt_tokens: prompt, completion_tokens: completion} = usage;
      if (Number.isSafeInteger(prompt) && prompt >= 0 && Number.isSafeInteger(completion) && completion >= 0) {
        receipt = {prompt, completion};
      }
    } catch { /* Provider text or framing without usage. */ }
  }
  function line() {
    if (!oversized && buffer.startsWith('data:')) parse(buffer.slice(5).trim());
    buffer = '';
    oversized = false;
  }
  return {
    write(chunk: Buffer) {
      // latin1 preserves ASCII delimiters and numeric fields across arbitrary byte splits.
      const text = chunk.toString('latin1');
      const fragments = stream ? text.split('\n') : [text];
      for (let i = 0; i < fragments.length; i++) {
        if (i) line();
        if (oversized) continue;
        if (buffer.length + fragments[i].length > (stream ? 131072 : 2097152)) {
          oversized = true;
          buffer = '';
        } else buffer += fragments[i];
      }
    },
    finish() {
      if (stream) line();
      else if (!oversized) parse(buffer);
      buffer = '';
      return receipt;
    },
  };
}

// One binding is shared by all planning, tool and final-answer requests for a single turn.
export function modelUsage(limits = modelLimits(), onLimit?: (reason: HttpError) => void) {
  const turn = counters();
  const all = [turn, totals];
  function begin(stream: boolean) {
    const exhausted = (limits.calls && turn.requests >= limits.calls) ||
      (limits.tokens && turn.promptTokens + turn.completionTokens >= limits.tokens);
    if (exhausted) {
      for (const counts of all) counts.blocked++;
      const reason = new HttpError(429, '本轮已达到模型调用次数或已回报的用量上限，已停止继续请求。请缩小问题范围后重试。');
      onLimit?.(reason);
      throw reason;
    }
    const start = performance.now();
    const parser = receiptParser(stream);
    let done = false;
    for (const counts of all) {
      counts.requests++;
      counts.active++;
      counts.peak = Math.max(counts.peak, counts.active);
    }
    return {
      write: parser.write,
      finish(success: boolean, status?: number) {
        if (done) return;
        done = true;
        if (!success) {
          const kind = status && status >= 400 && status < 600 ? String(status) : 'interrupted';
          failures.set(kind, (failures.get(kind) ?? 0) + 1);
        }
        const receipt = parser.finish();
        const elapsed = Math.round(performance.now() - start);
        for (const counts of all) {
          counts.active--;
          counts.elapsedMs += elapsed;
          if (success) counts.completed++;
          else counts.failed++;
          if (receipt) {
            counts.promptTokens += receipt.prompt;
            counts.completionTokens += receipt.completion;
          } else counts.missingUsage++;
        }
      },
    };
  }
  return {begin, snapshot: () => ({...turn})};
}
// end
