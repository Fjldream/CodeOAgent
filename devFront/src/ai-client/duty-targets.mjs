// modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
const numeric=/^(2|3|4|6|int|short|long|float|double|number|整数|数字|浮点数)$/iu;
const command={
  point:/\b(?:getSetpointPermission|writePoint)\b/u,
  alarm:/\b(?:getAlarmPermission|ackAlarmCondition|acknowledgePointAlarm)\b/u,
};
const request={
  point:/写点|写入(?:点位|设定值)|(?:修改|设置|下发|调节|提交|更新|写入).{0,20}设定值|设定值.{0,10}(?:可改|可编辑|下发|提交|写入|修改)|\bwritePoint\b/iu,
  alarm:/(?:报警|告警).{0,10}(?:支持|可|逐条|一键|进行)?确认|确认.{0,10}(?:报警|告警)|\backAlarmCondition\b/iu,
};
const action={point:/写点|写入设定值|提交设定值|下发设定值/u,alarm:/确认报警|报警确认|确认告警|告警确认/u};
const removed=/^(?:不需要|取消|去掉|移除|禁止|不要|删除|隐藏)/u;
const escaped=value=>value.replace(/[.*+?^$()|[\]\\]/gu,'\\$&');
function mentions(text,value) {
  if (typeof value!=='string' || !value.trim()) return false;
  return new RegExp('(?<![a-zA-Z0-9_-])'+escaped(value)+'(?![a-zA-Z0-9_-])','iu').test(text);
}

export function dutyIntent(goal='',supplements=[]) {
  return [goal,...supplements.map(note=>(typeof note==='string'?note:note?.text || '').split('客户答复：').at(-1))]
    .filter(Boolean).join('\n');
}
export function dutyKinds(source,intent='') {
  return Object.keys(command).filter(kind=>{
    const required=intent.split(/[。\n，,；]/u).some(line=>!removed.test(line.trim()) && request[kind].test(line));
    return command[kind].test(source) || required ||
      (action[kind].test(source) && /<(?:el-)?button\b|@click|role=["']button/iu.test(source));
  });
}
export const hasDutyCode=(source,kind)=>command[kind].test(source);

// Use the project identity, never a source or alias invented by a generated handler.
// Prefer the user's selection over a literal imported by potentially incorrect code.
export function resolveDutyTarget(kind,bindings,intent,source,aliases=[],guard) {
  const rows=bindings?.dataSources || [];
  const variables=bindings?.variables || [];
  const registered=(v,row)=>v.appId===row.appId && v.projectId===row.projectId &&
    !!row.point?.ref && row.point.ref===v.sourceId && !!v.alias && !!v.tag && !!v.ref;
  let sources=rows.filter(row=>row.appId && row.projectId && (kind==='point'?row.point?.ref:
    row.liveAlarm?.ref && ['ks','events'].includes(row.liveAlarm.driver)));
  if (guard) sources=sources.filter(row=>row.appId===guard.source);
  else {
    const named=sources.filter(row=>[row.appId,row.source].some(name=>mentions(intent,name)));
    if (named.length) sources=named;
  }
  let matches=[];
  for (const row of sources) {
    const base={kind,source:row.appId,name:row.source || row.appId,projectId:row.projectId};
    const namedSource=capability=>row.source && !rows.some(item=>item[capability] && item.appId===row.source) &&
      rows.filter(item=>item[capability] && item.source===row.source).length===1;
    const points=variables.filter(v=>registered(v,row));
    if (kind==='point') {
      matches.push(...points.filter(v=>numeric.test(v.type)).map(v=>({...base,alias:v.alias,tag:v.tag,
        sourceRef:v.sourceId,pointRef:v.ref,acceptName:!!namedSource('point'),
        unit:v.unit || '',integer:/^(2|6|int|short|long|整数)$/iu.test(v.type)})));
    } else {
      const scope=row.liveAlarm.driver==='ks'?'point':'condition';
      const linked=points.filter(v=>aliases.includes(v.alias));
      const point=scope==='point' && linked.length===1 && linked[0];
      matches.push({...base,scope,sourceRef:row.liveAlarm.ref,acceptName:!!namedSource('liveAlarm'),
        ...(point && {alias:point.alias,tag:point.tag,pointRef:point.ref,pointSource:point.sourceId,acceptPointName:!!namedSource('point')})});
    }
  }
  if (guard) matches=matches.filter(item=>
    ['projectId','sourceRef','pointSource','pointRef','alias','tag','scope'].every(key=>item[key]===guard[key]));
  else if (kind==='point') {
    const named=matches.filter(item=>[item.alias,item.tag].some(name=>mentions(intent,name)));
    const used=matches.filter(item=>aliases.includes(item.alias));
    if (named.length) matches=named;
    else if (used.length) matches=used;
  } else if (matches.length>1) {
    const used=matches.filter(item=>mentions(source,item.source) || mentions(source,item.name));
    if (used.length) matches=used;
  }
  if (matches.length===1) return {target:matches[0]};
  return {manual:matches.length?'存在多个候选目标，无法唯一确定授权范围':kind==='point'?
    '缺少可核对的已登记实时数值点':'缺少可核对的已登记实时报警来源'};
}
// end
