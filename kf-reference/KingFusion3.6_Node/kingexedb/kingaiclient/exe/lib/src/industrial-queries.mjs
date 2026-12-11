// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import {ClientError} from './project-store.mjs';
import {historyRange, nativeHistoryRequest, stationTime} from '../center/history.mjs';

export const industrialKinds = [
  ['ackAlarmCondition','liveAlarm'], ['deleteAlarmCondition','liveAlarm'], ['readAlarmConfig','liveAlarm'], ['updateAlarmField','liveAlarm'], ['listAlarmGroups','liveAlarm'],
  ['writePoint','point'],['writeField','point'],['acknowledgePointAlarm','point'],
  ['appendHistory','history'], ['queryHistoryByCount','history'], ['historyAtTimes','history'],['readFields','point'], ['queryRawHistory','history'], ['querySampledHistory','history'],
  ['listHistoryGroups','history'], ['listHistoryTags','history'],
];

function names(values,label) {
  if (!Array.isArray(values) || !values.length || values.length > 64 || values.some(name =>
    typeof name !== 'string' || !name.trim() || name.length > 128 || /[\x00-\x1f]/.test(name)))
    throw new ClientError(400,label+'需要 1 至 64 个有效名称。');
  return [...new Set(values)];
}

export function industrialRequest(bindings,target,operation,args) {
  const kh = ['kh','kh4'].includes(target.historyDriver) || target.historyDriver?.startsWith('kh');
  if (operation === 'listHistoryGroups' || operation === 'listHistoryTags') {
    if (!kh) throw new ClientError(409,'此来源没有 KH 分组目录。');
    if (operation === 'listHistoryGroups') return {method:'GET',path:'/api/v1/khgrouplist'};
    if (typeof args.groupId !== 'string' || !args.groupId || args.groupId.length > 128)
      throw new ClientError(400,'请提供 KH 分组 ID。');
    return {method:'GET',path:'/api/v1/khtaglist?'+new URLSearchParams({groupId:args.groupId})};
  }
  if (operation === 'ackAlarmCondition' || operation === 'deleteAlarmCondition') {
    // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
    if (operation==='ackAlarmCondition' && target.driver==='ks') {
      const tag=target.selectedAlarm?.point;
      if (!tag || typeof args.remark!=='string' || args.remark.length>200)
        throw new ClientError(400,'请选择当前 KS 报警，确认备注最多 200 字。');
      return {method:'POST',path:'/api/v2/confirmtagalarm',body:{tagArray:[{N:tag,AckRemark:args.remark}]}};
    }
    const condition=target.selectedCondition;
    // end
    if (target.driver !== 'events' || !condition) throw new ClientError(409,'需要从当前报警工程选取一条有效事件。');
    const body={tagArray:[{tag_id:condition.tagId,condition_id:condition.conditionId,alarm_type:condition.alarmType}]};
    if (operation==='deleteAlarmCondition') return {method:'DELETE',path:'/api/v2/deletealarm',body};
    if (!target.operatorName || typeof args.remark!=='string' || args.remark.length>200) throw new ClientError(400,'缺少运行用户或确认备注无效。');
    return {method:'POST',path:'/api/v2/confirmtagalarm',body:{...body,operator_name:target.operatorName,operation_remark:args.remark}};
  }
  if (operation === 'updateAlarmField') {
    if (target.driver !== 'events') throw new ClientError(409,'请选择已登记的报警工程。');
    const [tag] = names([args.tag],'报警点名');
    const {field, expected, value} = args;
    const match = typeof field === 'string' && /^(?:HiHi|Hi|LoLo|Lo)(Limit|Priority|String)$/.exec(field);
    if (!match) throw new ClientError(400,'请选择高低限、优先级或报警文本字段。');
    function accepts(input) {
      if (match[1] === 'String') return typeof input === 'string' && input.length <= 64;
      if (match[1] === 'Priority') return Number.isInteger(input) && input >= 1 && input <= 999;
      return Number.isInteger(input) && input >= -2147483648 && input <= 2147483647;
    }
    if (!accepts(expected) || !accepts(value)) throw new ClientError(400,'原值或新值与报警字段类型不符。');
    return {method:'POST',path:'/api/v2/setalarmconfigoftag',body:[{tag_name:tag,attribute:[field],value:[value]}]};
  }
  if (operation === 'readAlarmConfig' || operation === 'listAlarmGroups') {
    if (target.driver !== 'events') throw new ClientError(409,'请选择已登记的报警工程数据源。');
    if (operation === 'listAlarmGroups') return {method:'GET',path:'/api/v2/getalarmgroup'};
    if (args.condition !== undefined) throw new ClientError(409,'该版本数据连接器支持按点名读取报警配置。');
    if (args.tag === undefined) {
      if (args.fields !== undefined) throw new ClientError(400,'筛选报警字段需要点名。');
      return {method:'GET',path:'/api/v2/getalarmconfig'};
    }
    const [tag] = names([args.tag],'报警点名');
    const attribute = args.fields === undefined ? [] : names(args.fields,'报警字段');
    return {method:'POST',path:'/api/v2/getalarmconfigoftag',body:{tag_name:tag,attribute}};
  }
  const aliases = names(args.aliases,'工程变量');
  const byAlias = new Map((bindings.variables || []).map(row=>[row.alias,row]));
  const tags = aliases.map(alias => {
    const point = byAlias.get(alias);
    if (!point || point.appId !== target.appId || point.projectId !== target.projectId ||
        point.sourceId !== target.sourceId) throw new ClientError(409,'请核对变量所属的工程来源：'+alias);
    return point.tag;
  });
  if (operation === 'readFields') {
    const search = new URLSearchParams();
    tags.forEach(tag=>search.append('tag[]',tag));
    names(args.fields,'变量域').forEach(field=>search.append('field[]',field));
    return {method:'GET',path:'/api/v2/realtimefielddata?'+search};
  }
  if (['writePoint','writeField','acknowledgePointAlarm'].includes(operation)) {
    if (aliases.length !== 1 || target.realtime !== true) throw new ClientError(400,'请选择一个已登记的实时变量。');
    if (operation === 'acknowledgePointAlarm') {
      const registered = bindings.dataSources?.find(row=>row.projectId === target.projectId && row.appId === target.appId);
      if (registered?.liveAlarm?.driver !== 'ks') throw new ClientError(409,'此点位来源未登记 KS 实时报警。');
      if (typeof args.remark !== 'string' || args.remark.length > 200) throw new ClientError(400,'确认备注最多 200 字。');
      return {method:'POST',path:'/api/v2/confirmtagalarm',body:{tagArray:[{N:tags[0],AckRemark:args.remark}]}};
    }
    if (!(typeof args.value === 'boolean' || Number.isFinite(args.value) || typeof args.value === 'string' && args.value.length <= 2048))
      throw new ClientError(400,'点值必须是有效数字、布尔值或字符串。');
    if (operation === 'writeField') {
      if (!/^[a-zA-Z_][a-zA-Z_0-9]{0,63}$/.test(args.field)) throw new ClientError(400,'变量域名称无效。');
      return {method:'POST',path:'/api/v2/writebackfileddata',body:{fieldData:[{N:tags[0],fields:[args.field],fieldvalues:[args.value]}]}};
    }
    return {method:'POST',path:'/api/v2/writebackdata',body:{tag:[{N:tags[0],V:args.value}]}};
  }
  if (operation === 'appendHistory') {
    if (!kh || tags.length !== 1 || !Array.isArray(args.records) || !args.records.length || args.records.length>100)
      throw new ClientError(400,'KH 历史补录每次需要一个工程变量和 1 至 100 条记录。');
    const times=new Set();
    const firstType=typeof args.records[0]?.value;
    const records=args.records.map(record=>{
      if (!record || typeof record.value !== firstType || !(Number.isFinite(record.value) ||
          typeof record.value==='boolean' || typeof record.value==='string' && record.value.length<=2048) ||
          !Number.isInteger(record.quality) || record.quality<0 || record.quality>65535 ||
          typeof record.time !== 'string' || !/(Z|[+-]\d\d:\d\d)$/.test(record.time) || !Number.isFinite(Date.parse(record.time)))
        throw new ClientError(400,'每条历史记录须有同类型的值、带时区的源时间和有效质量码。');
      const time=stationTime(record.time);
      if (times.has(time)) throw new ClientError(409,'补录批次内的时间戳重复。');
      times.add(time);
      return {DataValue:record.value,TimeStamp:time,QualityStamp:String(record.quality)};
    });
    if (['__proto__','constructor','prototype','dataSourceName','userId'].includes(tags[0])) throw new ClientError(409,'原生连接器不支持这个补录点名。');
    return {method:'POST',path:'/api/v1/historydata',body:{[tags[0]]:records}};
  }
  if (operation === 'historyAtTimes') {
    if (!kh || !Number.isInteger(args.mode) || !Array.isArray(args.times) || !args.times.length || args.times.length*tags.length>20000)
      throw new ClientError(400,'请选择 KH、采样模式和采样时刻。');
    const times=args.times.map(time=>{
      if (typeof time !== 'string' || !/(Z|[+-]\d\d:\d\d)$/.test(time) || !Number.isFinite(Date.parse(time)))
        throw new ClientError(400,'采样时刻无效或缺少时区。');
      return stationTime(time);
    });
    return {method:'POST',path:'/api/v1/historydata/specifictimedata',body:{mode:args.mode,specifictime:times,tag:tags}};
  }
  if (operation === 'queryHistoryByCount') {
    if (!kh || !Number.isSafeInteger(args.count) || args.count === 0 || Math.abs(args.count)*tags.length>20000)
      throw new ClientError(400,'请选择 KH 来源并提供有效记录条数。');
    if (typeof args.start !== 'string' || !/(Z|[+-]\d\d:\d\d)$/.test(args.start) || !Number.isFinite(Date.parse(args.start)))
      throw new ClientError(400,'采样起点无效。');
    const {version=0, filter='', quality=target.historyDriver==='kh4'?0:null}=args;
    if (![0,-1,-2,-3].includes(version) || typeof filter!=='string' || filter.length>512 || !(quality===null || Number.isSafeInteger(quality)))
      throw new ClientError(400,'数据版本、过滤条件或质量参数无效。');
    return {method:'POST',path:'/api/v1/historydata/recordNumbers',body:{start:stationTime(args.start),recordNumbers:args.count,version,dataVersion:version,filter,quality,tag:tags}};
  }
  const range = historyRange(args.start,args.end);
  if (operation === 'querySampledHistory') {
    if (!kh) throw new ClientError(409,'此来源未提供 KH 服务端采样。');
    if (!Number.isSafeInteger(args.interval) || args.interval <= 0 ||
        !Number.isSafeInteger(args.mode) || !Number.isSafeInteger(args.calculationMode))
      throw new ClientError(400,'请提供原生采样模式、正整数间隔及计算模式。');
    if ((Date.parse(range.end)-Date.parse(range.start)) / args.interval * tags.length > 20000)
      throw new ClientError(413,'采样范围过大，请缩短时段或增大间隔。');
    return {method:'POST',path:'/api/v1/historydata/perioddata',body:{tag:tags,start:stationTime(range.start),
      end:stationTime(range.end),interval:args.interval, mode:args.mode,calculatemode:args.calculationMode}};
  }
  const {version=0,filter='',goodOnly=false}=args;
  if (![0,-1,-2,-3].includes(version) || typeof filter !== 'string' || filter.length > 512 || typeof goodOnly !== 'boolean')
    throw new ClientError(400,'数据版本、过滤条件或质量筛选无效。');
  const {path,body} = nativeHistoryRequest(target.historyDriver,tags[0],range);
  if (kh) Object.assign(body,{tag:tags,dataVersion:version,filter,quality:goodOnly ? 1 : body.quality});
  else Object.assign(body,{tagNames:tags,DataVersion:version,filter,dataQuality:goodOnly});
  return {path,body,method:'POST'};
}
// end
