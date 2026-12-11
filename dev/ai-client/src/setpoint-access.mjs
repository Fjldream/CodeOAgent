// modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
import {ClientError} from './project-store.mjs';
import {readVariableSamples} from './native-data.mjs';

const identityFields = ['appId','projectId','sourceId','tag','ref'];

export function configuredSetpoint(bindings, ref) {
  const matches = (bindings.variables || []).filter(point => point.ref === ref);
  const point = matches[0];
  if (matches.length !== 1 || !/^(2|3|4|6|int|short|long|float|double|number|整数|数字|浮点数)$/i.test(point.type) || !identityFields.every(key => typeof point[key] === 'string' && point[key]) ||
      !bindings.dataSources?.some(row => row.appId === point.appId && row.projectId === point.projectId && row.point?.ref === point.sourceId))
    throw new ClientError(409,'请选择已登记到本工程的实时设定值。');
  return Object.fromEntries(identityFields.map(key => [key,point[key]]));
}

export function setpointPermission(project, userId, bindings, target, query) {
  const policy = project?.setpointAccess;
  const aliases = query.args?.aliases;
  const variable = Array.isArray(aliases) && aliases.length === 1
    ? bindings.variables?.find(point => point.alias === aliases[0]) : null;
  const member = !!userId && project?.runtimeUsers?.includes(String(userId)) &&
    policy?.operators?.includes(String(userId));
  const allowed = Boolean(member && target.realtime === true && variable && policy.point && variable.appId === target.appId &&
    variable.projectId === target.projectId && variable.sourceId === target.sourceId &&
    identityFields.every(key => variable[key] === policy.point[key]));
  return {allowed, role:member ? '值班员' : '巡检员'};
}

export async function readSetpointAfterWrite(request, origin, token, target, point) {
  try {
    const response = await request(origin+'/api/v2/realtimedata',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(4500),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',datasourcename:encodeURIComponent(target.dataSourceName)},
      body:JSON.stringify({tag:[point.tag]}),
    });
    if (!response.ok) throw Error();
    return readVariableSamples(await response.json(),[point],'+08:00')[point.alias];
  } catch {
    return {value:null,error:'已收到提交回执，当前点值暂时无法回读。'};
  }
}
// end
