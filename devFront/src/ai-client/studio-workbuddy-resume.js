// modified by jinlong.feng at 2026-12-17 智能客户端登录续接与原任务保护
const expiredMessage = 'WorkBuddy 登录已失效，请重新连接并选择模型。';
const selectionMessage = 'WorkBuddy 账号、策略或模型已变更，请重新选择。';
const failures=[expiredMessage,selectionMessage];

function priorFailure(turn) {
  if (turn?.status!=='failed' || typeof turn.text!=='string') return;
  return failures.find(message=>{
    const full='本轮改动尚未应用。'+message;
    return turn.text===full || turn.text.startsWith(full+' 最近遇到的问题 · ');
  });
}

function durableWorkBuddy(resume) {
  return resume?.modelSelection?.provider==='workbuddy' && !!resume.modelSelection.id &&
    !!resume.modelSelection.version && resume.autonomous===true && !!resume.taskId &&
    resume.meterId===resume.taskId && !resume.stopAmendment;
}

export function expiredWorkBuddyTurn(turn) {
  return turn?.workBuddyLoginRequired===true || !!priorFailure(turn);
}

function markInterrupted(turn,message) {
  const reason=message===selectionMessage ? 'WorkBuddy 连接已变更' : 'WorkBuddy 登录已失效';
  const action=turn.resume.candidateReview ? '继续修复' : '接回任务';
  turn.workBuddyLoginRequired=true;
  turn.status='interrupted';
  turn.text=reason+'。已保留原任务，请重新连接并选择原模型，再点「'+action+'」。';
}

export function retainWorkBuddyTask(turn,error) {
  if (error.status!==409 || !failures.includes(error.message) || error.taskPause ||
      !durableWorkBuddy(turn.resume) || turn.taskId!==turn.resume.taskId ||
      (turn.usage?.id && turn.usage.id!==turn.resume.meterId)) return false;
  markInterrupted(turn,error.message);
  delete turn.clarification;
  return true;
}

// Older clients removed the handle from the final round of an expired login.
// Recover in memory only, using the nearest round for that exact task and meter.
export function restoreWorkBuddyTask(turn,prior) {
  const message=priorFailure(turn);
  if (turn.resume || turn.archive?.hasResume || !message || !turn.taskId ||
      !['interrupted','failed'].includes(prior?.status) || prior.topicId!==turn.topicId ||
      prior.taskId!==turn.taskId || prior.usage?.id!==turn.usage?.id ||
      prior.usage?.pause || turn.usage?.pause || turn.execution==='stopped') return;
  const origin=prior.resume;
  if (!durableWorkBuddy(origin) || !origin.revision || !origin.goal || origin.candidateReview ||
      origin.taskId!==turn.taskId || origin.meterId!==turn.usage?.id ||
      (origin.conversation?.topic && origin.conversation.topic!==turn.topicId)) return;
  turn.resume={...origin,modules:turn.modules || origin.modules,
    fileProgress:turn.fileProgress || origin.fileProgress};
  markInterrupted(turn,message);
}

// The model identity is stable across logins. A fresh signed version must
// come from the user's current choice, never a default or a different model.
export function workBuddyRenewal(resume,selection,models,expired=false) {
  const saved=resume?.modelSelection;
  if (!durableWorkBuddy(resume)) return;
  const available=models.find(row=>row.id===saved.id && row.provider==='workbuddy');
  if (!available)
    return {notice:'原任务的 WorkBuddy 模型不可用。请重新连接并选择原模型，任务已保留。'};
  if (available.version===saved.version && !expired) return;
  if (selection?.provider!=='workbuddy' || selection.id!==saved.id || !selection.version ||
      selection.version!==available.version || (selection.effort || '')!==(saved.effort || ''))
    return {notice:'请先在模型列表中选择原任务的 WorkBuddy 模型「'+available.name+'」，再接回任务。'};
  if (available.version===saved.version) return;
  return {selection,previousModelVersion:saved.version};
}

// A resume must never create a missing checkpoint. Bind this proof only to
// the requested checkpoint, never to a new preview child or an ordinary send.
export function attachResumeProof(workspace,resume,previousModelVersion) {
  const target=resume?.candidateReview?.runtimeReport?.id || resume?.taskId;
  if (!target || workspace?.taskId!==target || !workspace.retainCompleted ||
      !(workspace.reconnectRound || workspace.continueStoppedRound || workspace.resumeRound)) return;
  workspace.resumeExisting=true;
  if (previousModelVersion && durableWorkBuddy(resume))
    workspace.previousModelVersion=previousModelVersion;
}
// end
