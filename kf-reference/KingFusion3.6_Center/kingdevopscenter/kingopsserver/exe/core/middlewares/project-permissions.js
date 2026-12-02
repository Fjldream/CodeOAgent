// modified by jinlong.feng at 2026-11-09 运维中心权限改造
'use strict';
const {capabilities, access, annotate} = require('../../lib/services/permissions');
const commandOwners = new Map();
const resourceLists = new Set(['/apps/list','/apps','/nodes/apps/list','/apps/appBaseListData','/apps/status/list','/displayAppListStatus','/apps/displayPerformance']);
const systemPaths = new Set(['/system/oemConfig','/system/setOEMConfig','/system/resetOEMConfig','/getRetainTime','/saveRetainTime']);
function appIds(value, result = new Set(), allowStrings = true) {
  if (Array.isArray(value)) value.forEach(item => typeof item === 'string' ? (allowStrings && result.add(item)) : appIds(item,result,false));
  else if (value && typeof value === 'object') for (const [key,item] of Object.entries(value)) {
    if (key === 'appId' || key === 'appIdArr' || key === 'appIds') {
      for (const id of Array.isArray(item) ? item : [item]) if (typeof id === 'string' && id) result.add(id);
    } else if (item && typeof item === 'object') appIds(item,result,['apps','appList'].includes(key));
  }
  return result;
}
function hasBalancerBinding(value) {
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key,item]) => {
    if (['loadBalancerId','selectLoadAppInfo','balancerInstanceArr','selectIsLoadApp','isLoadApp'].includes(key) && item && (!Array.isArray(item) || item.length)) return true;
    return item && typeof item === 'object' && hasBalancerBinding(item);
  });
}
function createGuard(models, commands, results, permissionCheck = access) {
  return async function projectPermissions(req,res,next) {
    const identity = req.oauthInfo;
    // Existing authenticated node protocols are handled by their original transport guards.
    if (!identity) return next();
    const route = req.path.replace(/^\/api\/v1/, '');
    // modified by jinlong.feng at 2026-11-09 运维中心权限改造
    // Status/performance are visible to logged-in users independently of operation grants.
    const isStatusPerformanceRead = req.method === 'POST' &&
      ['/apps/displayPerformance', '/displayAppListStatus'].includes(route);
    // end
    const deny = () => res.status(403).sendErr(403,'当前用户没有此功能或工程的操作权限',403);
    const caps = capabilities(identity);
    if (!['02','03','05'].includes(identity.userType)) return deny();
    if (systemPaths.has(route) && !caps.canManageSystemConfig) return deny();
    if (route === '/delNodes' && !caps.canDeleteNode) return deny();
    if (/^\/(balancer|balancerInfoList|nginxConfig|appStructure|agent\/log|redundanc)/.test(route) && !caps.canManageLoadBalancer) return deny();
    try {
      let permittedTargets = [];
      // Existing app IDs are resolved independently of caller-supplied tenant fields.
      if (!isStatusPerformanceRead && identity.userType !== '03' && /^\/apps(?:\/|$)/.test(route)) {
        const ids = appIds(req.method === 'GET' ? req.query : req.body);
        if (models.app && models.app.getAppBaseById) for (const id of ids) {
          const target = await new Promise(resolve => models.app.getAppBaseById(id,(code,app) => resolve(code === 0 ? app : null)));
          if (target && String(target.tenantId) !== String(identity.tenantId)) return deny();
        }
      }

      const body = req.method === 'GET' ? (req.query || {}) : (req.body || {});
      if (!isStatusPerformanceRead && identity.userType === '03' && (/^\/apps(?:\/|$)/.test(route) || ['/getAppStructure','/getInformation','/canDelete','/displayAppListStatus'].includes(route))) {
        const all = await new Promise((resolve,reject) => models.app.getAppBaseList(identity.tenantId,(code,apps) => code === 0 ? resolve(apps) : reject(new Error('应用查询失败'))));
        const byId = new Map(all.map(app => [app.appId,app]));
        const ids = appIds(body);
        const cmdIds = body.cmdId ? [body.cmdId] : body.cmdIds ? String(body.cmdIds).split(',') : [];
        if (cmdIds.length > 200) return deny();
        for (const cmdId of cmdIds) {
          const owner = commandOwners.get(cmdId);
          if (owner && owner.tenantId === identity.tenantId && owner.userId === identity.userId) owner.ids.forEach(id => ids.add(id));
          else {
            const command = commands.getExecutingCommandById(cmdId) || results.getCommandResult(cmdId);
            if (!command) return deny();
            appIds({appId:command.appId},ids);
          }
        }
        permittedTargets = [...ids];
        for (const id of ids) if (!byId.has(id) || !permissionCheck(identity,byId.get(id))) return deny();
        if (body.projectId && !body.isUploadProject && [...ids].some(id => byId.get(id).projectId !== body.projectId)) return deny();
        if (req.method !== 'GET' && hasBalancerBinding(body)) return deny();
        if (body.project) {
          if (!permissionCheck(identity,body.project)) return deny();
        }
        const listRead = resourceLists.has(route) && (req.method === 'GET' || ['/displayAppListStatus','/apps/displayPerformance'].includes(route));
        const create = route === '/apps' && req.method === 'POST' && body.project;
        if (!ids.size && !listRead && !create) return deny();
        // Whole-project update can touch all published instances; validate every target first.
        if (body.isUploadProject) {
          const targets = all.filter(app => app.projectId === body.projectId);
          if (!targets.length || targets.some(app => !permissionCheck(identity,app))) return deny();
        }
      }
      const sendOk = res.sendOk.bind(res);
      res.sendOk = (data,...args) => {
        // modified by jinlong.feng at 2026-11-11 JSON权限完整联调
        const responseCommandIds = [data?.cmdId, ...(Array.isArray(data?.cmdIds) ? data.cmdIds : [])]
          .filter(commandId => typeof commandId === 'string' && commandId.length > 0);
        if (permittedTargets.length) {
          for (const commandId of responseCommandIds) {
            if (commandOwners.size >= 10000) commandOwners.delete(commandOwners.keys().next().value);
            commandOwners.set(commandId,{tenantId:identity.tenantId,userId:identity.userId,ids:permittedTargets});
          }
        }
        // end
        return sendOk(annotate(identity,data),...args);
      };
      next();
    } catch(error) {res.status(503).sendErr(503,'工程权限查询失败',503);}
  };
}
module.exports = {createGuard, appIds, hasBalancerBinding};
// end
