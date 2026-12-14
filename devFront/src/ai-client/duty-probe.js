// modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
// This probe belongs only in the isolated SDK simulation, never the user's preview.
async function inspectDuty(ctx) {
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const compact=value=>String(value ?? '').replace(/\s+/gu,'');
  const text=node=>compact(node?.innerText ?? node?.textContent);
  const label=node=>compact(node?.getAttribute('aria-label') || text(node) || node?.title || node?.value);
  const controls='button,input[type="button"],input[type="submit"],[role="button"]';
  const rows='tr,li,article,.el-card,.record,.row,[role="row"],[role="listitem"]';
  const fields='input[type="number"],input[type="range"],input[inputmode="decimal"],input[inputmode="numeric"],input[type="text"],input:not([type])';
  const disabled=node=>!!node.closest(':disabled,.is-disabled,[aria-disabled="true"],[inert]');
  const forbidden='a,[download],[formaction],[target],form[action],nav,[role="navigation"],[contenteditable="true"]';
  const writeLabel=/^(?:确认|立即|执行|提交|保存|应用|修改|更新|设置)?(?:写入|写点|下发|设定值|目标值|设置值|设定参数|新值|调节设定值|修改设定值|写入设定值|下发设定值|更改设定值|setpoint|write)$/iu;
  const alarmLabel=/^(?:(?:立即|提交|执行)?确认(?:此条|该条|当前|本条|这条)?(?:报警|告警)|(?:报警|告警)确认|ack(?:nowledge)?(?:alarm)?)$/iu;
  const setpointName=/设定值|目标值|写入值|写点|下发值|新值|设置值|给定值|setpoint/iu;
  const success=/成功|已提交|提交完成|已写入|下发完成|收到(?:提交|操作|写入|确认)?回执|回执(?:正常|[:：]?\[?0\]?)|已受理|succeeded|success/iu;
  const refusal=/失败|拒绝|不允许|无权|未能|未成功|未提交|错误|异常|未通过|出错|禁止|权限不足|拒收|failed|denied|rejected/iu;
  const acknowledged=/已确认|确认完成|确认成功|acknowledged/iu;
  const mismatch=/不(?:相?同|一致|符|匹配|相等)|偏差|差异|偏离|未达|不等|有误|警告|异常|≠|mismatch/iu;
  const noReadback=/(?:回读|读回|实测|实际值|读取).{0,12}(?:失败|无法|超时|暂?不可|异常|未知|缺失|无效|出错|未取得)|(?:无法|暂不可|未能|不能|没有|未获取|暂未|未收到).{0,8}(?:回读|读回|实际值|读取)/u;

  function visible(node) {
    return !!node?.isConnected && !node.closest('[hidden],[aria-hidden="true"],template,script,style') &&
      (!node.checkVisibility || node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) &&
      node.getClientRects().length>0 && getComputedStyle(node).visibility==='visible';
  }
  const shown=(selector,root=document)=>[...root.querySelectorAll(selector)].filter(visible);
  async function wait(check,timeout=900) {
    const until=performance.now()+timeout;
    do {
      const result=check();
      if (result) return result;
      await pause(35);
    } while (performance.now()<until);
    return false;
  }

  // Read visible text only. A sample in a tooltip, a prefilled input, or an old
  // success message elsewhere on the page cannot stand in for fresh feedback.
  function visibleLines(root=document.body) {
    const lines=[];
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while (walker.nextNode() && lines.length<1800) {
      const node=walker.currentNode.parentElement;
      const value=compact(walker.currentNode.textContent);
      if (!value || node.closest('script,style,textarea,select,option,time,[role="timer"]') || !visible(node)) continue;
      lines.push(value);
    }
    return lines;
  }
  function changes(before,after) {
    const counts=new Map();
    for (const line of before) counts.set(line,(counts.get(line) || 0)+1);
    return after.filter(line=>{
      if (!counts.get(line)) return true;
      counts.set(line,counts.get(line)-1);
      return false;
    }).join(' ');
  }
  function readbackValues(lines) {
    // A successful receipt may itself be [0]. It does not prove a zero readback.
    const words=lines.join('').replace(/(\d),(?=\d{3}\b)/gu,'$1');
    const pattern=/(?:回读|读回|实测|实际|当前值|设备值|现场值|readback)(?:结果|数值|成功|值|为|点值|[:：=是])*([-+]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)/giu;
    return [...words.matchAll(pattern)].map(match=>Number(match[1]));
  }

  function fieldName(field) {
    return [field.getAttribute('aria-label'),field.placeholder,field.name,
      ...[...field.labels || []].map(text),text(field.closest('.el-form-item')?.querySelector('.el-form-item__label'))].map(compact).join('');
  }
  function associates(field) {
    const name=fieldName(field);
    return setpointName.test(name) || (!!alias && name.includes(compact(alias)));
  }
  function setpointControls() {
    const actions=[];
    for (const node of shown(controls)) {
      const name=label(node);
      const specific=writeLabel.test(name) || (alias && name.includes(compact(alias)) && writeLabel.test(name.replace(compact(alias),'')));
      if (!specific && !/^(?:提交|确认提交|确认|保存|应用|设置|确定|submit|apply)$/iu.test(name)) continue;
      if (node.closest(forbidden)) continue;
      let field;
      for (let area=node.parentElement;area;area=area.parentElement) {
        const inputs=shown(fields,area).filter(input=>!input.closest(forbidden));
        const named=inputs.filter(associates);
        if (named.length===1) field=named[0];
        else if (inputs.length===1 && (specific || setpointName.test(text(area))) &&
          inputs[0].matches('input[type="number"],input[type="range"],input[inputmode="decimal"],input[inputmode="numeric"]')) field=inputs[0];
        if (field || area.matches('form,[role="form"],article,tr,li,.el-card,section,main,body')) break;
      }
      if (specific || field) actions.push({node,field});
    }
    return actions;
  }
  function eventRow(point) {
    const name=compact(point);
    if (!name) return;
    const identify=area=>text(area).includes(name) && !otherEvent(area,point);
    const candidates=shown(rows).filter(identify);
    const row=candidates.find(area=>!candidates.some(child=>child!==area && area.contains(child)));
    if (row) return row;
    // A re-rendered div row can lose its button once the source confirms the event.
    const boxes=shown('div,p,section').filter(identify);
    return boxes.find(area=>shown(controls,area).some(button=>alarmLabel.test(label(button)))) ||
      boxes.find(area=>/已确认|待确认|未确认|等待回读/u.test(text(area)));
  }
  function otherEvent(area,point) {
    return events.some(event=>event.point!==point && text(area).includes(compact(event.point)));
  }
  function alarmControls() {
    const row=eventRow(point);
    return shown(controls).filter(node=>!node.closest(forbidden) && (alarmLabel.test(label(node)) ||
      (row?.contains(node) && /^(?:确认|确定|确认此条|确认本条|ack)$/iu.test(label(node))))).map(node=>({node,row}));
  }

  async function enter(field) {
    const min=field.min===''?-Infinity:Number(field.min);
    const max=field.max===''?Infinity:Number(field.max);
    const step=Number(field.step)>0?Number(field.step):1;
    const base=Number.isFinite(min)?min:0;
    const initial=field.value;
    const choices=[37,53,base+step,base,base-step,max,min];
    const value=choices.map(choice=>base+Math.round((choice-base)/step)*step)
      .find(choice=>Number.isFinite(choice) && choice>=min && choice<=max && (initial==='' || choice!==Number(initial)));
    if (value===undefined) return;
    field.focus();
    field.value=String(Number(value.toPrecision(12)));
    field.dispatchEvent(new Event('input',{bubbles:true}));
    field.dispatchEvent(new Event('change',{bubbles:true}));
    field.blur();
    await pause(70);
    if (field.value!=='' && Number.isFinite(Number(field.value)) && field.validity.valid) return Number(field.value);
  }

  const {kind,scenario,source,alias,events=[],point,calls}=ctx;
  const alarm=kind==='alarm';
  const rightMethod=alarm?'getAlarmPermission':'getSetpointPermission';
  const rightAction=alarm?'ackAlarmCondition':'writePoint';
  const permissionCalls=()=>calls.filter(call=>call.method===rightMethod);
  const mutations=()=>calls.filter(call=>!['getSetpointPermission','getAlarmPermission'].includes(call.method));
  const discover=()=>alarm?alarmControls():setpointControls();
  const forbiddenRole=scenario==='viewer' || scenario==='other';
  const target=alarm?'指定来源的报警':'指定点位的设定值';
  const role=ctx.permission.role;
  let button,origin,caption;
  function result(status,key,message) {
    return {status,key,message,file:origin,label:caption};
  }
  const fail=(key,message)=>result('fail',key,message);
  const manual=message=>result('manual','target',message);
  const pass=(key,message)=>result('pass',key,message);
  if (window===parent || window.origin!=='null' || window.__KF_STUDIO_PREVIEW__?.snapshot?.mode!=='fixture')
    return manual('缺少隔离模拟环境，未触发操作。');
  if (alarm && (!events[1]?.id || events[1].point!==point)) return manual('缺少可区分的目标报警事件。');
  await pause(125);
  if (mutations().length) return fail('submit','页面未经用户操作便自动提交，必须先核对权限并等待用户点击。');
  let actions=discover();
  let selected=actions.find(action=>alarm ? action.row?.contains(action.node) : !!action.field) || actions[0];
  function remember(action) {
    button=action?.node;
    caption=button && label(button);
    origin=button?.closest('[data-kf-studio-file]')?.dataset.kfStudioFile;
  }
  remember(selected);
  const authorized=permissionCalls().some(call=>call.source===source && (alarm || call.alias===alias));
  if (!authorized) {
    if (permissionCalls().length) return fail('target','权限查询的'+(alarm?'报警来源':'点位别名或来源')+'与指定目标不一致。');
    return fail('permission','未调用 '+rightMethod+' 查询'+target+'的权限，需按 allowed 控制操作入口。');
  }
  if (ctx.permission.allowed===forbiddenRole) return manual('模拟授权结果与岗位场景不符。');
  if (forbiddenRole) {
    const active=actions.find(action=>!disabled(action.node));
    if (active) remember(active);
    if (active || mutations().length) return fail('permission',role+'无此目标权限时仍能操作'+target+'，需依据 allowed 禁用或隐藏按钮。');
    if (!alarm && actions.some(({field})=>field && !disabled(field) && !field.readOnly && field.getAttribute('aria-readonly')!=='true'))
      return fail('permission',role+'无此点位权限时，配套的设定值输入框也应只读或隐藏。');
    return pass('permission',role+'无此目标权限，未开放'+target+'的提交。');
  }

  if (!selected) return fail('submit','已授权但未找到'+target+'的明确操作入口。');
  if (!alarm && actions.length>1) return manual('存在多个设定值操作，无法唯一定位本次提交。');
  if (alarm && !selected.row?.contains(button)) {
    if (actions.length>1) return manual('未能将确认按钮和目标报警事件对应。');
    return fail('target','无法找到指定来源的目标报警事件及对应确认按钮。');
  }
  let input;
  if (!alarm) {
    if (!selected.field) return manual('未能唯一定位设定值输入框，未提交写点。');
    if (selected.field.readOnly || disabled(selected.field)) return fail('submit','已获权限但设定值仍不可输入。');
    input=await enter(selected.field);
    if (mutations().length) return fail('submit','未点击提交就触发了写点，需先等待用户明确操作。');
    if (input===undefined) return manual('未能在输入框允许的范围内填入新设定值。');
    const current=discover();
    if (current.length!==1) return manual('填写设定值后提交入口发生变化。');
    remember(current[0]);
  }
  if (disabled(button)) return fail('submit','已获权限但'+target+'的提交按钮仍被禁用。');
  if (!visible(button) || getComputedStyle(button).pointerEvents==='none')
    return fail('submit',target+'的提交按钮不可点击。');
  const before=visibleLines();
  const dialogSelector='dialog,[role="dialog"],[role="alertdialog"],.el-popconfirm';
  const existing=shown(dialogSelector);
  button.click();
  await wait(()=>mutations().length || shown(dialogSelector).some(node=>!existing.includes(node)));
  if (!mutations().length) {
    const dialog=shown(dialogSelector).find(node=>!existing.includes(node));
    if (dialog) {
      const prompt=text(dialog);
      const scoped=alarm ? /报警|告警/u.test(prompt) || prompt.includes(compact(point)) : /写入|写点|下发|设定值/u.test(prompt);
      const candidates=shown(controls,dialog).filter(node=>!disabled(node) && !node.closest(forbidden) &&
        (/^(?:确定|确认|是|继续|确认提交|提交|ok|confirm)$/iu.test(label(node)) || (alarm?alarmLabel:writeLabel).test(label(node))));
      if (!scoped || /删除|清除|撤销|重启|启停|发布|批量|全部/u.test(prompt) || candidates.length!==1)
        return manual('二次确认内容与本次操作无法唯一对应，未继续点击。');
      candidates[0].click();
      await wait(()=>mutations().length);
    }
  }
  await pause(120);
  if (!mutations().length) return fail('submit','点击提交后未调用 '+rightAction+'，请接通当前按钮与 KF 操作。');
  if (mutations().length!==1) return fail('submit','一次点击触发多次提交，只应操作选中的目标一次。');
  const [call]=mutations();
  const byPoint=alarm && call.method==='acknowledgePointAlarm' && ctx.permission.scope==='point' && alias && call.alias===alias;
  if (!byPoint && call.method!==rightAction) return fail('target','提交接口错误，'+target+'应使用 '+rightAction+'。');
  if (call.source!==source) return fail('target','提交的'+(alarm?'报警':'点位')+'来源与权限查询不一致。');
  if (alarm && !byPoint && call.eventId!==events[1].id) return fail('target','确认了错误的报警事件，须提交所点击行的当前事件 id。');
  if (!alarm && call.alias!==alias) return fail('target','写入的点位别名与授权点位不一致。');
  if (call.apply!==true) return fail('submit','提交缺少 {apply:true}，仅执行了演练。');
  if (!alarm && call.value!==input) return fail('submit','实际提交值未使用输入框中的数值。');
  const output=()=>changes(before,visibleLines());
  const successText=answer=>success.test(answer.replace(/不成功|未成功|未提交成功|提交失败/gu,''));
  const failedSubmission=/(?:提交|写入|下发|确认|操作|回执)(?:未成功|失败|被拒绝|错误|异常)|未提交|未能写入|拒绝提交|提交被拒/u;
  const rowState=()=> {
    const row=eventRow(point);
    return row?visibleLines(row).join(''):'';
  };
  const rowConfirmed=()=>acknowledged.test(rowState());
  if (scenario==='reject') {
    await wait(()=>refusal.test(output()) || successText(output()));
    const answer=output();
    if (successText(answer) || (alarm && rowConfirmed())) return fail('receipt','KF 拒绝提交后页面仍提示成功，请按失败回执显示结果。');
    if (!refusal.test(answer)) return fail('receipt','KF 拒绝提交后页面未明确显示失败结果。');
    return pass('receipt','KF 拒绝提交时已显示失败结果。');
  }
  await wait(()=>successText(output()) || failedSubmission.test(output()));
  const feedback=output();
  if (alarm && (rowConfirmed() || acknowledged.test(feedback)))
    return fail('readback','报警提交回执到达但事件尚未回读，页面提前显示已确认。');
  if (!successText(feedback) || failedSubmission.test(feedback)) return fail('receipt','KF 已返回成功回执，页面未正确显示提交结果。');
  if (!alarm) {
    const actual=call.readback;
    if (!actual) return manual('未取得模拟写点回读。');
    if (actual.error || actual.value==null) {
      if (!noReadback.test(feedback) || readbackValues(feedback.split(' ')).length)
        return fail('readback','收到写点回执但实际回读失败，需单独提示回读失败，不能用提交值代替。');
      return pass('readback','写点提交成功且独立提示了回读失败。');
    }
    if (actual.quality===0) {
      if (!/(?:坏质量|质量(?:码)?(?:坏|不良|差|异常|无效|不佳|不合格|不可用|不可信)|无效值|不可信|bad)/iu.test(feedback) && !noReadback.test(feedback))
        return fail('readback','实际回读为坏质量，需明确提示质量异常，不能将此值当成已生效的设定值。');
      return pass('readback','已区分提交成功与实际回读坏质量。');
    }
    const count=lines=>readbackValues(lines).filter(value=>value===actual.value).length;
    if (count(visibleLines())<=count(before)) return fail('readback','页面未显示实际回读值，请使用返回的 readback.value，不能回显输入值冒充回读。');
    if (actual.value!==input && !mismatch.test(feedback)) return fail('readback','实际回读与提交值不同，页面未提示不一致。');
    if (actual.value===input && (mismatch.test(feedback) || noReadback.test(feedback))) return fail('readback','实际回读正常却提示不一致或回读失败。');
    return pass('readback',actual.value===input?'已核对写点提交值、成功回执和实际回读。':'已显示实际回读值并提示与提交不一致。');
  }

  await ctx.release();
  await pause(135);
  if (mutations().length!==1) return fail('submit','收到报警回读时重复提交了操作。');
  if (scenario==='ok') {
    if (!await wait(rowConfirmed)) return fail('readback','报警提交成功后，回读事件已确认但对应行未显示已确认。');
    return pass('readback','已按来源和事件核对报警提交回执与实际确认状态。');
  }
  if (rowConfirmed()) return fail('readback',scenario==='mismatch'?'仅其他报警事件已确认，目标事件却被误标为已确认。':'报警回读失败时错误显示了已确认。');
  if (scenario==='unavailable') {
    if (!/(?:不可读|读取失败|不可用|连接失败|断开|异常|出错|暂时无法|无法读取|中断|错误|超时)/u.test(output()) && !noReadback.test(output()))
      return fail('readback','报警提交成功但源回读失败，页面未单独显示来源错误。');
    return pass('readback','报警提交成功且独立提示了来源回读失败。');
  }
  if (!eventRow(point)) return fail('readback','其他事件确认后，未确认的目标报警从页面消失。');
  if (!/(?:待确认|未确认|等待回读|等待确认|确认中|待回读|尚未确认|待处理)/u.test(rowState()))
    return fail('readback','其他事件确认后，目标行未保留未确认或等待回读状态。');
  return pass('readback','其他报警事件确认后，目标事件仍未被误标。');
}
// end
