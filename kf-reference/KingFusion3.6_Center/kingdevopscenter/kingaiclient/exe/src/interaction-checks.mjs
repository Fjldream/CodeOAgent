// modified by jinlong.feng at 2026-12-12 智能客户端业务交互验收
// Plans contain labels and observations only. Never interpret model output as code or selectors.
export const interactionLimit = 6;
// modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
export const interactionNames = Object.freeze({
  filter:'筛选',dialog:'弹窗',query:'条件查询',pagination:'分页',drilldown:'跨页传参',combined:'组合筛选',linkage:'多状态联动',
});
// end
export const interactionPrompt = [
  // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
  '新增或修改搜索筛选、弹窗、条件查询、分页、跨页传参、组合筛选或多状态联动时，在负责该交互的 Vue 任务添加 checks 数组，每轮最多 6 项。只验本次需求，不重复简单和组合条件。按已知模拟数据给出可观察的结果，代码使用相同的可见文案或 aria-label。没有此类需求省略 checks。',
  '分页 {"kind":"pagination","target":"下一页","back":"上一页","region":"列表的 aria-label","before":"本页独有记录","expect":"下一页独有记录"}，可选 pager 为分页容器的 aria-label。要能翻页再返回。',
  '跨页传参 {"kind":"drilldown","source":"发起页id","destination":"目标页id","key":"filters 的参数名","target":"查看详情","back":"返回列表","region":"详情区的 aria-label","samples":[{"row":"行一唯一文字","value":"参数值一","expect":"详情一独有文字"},{"row":"行二唯一文字","value":"参数值二","expect":"详情二独有文字"}]}。放在发起页任务，使用 pages 已登记的 id，navigate 传 filters，目标页接收 filters。必须使用两条不同的可见记录，逐个打开详情再返回。',
  '组合筛选 {"kind":"combined","region":"列表的 aria-label","expect":"始终保留的记录","conditions":[{"target":"输入框标签","value":"关键词","exclude":"仅被此条件排除的记录"},{"target":"下拉框标签","value":"选项文字","reset":"全部","exclude":"仅被此条件排除的另一条记录"}]}。2 至 3 个独立条件，逐个叠加再逆序撤销。输入框默认清空，下拉框必须给 reset 选项文字。非即时查询加 submit 表示查询按钮。',
  '多状态联动 {"kind":"linkage","regions":["区域一标签","区域二标签"],"states":[{"target":"初始按钮","expect":["初始读数","初始摘要"]},{"target":"另一按钮","expect":["另一读数","另一摘要"]}]}。按顺序验 2 至 4 个状态后切回首态。每个状态可用 target 和 value 选择下拉选项，必要时加 submit。每次都要核对 2 至 4 个区域的独有可见文字，regions 为 aria-label。只读切换，禁止写点或确认报警。',
  // end
  '筛选格式 {"kind":"filter","target":"输入框的标签或占位文本","value":"搜索词","region":"列表容器的 aria-label","expect":"应保留的记录","exclude":"应隐藏的另一条记录"}，两条记录初始均可见，清空应恢复。必要时加 submit 表示查询按钮文字。',
  '弹窗格式 {"kind":"dialog","target":"查看详情","expect":"弹窗中应显示的内容","close":"关闭"}，重复按钮用 row 标识所在行的唯一文字。使用 dialog 或 role="dialog"。关闭仅用关闭、取消或返回。只验收只读详情。',
  '条件查询格式 {"kind":"query","target":"条件按钮或表单标签","region":"结果容器的 aria-label","expect":"切换后才出现的结果文字"}，输入框或下拉框要加 value，需点击查询时加 submit。只使用已知的模拟样本，禁止编造业务数据、伪造验收文字或触发写入。无法确定预期时不填该项。'
].join('\n');

