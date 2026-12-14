// modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
// Runs only in a disposable fixture. This module has no network, token or KF bridge.
function createDutyScenario(snapshot,spec) {
  if (window.origin!=='null' || window.parent===window || snapshot.mode!=='fixture')
    throw Error('岗位核对只能在隔离模拟页内执行。');
  const {kind,scenario,source,alias,scope,unit}=spec;
  const meta={sourceId:source,source:spec.name || source};
  const permission={
    allowed:!['viewer','other'].includes(scenario),
    role:scenario==='viewer'?'巡检员':'值班员',
    ...(kind==='alarm' && {scope}),
  };
  const calls=[];
  const initial=42;
  const point=spec.tag || 'LT_302';
  const events=kind==='alarm'?[point==='PT_108'?'PT_207':'PT_108',point].map((name,index)=>{
    const onset=new Date(Date.now()-60000*(index+1)).toISOString();
    const nativeId=JSON.stringify([source,name,3,onset]);
    const condition={tagId:name,conditionId:'limit-'+index,alarmType:3};
    return {...meta,point:name,onset,id:JSON.stringify([source,nativeId]),recovery:null,
      ...(scope==='condition' && {condition})};
  }):[];
  if (kind==='point') snapshot.variables[alias]={...snapshot.variables[alias],value:initial};
  else Object.assign(snapshot,{events:structuredClone(events),alarmSources:[meta],alarmSourceErrors:[],alarmError:''});

  function release() {
    if (kind!=='alarm' || !calls.some(call=>call.accepted)) return;
    // The service receipt alone does not change a single alarm. Re-read a new snapshot.
    const error=scenario==='unavailable'?'模拟报警来源暂时不可读。':'';
    const changed=scenario==='mismatch'?0:1;
    window.__KF_STUDIO_PREVIEW__.snapshot={...snapshot,
      events:error?[]:events.map((row,i)=>({...row,...(i===changed && {acknowledged:true})})),
      alarmSourceErrors:error?[{...meta,error}]:[],alarmError:error};
    window.dispatchEvent(new Event('kf-snapshot-change'));
  }

  // operationTarget resolves exact app IDs first, then unique capability-specific names.
  function canonical(id,method) {
    const accept=method==='acknowledgePointAlarm'?spec.acceptPointName:spec.acceptName;
    return accept && id===spec.name?source:id;
  }
  async function check(method,id,key) {
    id=canonical(id,method);
    const matches=id===source && (method==='getSetpointPermission' ? kind==='point' && key===alias : kind==='alarm');
    const allowed=matches && permission.allowed;
    calls.push({method,source:id,alias:key,allowed});
    return {...permission,allowed};
  }
  async function submit(call) {
    call.source=canonical(call.source,call.method);
    calls.push(call);
    const writing=call.method==='writePoint';
    const matches=writing ? kind==='point' && call.alias===alias :
      kind==='alarm' && (call.method==='ackAlarmCondition' ? call.eventId===events[1].id :
        scope==='point' && !!alias && call.alias===alias);
    if (call.apply!==true) return {simulated:true,operation:call.method};
    if (!matches || call.source!==source || !permission.allowed) throw Error('当前岗位无权操作该目标。');
    if (scenario==='reject') throw Error('模拟来源拒绝提交。');
    const result={simulated:false,source:meta.source,operation:call.method};
    if (writing) {
      const submitted=Number(call.value);
      if (typeof call.value!=='number' || !Number.isFinite(submitted) || spec.integer && !Number.isSafeInteger(submitted)) throw Error('设定值必须是有效数字。');
      const value=scenario==='mismatch'?(submitted===0?17:0):submitted;
      call.readback=scenario==='unavailable'?{value:null,error:'已收到提交回执，当前点值暂时无法回读。'}:
        {value,quality:scenario==='badQuality'?0:192,sourceTime:new Date().toISOString()};
      Object.assign(result,{receipt:[0],readback:{...call.readback}});
    } else Object.assign(result,{eventId:call.eventId,receipt:{ErrorCode:0}});
    call.accepted=true;
    return result;
  }
  const api={
    getSetpointPermission:(id,key)=>check('getSetpointPermission',id,key),
    getAlarmPermission:id=>check('getAlarmPermission',id),
    writePoint:(source,alias,value,{apply=false}={})=>submit({method:'writePoint',source,alias,value,apply}),
    ackAlarmCondition:(source,eventId,remark='',{apply=false}={})=>submit({method:'ackAlarmCondition',source,eventId,remark,apply}),
    acknowledgePointAlarm:(source,alias,remark='',{apply=false}={})=>submit({method:'acknowledgePointAlarm',source,alias,remark,apply}),
  };
  return {ctx:{kind,scenario,source,alias,point,unit,events,initial,permission,calls,release},api};
}

function installDutyReview(spec) {
  window.__KF_INIT_DUTY__=snapshot=>{
    const {ctx,api}=createDutyScenario(snapshot,spec);
    delete window.__KF_INIT_DUTY__;
    function start(event) {
      if (event.source!==parent || event.data?.channel!=='kf-duty-review' || !event.ports[0]) return;
      window.removeEventListener('message',start);
      const port=event.ports[0];
      inspectDuty(ctx).then(result=>port.postMessage(result)).catch(()=>port.postMessage(null));
    }
    window.addEventListener('message',start);
    return Object.freeze(api);
  };
}
// end
