// modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
// Injected alongside inspectJourney, in an opaque, scripts-only mock iframe.
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const normalize=value=>String(value || '').replace(/\s+/gu,' ').trim();
const text=node=>normalize(node?.innerText ?? node?.textContent);
const label=node=>normalize(node?.getAttribute('aria-label') || node?.title || text(node));
const owner=node=>node?.closest('[data-kf-studio-file]')?.dataset.kfStudioFile;
const buttons='button,a,[role="button"],[role="link"]';
const disabled=':disabled,.is-disabled,[aria-disabled="true"],[inert],[data-kf-write]';
const risk=/写入|写点|下发|提交|删除|移除|清空|保存|确认|启停|启用|停用|开关|启动|停止|登录|退出|注册|付款|支付|转账|发送|导出|下载|发布|上传|新增|新建|编辑|修改|撤销|执行|控制|重启|批准|审批|作废|调度|设定|下单|submit|delete|apply|save|confirm|start|stop|upload|download|publish|pay|logout|login/iu;
const readOnly=/^(?:查看|查阅|读取|浏览|打开|展示|显示|预览|展开|收起|隐藏|切换|统计|汇总|查询|分析|对比|计算|测算|检查|核对|模拟|试算|更多|放大|缩小|show|view|preview|expand|collapse|toggle)/iu;
const namedResult=/^(?:报表|概览|总览|概况|摘要|用量|告警|能耗|当班|今日|本月|本周|本班|趋势|明日|日|周|月|年).{0,12}(?:概览|汇总|简报|报告|信息|数据|统计|状态|明细|报表|分析|趋势)$/u;
const separatelyChecked=/详情|明细|^返回|^上一页|^下一页|^查询$|^筛选$|^搜索$|^重置$/u;
function visible(node) {
  if (!node?.isConnected || node.closest('[hidden],[inert],[aria-hidden="true"],template,script,style')) return false;
  if (node.checkVisibility && !node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) return false;
  const rect=node.getBoundingClientRect();
  return rect.width>0 && rect.height>0 && getComputedStyle(node).visibility==='visible';
}
async function wait(predicate,timeout=1300) {
  const until=performance.now()+timeout;
  do {
    const result=predicate();
    if (result) return result;
    await pause(55);
  } while (performance.now()<until);
  return false;
}
function safe(node) {
  if (!visible(node) || node.closest(disabled) || risk.test(label(node)) || node.closest('[download],[formaction],[target]')) return false;
  const anchor=node.closest('a');
  if (anchor && !/^(?:#.*)?$/u.test(anchor.getAttribute('href') || '')) return false;
  if (node.form && node.type==='submit') return false;
  return node.matches(buttons+',[role="tab"],[role="menuitem"],.el-menu-item,.el-page-header__back,.el-select__wrapper,.el-select-dropdown__item,[role="option"],.el-pager .number,[data-page-id]') ||
    (node.matches('tr,li,article,.el-card,.record,.row,[role="row"],[role="listitem"]') && getComputedStyle(node).cursor==='pointer');
}
async function click(node) {
  if (!safe(node)) return false;
  node.click();
  await pause(95);
  return true;
}
function controls() {
  return [...document.querySelectorAll(buttons)].filter(visible);
}
function canTest(node,name,action) {
  return safe(node) && (readOnly.test(name) || namedResult.test(name) || (action?.expected && !/重置|恢复|清除|清理|变更|调节|重发|生成|绑定|同步|移交|切断|处理|派发|完成|领取|签收|复位/u.test(name)));
}
function discover(pageButtons,ctx) {
  const targets=[],seen=new Set();
  for (const node of controls()) {
    const name=label(node);
    if (!name || name.length>32) continue;
    const requested=pageButtons.find(item=>item.name===name);
    if (!requested && (node.closest('nav,[role="navigation"],[role="menu"],.el-pagination,[data-page-id]') ||
        separatelyChecked.test(name) || (!readOnly.test(name) && !namedResult.test(name) && !risk.test(name)))) continue;
    if (seen.has(name)) continue;
    seen.add(name);
    if (seen.size>32) {
      ctx.manual('button/其他','页面还有其他未实测的按钮');
      break;
    }
    if (!canTest(node,name,requested)) ctx.manual('button/'+name,'「'+name+'」需在合适权限和数据下核对');
    else targets.push(name);
  }
  return targets;
}
function snapshot(node,needle) {
  // Exclude the control itself, hidden nodes and unrelated ticking clocks.
  const output=[];
  let hits=0;
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while (walker.nextNode() && output.length<1800) {
    const field=walker.currentNode.parentElement;
    const value=normalize(walker.currentNode.textContent);
    if (!value || node.contains(field) || field.closest('time,script,style,[role="timer"]') || !visible(field)) continue;
    const compact=value.replace(/\s/gu,'');
    if (needle && (compact===needle || compact.endsWith('：'+needle) || compact.endsWith(':'+needle))) hits++;
    output.push(value.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/gu,'<time>'));
  }
  return {hits,output:output.join('\n'),label:label(node),expanded:node.getAttribute('aria-expanded'),pressed:node.getAttribute('aria-pressed'),
    surfaces:[...document.querySelectorAll('dialog,[role="dialog"],.el-drawer,.el-popover,[role="status"],[role="alert"]')].filter(visible).length};
}
async function inspectButton({name,expected},ctx) {
  const key='button/'+name;
  const matches=controls().filter(node=>label(node)===name);
  if (matches.length!==1) return ctx.manual(key,'「'+name+'」'+(matches.length?'存在同名按钮':'未在初始页面找到'));
  const node=matches[0];
  if (!canTest(node,name,{expected})) return ctx.manual(key,'「'+name+'」需在合适权限和数据下核对');
  const needle=normalize(expected).replace(/\s/gu,'');
  const initial=snapshot(node,needle);
  const enough=state=>needle ? state.hits>initial.hits || (state.label===expected && state.label!==initial.label) :
    state.output!==initial.output || state.surfaces!==initial.surfaces || state.expanded!==initial.expanded ||
    state.pressed!==initial.pressed || state.label!==initial.label;
  if (!await click(node)) return ctx.manual(key,'「'+name+'」不可点击');
  const observed=await wait(()=>enough(snapshot(node,needle)),1900);
  if (observed) {
    await pause(100);
    if (enough(snapshot(node,needle))) return ctx.pass(key,'点击「'+name+'」'+(needle?'后显示「'+expected+'」':'后可见内容或控件状态发生变化')+'。',node);
  }
  if (needle && initial.hits>0) return ctx.manual(key,'「'+expected+'」点击前已经存在，无法确定操作结果');
  if (!needle && /刷新|检查|核对|查询|计算|测算|试算/u.test(name)) return ctx.manual(key,'「'+name+'」没有可区分的结果');
  ctx.fail(key,'点击按钮「'+name+'」后'+(needle?'未显示预期结果「'+expected+'」':'未看到内容或控件状态变化')+'，请检查事件和结果展示。',node);
}
window.addEventListener('message',async event=>{
  if (event.source!==parent || event.data?.channel!=='kf-operation-review' || !event.ports[0]) return;
  const port=event.ports[0];
  const {page,pages,goal,required,buttons:requested,action}=event.data;
  const checks=[];
  const record=status=>(key,description,node,file)=>checks.push({status,key,description:normalize(description).slice(0,220),owner:owner(node),file});
  const ctx={page,pages,goal,required,visible,text,wait,pause,click,pass:record('pass'),manual:record('manual'),fail:record('fail')};
  try {
    await pause(180);
    const names=action ? [] : discover(requested,ctx);
    if (action) await inspectButton(action,ctx);
    else await inspectJourney(ctx);
    port.postMessage({checks,names});
  } catch {
    port.postMessage({manual:'页面操作未能稳定执行'});
  } finally {
    port.close();
  }
});
// end
