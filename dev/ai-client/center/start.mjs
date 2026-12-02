// modified by jinlong.feng at 2026-12-02 智能客户端现场接入
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createDevelopment } from '../src/services.mjs';
import { createStore, ClientError, readJson, resourceKey } from '../src/project-store.mjs';
import { createNode } from '../src/node-app.mjs';
import { listen, serveFile } from '../src/http.mjs';
import { configuredChat } from '../src/chat.mjs';
import { buildCenterClient } from './build.mjs';
import { recentEvents } from './event-records.mjs';
import { fieldReader } from './field-data.mjs';

const settings = readJson(process.argv[2]);
const directory = fileURLToPath(new URL('./',import.meta.url));
const WebSocket = createRequire(import.meta.url)(settings.wsLibrary);
async function call(token, path, payload) {
  const response = await fetch(new URL(path.startsWith('/opscenter/') ? path.slice('/opscenter'.length) : path, path.startsWith('/opscenter/') ? settings.opsOrigin : settings.gatewayOrigin), {
    method:payload ? 'POST' : 'GET', redirect:'error', signal:AbortSignal.timeout(6000),
    headers:{Authorization:'Bearer '+token, 'Content-Type':'application/json'},
    body:payload && JSON.stringify(payload),
  });
  const result = await response.json();
  if (response.status === 401 || result.errorCode === -103) throw new ClientError(401,'KF 登录失效。');
  if (!response.ok || Number(result.errorCode ?? result.code ?? -1) !== 0) throw new ClientError(403,'KF 未授权本次读取。');
  return result.data;
}
async function authorize(req) {
  const token = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || '')?.[1];
  if (!token || token.length > 16384) throw new ClientError(401,'请登录 KF 开发中心。');
  const user = await call(token,'/api/user/userInfo');
  if (!user || !['02','03','05'].includes(user.userType) || !Number.isSafeInteger(Number(user.userId)) || Number(user.userId) <= 0) throw new ClientError(403,'需要 KF 开发账号。');
  if (!user.tenantId) throw new ClientError(403,'无法确定账号租户。');
  return {token, userId:String(user.userId), tenant:resourceKey(String(user.tenantId)), admin:['02','05'].includes(user.userType)};
}
// modified by jinlong.feng at 2026-12-02 智能客户端运维调度
import { resolveTarget, sendToNode } from './node-dispatch.mjs';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
import { createBindingCatalog } from './binding-catalog.mjs';
const bindingCatalog = createBindingCatalog(settings, WebSocket, call);
const readField = fieldReader(settings, WebSocket, call);
// end
const center = {
  // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
  operations: settings.nodeSocket && {
    nodeId:resourceKey(settings.nodeId),
    target:(actor, selected) => resolveTarget(call, settings, actor, selected),
    send:command => sendToNode(settings.nodeSocket, command),
  },
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
  bindingCatalog,
  defaultBindings:settings.defaultBindings,
  // end
  serveShell(res,path) {
    // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
    if (path === '/api/ai-client/runtime.js') { serveFile(res,directory,'runtime.js'); return true; }
    if (path === '/api/ai-client/history-bridge.js') { serveFile(res,directory,'history-bridge.js'); return true; }
    // end
    if (!/^\/api\/ai-client\/runtime\/[\w-]+\/$/.test(path)) return false;
// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data:; frame-src 'self' blob:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'");
// end
    serveFile(res,directory,'runtime.html'); return true;
  },
  installed(active) {
    return {...active.deployment, html:readFileSync(join(active.directory,'site','index.html'),'utf8')};
  },
  async snapshot(actor,active) {
    const bindings = readJson(join(active.directory,'bindings.json'));
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
    const data = bindings.schema === 2 ? await bindingCatalog.read(actor,bindings) : await readField(actor.token,bindings);
    const events = bindings.alarm ? recentEvents(dirname(dirname(active.directory)), bindings.alarm, data.events) : [];
    // end
    return {...data, events, mode:'kf', name:readJson(join(active.directory,'project.json')).name, ...active.deployment};
  },
};
const service = createDevelopment({store:createStore(settings.projects), node:createNode(settings.apps), authorize, build:buildCenterClient, generateEdit:configuredChat(process.env), center});
await listen(service,settings.port);
console.log('KF smart client ready on loopback port '+settings.port);
// end
