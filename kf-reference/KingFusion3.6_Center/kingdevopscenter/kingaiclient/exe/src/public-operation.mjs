// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import {randomInt} from 'node:crypto';
import {ClientError} from './project-store.mjs';
import {publicKfReason} from '../center/kf-request.mjs';

// modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
import {industrialKinds,industrialRequest} from './industrial-queries.mjs';
import {readSetpointAfterWrite} from './setpoint-access.mjs';
// end

const kinds = new Map([...industrialKinds,['querySql','sql'],['changeSqlRow','sql'],['changeRedis','redis'],['changeMongo','mongo'],['queryRedis','redis'],['queryDocuments','mongo'],['callCalculation','calculation'],['mqttDeviceDirectory','calculation'],['changeMqttDevice','calculation']]);

export const requiresControlPermission = name=>['updateAlarmField','changeRedis','changeMongo','changeSqlRow','appendHistory','changeMqttDevice','writePoint','writeField','acknowledgePointAlarm','ackAlarmCondition','deleteAlarmCondition'].includes(name);

export function operationTarget(bindings, query) {
  // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
  // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
  const kind = query.operation === 'alarmPermission' ? 'liveAlarm' : query.operation === 'setpointPermission' ? 'point' : kinds.get(query.operation);
  // end
  // end
  if (!kind || typeof query.source !== 'string' || !query.source.trim() || !query.args || Array.isArray(query.args) ||
      typeof query.args !== 'object') throw new ClientError(400,'无效的工程能力调用。');
  const available = (bindings.dataSources || []).filter(row => row[kind]);
  const exact = available.find(row=>row.appId === query.source);
  const matches = exact ? [exact] : available.filter(row => row.source === query.source);
  if (!matches.length) throw new ClientError(403,'该能力的目标来源未登记到工程。');
  if (matches.length !== 1) throw new ClientError(409,'存在同名来源，请使用运行实例 ID。');
  return {kind, row:matches[0]};
}

