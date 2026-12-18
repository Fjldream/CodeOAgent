// modified by jinlong.feng at 2026-12-17 智能客户端开发执行核心重写
import {ClientError} from './project-store.mjs';

// Engines are injected by the server. An HTTP request cannot select an SDK, executable,
// script, module path or credential. Adapters receive the same workspace and event API.
export function engineRegistry(engines) {
  const registered = new Map(Object.entries(engines || {}));
  for (const [name, engine] of registered) {
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
    if (!/^[a-z][a-z0-9-]{0,47}$/.test(name) ||
        (typeof engine?.start !== 'function' && typeof engine?.forRun !== 'function'))
    // end
      throw new TypeError('开发引擎需要名称和 start 方法。');
    if (engine.workspacePollMs != null && (!Number.isSafeInteger(engine.workspacePollMs) ||
        engine.workspacePollMs < 50 || engine.workspacePollMs > 2147483647))
      throw new TypeError('工作区扫描周期无效。');
  }
  return name => {
    if (!registered.has(name)) throw new ClientError(400, '未启用此开发引擎。');
    return registered.get(name);
  };
}

// modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
export class SessionUnavailable extends ClientError {
  constructor() {
    super(409,'无法确认原会话，已保留工作稿，未重新派发。');
  }
}
// end

// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
export async function executeEngine(engine, context, beforeDispatch) {
  const {signal, sessionId} = context;
  const dispatch = async (method,input) => {
    signal.throwIfAborted();
    if (beforeDispatch) await beforeDispatch();
    signal.throwIfAborted();
    return engine[method](input);
  };
  // end
  signal.throwIfAborted();
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  if (context.sessionOnly) {
    if (!sessionId || !engine.resume || (!context.simulation && !engine.hasSession))
      throw new SessionUnavailable();
    try {
      if (engine.hasSession && await engine.hasSession(sessionId,signal) !== true)
        throw new SessionUnavailable();
    } catch {
      signal.throwIfAborted();
      throw new SessionUnavailable();
    }
    return dispatch('resume',context);
  }
  // end
  if (sessionId) {
    // Fallback is permitted only when the adapter knows the session is absent
    // before sending any request. Ambiguous failures must never replay a prompt.
    const available = engine.hasSession ? await engine.hasSession(sessionId,signal) : true;
    signal.throwIfAborted();
    // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
    if (available === true && engine.resume) return dispatch('resume',context);
    // end
    if (available !== false) throw new ClientError(409,'原会话状态不明，已保留工作稿。');
    await context.session(null);
  }
  signal.throwIfAborted();
  // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
  return dispatch('start',{...context, sessionId:null});
  // end
}

// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
function invalidUsage() {
  throw new ClientError(400,'无效的用量回执。');
}

// Old ledger entries stored a number for a complete receipt and null for
// missing data. New receipts may also provide a lower bound marked partial.
function measurement(row, field, statusField) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) invalidUsage();
  const value = row[field];
  const status = row[statusField] ?? (value == null ? 'unknown' : 'known');
  if (!['unknown','partial','known'].includes(status) || (value != null &&
      (!Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER ||
       (field === 'tokens' && !Number.isSafeInteger(value))))) invalidUsage();
  if (value == null || status === 'unknown') return {value:null,status:'unknown'};
  return {value,status};
}

function cumulative(previous, sample, field, statusField) {
  const current = measurement(sample,field,statusField);
  const before = measurement(previous,field,statusField);
  if (before.value == null) return current;
  if (current.value == null || current.value < before.value ||
      (current.value === before.value && before.status === 'known')) return before;
  return current;
}

