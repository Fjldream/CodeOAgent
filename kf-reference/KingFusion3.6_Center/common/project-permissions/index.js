// modified by jinlong.feng at 2026-11-09 运维中心权限改造
'use strict';
const fs = require('fs');
const path = require('path');
const folders = ['kingcalculation', 'kingclient', 'kingioserver', 'kingdbconnector', 'kingalarm'];
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
folders[7] = 'kingaiclient';
// end
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
function permission(project, userId) {
  const identity = Number(userId);
  if (!Number.isSafeInteger(identity) || identity <= 0) return false;
  return Number(project.createBy) === identity || (Array.isArray(project.shareUserIds) && project.shareUserIds.some(id => Number(id) === identity));
}
function query(root, tenantId, userId, projects) {
  if (!validId(String(tenantId)) || !Number.isSafeInteger(Number(userId)) || Number(userId) <= 0) throw Object.assign(new Error('缺少可信用户身份'), {status:401});
  if (!Array.isArray(projects) || projects.length > 200 || !projects.every(item => item && validId(item.projectId) && Number.isInteger(item.projectType) && folders[item.projectType])) throw Object.assign(new Error('工程查询参数无效或超过200项'), {status:400});
  return projects.map(item => {
    let project;
    try {
      const canonicalRoot = fs.realpathSync(root);
      const file = path.join(canonicalRoot, String(tenantId), folders[item.projectType], item.projectId, 'project.json');
      // realpath prevents a project or tenant symlink escaping the authorized storage root.
      const expectedRoot = canonicalRoot;
      const actual = fs.realpathSync(file);
      if (!actual.startsWith(expectedRoot + path.sep) || actual !== path.resolve(file)) throw new Error('非法工程路径');
      project = JSON.parse(fs.readFileSync(actual, 'utf8'));
      if (project.guid !== item.projectId) throw new Error('工程ID不匹配');
    } catch (error) {
      return {...item, hasProjectPermission:false, reason:error.code === 'ENOENT' ? 'PROJECT_NOT_FOUND' : 'PERMISSION_SOURCE_UNAVAILABLE'};
    }
    const allowed = permission(project, userId);
    return {...item, hasProjectPermission:allowed, reason:allowed ? (Number(project.createBy) === Number(userId) ? 'CREATOR' : 'SHARED') : 'NOT_GRANTED'};
  });
}
function attachRoutes(config, root, type) {
  for (const name of ['/projectList', '/project', '/allProjects']) {
    const handler = config.get && config.get[name];
    if (!handler) continue;
    const handlers = Array.isArray(handler) ? handler : [handler];
    config.get[name] = [(req,res,next) => {
      const sendOk = res.sendOk.bind(res);
      res.sendOk = (data, ...args) => {
        const annotate = value => {
          if (Array.isArray(value)) return value.map(annotate);
          if (!value || typeof value !== 'object') return value;
          const copy = {...value};
          if (copy.guid && 'createBy' in copy) copy.hasProjectPermission = permission(copy, req.userInfo && req.userInfo.userId);
          for (const key of Object.keys(copy)) if (Array.isArray(copy[key])) copy[key] = copy[key].map(annotate);
          return copy;
        };
        return sendOk(annotate(data), ...args);
      };
      next();
    }, ...handlers];
  }
  config.post = config.post || {};
  config.post['/projectPermissions'] = [(req,res) => {
    try {
      const tenantId = req.headers.tenant_id;
      const userId = req.userInfo && req.userInfo.userId;
      const projects = req.body && req.body.projects;
      if (!Array.isArray(projects) || projects.some(item => item.projectType !== type)) return res.status(400).json({errorCode:400,message:'工程类型不匹配',data:null});
      res.sendOk({items:query(root, tenantId, userId, projects)});
    } catch(error) {res.status(error.status || 503).json({errorCode:error.status || 503,message:error.message,data:null});}
  }];
  return config;
}
module.exports = {permission, query, attachRoutes, validId, folders};
// end
