// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
// modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
import { budgetExceeded, defaultCreditReserve, totalUsage } from './run-engine.mjs';
export {creditThreshold} from './run-engine.mjs';
// end

const timers = new Set(['durationMs', 'previewMs', 'idleMs']);
const counts = new Set(['requests', 'tokens', 'attempts', 'concurrency', 'maxOutputBytes']);

export function runPolicy(limits = {}) {
  if (!limits || typeof limits !== 'object' || ![Object.prototype,null].includes(Object.getPrototypeOf(limits)))
    throw new TypeError('无效的开发任务预算。');
  const policy = {previewMs:30000, ...limits};
  for (const [key, value] of Object.entries(policy)) {
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    if (key === 'requireCreditReceipt' && value === true) continue;
    // end
    // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
    if (key === 'creditReserve') {
      if (!Number.isFinite(policy.credits) || !Number.isFinite(value) || value < 0 || value >= policy.credits)
        throw new TypeError('积分预留须为非负数，并小于任务积分上限。');
      continue;
    }
    // end
    const valid = timers.has(key) ? Number.isInteger(value) && value <= 2147483647 :
      counts.has(key) ? Number.isSafeInteger(value) :
      key === 'credits' && Number.isFinite(value) && value <= Number.MAX_SAFE_INTEGER;
    if (!valid || value <= 0) throw new TypeError('无效的开发任务预算。');
  }
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  if (policy.credits != null) policy.creditReserve ??= defaultCreditReserve(policy.credits);
  // end
  return policy;
}

// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
// Requiring a complete bill is independent of imposing a spending cap.
export function tracksCredits(limits) {
  return limits.requireCreditReceipt === true || limits.credits != null;
}

export function incompleteUsage(ledger, limits = {}) {
  return Object.values(ledger).some(row =>
    (tracksCredits(limits) && (row?.credits == null || (row.creditStatus ?? 'known') !== 'known')) ||
    (limits.tokens != null && (row?.tokens == null || (row.tokenStatus ?? 'known') !== 'known')));
}
// end

// Hard limits apply even during streaming. Check missing fields after the
// transport drains its updates, since a request may have several receipts.
export function usageBlock(ledger, limits = {}) {
  if (budgetExceeded(totalUsage(ledger), limits)) return 'budget';
  return incompleteUsage(ledger, limits) ? 'usage-unknown' : null;
}
// end
