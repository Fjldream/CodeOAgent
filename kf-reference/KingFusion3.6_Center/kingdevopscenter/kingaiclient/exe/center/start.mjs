// modified by jinlong.feng at 2026-12-02 智能客户端现场接入
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createDevelopment } from '../src/services.mjs';
import { createStore, ClientError, readJson, resourceKey } from '../src/project-store.mjs';
import { createNode } from '../src/node-app.mjs';
import { listen, serveFile } from '../src/http.mjs';
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
import {createModelCatalog} from '../src/model-catalog.mjs';
// end
import { buildCenterClient } from './build.mjs';
import { recentEvents } from './event-records.mjs';
import { fieldReader } from './field-data.mjs';
// modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
import { createKfReader } from './kf-request.mjs';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import { createProjectAccess, kfRoleIds } from './project-access.mjs';
// end

const settings = readJson(process.argv[2]);
const directory = fileURLToPath(new URL('./',import.meta.url));
const WebSocket = createRequire(import.meta.url)(settings.wsLibrary);
// modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
const call = createKfReader(settings);
// end
async function authorize(req) {
  // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
  const token = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || '')?.[1] ||
    (req.url?.startsWith('/api/ai-client/native/') && req.headers.token);
  // end
  if (!token || token.length > 16384) throw new ClientError(401,'请登录 KF 开发中心。');
  const user = await call(token,'/api/user/userInfo');
  // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
  const acceptedTypes = /^\/api\/ai-client\/model-catalog(?:[/?]|$)/.test(req.url) ? ['01','02','03','05'] : ['02','03','05'];
  if (!user || !acceptedTypes.includes(user.userType) || !Number.isSafeInteger(Number(user.userId)) || Number(user.userId) <= 0) throw new ClientError(403,'需要 KF 开发账号。');
  // end
  if (!user.tenantId) throw new ClientError(403,'无法确定账号租户。');
  // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  return {token,userName:user.userName || '',userId:String(user.userId),userType:user.userType,roleIds:kfRoleIds(user),tenant:resourceKey(String(user.tenantId)),admin:['02','05'].includes(user.userType)};
// end
  // end
}
// modified by jinlong.feng at 2026-12-02 智能客户端运维调度
import { resolveTarget, sendToNode } from './node-dispatch.mjs';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
import { createBindingCatalog } from './binding-catalog.mjs';
const bindingCatalog = createBindingCatalog(settings, WebSocket, call);
const readField = fieldReader(settings, WebSocket, call);
// end
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
const engineeringStore = createStore(settings.projects, {sdbRoot: settings.sdbRoot});
// end
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
// modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
import { createNativePublication, fileServerRegistration, fileServerWithdrawal } from './native-publication.mjs';
// end
const nativePublication = settings.nativePublication && createNativePublication({
  sdbRoot: settings.sdbRoot,
  solution: readJson(settings.nativePublication.commonConfig).solutions,
  register: fileServerRegistration(settings.nativePublication.fileServerOrigin),
  // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
  unregister: fileServerWithdrawal(settings.nativePublication.fileServerOrigin),
  // end
  groupName: (actor, id) => center.projectAccess.groupName(actor,id),
  sources: async (actor, bindings) => {
    const { freezeRuntimeSources } = await import('../runtime/freeze-sources.mjs');
    return freezeRuntimeSources(actor, bindings, bindingCatalog);
  },
});
// end
// modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
import { createProjectRedeployment } from './project-redeployment.mjs';
// end
const center = {
  // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
  // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
  redeployment: createProjectRedeployment(call),
  // end
  nativePublication,
  runtimeDirectory: actor => call(actor.token, '/api/user/userList'),
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
  projectAccess:settings.sdbRoot && createProjectAccess(settings.sdbRoot,engineeringStore,actor => call(actor.token,'/api/user/userList')),
  // end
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
    // modified by jinlong.feng at 2026-12-11 实时点位按点订阅
    if (path === '/api/ai-client/point-stream.js') { serveFile(res,directory,'point-stream.js'); return true; }
    // end
    if (path === '/api/ai-client/history-bridge.js') { serveFile(res,directory,'history-bridge.js'); return true; }
    // end
    if (!/^\/api\/ai-client\/runtime\/[\w-]+\/$/.test(path)) return false;
// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; frame-src 'self' blob:; connect-src 'self' blob: data:; frame-ancestors 'self'; base-uri 'none'");
// end
// end
    serveFile(res,directory,'runtime.html'); return true;
  },
  installed(active) {
    return {...active.deployment, html:readFileSync(join(active.directory,'site','index.html'),'utf8')};
  },
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
  async snapshot(actor,active,track) {
// end
    const bindings = readJson(join(active.directory,'bindings.json'));
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
    const data = bindings.schema === 2 ? await bindingCatalog.read(actor,bindings,track) : await readField(actor.token,bindings,track);
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
    const events = Object.hasOwn(bindings,'liveAlarmSource') ? data.events : bindings.alarm ? recentEvents(dirname(dirname(active.directory)), bindings.alarm, data.events) : [];
// end
    // end
    return {...data, events, mode:'kf', name:readJson(join(active.directory,'project.json')).name, ...active.deployment};
  },
};
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
const models = createModelCatalog(join(settings.projects, 'model-settings'), process.env);
const service = createDevelopment({store:engineeringStore, node:createNode(settings.apps), authorize, build:buildCenterClient, models, center});
// end
// end
await listen(service,settings.port);
console.log('KF smart client ready on loopback port '+settings.port);
// end
