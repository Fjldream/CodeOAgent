// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import {readFileSync} from 'node:fs';
import {createServer as createSecureServer} from 'node:https';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {ClientError} from '../src/project-store.mjs';
import {createInstanceHost,loadInstance} from './host.mjs';
import {initializeIdentity} from './native-identity.mjs';
import {runtimeData} from './data.mjs';

// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import {gatewayReader} from './gateway-reader.mjs';
export {gatewayReader};
// end
export async function start(exe,projectDirectory) {
  if (!projectDirectory) throw Error('缺少 KF 节点提供的部署工程路径。');
  const root = resolve(exe,'../../..');
  const instance = loadInstance(projectDirectory);
  const port = Number(instance.config.expose?.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('无效的 KF 运行端口。');
  const native = join(root,'kingexedb','kingclient','exe');
  const require = createRequire(join(native,'index.js'));
  const options = require('./config/config_server.json');
  const base = new URL(instance.config.kingGateWay.host);
  if (!['https:','http:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) throw Error('KF 网关地址无效。');
  const readGateway = gatewayReader(exe,base);
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
  const refreshUrl = new URL(base);
  refreshUrl.pathname = base.pathname.replace(/\/$/,'') + '/user/tokenRefresh';
  const identity = await initializeIdentity(instance,root,async (accessToken,refreshToken) => {
    const response = await readGateway(refreshUrl,accessToken,{refresh_token:refreshToken});
    if (response.status >= 500) throw new ClientError(503,'KF 认证服务暂不可用。');
    const reply = await response.json();
    if (!response.ok || reply.errorCode !== 0 || !reply.data?.access_token)
      throw new ClientError(401,'运行登录已失效，请重新登录。');
    return reply.data;
  });
// end
  const discover = async (token,name)=>{
    // The clientName in the native serviceDiscovery request is the project name.
    const url = new URL(base);
    url.pathname = base.pathname.replace(/\/$/,'')+'/ops/accessURL';
    url.search = new URLSearchParams({appName:name,clientName:instance.project.name}).toString();
    const response = await readGateway(url,token);
    if ([401,403].includes(response.status)) throw new ClientError(403,'运行账号无权发现目标数据源。');
    if (!response.ok) throw new ClientError(502,'KF 服务发现暂不可用。');
    const result = await response.json();
    if (result.errorCode !== 0 || !result.data) throw new ClientError(503,'目标 App 尚未登记或不可访问。');
    return result.data;
  };
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  async function permitOperation(token,target) {
    const grant = await readGateway(new URL('/api/project/permissions',base),token,
      {projects:[{projectId:target.projectId,projectType:target.projectType}]});
    if (!grant.ok) throw new ClientError(grant.status === 401 ? 401 : 403,'无法确认 KF 来源权限。');
    const reply = await grant.json();
    if (reply.errorCode !== 0 || !reply.data?.items?.some(item=>item.projectId === target.projectId &&
        Number(item.projectType) === target.projectType && item.hasProjectPermission === true))
      throw new ClientError(403,'当前运行账号无权调用该工程。');
    const resources = await readGateway(new URL('/opscenter/api/v1/opsResourceData',base),token);
    if (!resources.ok) throw new ClientError(403,'无法确认 KF 运行实例权限。');
    const inventory = await resources.json();
    if (!inventory.data?.appResource?.some(app => app.appId === target.appId && app.projectId === target.projectId &&
        app.appName === target.appName && app.canOperate === true && Number(app.projectType) === target.projectType))
      throw new ClientError(403,'当前运行账号无权使用登记的实例。');
    return reply.data.items.find(item=>item.projectId === target.projectId && Number(item.projectType) === target.projectType && item.hasProjectPermission === true);
  }
  const data = runtimeData({...instance,discover,permitOperation,WebSocket:require('ws')});
// end
  // modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
// modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
  const host = createInstanceHost(instance,identity,data);
// end
  // end
  const listener = options.http_type === 'https' ? createSecureServer({
    key:readFileSync(resolve(native,options.ssl_key)),cert:readFileSync(resolve(native,options.ssl_cert)),
  },host.listeners('request')[0]) : host;
  await new Promise((resolve,reject)=>{listener.once('error',reject);listener.listen(port,resolve);});
  global.logger.log('info','KF 智能客户端运行实例就绪 '+instance.appId+' '+instance.releaseId);
  return listener;
}
// end
