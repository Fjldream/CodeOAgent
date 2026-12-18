// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
// Both edit services expose the same read-only projection. Never serialize a
// checkpoint, prompt, tool input, credentials or candidate source in a query.
export const taskIdValid = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);

export function taskStatus(taskId, record, active) {
  const state = active ? (active.controller.signal.aborted ? 'stopping' : 'running')
    : record?.failure?.stopped ? 'stopped'
    : record?.result?.clarification ? 'waiting'
    : record?.result?.workspaceResult ? 'preview'
    : record?.result ? 'finished'
    : record?.failure ? 'failed' : 'unknown';
  return {protocol:1,taskId,state,seq:record?.seq || 0,
    rootTaskId:record?.rootTaskId || active?.rootTaskId || taskId,
    received:record?.supplements?.length || 0,applied:record?.appliedSupplements || 0};
}

// A step containing both a feature and a check still requires a write.
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
export function verificationStep(title) {
  if (typeof title!=='string' || !title.trim()) return false;
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
  // A check can name several things to verify. Keep the object list closed:
  // "检查页面与修改导航" also commissions work and needs its own implementation.
  const subjects=/^(?:最终|最后|整体|全面|全量|进行|执行|完成|\s)*(?:检查|验证|验收|测试|复验|试跑)(.+)$/u.exec(title.trim());
  if (subjects && subjects[1].replace(/[。！!]$/u,'').split(/(?:与|及|和|、|，|,)/u).every(part=>
    /^(?:(?:全部|整体|全站|各项|主要|核心|业务|页面|应用|系统)\s*)?(?:功能|交互|布局|页面|运行效果|导航|响应式(?:布局|适配)?|移动端适配|兼容性)$/u.test(part.trim()))) return true;
// end
  return title.split(/(?:与|及|和|、|，|,|\band\b)/iu).every(part=>verificationPhrase(part.trim()));
}

function verificationPhrase(title) {
// end
  return /^(?:(?:最终|最后|全量|全页|整体|全站|页面|运行|功能|交互|集成|沙箱|模拟|执行|进行|完成|阶段|浏览器|本地|自动|全部|再|重新|一次|的|\s)*(?:试跑|验收|验证|复验|校验|回归|预览|测试|检查))+[。！!]?$/u.test(title) ||
    /^(?:(?:final|full|run|browser|page|smoke|test|preview|verify)\s+)*(?:preview|verify|test|smoke|verification|tests)$/iu.test(title);
}

export function checkOutcome({total,checked,notes=[],findings=[]}) {
  if (findings.length) return 'failed';
  return total>0 && total===checked && !notes.length ? 'passed' : 'unconfirmed';
}
// end
