// modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
// Runs in a disposable mock preview. Never use page text as a selector or execute a supplied script.
async function inspectJourney(ctx) {
  const {goal,pages,page,required,pass,fail,manual,click,visible,text,wait,pause}=ctx;
  const controls='button,a,[role="button"],[role="link"],[role="tab"],[role="menuitem"],.el-menu-item,[data-page-id],.el-page-header__back';
  const lists='tr,[role="row"],li,article,[role="listitem"],.el-card,.record,.row,[data-kf-studio-repeat]';
  const nav='nav,[role="navigation"],[role="menu"],.el-menu,.bottom-nav,.app-nav,.tabbar';
  const dialogs='dialog[open],[role="dialog"],.el-dialog,.el-drawer,[aria-modal="true"]';
  const pagers='.el-pagination,.pagination,.pager,[aria-label*="分页"]';
  const disabled=':disabled,.is-disabled,[aria-disabled="true"],[inert],[data-kf-write]';
  const unsafe=/写入|写点|下发|提交|新增|移除|修改|删除|批量|启停|启动|停止|确认|保存|登录|下载|导出|上传|支付|控制|编辑|注册|设定|发送|充值|启用|停用|开关|发布|submit|delete|save|apply|confirm|start|stop|upload|download|logout|publish/iu;
  const detail=/(?:详情|明细|详情页|详细信息|details?)$/iu;
  const back=/^(?:[←‹〈<]\s*)?(?:返回.{0,14}|回到.{1,12}|上一级|上一步|back(?: to .{1,18})?)$/iu;
  const all=(selector,scope=document)=>[...scope.querySelectorAll(selector)].filter(visible);
  const label=node=>(node.getAttribute('aria-label') || node.getAttribute('title') || text(node)).trim();
  const file=node=>node?.closest('[data-kf-studio-file]')?.dataset.kfStudioFile;
  function roots() {
    const nodes=all('[data-kf-studio-root][data-kf-studio-file]');
    return nodes.length ? nodes : all('[data-kf-studio-file]');
  }
  const rootOf=target=>roots().find(node=>node.dataset.kfStudioFile===target.file);
  const single=items=>items.length===1 ? items[0] : undefined;
  const allowed=node=>node && !node.closest(disabled) && !unsafe.test(label(node));
  const inside=node=>!node.closest(dialogs+','+nav+','+pagers+',thead,footer [role="menuitem"],[role="option"]');
  const trim=value=>String(value || '').replace(/\s+/gu,' ').trim();
  const main=()=>document.getElementById('app') || document.body;
  const isDetail=target=>detail.test(target.title) || /detail/iu.test(target.id);
  const destinations=pages.filter(target=>target.id!==page.id && isDetail(target));
  const entries=target=>all(controls).filter(node=>node.dataset.pageId===target.id || label(node)===target.title);
  function navigation(target) {
    const links=entries(target);
    const semantic=links.filter(node=>node.closest(nav) || node.dataset.pageId===target.id);
    return single(semantic.length ? semantic : links);
  }
  function selection(target) {
    const current=navigation(target);
    if (!current) return;
    const container=current.closest(nav) || current.parentElement;
    const peers=pages.map(navigation).filter(node=>node && container.contains(node));
    if (peers.length<2) return;
    const marker='[aria-current]:not([aria-current="false"]),[aria-selected="true"],[aria-pressed="true"],.is-active,.active,.selected,.current,.router-link-exact-active,[data-state="active"]';
    const marked=peers.filter(node=>node.matches(marker) || node.closest('li')?.matches(marker));
    if (marked.length || peers.some(node=>node.matches('[aria-current],[aria-selected],[aria-pressed]')))
      return single(marked)===current;
    const primary=peers.filter(node=>node.classList.contains('el-button--primary'));
    if (primary.length && primary.length<peers.length) return single(primary)===current;
  }

  // Use visible identity fields, never the row index, a count, or a value borrowed from another record.
  function fields(row) {
    const tokens=[],names=[],ids=[];
    const walker=document.createTreeWalker(row,NodeFilter.SHOW_TEXT);
    for (let node=walker.nextNode();node && tokens.length<10;node=walker.nextNode()) {
      const parent=node.parentElement;
      if (!visible(parent) || (parent!==row && parent.closest('button,a,[role="button"],select,style,script,svg,.unit'))) continue;
      const value=trim(node.nodeValue).replace(/^(?:名称|编号|编号名称|设备名|设备名称|ID|Name)\s*[：:]\s*/iu,'');
      if (!value || value.length>70 || /^(?:正常|异常|在线|离线|运行中|停机|已完成|未完成|查看|详情|明细)$/u.test(value)) continue;
      const cell=parent.closest('td');
      const table=cell?.closest('.el-table') || cell?.closest('table');
      const heading=table?.querySelector('thead tr')?.cells[cell?.cellIndex];
      const hint=[parent.className,parent.getAttribute('aria-label'),heading?.innerText].join(' ');
      if (/名称|姓名|名字|(?:^|[-_\s])(?:name|title)\b/iu.test(hint)) names.push(value);
      if (/编号|编码|单号|(?:^|[-_\s])(?:id|code)\b/iu.test(hint)) ids.push(value);
      if (/\p{L}/u.test(value) && !/^[-+\d.,]+\s*[a-z%°℃]+$/iu.test(value) || /^\d{3,}$/u.test(value)) tokens.push(value);
    }
    return {names,ids,values:names.length || ids.length ? [...names,...ids] : tokens};
  }
  function records() {
    const buttons=all(controls).filter(node=>inside(node) && allowed(node) &&
      /^(?:(?:进入|查看|打开|显示)?[\p{L}\d]{0,10}(?:详情|明细|详细信息|详情页)|查看|(?:view )?details?)$/iu.test(label(node)));
    if (buttons.length>100) return [];
    const current=navigation(page), links=destinations.map(navigation);
    let rows=buttons.map(button=>{
      const row=button.closest(lists) || button.parentElement;
      return {button,row};
    }).filter(({row,button})=>!row.contains(current || null) &&
      (button.closest(lists) || !links.includes(button) && label(button)!=='查看'));
    if (!rows.length) {
      rows=all(lists).filter(node=>inside(node) && !node.querySelector('th') && !node.closest('ul.el-pager'))
        .filter(node=>!node.parentElement?.closest(lists) || node.matches('tr,[role="row"]'))
        .map(row=>({row,button:getComputedStyle(row).cursor==='pointer' && allowed(row) &&
          !row.querySelector('input,select,textarea,button,a') && (required.includes('detail') || /详情|明细/u.test(goal)) ? row : undefined}));
    }
    if (rows.length>100) return [];
    const fieldsByRow=rows.map(item=>fields(item.row));
    return rows.map((item,index)=>({...item,...fieldsByRow[index],
      keys:fieldsByRow[index].values.filter(value=>!fieldsByRow.some((other,i)=>index!==i && other.values.includes(value)))}));
  }
  function signature(rows) {
    return JSON.stringify(rows.map(row=>row.values.slice(0,2)));
  }
  function contains(content,value) {
    for (let at=content.indexOf(value);at!==-1;at=content.indexOf(value,at+1)) {
      if (/^[a-z0-9]/iu.test(value) && /[a-z0-9]/iu.test(content[at-1] || '')) continue;
      if (/[a-z0-9]$/iu.test(value) && /[a-z0-9]/iu.test(content[at+value.length] || '')) continue;
      return true;
    }
    return false;
  }

  // Both Element Plus and native pagers may omit numbered buttons.
  function pager() {
    const buttons=all(controls).filter(node=>!node.closest(dialogs));
    const next=single(buttons.filter(node=>node.matches('.el-pagination .btn-next') || /^(?:下一页|下页|next(?: page)?|go to next page)[›»→>]?$/iu.test(label(node))));
    const current=single(all('[aria-current="page"],.el-pager .is-active,.pagination .active,.pager .active')
      .filter(node=>/^\d+$/u.test(text(node))));
    const scope=next?.closest(pagers) || next?.parentElement || current?.parentElement;
    const info=scope && text(scope).match(/(?:第\s*)?(\d+)\s*(?:页?\s*[/／]\s*|页\s*[，,]?\s*共\s*)(\d+)\s*页?|第\s*(\d+)\s*页/u);
    const number=Number(current && text(current) || info?.[1] || info?.[3]) || undefined;
    const target=next || (number && scope && single(all(controls+',.el-pager .number',scope).filter(node=>text(node)===String(number+1))));
    return {number,total:Number(info?.[2]) || undefined,next:target};
  }
  let paged=false;
  async function turn() {
    const before=pager(), rows=records();
    if (!before.next || !rows.some(row=>row.keys.length)) return;
    if (!allowed(before.next)) {
      if (before.total>before.number) {
        fail('page','分页显示还有下一页，但「下一页」不可用。',before.next);
        return false;
      }
      return;
    }
    const previous=criteria().values;
    if (!await click(before.next)) return manual('page','分页按钮未能安全点击。');
    if (!await wait(()=>{
      const after=records(), current=pager().number;
      return after.length && signature(rows)!==signature(after) &&
        (!before.number || current===before.number+1);
    })) {
      fail('page','点击下一页后分页记录没有更新或当前页码不正确，请核对页码与列表取数范围。',before.next);
      return false;
    }
    if (JSON.stringify(criteria().values)!==JSON.stringify(previous)) {
      fail('filter','点击下一页后筛选条件发生变化，请保留当前条件后分页。',before.next);
      return false;
    }
    paged=true;
    pass('page','下一页记录已改变'+(before.number?'，页码 '+before.number+' → '+(before.number+1):'')+'。',before.next);
    return true;
  }

  const search='input:not([type]),input[type="search"],input[type="text"]';
  const submitButton=()=>single(all(controls).filter(node=>inside(node) && /^(?:查询|搜索|筛选|查找|search|filter)$/iu.test(label(node))));
  function searchToken(row,keyword) {
    const hint=[keyword.placeholder,keyword.getAttribute('aria-label'),keyword.name].join(' ');
    if (/名称|姓名|名字|name/iu.test(hint)) {
      if (row.names.length) return row.keys.find(key=>row.names.includes(key));
      return single(row.keys.filter(key=>!row.ids.includes(key))) || single(row.keys.filter(key=>/\p{Script=Han}/u.test(key)));
    }
    if (/编号|编码|单号|\bid\b|code/iu.test(hint)) {
      if (row.ids.length) return row.keys.find(key=>row.ids.includes(key));
      return single(row.keys.filter(key=>/\d/u.test(key)));
    }
    return row.keys[0];
  }
  function criteria() {
    const fields=all(search+',select,.el-select').filter(node=>inside(node) && !node.closest(disabled) &&
      !node.parentElement?.closest('.el-select') && !node.readOnly && !node.multiple && !node.matches('.is-multiple'))
      .filter(node=>{
        const hint=[node.placeholder,node.getAttribute('aria-label'),node.name,node.querySelector('input')?.getAttribute('aria-label'),
          text(node.closest('.el-form-item')?.querySelector('.el-form-item__label') || node),
          ...[...node.labels || []].map(label=>text(label))].join(' ');
        return !unsafe.test(hint) && (node.type==='search' || /搜索|搜寻|查找|关键[词字]|筛选|过滤|查询|search|keyword|filter/iu.test(hint) ||
          /名称/u.test(hint) && submitButton() ||
          (node.matches('select,.el-select') && /全部|不限|状态|分类|类别|类型|区域|all|status|category/iu.test(hint)));
      });
    const read=node=>node.matches('.el-select') ? text(node) : node.value;
    const keyword=single(fields.filter(node=>node.matches(search)));
    const choice=single(fields.filter(node=>node.matches('select,.el-select')));
    return {keyword,choice,values:[keyword && read(keyword),choice && read(choice)]};
  }
  async function apply(node,value) {
    if (!node || !visible(node) || node.closest(disabled)) return false;
    if (node.matches('.el-select')) {
      if (!await click(node.querySelector('.el-select__wrapper') || node)) return false;
      const option=await wait(()=>single(all('[role="option"],.el-select-dropdown__item')
        .filter(item=>allowed(item) && text(item)===value)));
      if (!option || !await click(option)) return false;
    } else {
      node.value=value;
      if (node.value!==value) return false;
      for (const type of ['input','change']) node.dispatchEvent(new Event(type,{bubbles:true}));
    }
    await pause(55);
    const submit=submitButton();
    if (submit && !await click(submit)) return false;
    await pause(100);
    return true;
  }
  let filtered=false;
  let selectedCategory='';
  async function filter() {
    const initial=records(), {keyword,choice,values}=criteria();
    if (initial.length<2 || !initial.some(row=>row.keys.length) || (!keyword && !choice)) return;
    if (choice) {
      // Choose a displayed category only when the list proves both a match and an exclusion.
      const menu=document.getElementById(choice.querySelector('[aria-controls]')?.getAttribute('aria-controls'));
      const options=choice.matches('select') ? [...choice.options].filter(o=>!o.disabled && !o.hidden).map(o=>({name:trim(o.text),value:o.value})) :
        [...(menu?.querySelectorAll('.el-select-dropdown__item:not(.is-disabled)') || [])].map(o=>({name:trim(o.textContent),value:trim(o.textContent)}));
      const option=options.find(({name,value})=>name && value!==values[1] && !unsafe.test(name) &&
        initial.some(row=>text(row.row).includes(name)) && initial.some(row=>!text(row.row).includes(name)));
      if (option) {
        if (!await apply(choice,option.value)) return manual('filter','无法安全选择唯一的筛选项。');
        if (!await wait(()=>records().length && records().every(row=>text(row.row).includes(option.name)))) {
          fail('filter','选择「'+option.name+'」后筛选结果不符，请检查分类条件是否应用到列表。',choice);
          return false;
        }
        filtered=true;
        selectedCategory=option.name;
        pass('filter','选择「'+option.name+'」，列表只保留对应记录。',choice);
      }
    }
    const rows=records();
    if (!keyword || values[0] || !rows.length) return;
    const sample=rows.find(row=>searchToken(row,keyword));
    if (!sample) return manual('filter','筛选条件与行内字段无法唯一对应。');
    const value=searchToken(sample,keyword);
    if (!await apply(criteria().keyword,value)) return manual('filter','无法安全设置可识别的查询条件。');
    const rejected=rows.filter(row=>row!==sample && !text(row.row).includes(value)).flatMap(row=>row.keys.slice(0,1));
    if (!await wait(()=>{
      const after=records();
      return after.some(row=>text(row.row).includes(value)) && after.every(row=>text(row.row).includes(selectedCategory)) &&
        !after.some(row=>rejected.some(key=>contains(text(row.row),key)));
    })) {
      fail('filter','输入「'+value+'」后筛选未保留命中项或仍显示不匹配的记录。',keyword);
      return false;
    }
    if (rejected.length) pass('filter','输入「'+value+'」后保留命中记录并排除其他记录。',keyword);
    filtered=true;
    if (!allowed(pager().next)) {
      // Keep a real, nonempty query while trying a second page when names share a prefix.
      const peer=rows.find(row=>row!==sample && searchToken(row,keyword));
      const other=peer && searchToken(peer,keyword);
      let prefix='';
      while (other && prefix.length<value.length && value[prefix.length]===other[prefix.length]) prefix+=value[prefix.length];
      for (const query of new Set([prefix,prefix.slice(0,2)])) {
        if (!query.trim() || query===value || !await apply(criteria().keyword,query)) continue;
        if (await wait(()=>records().length>1,550) && allowed(pager().next)) break;
        if (!records().length) await apply(criteria().keyword,value);
      }
    }
  }

  function backButton(scope,modal) {
    const choices=all(controls,scope).filter(node=>back.test(label(node)) || node.matches('.el-page-header__back') ||
      modal && (/^(?:关闭|关闭详情|close|×|✕|x)$/iu.test(label(node)) || node.matches('.el-dialog__headerbtn,.el-drawer__close-btn')));
    return choices.find(node=>!node.closest(nav)) || choices[0];
  }
  const panels=()=>all(dialogs).filter(node=>!node.querySelector(dialogs));
  function visibleContent(scope) {
    const values=[];
    const walker=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);
    let count=0;
    for (let node=walker.nextNode();node && ++count<1800;node=walker.nextNode()) {
      if (!node.parentElement.closest(nav+',button,style,script') && visible(node.parentElement)) values.push(node.nodeValue);
    }
    return trim(values.join(' '));
  }
  let last=[];
  async function roundTrip(repeat) {
    const rows=records(), before=pager(), {values}=criteria();
    const candidates=rows.filter(row=>row.button);
    const record=candidates.find(row=>row.keys.length && !last.some(key=>row.values.includes(key))) || candidates[0];
    const target=single(destinations);
    const entry=record?.button || (target && navigation(target));
    if (!entry || isDetail(page) && !record) return;
    const key=repeat?'reenter':'detail';
    const name=record?.keys[0] || label(entry);
    const previous=panels(), tracked=rootOf(page);
    if (!allowed(entry) || !await click(entry)) return manual(key,'未能安全点击「'+name+'」详情入口。');
    const opened=await wait(()=>{
      const modal=panels().find(node=>!previous.includes(node));
      if (modal) return {scope:modal,modal:true};
      const mounted=roots();
      const route=single(pages.filter(target=>mounted.some(node=>node.dataset.kfStudioFile===target.file)));
      if (route && route.id!==page.id) return {scope:rootOf(route),route};
      if (!visible(entry) && backButton(main(),false)) return {scope:rootOf(page) || main()};
    });
    const prefix=repeat?'再次进入':'进入';
    if (!opened || opened.route && target && target.id!==opened.route.id) {
      fail(key,prefix+'「'+name+'」后未显示对应详情'+(opened?.route?'，实际显示「'+opened.route.title+'」':'')+'。',entry);
      return false;
    }
    const {scope,modal,route}=opened;
    if (route && selection(route)===false) {
      fail(key,prefix+'详情后导航未正确选中「'+route.title+'」。',navigation(route));
      return false;
    }
    if (record?.keys.length) {
      const match=()=>{
        const content=visibleContent(scope);
        return record.keys.some(value=>contains(content,value));
      };
      if (!await wait(match)) {
        const content=visibleContent(scope);
        const wrong=rows.find(row=>row!==record && row.keys.some(value=>contains(content,value)));
        fail(key,prefix+'「'+name+'」详情后未显示该记录'+(wrong?'，却显示了「'+wrong.keys[0]+'」':'')+'。请核对当前行传参与详情展示。',scope,file(entry) || page.file);
        return false;
      }
    }
    if (record && !record.keys.length) manual(key,'已进入详情，但列表没有可区分对象的标识。');
    else pass(key,prefix+'「'+name+'」'+(record?'对应的详情':'页面')+'。',entry);
    last=record?.keys || [];
    const requestedBack=/返回按钮|[点按].{0,5}返回(?:列表|首页|原页)|[「“]返回/u.test(goal);
    const close=backButton(scope,modal) || (!modal && (backButton(main(),false) || !requestedBack && navigation(page)));
    if (!close) {
      fail('return',modal?'详情弹窗缺少关闭入口。':'详情页没有返回原页面的入口。',scope);
      return false;
    }
    if (!allowed(close) || !await click(close)) return manual('return','返回控件未能安全点击。');
    if (!await wait(()=>{
      if (modal && panels().some(node=>!previous.includes(node))) return false;
      if (tracked && !rootOf(page) || route && rootOf(route)) return false;
      return record ? records().some(row=>row.button) : navigation(target) && (!visible(close) || close===navigation(page));
    })) {
      fail('return','从「'+name+'」详情'+(modal?'关闭弹窗':'点击返回')+'后未回到原页面「'+page.title+'」，请核对返回目标。',close);
      return false;
    }
    if (selection(page)===false) {
      fail('return','从详情返回后导航未选中「'+page.title+'」。',navigation(page));
      return false;
    }
    pass('return','从详情'+(modal?'关闭弹窗':'返回')+'，原页面已恢复。',close);
    const source=rows[0]?.row || entry;
    const sameValues=JSON.stringify(values)===JSON.stringify(criteria().values);
    const sameRows=signature(records())===signature(rows);
    const samePage=before.number===pager().number;
    if (!sameValues) fail('keepFilter','从详情返回后筛选关键词或选项丢失，请恢复进入详情前的筛选条件。',source,file(close));
    if (!samePage) fail('keepPage','从详情返回后分页位置丢失，应保留第 '+before.number+' 页。',source,file(close));
    if (!sameRows && sameValues && samePage) fail(paged?'keepPage':filtered?'keepFilter':'return','从详情返回后列表记录与进入前不一致。',source,file(close));
    if (!sameValues || !samePage || !sameRows) return false;
    if (filtered && values.some(Boolean)) pass('keepFilter','返回后筛选条件及列表记录保持一致。',source);
    if (paged) pass('keepPage','返回后分页位置及当页记录保持一致。',source);
    return true;
  }
  if (panels().length) return;
  const rows=records();
  const available=rows.some(row=>row.button) || !isDetail(page) &&
    (pages.length===2 || page.id===pages[0].id || /列表|首页/u.test(page.title)) && destinations.some(target=>navigation(target));
  if (!available && !rows.length) return;
  const original=criteria().values;
  const hadNext=allowed(pager().next);
  if (await filter()===false) return;
  if (await turn()===false || !available) return;
  if (!await roundTrip(false)) return;
  if (filtered && !paged && (hadNext || records().length===1 && rows.length>1)) {
    // A selective query may leave a single page. Verify that query, then separately exercise paging.
    if (criteria().values[0]!==original[0]) await apply(criteria().keyword,original[0]);
    if (!allowed(pager().next) && selectedCategory && original[1]!==undefined && !unsafe.test(original[1]))
      await apply(criteria().choice,original[1]);
    filtered=JSON.stringify(criteria().values)!==JSON.stringify(original);
    if (await turn()===false) return;
  }
  await roundTrip(true);
}
// end
