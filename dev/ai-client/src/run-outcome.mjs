// modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
import {creditThreshold,incompleteUsage} from './run-budget.mjs';
import {dispatchBlock,metered} from './run-control.mjs';

export const recoverable = state => ['failed','paused','stopped','interrupted'].includes(state);

function deliveryStatus(head) {
  const {revision,build,runtime} = head;
  if (revision === head.base) return 'unchanged';
  if (build.revision !== revision || build.status === 'pending') return 'pending';
  if (build.status !== 'compiled' || head.compiledDocument?.revision !== revision) return 'source';
  return runtime.revision === revision && runtime.status === 'passed' &&
    head.runnableDocument?.revision === revision ? 'runnable' : 'compiled';
}

// These axes are deliberately independent. A saved page cannot settle a bill,
// and an exit code or a successful build cannot certify business interactions.
export function runOutcome(head,mode,sessionSupport = false) {
  const {state,execution,limits = {},ledger,engineAttempts = 0} = head;
  const blocked = state === 'running' ? null : dispatchBlock(head,limits);
  const pending = !!head.unsettledAttempt || incompleteUsage(ledger,limits);
  const unmetered = mode === 'simulation' || !metered(limits);
  const interrupted = recoverable(state);
  const rebuild = execution === 'completed' && head.build.status === 'pending' &&
    !pending && !head.cleanupUnconfirmed;
  const dispatched = engineAttempts > 0 && !head.confirmedNoRequest;
  const requiresInstruction = dispatched && (mode === 'provider' || mode === 'simulation');
  return {
    delivery:{revision:head.revision,status:deliveryStatus(head)},
    billing:{status:unmetered ? 'unmetered' : pending || execution === 'running' ? 'pending' : 'settled',
      stopAtCredits:creditThreshold(limits)},
    controls:{attempts:engineAttempts,limits,unsettled:!!head.unsettledAttempt,blocked,
      canResume:interrupted && (rebuild || (!blocked && !requiresInstruction)),
      canContinue:!blocked && (state === 'completed' ||
        (interrupted && sessionSupport && !!head.sessionId && !rebuild))},
  };
}
// end
