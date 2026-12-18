// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
import {ClientError} from './project-store.mjs';
// modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
import {creditDifference,recordUsage,totalUsage} from './run-engine.mjs';
// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
import {creditThreshold,incompleteUsage,runPolicy,tracksCredits,usageBlock} from './run-budget.mjs';
// end

// Persist task ceilings. A resumed run may acquire a stricter ceiling, but a
// restart with fewer settings must not erase the limits already in force.
export function taskLimits(previous,policy) {
  const limits = runPolicy(policy);
  if (previous) {
    const saved = runPolicy(previous);
    for (const [name,value] of Object.entries(saved)) {
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      if (name === 'requireCreditReceipt') {
        limits.requireCreditReceipt = true;
        continue;
      }
      // end
      if (name !== 'concurrency' && name !== 'credits' && name !== 'creditReserve')
        limits[name] = Math.min(value,limits[name] ?? value);
    }
    // Preserve both ceilings independently. For example, a saved 10 with
    // 3 reserved and a new 9 with 1 reserved must still stop at 7.
    if (saved.credits != null) {
      const cap = Math.min(saved.credits,limits.credits ?? Infinity);
      const stop = Math.min(creditThreshold(saved),creditThreshold(limits) ?? Infinity);
      // Reuse a matching reserve verbatim. Repeatedly recomputing both
      // differences can otherwise tighten a high-precision value on restart.
      let reserve = Math.max(saved.credits === cap ? saved.creditReserve : 0,
        limits.credits === cap ? limits.creditReserve : 0);
      if (creditDifference(cap,reserve) > stop) reserve = creditDifference(cap,stop);
      // An exceptionally small remaining threshold may not be expressible
      // as the difference between two JSON numbers at the new scale.
      if (reserve >= cap || creditDifference(cap,reserve) > stop) {
        limits.credits = stop;
        limits.creditReserve = 0;
      } else {
        limits.credits = cap;
        limits.creditReserve = reserve;
      }
    }
  }
  return limits;
}
// end

export function metered(limits) {
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  return tracksCredits(limits) || !!(limits.tokens || limits.requests);
  // end
}

export function dispatchBlock(head,limits) {
  if (!head) return null;
  if (head.cleanupUnconfirmed) return 'cleanup';
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  const reason = usageBlock(head.ledger,limits);
  if (reason) return reason;
  if (metered(limits) && head.unsettledAttempt) return 'usage-unknown';
  if (limits.attempts && head.engineAttempts >= limits.attempts) return 'attempts';
  // end
  return null;
}

const errors = {
  attempts:'已达到开发轮数上限。',
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  budget:'已达到用量上限或积分提前停止线。',
  // end
  'usage-unknown':'上轮用量尚未核实，已暂停引擎调用。可继续查看工作稿。',
  cleanup:'上轮进程清理尚未确认，请先核实进程状态。',
};
export function requireDispatch(head,limits) {
  const reason = dispatchBlock(head,limits);
  if (reason) throw new ClientError(409,errors[reason]);
}

// modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
export class ReceiptConflict extends ClientError {
  constructor() {
    super(409,'跨轮请求编号重复，无法独立核账。');
  }
}

// A stricter policy can introduce missing fields on previously settled
// requests. Historical repair cannot create a request or revise a known cost.
function checkHistoricalReceipt(before,fresh,limits) {
  if (!before || !incompleteUsage({before},limits))
    throw new ClientError(409,'历史补录仅限原账本中缺少用量的请求。');
  for (const [field,status] of [['credits','creditStatus'],['tokens','tokenStatus']]) {
    if (before[field] != null && (before[status] ?? 'known') === 'known' &&
        fresh[field] != null && fresh[field] !== before[field])
      throw new ClientError(409,'历史补录不能更改已核实的用量。');
  }
}

// A trusted billing integration can provide authoritative receipts after an
// interrupted turn. This method must never be added to the browser API.
// end
export function reconciledLedger(head,receipts,limits,confirmedNoRequest) {
  const keys = Object.keys(head.ledger);
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  const current = new Set();
  // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
  let previous;
  // end
  if (head.unsettledAttempt) {
    const start = head.requestsAtDispatch;
    if (!Number.isSafeInteger(start) || start < 0 || start > keys.length ||
        (head.receiptKeys != null && !Array.isArray(head.receiptKeys)))
      throw new ClientError(409,'无法确认待核账请求的范围。');
    // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
    previous = new Set(keys.slice(0,start));
    // Older task records only have the ledger offset. A rejected duplicate
    // can also appear in the current attempt's keys without a new ledger row.
    for (const key of [...keys.slice(start),...(head.receiptKeys ?? [])]) {
      if (previous.has(key)) throw new ReceiptConflict();
      current.add(key);
    }
    // end
  }
  // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
  if (confirmedNoRequest === true && head.unsettledAttempt &&
      !current.size && (receipts == null || (Array.isArray(receipts) && !receipts.length))) return head.ledger;
  if (!Array.isArray(receipts) || !receipts.length)
    throw new ClientError(409,'没有待核实轮次或缺少回执。');
  // A conflicting ID may first arrive in the backend batch. Snapshot the
  // complete batch before validating amounts, so a malformed earlier amount
  // cannot hide a collision from the service's no-request guard.
  const batch = Array.from(receipts,receipt => {
    if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) return receipt;
    const {requestId,credits,creditStatus,tokens,tokenStatus} = receipt;
    if (typeof requestId === 'string' && previous?.has('request-'+requestId)) throw new ReceiptConflict();
    return {requestId,credits,creditStatus,tokens,tokenStatus};
  });
  const supplied = batch.reduce(recordUsage,{});
  const incoming = Object.keys(supplied);
  if (!incoming.length || confirmedNoRequest) throw new ClientError(409,'核账回执与请求状态不符。');
  // end
  // A request ID alone cannot confirm a previous lower bound. Validate
  // the fresh measurements before they are merged into the cumulative ledger.
  for (const key of current) {
    const fresh = supplied[key], before = head.ledger[key];
    if (!Object.hasOwn(supplied,key) || incompleteUsage({[key]:fresh},limits) ||
        // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
        (tracksCredits(limits) && fresh.credits < (before?.credits ?? 0)) ||
        // end
        (limits.tokens != null && fresh.tokens < (before?.tokens ?? 0)))
      throw new ClientError(409,'本轮回执不完整或低于已登记用量。');
  }
  // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
  // Merge exactly the normalized batch we checked. A pending attempt is
  // settled first, even if a restart also tightened historical metering.
  // Remaining historical gaps still block dispatch until a separate repair.
  let ledger = head.ledger;
  for (const key of incoming) {
    if (!previous) checkHistoricalReceipt(head.ledger[key],supplied[key],limits);
    ledger = recordUsage(ledger,{requestId:key.slice('request-'.length),...supplied[key]});
  }
  totalUsage(ledger);
  if (previous ? incompleteUsage(supplied,limits) : incompleteUsage(ledger,limits))
    throw new ClientError(409,'用量回执仍不完整。');
  // end
  // end
  return ledger;
}

// Reserve before the first asynchronous disk operation, not after the
// engine starts. Completion releases the slot after the watchdog has exited.
export function admission(maximum) {
  let used = 0;
  return () => {
    if (maximum && used >= maximum) throw new ClientError(429,'开发进程已满，请稍后再试。');
    used++;
    return () => { used--; };
  };
}
// end