export async function invokeSource(token,target,origin,query,request = fetch,bindings = {}) {
  const {args} = query;
  let body, path;
  let method = 'POST';
  if (query.operation === 'changeRedis' || query.operation === 'changeMongo') {
    const redis=query.operation === 'changeRedis';
    if (redis ? !['SET','HSET','DEL','HDEL'].includes(args.command) || !Array.isArray(args.arguments) || !args.arguments[0] :
        !['insert','update','delete'].includes(args.action) || !args.collection || args.id==null)
      throw new ClientError(400,'请核对单键或单文档修改的对象及操作。');
    path='/api/v1/client/row-change';body={operation:redis ? 'redis' : 'mongo',args};
  } else if (query.operation === 'changeSqlRow') {
    if (!['insert','update','delete'].includes(args.action) || typeof args.table !== 'string' || !/^[\p{L}_][\p{L}\p{N}_]{0,127}$/u.test(args.table))
      throw new ClientError(400,'请选择有效的关系表和行操作。');
    if (!args.where || !args.values || [args.where,args.values].some(value=>typeof value!=='object' || Array.isArray(value)) ||
        (args.action !== 'insert' && !Object.keys(args.where).length) ||
        (args.action === 'insert' && Object.keys(args.where).length) ||
        (args.action === 'delete' ? Object.keys(args.values).length : !Object.keys(args.values).length))
      throw new ClientError(400,'请核对单行写入的字段和匹配条件。');
    path='/api/v1/client/row-change';
    body={args:{action:args.action,table:args.table,where:args.where,values:args.values}};
  } else if (query.operation === 'queryRedis' || query.operation === 'queryDocuments') {
    path = '/api/v1/client/document-query';
    body = {operation:query.operation === 'queryRedis' ? 'redis' : 'mongo',args};
  } else if (query.operation === 'querySql') {
    if (typeof args.sql !== 'string' || !args.sql.trim() || args.sql.length > 12000 || !Array.isArray(args.params))
      throw new ClientError(400,'请提供 SELECT 查询和参数数组。');
    path = '/api/v1/client/table-query';
    body = {sql:args.sql, params:args.params};
  } else if (!['callCalculation','mqttDeviceDirectory','changeMqttDevice'].includes(query.operation)) {
    ({body,path,method} = industrialRequest(bindings,target,query.operation,args));
  } else {
    let script=args.script, input=args.input;
    const mutations=['createMqttDeviceByModel','modifyMqttDeviceInfoByName','deleteMqttDevice'];
    if (query.operation === 'mqttDeviceDirectory') {
      script={models:'getMqttDeviceModelList',devices:'getMqttDeviceList'}[args.kind];
      input={};
    } else if (query.operation === 'changeMqttDevice') {
      script={create:mutations[0],modify:mutations[1],delete:mutations[2]}[args.action];
      const fields = args.action==='create' ? ['deviceName','description','deviceIdentity','belongGroup','modelName'] :
        args.action==='modify' ? ['deviceName','operate','data'] : ['deviceName'];
      if (!input || typeof input.deviceName!=='string' || !input.deviceName.trim() || input.deviceName.length>128 ||
          Object.keys(input).some(key=>!fields.includes(key)) || fields.some(key=>!Object.hasOwn(input,key)))
        throw new ClientError(400,'请指定设备名称及原生设备操作所需的字段。');
    } else if (mutations.includes(script)) {
      throw new ClientError(400,'设备变更请使用 changeMqttDevice 核对目标。');
    }
    if (typeof script!=='string' || !target.scripts?.includes(script) || !/^[\p{L}_][\p{L}\p{N}_-]{0,127}$/u.test(script))
      throw new ClientError(403,'此请求式脚本未登记或已停用。');
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ClientError(400,'计算入参须为对象。');
    path = '/' + encodeURIComponent(script);
    body = {RequestID:randomInt(1,2**46),RequestType:'normal',InParam:input};
  }
  if (requiresControlPermission(query.operation)) {
    if (args.apply !== true) return {simulated:true,operation:query.operation,...(args.eventId ? {eventId:args.eventId} : args.table ? {table:args.table} : {aliases:args.aliases})};
    if (query.confirmed !== true || target.mayControl !== true)
      throw new ClientError(403,'实际操作需要当前来源的控制权限和本次确认。');
  }
  async function readAlarmField() {
    const config = await invokeSource(token,target,origin,{
      operation:'readAlarmConfig',args:{tag:args.tag,fields:[args.field]}
    },request,bindings);
    const fields = config?.datas ?? config;
    if (!fields || !Object.hasOwn(fields,args.field)) throw new ClientError(409,'报警工程未返回选定字段，请重新读取。');
    return fields[args.field];
  }
  if (query.operation === 'updateAlarmField' && await readAlarmField() !== args.expected)
    throw new ClientError(409,'报警字段原值已经变化，请重新读取后确认。');
  // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
  if (target.readbackSetpoint && query.operation==='writePoint') {
    const point = bindings.variables.find(row=>row.alias===args.aliases[0]);
    if (!Number.isFinite(args.value) || /^(2|6|int|short|long|整数)$/i.test(point.type) && !Number.isSafeInteger(args.value))
      throw new ClientError(400,'请输入与该设定值类型一致的数值。');
  }
  // end
  const endpoint = origin + path;
  const response = await request(endpoint,{method,redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',datasourcename:encodeURIComponent(target.dataSourceName)},
    body:JSON.stringify(body)});
  if ([401,403].includes(response.status)) throw new ClientError(response.status,'KF 拒绝当前账号调用 '+target.source+'。');
  let length = 0;
  const chunks = [];
  for await (const chunk of response.body || []) {
    length += chunk.length;
    if (length > 4*1024*1024) throw new ClientError(413,'回包过大，请缩小查询范围。');
    chunks.push(chunk);
  }
  let reply;
  try { reply = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch {
    throw new ClientError(502,response.ok ? target.source+' 未返回有效的 JSON 回包。' : target.source+' 返回 HTTP '+response.status+'。');
  }
  if (!response.ok) {
    const reason = publicKfReason(reply?.message,token) || publicKfReason(reply?.error,token);
    throw new ClientError(response.status >= 400 && response.status < 500 ? response.status : 502,
      target.source+' 返回 HTTP '+response.status+(reason ? '，'+reason : '。'));
  }
  const alarmOperation = ['updateAlarmField','ackAlarmCondition','deleteAlarmCondition','readAlarmConfig','listAlarmGroups'].includes(query.operation);
  const nativeStatus = reply?.data?.error_code;
  if (alarmOperation && nativeStatus !== undefined && ![0,200,'0','200'].includes(nativeStatus))
    throw new ClientError(502,target.source+'：'+(publicKfReason(reply.data.message,token) || '报警工程未接受本次操作。'));
  if (reply?.errorCode !== undefined && Number(reply.errorCode) !== 0)
    throw new ClientError(502,target.source+'：'+(publicKfReason(reply.message,token) || '原生调用失败。'));
  if (['callCalculation','mqttDeviceDirectory','changeMqttDevice'].includes(query.operation)) return reply;
  if (query.operation === 'updateAlarmField') {
    if (reply?.errorCode !== 0 || reply.data == null)
      throw new ClientError(502,'缺少报警工程回执，请先读取当前字段。');
    const actual = await readAlarmField();
    if (actual !== args.value) throw new ClientError(409,'回读的报警字段与新值不符，请核对现场配置。');
    return {simulated:false,source:target.source,tag:args.tag,field:args.field,value:actual};
  }
  // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
  if (query.operation==='ackAlarmCondition' || query.operation==='acknowledgePointAlarm') {
    if (reply?.errorCode!==0 || reply.data==null || reply.data==='null')
      throw new ClientError(502,'报警来源未返回确认回执。');
    let receipt=reply.data;
    if (typeof receipt==='string') {
      try { receipt=JSON.parse(receipt); } catch { /* Some drivers return a plain receipt. */ }
    }
    const codes = Array.isArray(receipt?.ErrorCodeArr) ? [...receipt.ErrorCodeArr] : [];
    if (receipt?.ErrorCode!=null) codes.push(receipt.ErrorCode);
    if (codes.some(code=>Number(code)!==0)) throw new ClientError(502,'报警来源拒绝确认，请刷新当前报警。');
    return {simulated:false,operation:query.operation,source:target.source,eventId:args.eventId,receipt};
  }
  if (query.operation === 'appendHistory') {
  // end
    if (reply?.errorCode!==0 || reply.data==null) throw new ClientError(502,'缺少 KH 补录回执，请先回读原始记录。');
    return {simulated:false,source:target.source,receipt:reply.data,requiresReadback:true};
  }
  if (requiresControlPermission(query.operation)) {
    if (reply?.errorCode !== 0 || !Object.hasOwn(reply,'data')) throw new ClientError(502,'未取得 KF 操作回执，请先核对现场结果。');
    // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
    if (target.readbackSetpoint && query.operation==='writePoint') {
      const point = bindings.variables.find(row=>row.alias===args.aliases[0]);
      const readback = await readSetpointAfterWrite(request,origin,token,target,point);
      return {simulated:false,source:target.source,operation:query.operation,receipt:reply.data,readback};
    }
    return {simulated:false,source:target.source,operation:query.operation,receipt:reply.data};
    // end
  }
  if (query.operation !== 'querySql') {
    if (reply?.errorCode !== 0 || !Object.hasOwn(reply,'data')) throw new ClientError(502,'KF 工业数据回包格式无效。');
    return reply.data;
  }
  if (reply?.errorCode !== 0 || !Array.isArray(reply.data?.columns) || !Array.isArray(reply.data?.rows))
    throw new ClientError(502,'SQL 来源未返回列和行，请核对数据连接器版本。');
  return reply.data;
}
// end
