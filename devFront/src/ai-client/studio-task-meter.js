// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
const key = /^[0-9a-f]{32}$/;
const pauses = new Set(['budget','rate-limit','busy','interrupted']);
const labels = {
  dialogue:'理解需求', plan:'规划修改', brief:'核对需求', create:'创建文件', patch:'修改文件',
  repair:'修复问题', answer:'组织回复', 'login-page':'修改登录页', 'login-appearance':'调整登录外观',
};
const resumed = {budget:'追加预算并继续', 'rate-limit':'继续任务', busy:'继续任务', interrupted:'确认重试'};

export function taskStage(usage) {
  const stage = Object.hasOwn(labels,usage.stage) ? labels[usage.stage] : usage.stage;
  return [stage,usage.file].filter(Boolean).join(' · ');
}

export function taskResumeLabel(pause) {
  return pauses.has(pause) ? resumed[pause] : '';
}

export function tokenCount(value) {
  return Number.isSafeInteger(value) && value>=0 ? value.toLocaleString('en-US') : '待核';
}

export function taskCost(value,currency) {
  if (!Number.isFinite(value) || value<0 || !['CNY','USD'].includes(currency)) return '费用待核';
  const unit = currency==='CNY' ? '¥' : '$';
  if (value>0 && value<0.00000001) return '< '+unit+'0.00000001';
  return unit+value.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:8});
}

export function taskCostLabel(usage) {
  const cost = taskCost(usage.cost,usage.currency);
  if (cost==='费用待核') return cost;
  return [usage.unpriced || usage.missing ? '部分' : '',usage.estimated ? '估算' : '',cost].filter(Boolean).join(' ');
}

// Workspace checkpoint IDs may change for follow-up questions and client-side repairs.
// A user's budget authorization is sent on the first explicit continuation only.
export function taskMeterFor(roundId,resume,question,pausedUsage) {
  const id = [resume?.meterId,question?.meterId,resume?.taskId,roundId.split('-')[1]].find(value=>key.test(value));
  let authorization = resume && pausedUsage?.id===id && ['budget','interrupted'].includes(pausedUsage.pause) &&
    key.test(pausedUsage.pauseId) ? pausedUsage.pauseId : undefined;
  return {
    id,
    next() {
      const request = {id,...(authorization && {continueFrom:authorization})};
      authorization = undefined;
      return request;
    },
  };
}

// Server events are cumulative snapshots, including after a reconnect. Never sum them in the browser.
export function recordTaskUsage(answer, id, receipt) {
  if (!receipt || !key.test(id) || receipt.id!==id) return;
  const usage = {id,cost:null};
  for (const field of ['input','output','reasoning','cacheRead','cacheWrite','total','calls','unpriced','missing',
    'tokenBudget','tokenStep','retryAt']) {
    if (Number.isSafeInteger(receipt[field]) && receipt[field]>=0) usage[field]=receipt[field];
  }
  for (const field of ['cost','costBudget','costStep']) {
    if (Number.isFinite(receipt[field]) && receipt[field]>=0) usage[field]=receipt[field];
  }
  if (['CNY','USD'].includes(receipt.currency)) usage.currency=receipt.currency;
  if (receipt.estimated===true) usage.estimated=true;
  if (typeof receipt.stage==='string') usage.stage=receipt.stage.slice(0,80);
  if (typeof receipt.file==='string') usage.file=receipt.file.slice(0,500);
  if (pauses.has(receipt.pause)) {
    usage.pause=receipt.pause;
    if (key.test(receipt.pauseId)) usage.pauseId=receipt.pauseId;
  }
  answer.usage=usage;
}

export function taskPauseError(error,payload,status) {
  const pause = payload?.taskPause || payload?.usage?.pause || (status===429 ? 'rate-limit' : undefined);
  if (pauses.has(pause)) error.taskPause=pause;
  if (payload?.usage) error.usage=payload.usage;
  return error;
}

export function taskPauseReason(usage) {
  if (usage.pause==='budget') {
    if (usage.total>=usage.tokenBudget || (usage.costBudget && usage.cost>=usage.costBudget))
      return '已达到任务预算，进度已保留。';
    return '模型没有返回完整的用量或费用，无法核对剩余预算。已保留进度，请核对后决定是否继续。';
  }
  if (usage.pause==='busy') return '当前并发任务已满，请稍后继续。';
  if (usage.pause==='rate-limit') return '模型服务暂时限流，已暂停请求。';
  if (usage.pause==='interrupted') return '上次请求没有收到完整回执。供应商可能已计费，确认后仅重试未完成的步骤。';
  return '';
}
// end