export function recordUsage(ledger, sample) {
  const requestId = sample?.requestId;
  if (!ledger || typeof ledger !== 'object' || Array.isArray(ledger) ||
      typeof requestId !== 'string' || !requestId.trim() || requestId.length > 160 ||
      /[\u0000-\u001f\u007f]/u.test(requestId)) invalidUsage();
  const key = 'request-' + requestId;
  const previous = Object.hasOwn(ledger,key) ? ledger[key] : {};
  const credits = cumulative(previous,sample,'credits','creditStatus');
  const tokens = cumulative(previous,sample,'tokens','tokenStatus');
  const row = {credits:credits.value,tokens:tokens.value,creditStatus:credits.status,tokenStatus:tokens.status};
  if (Object.keys(row).every(name => row[name] === previous[name])) return ledger;
  return {...ledger,[key]:row};
}

// modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
export function defaultCreditReserve(credits) {
  const [mantissa, exponent = '0'] = String(credits).split('e');
  return Number(mantissa + 'e' + (Number(exponent) - 1));
}

// Use the same decimal representation as the ledger. For example, comparing
// a receipt of 0.3 against a binary subtraction of 0.4 - 0.1 would miss it.
export function creditDifference(credits, reserve) {
  if (!reserve) return credits;
  const parts = [credits,reserve].map(value => {
    const [mantissa, exponent = '0'] = String(value).split('e');
    const [integer, fraction = ''] = mantissa.split('.');
    return {units:BigInt(integer + fraction), scale:fraction.length - Number(exponent)};
  });
  const scale = Math.max(...parts.map(part => part.scale));
  const [cap, retained] = parts.map(part => part.units * 10n ** BigInt(scale - part.scale));
  return Number((cap - retained) + 'e' + -scale);
}

export function creditThreshold({credits,creditReserve} = {}) {
  if (credits == null) return null;
  return creditDifference(credits,creditReserve ?? defaultCreditReserve(credits));
}

export function budgetExceeded(usage,limits) {
  return (limits.credits != null && usage.credits != null && usage.credits >= creditThreshold(limits)) ||
    (limits.tokens != null && usage.tokens >= limits.tokens) ||
    (limits.requests != null && usage.requests >= limits.requests);
}
// end

export function totalUsage(ledger) {
  if (!ledger || typeof ledger !== 'object' || Array.isArray(ledger)) invalidUsage();
  const entries = Object.values(ledger);
  let pending = 0, tokens = null, units = 0n, scale = 0, measured = false;
  for (const row of entries) {
    const count = measurement(row,'tokens','tokenStatus');
    if (count.value != null) {
      tokens = (tokens ?? 0) + count.value;
      if (!Number.isSafeInteger(tokens)) invalidUsage();
    }
    const amount = measurement(row,'credits','creditStatus');
    if (amount.status !== 'known') pending++;
    if (amount.value == null) continue;
    // Add the reported decimals exactly before converting the final sum back
    // to a JSON number. This also handles sub-microcredit and exponent notation.
    measured = true;
    const [mantissa,exponent = '0'] = String(amount.value).split('e');
    const [integer,fraction = ''] = mantissa.split('.');
    const digits = fraction.length - Number(exponent);
    if (digits > scale) {
      units *= 10n ** BigInt(digits - scale);
      scale = digits;
    }
    units += BigInt(integer + fraction) * 10n ** BigInt(scale - digits);
  }
  if (units > BigInt(Number.MAX_SAFE_INTEGER) * 10n ** BigInt(scale)) invalidUsage();
  return {requests:entries.length, credits:measured ? Number(units + 'e-' + scale) : null, tokens, pending};
}
// end

// A timeout or stop must release the scheduler even if a third-party tool ignores abort.
// Its attempt is fenced separately, including its callbacks and working directory.
export function cancellable(work, signal) {
  signal.throwIfAborted();
  return new Promise((resolve,reject) => {
    const cancel = () => reject(signal.reason);
    signal.addEventListener('abort',cancel,{once:true});
    Promise.resolve().then(() => {
      signal.throwIfAborted();
      return work();
    }).then(resolve,reject).finally(() => signal.removeEventListener('abort',cancel));
  });
}
// end
