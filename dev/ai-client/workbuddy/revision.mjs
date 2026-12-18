// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy连续改稿验证
import {pagesLimits, pagesOptions} from './pages.mjs';

// Two explicit dispatches share the same core ledger. This policy is not
// selected by the workbench or inherited by a different project.
export const revisionLimits = Object.freeze({
  ...pagesLimits,attempts:2,credits:10,durationMs:240000,idleMs:90000,
});

export function revisionOptions(options,metrics,phase) {
  const {resume,...base} = options;
  const next = phase === 'sales-followup';
  if (next ? typeof resume !== 'string' ||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(resume) :
      phase !== 'sales-edit' || resume != null) throw Error('session');
  // Reuse the original tool guard including its active session and root checks.
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  return {...pagesOptions(base,metrics),persistSession:true,...(next && {resume})};
  // end
}

export function canReviseSales(status,review,compiler) {
  return !!(status?.engine === 'workbuddy' && status.state === 'completed' &&
    status.execution === 'completed' && status.changed && status.controls?.attempts === 1 &&
    status.controls.unsettled === false && status.controls.blocked === null &&
    status.usage?.requests === 1 && status.usage.pending === 0 &&
    Number.isFinite(status.usage.credits) && status.usage.credits >= 0 &&
    status.usage.credits < revisionLimits.credits &&
    /^[0-9a-f]{64}$/.test(status.revision) && status.build?.status === 'compiled' &&
    status.build.revision === status.revision && status.lastCompiled === status.revision &&
    review?.revision === status.revision && review.compiler === compiler && review.compiled === true &&
    review.ok === true && review.stale === false && review.stage === 'complete' &&
    review.round === 'edit' && Array.isArray(review.views) && review.views.length === 2 &&
    ['desktop','narrow'].every(name => review.views.some(v => v.name === name && v.ok &&
      v.flow?.ok && v.filters?.ok && v.edits?.ok && v.chartOK && v.independent &&
      v.fits && v.errors === 0 && v.blocked === 0)));
}
// end
