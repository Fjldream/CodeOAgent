// modified by jinlong.feng at 2026-12-17 智能客户端工作台与开发引擎接入
import {ClientError} from './project-store.mjs';
import {modelPause} from './model-progress.mjs';
import {cancellable} from './run-engine.mjs';
import {digest} from './run-store.mjs';

function sessionName(value) {
  if (typeof value !== 'string' || value.length > 1024 || !/^ses_[A-Za-z0-9]+$/.test(value))
    throw new ClientError(502,'OpenCode 返回了无效的会话编号。');
  return value;
}

function eventFrom(line) {
  if (typeof line !== 'string') return line;
  const text = line.trim();
  if (!text.startsWith('{')) return null;
  try { return JSON.parse(text); }
  catch { throw new ClientError(502,'OpenCode 事件不完整。'); }
}

// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
// Match the existing task meter's OpenCode token breakdown. A CLI dollar cost
// is not a KF credit receipt, including when the provider reports zero cost.
function usageFor(part,attempt,index) {
  const id = part.id || part.messageID;
  if (!id && part.tokens == null && part.credits == null)
    return {requestId:digest(['missing',attempt,index]),credits:null,tokens:null};
  if (typeof id !== 'string' || !id.trim())
    throw new ClientError(502,'OpenCode 用量缺少步骤编号。');
  const tokens = part.tokens;
  const counts = [tokens?.input,tokens?.output,tokens?.reasoning,tokens?.cache?.read,tokens?.cache?.write]
    .filter(value => value != null);
  if ((tokens != null && (typeof tokens !== 'object' || Array.isArray(tokens))) ||
      [...counts,tokens?.total ?? 0].some(value => !Number.isSafeInteger(value) || value < 0))
    throw new ClientError(502,'OpenCode 返回了无效的用量。');
  const sum = counts.reduce((value,count) => value+count,0);
  if (!Number.isSafeInteger(sum)) throw new ClientError(502,'OpenCode 用量合计超出范围。');
  const total = counts.length || tokens?.total != null ? Math.max(sum,tokens?.total ?? 0) : null;
  const incomplete = tokens?.total == null && (tokens?.input == null || tokens?.output == null);
  return {
    requestId:digest([part.messageID,part.id]),
    tokens:total, tokenStatus:part.tokenStatus ?? tokens?.status ??
      (total == null ? 'unknown' : incomplete ? 'partial' : 'known'),
    credits:part.credits ?? null, creditStatus:part.creditStatus,
  };
}
// end

async function run(transport, context, sessionId) {
  const {signal,cwd,prompt,runId,attempt,revision,diagnostics} = context;
  const inspect = context.inspectLatest || context.inspect;
  signal.throwIfAborted();
  let session = sessionId;
  // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
  let steps = 0;
  // end
  let finished = false;
  let accepting = true;
  let tail = Promise.resolve();
  const controller = new AbortController();
  const stop = () => controller.abort(signal.reason);
  signal.addEventListener('abort',stop,{once:true});

  async function consume(line) {
    controller.signal.throwIfAborted();
    const event = eventFrom(line);
    if (!event) return;
    const part = event.part;
    const pause = modelPause(event);
    if (pause) throw pause;
    if (event.type === 'error') {
      if (event.error?.data?.statusCode === 402) throw new ClientError(402,'所选模型的 API 账户余额不足。');
      throw new ClientError(502,'OpenCode 执行失败。');
    }
    const incoming = event.sessionID ?? part?.sessionID;
    if (incoming != null) {
      sessionName(incoming);
      if ((session && session !== incoming) || (part?.sessionID && part.sessionID !== incoming))
        throw new ClientError(502,'OpenCode 会话与当前任务不匹配。');
      if (!session) {
        await context.session(incoming);
        session = incoming;
      }
    }
    if (event.type === 'step_start') finished = false;
    if (event.type === 'tool_use') {
      finished = false;
      // The CLI already ran the tool. Snapshot the real tree, never reapply
      // model text, tool arguments, output or a purported verification result.
      if (part?.state?.status === 'completed') return context.checkpoint();
    }
    if (event.type !== 'step_finish') return;
    if (!part) throw new ClientError(502,'OpenCode 缺少步骤回执。');
    // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
    const usage = usageFor(part,attempt,++steps);
    // end
    // Preserve the last safe write before a budget limit can stop the attempt.
    try { await context.checkpoint(); }
    finally { if (usage && !signal.aborted) await context.usage(usage); }
    finished = part.reason === 'stop';
    if (!finished && !['tool-calls','tool_calls'].includes(part.reason))
      throw new ClientError(502,'OpenCode 输出提前结束。');
  }

  function onEvent(line) {
    if (!accepting) return Promise.reject(new ClientError(409,'本轮 OpenCode 执行已结束。'));
    tail = tail.then(() => consume(line));
    // A terminal event must also stop a transport that is awaiting another
    // CLI line, even if it swallowed a previous callback rejection.
    tail.catch(error => controller.abort(error));
    return tail;
  }

  try {
    const result = await cancellable(() => transport.run({
      cwd,prompt,runId,attempt,revision,sessionId,diagnostics,inspect,onEvent,signal:controller.signal,
      // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
      ...(context.lifecycle != null && {lifecycle:context.lifecycle}),
      ...(context.maxOutputBytes != null && {maxOutputBytes:context.maxOutputBytes}),
      // end
    }),controller.signal);
    accepting = false;
    await tail;
    signal.throwIfAborted();
    if (result?.code !== 0 || result.signal || !session || !finished)
      throw new ClientError(502,'OpenCode 未正常结束或缺少最终回执。');
  } finally {
    accepting = false;
    signal.removeEventListener('abort',stop);
  }
}

// A trusted transport owns the executable, credentials, per-run session store,
// filesystem isolation and process cleanup. Feed complete "run --format json"
// lines to await onEvent(line), use --session only for the supplied sessionId,
// and terminate the child on signal.abort. No binary or SDK is loaded here.
export function createOpenCodeEngine({transport}) {
  if (typeof transport?.run !== 'function' ||
      (transport.hasSession != null && typeof transport.hasSession !== 'function'))
    throw new TypeError('需要提供有效的 OpenCode 传输。');
  return {
    workspacePollMs:750,
    start:context => run(transport,context,null),
    resume:context => run(transport,context,sessionName(context.sessionId)),
    ...(transport.hasSession && {
      hasSession:(id,signal) => transport.hasSession(sessionName(id),signal),
    }),
  };
}
// end
