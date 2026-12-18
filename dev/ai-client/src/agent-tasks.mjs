// modified by jinlong.feng at 2026-12-16 通用Agent任务规划与分步执行
// A host-independent ordered plan. Titles describe outcomes, never file permissions.
// Reordering outstanding work or reopening a completed task needs no new plan approval.
const titles = values => [...new Set((Array.isArray(values) ? values : [])
  .filter(value => typeof value === 'string')
  .map(value => value.trim().replace(/\s+/gu,' '))
  .filter(Boolean))];

export function restoreTasks(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.remaining) || !Array.isArray(snapshot.done)) return;
  const remaining=titles(snapshot.remaining);
  const done=titles(snapshot.done).filter(title=>!remaining.includes(title));
  if (done.length || remaining.length) return {done,remaining};
}

export function updateTasks(plan,change) {
// modified by jinlong.feng at 2026-12-16 智能客户端任务去重与进度保护
  const prior=restoreTasks(plan) || {done:[],remaining:[]};
  const finished=titles(change.completedTasks).filter(title=>prior.remaining.includes(title));
  const reopened=titles(change.reopenTasks).filter(title=>prior.done.includes(title));
  const done=[...prior.done.filter(title=>!reopened.includes(title)),...finished];
  const pending=prior.remaining.filter(title=>!finished.includes(title));
  // A full-plan echo is an ordering request. Only an explicit reopen can undo a receipt.
  const order=titles(change.tasks).filter(title=>!done.includes(title));
  const remaining=[...reopened,...(order.length ? order : pending)];
  return restoreTasks({done,remaining});
// end
}

export function taskProgress(plan) {
  if (!plan) return;
  const items=[...plan.done.map(title=>({title,state:'done',detail:''})),
    ...plan.remaining.map((title,index)=>({title,state:index?'queued':'working',detail:''}))];
  return {kind:'tasks',phase:Math.min(items.length,plan.done.length+1),items};
}

// A text-only stop with unfinished work can turn into another step. A second
// identical stop or A→B→A without new work must not become a paid retry loop.
export function taskContinuation() {
  const seen=new Set();
  return position=>{
    if (seen.has(position)) return false;
    seen.add(position);
    return true;
  };
}

export const taskInstructions = [
  '小改直接做。明确委托开发多项功能或复杂工程时，先用 edit_draft 单独提交 tasks 和 summary，按用户可见成果自主拆分，覆盖原始需求。不要等确认，接着逐项实现。',
// modified by jinlong.feng at 2026-12-16 智能客户端任务去重与进度保护
  'tasks 是依次执行的剩余任务标题数组，首项为当前任务。每完成一项，用 edit_draft 单独传 completedTasks，填写已实现的原任务标题数组；下一项自动接续。重排只传剩余项的原标题，改名或合并须逐一给 taskMoves。确有新增成果时同时用 addedTasks 列出新增标题，不能用同义新标题重复添加任务。已完成项不会因重发计划而重开。确需返工时单独传 reopenTasks 和已完成的原标题。示例 {"tasks":["搭建框架","实现首页及导航","完成业务功能"]}，更新 {"completedTasks":["搭建框架"]}。',
// end
  '按最新 progress.taskPlan 或 workspace.taskPlan 接续，已完成项除非受影响不要重做。补充要求优先，必要时更新剩余清单。可跨文件自主开发。文件数、工具次数和页面挂载都不表示业务功能已完成。阶段预览后继续剩余任务，清单做完后用 inspect_preview 进行最终试跑。'
].join('\n');
// end
