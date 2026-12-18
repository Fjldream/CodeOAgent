// modified by jinlong.feng at 2026-12-17 智能客户端Agent执行架构重构
import {draftCapacityIssue} from '../../../dev/ai-client/src/project-assets.mjs';
import {changes} from './draft-runtime.js';
import {draftChanges,replayChanges} from './draft-recovery.js';
import {draftSnapshot} from './studio-draft-status.js';
import {restoreCandidate,restoreDraftCode} from './candidate-repair.js';

export function recoverReview(resume,saved) {
  if (!resume?.candidateReview || resume.executionVersion!==2 || resume.revision!==saved.revision)
    throw Error('工程版本已变化，请先核对已保存的草稿。');
  const record=resume.candidateReview;
  const before=restoreDraftCode(saved.files,saved.files,resume.draftCode || {});
  const reply=restoreCandidate(record,before,saved.files,record.bindings);
  const after={...before,...changes(reply,before)};
  const paths=Object.keys(after).filter(file=>after[file]!==before[file]);
  return {before,after,paths,reply,record};
}

// Compare B→W against E, not against the saved project S. The assistant cannot
// silently reinstate local deletions, rename folders, or roll back manual edits.
export function mergeReview(review,current,nextBindings) {
  const {before,after,record}=review;
  const base=draftSnapshot(before,JSON.parse(record.bindings),record.folders || []);
  const work=draftSnapshot(after,nextBindings,record.folders || []);
  const delta=draftChanges(base,work).filter(row=>row.path!=='folders');
  const {draft,conflicts}=replayChanges(current,delta);
  const available=new Set(current.folders.split('\n'));
  for (const folder of base.folders.split('\n')) {
    if (!available.has(folder) && delta.some(row=>row.path.startsWith(folder+'/'))) conflicts.push(folder);
  }
  if (conflicts.length)
    throw Error('编辑区已改动 '+[...new Set(conflicts)].slice(0,5).join('、')+'，未应用工作稿。');
  const problem=draftCapacityIssue(draft.files);
  if (problem) throw Error(problem);
  const changed=Object.keys(draft.files).filter(file=>draft.files[file]!==current.files[file]);
  return {files:draft.files,bindings:JSON.parse(draft.bindings),changed,
    bindingChange:draft.bindings!==current.bindings,
    merged:draft.bindings!==work.bindings || Object.keys(draft.files).length!==Object.keys(after).length ||
      Object.keys(after).some(file=>after[file]!==draft.files[file])};
}

export function assertUnchanged(previous,current) {
  if (!current || !previous || previous.revision!==current.revision ||
      previous.current.folders!==current.current.folders || previous.current.bindings!==current.current.bindings ||
      Object.keys(previous.current.files).length!==Object.keys(current.current.files).length ||
      Object.keys(previous.current.files).some(file=>previous.current.files[file]!==current.current.files[file]))
    throw Error('复验期间编辑区已变化，请再次核对差异。');
}
// end
