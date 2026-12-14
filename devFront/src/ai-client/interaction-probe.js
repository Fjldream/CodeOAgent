// modified by jinlong.feng at 2026-12-12 智能客户端业务交互验收
// Injected only into a fresh fixture iframe, never into the live or visible preview.
(() => {
  const clean = text => (text || '').replace(/\s+/gu,' ').trim();
  const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
  const actions = 'button,[role="button"],[role="tab"],.el-radio-button,.el-segmented__item';
  const dialogs = 'dialog[open],[role="dialog"],.el-dialog,.el-drawer';
  const blocked = /提交|保存|删除|移除|写入|新增|修改|确认|发布|下发|启停|启动|停止|复位|控制|上传|导入|开关|登录|退出|导出|下载|支付|清空|重置|submit|delete|save|apply|confirm|start|stop|reset|upload|download|logout/iu;
  function visible(node) {
    return node.isConnected && node.getClientRects().length && !node.closest('[hidden],[inert],[aria-hidden="true"]') &&
      (!node.checkVisibility || node.checkVisibility({opacityProperty:true,visibilityProperty:true}));
  }
  const all = (parent,selector) => [...parent.querySelectorAll(selector)].filter(visible);
  const label = node => [node.getAttribute('aria-label'),node.getAttribute('title'),node.getAttribute('placeholder'),
    ...[...node.labels || []].map(el => el.innerText),node.innerText].map(clean).filter(Boolean);
  function problem(reason,message,manual = false) {
    throw Object.assign(new Error(message),{reason,manual});
  }
  function only(nodes,description) {
    if (nodes.length > 1) problem('ambiguous',description+'存在多个匹配项，需人工核对。',true);
    if (!nodes.length) problem('missing','没有找到'+description+'。');
    return nodes[0];
  }
  async function until(condition) {
    const deadline = performance.now()+2000;
    do {
      if (condition()) {
        await pause(90);
        if (condition()) return true;
      }
      await pause(55);
    } while (performance.now()<deadline);
    return false;
  }
  function reachable(node) {
    if (node.closest('a,[contenteditable="true"]') || (node.form && node.type==='submit') || node.matches(':disabled,[aria-disabled="true"]') ||
        node.closest('[data-kf-write]') || blocked.test(label(node).join(' '))) {
      problem('unsafe','跳过写入、禁用或不能安全操作的控件。',true);
    }
    node.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
    const rect = node.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
    if (!hit || !node.contains(hit)) problem('covered','控件被遮挡，无法点击。');
  }
  function click(node) {
    reachable(node);
    node.click();
  }
  function button(parent,name) {
    return only(all(parent,actions).filter(node => label(node).includes(name)),'按钮「'+name+'」');
  }
  async function dialogCheck(check) {
    let root = document;
    if (check.row) root = only(all(document,'tr,[role="row"],li,article,[role="listitem"]')
      .filter(node=>clean(node.innerText).includes(check.row)),'记录「'+check.row+'」');
    const before = new Set(all(document,dialogs));
    click(button(root,check.target));
    let panel;
    if (!await until(()=>{
      const opened = all(document,dialogs).filter(node=>!before.has(node) && clean(node.innerText).includes(check.expect));
      panel = opened.find(node=>!opened.some(other=>other!==node && node.contains(other)));
      return !!panel;
    })) problem('open','点击后没有出现包含「'+check.expect+'」的可见弹窗。');
    const buttons = all(panel,actions);
    const exact = buttons.filter(node=>label(node).includes(check.close));
    const close = exact.length || check.close!=='关闭' ? exact :
      buttons.filter(node=>node.matches('.el-dialog__headerbtn,.el-drawer__close-btn,[aria-label="Close"]'));
    click(only(close,'弹窗内的「'+check.close+'」'));
    if (!await until(()=>!all(document,dialogs).some(node=>!before.has(node)))) problem('close','关闭后弹窗仍然可见。');
  }
  async function input(check,value) {
    const fields = all(document,'input:not([type]),input[type="text"],input[type="search"],input[type="date"],select,textarea,.el-select');
    const matched = fields.filter(node=>label(node).includes(check.target) ||
      clean(node.closest('.el-form-item')?.querySelector('.el-form-item__label')?.innerText)===check.target ||
      // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
      // Element Plus keeps its accessible label on an invisible input even when the wrapper is visible.
      (node.matches('.el-select') && (node.querySelector('input[role="combobox"]')?.getAttribute('aria-label')===check.target ||
        clean(node.querySelector('.el-select__placeholder')?.innerText)===check.target)));
      // end
    const node = only([...new Set(matched.map(n=>n.closest('.el-select') || n))],'条件「'+check.target+'」');
    // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
    if (check.kind==='combined' && node.matches('.el-select,select') && !check.reset)
      problem('unsupported','下拉条件缺少用于撤销的初始选项。',true);
    // end
    reachable(node);
    if (node.matches('.el-select')) {
      if (check.kind === 'filter') problem('unsupported','下拉筛选需人工确认恢复条件。',true);
      // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
      const trigger=node.querySelector('input[role="combobox"]');
      if (trigger?.disabled) problem('unsafe','跳过禁用的下拉框。',true);
      click(node.querySelector('.el-select__wrapper') || node);
      // end
      const options = ()=>all(document,'[role="option"],.el-select-dropdown__item').filter(n=>clean(n.innerText)===value);
      if (!await until(()=>options().length)) problem('option','找不到下拉选项「'+value+'」。');
      click(only(options(),'下拉选项'));
    } else {
      if (node.readOnly) problem('unsupported','只读条件需人工核对。',true);
      if (node.tagName==='SELECT') {
        if (check.kind==='filter') problem('unsupported','下拉筛选需人工确认恢复条件。',true);
        const option = only([...node.options].filter(o=>clean(o.text)===value && !o.disabled),'下拉选项「'+value+'」');
        node.value=option.value;
      } else {
        node.value=value;
        if (node.value!==value) problem('value','当前控件不接受计划中的值。',true);
      }
      for (const type of ['input','change']) node.dispatchEvent(new Event(type,{bubbles:true}));
    }
  }
  async function resultCheck(check) {
    const regions = ()=>all(document,'[aria-label]').filter(node=>node.getAttribute('aria-label')===check.region &&
      !node.matches('button,input,select,textarea,[role="tab"],[role="button"]'));
    const read = ()=>{
      const nodes=regions();
      return nodes.length===1 ? clean(nodes[0].innerText) : '';
    };
    const filter = check.kind==='filter';
    if (!await until(()=>read() && (filter ? read().includes(check.expect) && read().includes(check.exclude) : !read().includes(check.expect)))) {
      only(regions(),'结果区「'+check.region+'」');
      problem('baseline','模拟数据缺少可区分的操作前后样本。',true);
    }
    const initial = read();
    async function change(value) {
      if (value!==undefined) await input(check,value);
      else click(button(document,check.target));
      await pause(40);
      if (check.submit) click(button(document,check.submit));
    }
    await change(check.value);
    if (!await until(()=>{
      const result = read();
      return result!==initial && result.includes(check.expect) && (!filter || !result.includes(check.exclude));
    })) problem('result','操作后「'+check.region+'」应显示「'+check.expect+'」'+(filter?'，并隐藏「'+check.exclude+'」':'')+'，未观察到预期变化。');
    if (filter) {
      await change('');
      if (!await until(()=>read().includes(check.expect) && read().includes(check.exclude)))
        problem('clear','清空筛选条件后记录没有恢复。');
    }
  }
  // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
  // Use only fixed selectors. Plan labels, sample keys and values are always plain data.
  function match(text,value) {
    if (!text) return false;
    const token=clean(value);
    // Do not accept e.g. 10 kW in 110 kW, or A1 in A12.
    for (let start=text.indexOf(token);start>=0;start=text.indexOf(token,start+1)) {
      const end=start+token.length;
      if (/^[a-z0-9]/iu.test(token) && /[a-z0-9]/iu.test(text[start-1] || '')) continue;
      if (/[a-z0-9]$/iu.test(token) && /[a-z0-9]/iu.test(text[end] || '')) continue;
      return true;
    }
    return false;
  }
  function regionText(name,roots=[document]) {
    const nodes=all(document,'[aria-label]').filter(node=>node.getAttribute('aria-label')===name &&
      !node.matches('button,input,select,textarea,[role="tab"],[role="button"]') && roots.some(root=>root.contains(node)));
    if (nodes.length>1) problem('ambiguous','结果区「'+name+'」不唯一。',true);
    return nodes.length ? clean(nodes[0].innerText) : '';
  }
  function shows(text,present,absent) {
    return present.every(value=>match(text,value)) && absent.every(value=>!match(text,value));
  }
  async function action(item,submit) {
    if (item.value===undefined) click(button(document,item.target));
    else await input(item,item.value);
    if (submit) {
      await pause(60);
      click(button(document,submit));
    }
  }
  async function pagination(check) {
    const pager=()=>check.pager ? only(all(document,'[aria-label]').filter(n=>n.getAttribute('aria-label')===check.pager),'分页区') : document;
    const current=()=>{
      const entries=all(pager(),'[aria-current="page"],.el-pager .is-active').filter(n=>/^\d+$/.test(clean(n.innerText)));
      return entries.length===1 ? Number(entries[0].innerText) : undefined;
    };
    const pageShows=(first,second)=>shows(regionText(check.region),[first],[second]);
    if (!await until(()=>pageShows(check.before,check.expect))) {
      problem('baseline','初始页无法区分「'+check.before+'」与「'+check.expect+'」，请核对分页样本。',true);
    }
    const initial=current();
    async function turn(forward) {
      const target=forward ? check.target : check.back;
      const candidates=all(pager(),actions+',.el-pager .number').filter(node=>label(node).includes(target));
      const fallback=forward ? '.el-pagination .btn-next' : '.el-pagination .btn-prev';
      const buttonNode=only(candidates.length || target!==(forward?'下一页':'上一页') ? candidates : all(pager(),fallback),'分页按钮「'+target+'」');
      const reason=forward?'next':'back';
      if (buttonNode.matches(':disabled,[aria-disabled="true"],.is-disabled'))
        problem(reason,'存在对应的分页记录，但「'+target+'」不可用。');
      click(buttonNode);
      const [present,absent]=forward?[check.expect,check.before]:[check.before,check.expect];
      if (!await until(()=>pageShows(present,absent) && (initial===undefined || current()===initial+Number(forward))))
        problem(reason,'点击「'+target+'」后应显示「'+present+'」并隐藏「'+absent+'」'+
          (initial!==undefined?'，当前页应为 '+(initial+Number(forward)):'')+'。请核对页码、取数范围和选中态。');
    }
    await turn(true);
    await turn(false);
  }
  async function combined(check) {
    const {conditions,region,expect}=check;
    const excluded=conditions.map(item=>item.exclude);
    const agrees=count=>shows(regionText(region),[expect,...excluded.slice(count)],excluded.slice(0,count));
    if (!await until(()=>agrees(0))) problem('baseline','缺少可区分每个条件的独立样本，无法验证交集。',true);
    async function apply(index,reset) {
      const item=conditions[index], count=reset?index:index+1;
      await action({...item,kind:'combined',value:reset ? item.reset ?? '' : item.value},check.submit);
      if (!await until(()=>agrees(count))) {
        const visible=[expect,...excluded.slice(count)], hidden=excluded.slice(0,count);
        problem((reset?'remove':'add')+index,(reset?'撤销':'叠加')+'「'+item.target+'='+item.value+'」后，「'+region+
          '」应保留 '+visible.join('、')+(hidden.length?'，应隐藏 '+hidden.join('、'):'')+'。请保留其余条件。');
      }
    }
    for (let i=0;i<conditions.length;i++) await apply(i,false);
    for (let i=conditions.length-1;i>=0;i--) await apply(i,true);
  }
  async function linkage(check) {
    const {regions,states}=check;
    const wrong=(state,index)=>!shows(regionText(regions[index]),[state.expect[index]],
      states.filter(other=>other!==state).map(other=>other.expect[index]));
    const statesToCheck=[...states,states[0]];
    for (const [i,state] of statesToCheck.entries()) {
      const matches=()=>regions.every((_,index)=>!wrong(state,index));
      // The default state may already be selected and its button disabled.
      if (i===0 && matches()) continue;
      await action(state,state.submit);
      if (!await until(matches)) {
        const index=regions.findIndex((_,j)=>wrong(state,j));
        if (index<0) problem('unstable','联动结果未稳定，请核对模拟数据。',true);
        problem('state'+i+'-'+index,'切换「'+(state.value || state.target)+'」后「'+regions[index]+'」应显示「'+
          state.expect[index]+'」并清除其他状态的旧值。请核对该区域是否使用了当前条件。');
      }
    }
  }
  async function drilldown(check) {
    const roots=file=>all(document,'#app [data-kf-studio-file]').filter(n=>n.dataset.kfStudioFile===file);
    const rows=sample=>all(document,'tr,[role="row"],li,article,[role="listitem"],[data-kf-studio-repeat]')
      .filter(n=>roots(check.sourceFile).some(root=>root.contains(n)) && match(clean(n.innerText),sample.row));
    let received;
    function observe(event) {
      const filters=event.detail;
      received=filters && Object.hasOwn(filters,check.key) ? filters[check.key] : undefined;
    }
    document.addEventListener('kf-review-params',observe,true);
    try {
      if (!await until(()=>check.samples.every(sample=>rows(sample).length))) {
        problem('baseline','来源页缺少两条可区分的记录，无法验证跨页传参。',true);
      }
      for (const [index,sample] of check.samples.entries()) {
        const row=only(rows(sample),'记录「'+sample.row+'」');
        received=undefined;
        click(button(row,check.target));
        const targetOpen=()=>roots(check.destinationFile).length && !roots(check.sourceFile).length;
        if (!await until(targetOpen)) problem('route','点击「'+sample.row+'」后未切换到登记的「'+check.destinationTitle+'」页面。');
        const correct=()=>['number','string','boolean'].includes(typeof received) && String(received)===sample.value;
        if (!await until(correct)) problem('parameter','从「'+sample.row+'」跳转到「'+check.destinationTitle+'」时，接收页的 filters.'+
          check.key+' 应为「'+sample.value+'」。请检查该行导航参数及传递过程。');
        if (!await until(()=>targetOpen() && correct() && shows(regionText(check.region,roots(check.destinationFile)),
            [sample.expect],[check.samples[1-index].expect]))) {
          problem('detail','已收到正确的 filters.'+check.key+'，但「'+check.region+'」未单独显示「'+sample.expect+'」。请根据当前参数刷新详情。');
        }
        const back=all(document,actions).filter(n=>label(n).includes(check.back));
        if (!back.length) problem('return','详情页缺少「'+check.back+'」入口。');
        click(only(back,'返回按钮'));
        if (!await until(()=>!roots(check.destinationFile).length && check.samples.every(item=>rows(item).length)))
          problem('return','从「'+sample.row+'」详情返回后，原列表和两条记录没有恢复。');
      }
    } finally {
      document.removeEventListener('kf-review-params',observe,true);
    }
  }
  async function start(event) {
  // end
    if (event.source!==parent || event.data?.channel!=='kf-interaction-review' || !event.ports[0]) return;
    window.removeEventListener('message',start);
    const port=event.ports[0],check=event.data.check;
    try {
      await pause(100);
      if (check.kind==='dialog') await dialogCheck(check);
      // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
      else if (check.kind==='pagination') await pagination(check);
      else if (check.kind==='combined') await combined(check);
      else if (check.kind==='linkage') await linkage(check);
      else if (check.kind==='drilldown') await drilldown(check);
      // end
      else await resultCheck(check);
      port.postMessage({status:'passed'});
    } catch (error) {
      port.postMessage({status:error.manual?'manual':'failed',reason:error.reason || 'execution',
        message:error.reason ? error.message : '交互检查未能完成。'});
    } finally { port.close(); }
  }
  window.addEventListener('message',start);
})();
// end
