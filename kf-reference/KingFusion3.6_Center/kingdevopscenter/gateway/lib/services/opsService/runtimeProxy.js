// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const net = require('net');
const ops = path.resolve(__dirname, '../../../../kingopsserver/exe/data');
function read(file) {
  return JSON.parse(fs.readFileSync(path.join(ops, file), 'utf8'));
}
function findNode(appId) {
  const apps = read('app_base_manane.json').appsBaseInfo.filter(app => app.appId === appId && Number(app.projectType) === 7);
  if (apps.length !== 1) return null;
  const app = apps[0];
  if (Number(app.appDeployStatus) !== 1 || !['running','1'].includes(String(app.appStatus))) return null;
  const owners = read('node_pro_app.json').nodeProAPPs.filter(row => row.appPros.some(ref => ref.appId === appId));
  if (owners.length !== 1) return null;
  const node = read('node_manage.json').nodeHome.nodes.find(row => row.nodeId === owners[0].nodeId && row.tenantId === app.tenantId);
  const port = Number(app.port);
  if (!node || !net.isIP(node.address) || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return {hostname: node.address, port};
}
module.exports = function runtimeProxy(req, res) {
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  const match = /^\/([a-zA-Z0-9_-]{1,64})(\/|\/(?:getpublickeystring|cryptico\.js|runtime\.js|history-bridge\.js|installed|snapshot|history|alarm-history|operation|login|logout|health))$/.exec(req.url);
  if (match?.[2] === '/operation' && req.method !== 'POST') return res.sendStatus(405);
// end
  if (!match || !['GET', 'POST'].includes(req.method)) return res.sendStatus(404);
  let target;
  try { target = findNode(match[1]); } catch { return res.sendStatus(503); }
  if (!target) return res.sendStatus(404);
  const transport = (require('../../../config/config_app').appPort.AIClientRuntimeProtocol || 'http') === 'https' ? https : http;
  const headers = {'Accept-Encoding': 'identity', 'X-KF-App-Id': match[1]};
  for (const key of ['authorization', 'content-type', 'content-length', 'user-agent']) if (req.headers[key]) headers[key] = req.headers[key];
  const forwarding = transport.request({...target, path: match[2], method: req.method, headers}, reply => {
    for (const key of ['content-type','content-security-policy','x-content-type-options','cache-control']) {
      if (reply.headers[key]) res.setHeader(key, reply.headers[key]);
    }
    res.statusCode = reply.statusCode;
    reply.on('error', () => res.destroy());
    reply.pipe(res);
  });
  forwarding.setTimeout(30000, () => forwarding.destroy());
  forwarding.on('error', () => res.headersSent ? res.destroy() : res.sendStatus(502));
  res.on('close', () => forwarding.destroy());
  req.pipe(forwarding);
};
// end