const fields = {
  filter:['target','value','region','expect','exclude','submit'],
  dialog:['target','expect','close','row'],
  query:['target','value','region','expect','submit'],
};
// modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
// Only bounded, declarative observations can travel through the plan and task checkpoint.
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const label = value => typeof value === 'string' && value.trim().length>0 && value.length<=80 && !/[\u0000-\u001f\u007f]/u.test(value);
const unique = values => new Set(values).size===values.length;
const submitName = /^(?:查询|搜索|筛选|刷新|查找|检索|search|query|filter|refresh)$/iu;
function record(value,required,optional=[],collections=[]) {
  if (!plain(value) || required.some(key=>!Object.hasOwn(value,key))) return;
  const result={};
  for (const [key,text] of Object.entries(value)) {
    if (collections.includes(key)) continue;
    if ((!required.includes(key) && !optional.includes(key)) || !label(text)) return;
    result[key]=text.trim();
  }
  if (result.submit && !submitName.test(result.submit)) return;
  return result;
}
function items(value,min,max,normalize) {
  if (!Array.isArray(value) || value.length<min || value.length>max) return;
  const normalized=Array.from(value,normalize);
  if (normalized.every(Boolean)) return normalized;
}

function normalizeFlow(check) {
  const kind=check.kind;
  if (kind==='pagination') {
    const page=record(check,['kind','target','back','region','before','expect'],['pager']);
    if (page && page.before!==page.expect && page.target!==page.back) return page;
  }
  if (kind==='drilldown') {
    const route=record(check,['kind','source','destination','key','target','back','region'],[],['samples']);
    if (!route || route.source===route.destination || !/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(route.key) ||
        ['constructor','prototype','__proto__'].includes(route.key)) return;
    const samples=items(check.samples,2,2,sample=>record(sample,['row','value','expect']));
    if (samples && ['row','value','expect'].every(key=>unique(samples.map(sample=>sample[key])))) return {...route,samples};
  }
  if (kind==='combined') {
    const group=record(check,['kind','region','expect'],['submit'],['conditions']);
    const conditions=items(check.conditions,2,3,value=>record(value,['target','value','exclude'],['reset']));
    if (group && conditions && unique(conditions.map(item=>item.target)) &&
        unique([group.expect,...conditions.map(item=>item.exclude)]) && conditions.every(item=>item.value!==item.reset))
      return {...group,conditions};
  }
  if (kind==='linkage') {
    const flow=record(check,['kind'],[],['regions','states']);
    const text=value=>label(value) && value.trim();
    const regions=items(check.regions,2,4,text);
    if (!flow || !regions || !unique(regions)) return;
    const states=items(check.states,2,4,value=>{
      const action=record(value,['target'],['value','submit'],['expect']);
      const expect=items(value?.expect,regions.length,regions.length,text);
      if (action && expect) return {...action,expect};
    });
    if (states && unique(states.map(state=>JSON.stringify([state.target,state.value]))) &&
        regions.every((_,i)=>unique(states.map(state=>state.expect[i])))) return {...flow,regions,states};
  }
}
// end
export function normalizeInteraction(check) {
  // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
  if (!plain(check) || typeof check.kind!=='string' || !Object.hasOwn(interactionNames,check.kind)) return;
  if (!Object.hasOwn(fields,check.kind)) return normalizeFlow(check);
  // end
  const result = {kind:check.kind};
  for (const [key,value] of Object.entries(check)) {
    if (key === 'kind') continue;
    if (!fields[check.kind].includes(key) || typeof value !== 'string' || !value.trim() ||
        value.length > 80 || /[\u0000-\u001f\u007f]/u.test(value)) return;
    result[key] = value.trim();
  }
  if (!result.target || !result.expect || (result.kind !== 'dialog' && !result.region)) return;
  if (result.kind === 'filter' && (!result.value || !result.exclude || result.expect === result.exclude)) return;
  if (result.kind === 'dialog') {
    result.close ||= '关闭';
    if (!/^(?:关闭|取消|返回|close|cancel|back|×)$/iu.test(result.close)) return;
  }
  // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
  if (result.submit && !submitName.test(result.submit)) return;
  // end
  return result;
}

// Bound the contract before any checkpoint, supplementary request or per-file generation.
export function withInteractionChecks(tasks) {
  let remaining = interactionLimit;
  return tasks.map(task=>{
    if (task.checks === undefined) return task;
    const list = Array.isArray(task.checks) && task.file.endsWith('.vue') ? task.checks : [];
    const checks = list.slice(0,remaining).map(normalizeInteraction).filter(Boolean);
    remaining -= checks.length;
    const item = {...task,checks};
    if (!list.length || checks.length !== list.length) item.unverifiedInteraction = true;
    return item;
  });
}
// end
