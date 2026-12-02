// modified by jinlong.feng at 2026-11-09 运维中心权限改造
'use strict';
const http = require('http');
const path = require('path');
const {query} = require('../../../../../common/project-permissions');
const oauth = require('../oauthService');
const {appPort} = require('../../../config/config_app');
const contexts = new Map();
const storage = path.resolve(__dirname, '../../../../../sdb');
function allowed(identity, projectId) {
  if (['02','05'].includes(identity.userType)) return true;
  return identity.userType === '03' && query(storage, identity.tenantId,identity.userId,[{projectType:2,projectId}])[0].hasProjectPermission;
}
function resources(token) {
  return new Promise((resolve,reject) => {
    const request = http.get({hostname:'localhost',port:appPort.OpsCenter,path:'/api/v1/opsResourceData',headers:{Authorization:'Bearer '+token}}, response => {
      let body = '';
      response.on('data', chunk => {body += chunk;if(body.length > 8*1024*1024) request.destroy(new Error('资源响应过大'));});
      response.on('end',() => {try {const result=JSON.parse(body);if(response.statusCode !== 200 || result.code !== 0) throw new Error('资源查询失败');resolve(result.data);} catch(error){reject(error);}});
    });
    request.setTimeout(5000,()=>request.destroy(new Error('资源查询超时')));
    request.on('error',reject);
  });
}
async function check(clientId, packet, existing) {
  const token = packet.accessToken || (existing && existing.token || '').replace(/^Bearer /,'');
  if (!token) throw new Error('监视连接缺少用户身份');
  const identity = await oauth.userInfo(token);
  if (!identity || !identity.userId) throw new Error('监视用户身份无效');
  let context = contexts.get(clientId);
  if (packet.operation === 'connect_monitor') {
    const data = await resources(token);
    const msg = packet.msg || {};
    const nodes = new Set((data.nodeResource || []).filter(node => node.address === msg.ip).map(node => node.nodeId));
    const ids = new Set((data.nodeProApp || []).filter(node => nodes.has(node.nodeId)).flatMap(node => node.appPros.map(app => app.appId)));
    const matches = (data.appResource || []).filter(app => ids.has(app.appId) && app.appName === msg.appName && Number(app.projectType) === 2 && String(app.wsPort) === String(msg.port) && (!packet.projectId || app.projectId === packet.projectId));
    if (matches.length !== 1) throw new Error('监视目标与已部署工程不匹配');
    context = {token, projectId:matches[0].projectId, userId:identity.userId, tenantId:identity.tenantId};
  }
  if (!context || context.userId !== identity.userId || context.tenantId !== identity.tenantId || !allowed(identity,context.projectId)) throw new Error('没有此工程的监视权限');
  contexts.set(clientId,context);
}
async function recheck(clientId) {
  const context = contexts.get(clientId);
  if (!context) return true;
  try {const identity=await oauth.userInfo(context.token);return identity.userId === context.userId && identity.tenantId === context.tenantId && allowed(identity,context.projectId);} catch{return false;}
}
function remove(clientId) {contexts.delete(clientId);}
module.exports = {check,recheck,remove};
// end
