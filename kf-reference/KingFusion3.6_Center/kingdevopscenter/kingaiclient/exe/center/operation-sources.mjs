// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import {createHash} from 'node:crypto';

export async function operationSources(settings, actor, call) {
  const [resources, definitions] = await Promise.all([
    call(actor.token, '/opscenter/api/v1/opsResourceData'),
    call(actor.token, '/api/dataSource/getAllDataSource'),
  ]);
  const local = new Set((resources.nodeResource || []).filter(row => row.address === settings.nodeAddress).map(row=>row.nodeId));
  if (!local.has(settings.nodeId)) return [];
  const databases = new Map(definitions.filter(row => /^(mysql|postgresql|oracle|sqlserver|dm|redis|mongodb)$/i.test(row.type)).map(row=>[row.guid,row]));
  const targets = [];
  for (const app of resources.appResource || []) {
    if (app.projectType == null || app.projectType === '') continue;
    const type = Number(app.projectType);
    if (app.canOperate !== true || !(type === 0 || (type === 3 && databases.has(app.projectId)))) continue;
    const owners = resources.nodeProApp.filter(node => node.appPros?.some(item => item.appId === app.appId));
    const port = Number(app.httpPort ?? app.port);
    if (owners.length !== 1 || !local.has(owners[0].nodeId) || !app.appName ||
        !Number.isInteger(port) || port < 1 || port > 65535) continue;
    const driver = type === 0 ? 'calculation' : databases.get(app.projectId).type.toLowerCase();
    const kind = type === 0 ? 'calculation' : driver === 'redis' ? 'redis' : driver === 'mongodb' ? 'mongo' : 'sql';
    const dataSourceName = type === 0 ? app.appName : databases.get(app.projectId).name;
    const ref = createHash('sha256').update(JSON.stringify([kind,app.projectId,app.appId,owners[0].nodeId,
      app.appName,port,dataSourceName,driver])).digest('hex');
    targets.push({kind, driver, ref, sourceId:ref, source:app.appName, appName:app.appName,
      appId:app.appId, projectId:app.projectId, projectType:type, dataSourceName, address:settings.nodeAddress,port});
  }
  if (!targets.length) return [];
  const projects = targets.map(({projectId,projectType})=>({projectId,projectType}));
  const permission = await call(actor.token,'/api/project/permissions',{projects});
  return targets.filter(row => permission.items?.some(entry => entry.projectId === row.projectId &&
    Number(entry.projectType) === row.projectType && entry.hasProjectPermission === true));
}

export async function calculationMethods(call, token, projectId) {
  const query = new URLSearchParams({projectId, type:'APIs', groupId:'-1'});
  const rows = await call(token, '/api/calculation/projectJsonData?' + query);
  if (!Array.isArray(rows)) throw Error('KF 未返回请求式计算脚本清单。');
  return [...new Set(rows.filter(row=>row.enabled !== false && row.enable !== false)
    .map(row=>row.functionName).filter(name=>typeof name === 'string' && /^[\p{L}_][\p{L}\p{N}_-]{0,127}$/u.test(name)))];
}
// end
