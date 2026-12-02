// modified by jinlong.feng at 2026-11-09 运维中心权限改造
'use strict';
const path = require('path');
const {query} = require('../../../../../../common/project-permissions');
const storage = path.resolve(__dirname, '../../../../../../sdb');
function capabilities(identity) {
  const type = identity && identity.userType;
  const manager = type === '02' || type === '05';
  return {userType:type, canOperateAllProjects:manager, canManageSystemConfig:type === '02', canDeleteNode:type === '02', canManageLoadBalancer:manager, canManageRedundancy:manager};
}
function access(identity, project) {
  if (!identity || !['02','03','05'].includes(identity.userType)) return false;
  if (project.tenantId !== undefined && String(project.tenantId) !== String(identity.tenantId)) return false;
  if (Number(project.projectType) === 10) return capabilities(identity).canManageLoadBalancer;
  if (capabilities(identity).canOperateAllProjects) return true;
  if (project.isLoadApp || !project.projectId) return false;
  try {
    return query(storage, identity.tenantId, identity.userId, [{projectType:Number(project.projectType),projectId:project.projectId}])[0].hasProjectPermission;
  } catch { return false; }
}
function annotate(identity, data, inheritedType, grants = new Map()) {
  if (Array.isArray(data)) return data.map(item => annotate(identity,item,inheritedType,grants));
  if (!data || typeof data !== 'object') return data;
  const copy = {...data};
  const projectType = copy.projectType ?? copy.groupType ?? inheritedType;
  if (copy.projectId !== undefined && (projectType !== undefined)) {
    const key = JSON.stringify([copy.tenantId ?? identity.tenantId,projectType,copy.projectId,!!copy.isLoadApp]);
    if (!grants.has(key)) grants.set(key,access(identity,{...copy, projectType}));
    copy.canOperate = grants.get(key);
    copy.permissionReason = copy.canOperate ? 'ALLOWED' : 'NOT_GRANTED';
  }
  for (const key of Object.keys(copy)) if (Array.isArray(copy[key]) || (copy[key] && typeof copy[key] === 'object')) copy[key] = annotate(identity,copy[key],projectType,grants);
  return copy;
}
module.exports = {capabilities, access, annotate};
// end
