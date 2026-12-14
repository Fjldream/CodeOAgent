// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
import {readFileSync} from 'node:fs';
import {pointStreamType,servePointStream} from '../src/point-stream.mjs';
// end
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {body, http, json, serveFile} from '../src/http.mjs';
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import {exportTable,printableTable} from '../src/report-host.mjs';
// end
// modified by jinlong.feng at 2026-12-11 专用数据源与终端能力
import {terminalMailbox} from '../src/terminal-inbox.mjs';
// end
import {runtimeFiles} from '../src/runtime-files.mjs';
// end
import {ClientError, readJson, resourceKey, revisionKey, verifiedRelease} from '../src/project-store.mjs';
// modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
import {renderLoginPage} from '../src/login-page.mjs';
// end
// end

const shell = fileURLToPath(new URL('./',import.meta.url));
const shared = fileURLToPath(new URL('../center/',import.meta.url));
export function loadInstance(path) {
  const directory = resolve(path);
  const appRoot = dirname(directory);
  const appId = resourceKey(basename(appRoot));
  const projectId = resourceKey(basename(dirname(appRoot)));
  if (basename(directory) !== 'project' || basename(dirname(dirname(appRoot))) !== 'kingaiclient') throw Error('无效的 KF 智能客户端实例目录。');
  const header = readJson(join(appRoot,'project.json'));
  const config = readJson(join(directory,'externalconfig.json'));
  const releasePath = join(directory,'release');
  const release = verifiedRelease(releasePath);
  const project = readJson(join(releasePath,'project.json'));
  const tenant = resourceKey(String(config.tenant?.tenantId || ''));
  if (header.guid !== projectId || release.projectId !== projectId || project.projectId !== projectId || release.tenant !== tenant) {
    throw Error('节点实例、租户与冻结工程身份不一致。');
  }
  for (const name of ['authManager.json','runtime-sources.json']) {
    if (!release.files.some(([file])=>file === name)) throw Error('冻结版本缺少 '+name);
  }
  const sourceDirectory = readJson(join(releasePath,'runtime-sources.json'));
  const policy = readJson(join(releasePath,'authManager.json'));
  if (sourceDirectory.schema !== 1 || !Array.isArray(sourceDirectory.variables) ||
      policy.currentAuth !== 1 || !Array.isArray(policy.roleResourceList)) throw Error('不支持的运行来源或访问权限格式。');
  return {directory,appRoot,appId,projectId,tenant,config,project,policy,sources:sourceDirectory,
    // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
    loginAppearance:release.files.some(([name])=>name==='login-appearance.json') ? readJson(join(releasePath,'login-appearance.json')) : undefined,
    // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
    loginPage:release.files.some(([name])=>name==='login-page.json') ? readJson(join(releasePath,'login-page.json')) : undefined,
    // end
    // end
    releaseId:revisionKey(release.releaseId),bindings:readJson(join(releasePath,'bindings.json')),
    html:readFileSync(join(releasePath,'site','index.html'),'utf8')};
}

// modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
// modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
// modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
function loginDocument(appearance,page) {
// end
// end
// end
  const template = readFileSync(join(shell,'index.html'),'utf8');
// modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
  try {
    const artwork = readFileSync(join(shell, 'login-fold.jpg')).toString('base64');
    // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
    // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
    return renderLoginPage(template,appearance,'data:image/jpeg;base64,' + artwork,page);
    // end
    // end
// end
  } catch (error) {
    // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
    // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
    if (error.code === 'ENOENT') return renderLoginPage(template,appearance,'',page);
    // end
    // end
    throw error;
  }
}

// modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
export function createInstanceHost(instance, identity, data) {
// end
  let loginPage;
// end
  const {appId,projectId,releaseId} = instance;
  const metadata = {appId,projectId,releaseId};
  return http(async (req,res,url)=>{
    const route = url.pathname;
    if (req.headers['x-kf-app-id'] !== undefined && req.headers['x-kf-app-id'] !== appId) throw new ClientError(409,'节点端口与请求的运行 App 不一致。');
    if (req.method === 'GET' && route === '/health') {
      const peer = req.socket.remoteAddress;
      if (!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(peer)) throw new ClientError(403,'仅支持本机健康检查。');
      return json(res,{ok:true,appId,releaseId});
    }
    if (req.method === 'GET') {
      if (route === '/' || route === '/index.html') {
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
        res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; frame-src 'self' blob:; connect-src 'self' blob: data:; frame-ancestors 'self'; base-uri 'none'");
// end
        // modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
// modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
        // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
        // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
        loginPage ??= loginDocument(instance.loginAppearance,instance.loginPage);
        // end
        // end
// end
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
        return res.end(loginPage);
        // end
      }
      // modified by jinlong.feng at 2026-12-11 实时点位按点订阅
      if (route === '/point-stream.js') return serveFile(res,shared,'point-stream.js');
      // end
      if (route === '/runtime.js') return serveFile(res,shell,'runtime.js');
      if (route === '/history-bridge.js') return serveFile(res,shared,'history-bridge.js');
      if (route === '/cryptico.js') return serveFile(res,identity.browserCrypto,'cryptico.js');
      if (route === '/getpublickeystring') return json(res,await identity.publicKey());
    }
    if (req.method === 'POST' && route === '/login') return json(res,await identity.login(req,await body(req,8192)));
    if (req.method === 'POST' && route === '/logout') return json(res,await identity.logout(req));
    if (route === '/installed' && req.method === 'GET') {
      await identity.authorize(req);
      return json(res,{...metadata,html:instance.html});
    }
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
    if (req.method === 'POST' && route === '/operation') {
      const actor = await identity.authorize(req);
      const query = await body(req,524288);
      if (!['downloadTable','printTable','uploadProjectFile'].includes(query.operation) && Buffer.byteLength(JSON.stringify(query))>32768) throw new ClientError(413,'操作请求过大。');
      if (query.revision !== releaseId) throw new ClientError(409,'运行版本已变化。');
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
      if (query.operation === 'hostAccountCredential') return json(res,{value:await identity.credential(actor,query.args),appId,revision:releaseId});
      if (query.operation === 'manageDirectory') return json(res,{value:await identity.manageDirectory(actor,query),appId,revision:releaseId});
      if (query.operation === 'identityDirectory') {
        return json(res,{value:await identity.directory(actor,query.args?.kind),appId,revision:releaseId});
      }
      if (query.operation === 'projectAccess') {
        const admin=['01','02'].includes(actor.userType);
        const roles=(instance.policy?.roleResourceList || []).filter(role=>role.status!==false &&
          (admin || role.user?.some(id=>String(id)===String(actor.userId))));
        return json(res,{appId,revision:releaseId,value:roles.map(role=>({id:role.id,name:role.name,resources:role.resourceAuthInfo || []}))});
      }
      // modified by jinlong.feng at 2026-12-11 专用数据源与终端能力
      if (query.operation === 'terminalInbox' || query.operation === 'terminalSend') {
        const value = terminalMailbox(instance.appRoot,instance.project,actor,query);
        return json(res,{value,appId,revision:releaseId});
      }
      // end
      if (query.operation === 'onlineCount') return json(res,{value:await identity.onlineCount(actor.token),appId,revision:releaseId});
      if (['loginHistory','appLoginHistory'].includes(query.operation)) {
        const limit=query.args?.limit;
        if (!Number.isInteger(limit) || limit<1 || limit>100) throw new ClientError(400,'每次可查 1 至 100 条登录记录。');
        return json(res,{value:query.operation==='appLoginHistory' ? await identity.appHistory(actor,limit) : await identity.history(actor.userId,limit),appId,revision:releaseId});
      }
      const value = query.operation === 'printTable' ? printableTable(query.args || {}) : query.operation === 'downloadTable' ? await exportTable(query.args || {}) : query.operation === 'currentUser' ? {id:String(actor.userId),name:actor.userName || '',type:actor.userType || ''} : ['files','downloadProjectFile','uploadProjectFile'].includes(query.operation) ? runtimeFiles(instance.appRoot,actor.userId,query.operation === 'uploadProjectFile' ? {...query.args,action:'upload'} : query.operation === 'downloadProjectFile' ? {action:'download',path:query.args?.path} : query.args)
        // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
        : await data.invoke(actor.token,query,actor.userName,actor.userId);
        // end
// end
      return json(res,{value,appId,revision:releaseId});
    }
// end
    if (req.method !== 'POST' || !['/snapshot','/history','/alarm-history'].includes(route)) throw new ClientError(404,'没有此运行接口。');
    // modified by jinlong.feng at 2026-12-11 实时点位按点订阅
    if (route === '/snapshot' && req.headers.accept === pointStreamType) {
      return servePointStream(res,async track => {
        const actor = await identity.authorize(req);
        return {...await data.snapshot(actor.token,track),...metadata,mode:'kf',name:instance.project.name};
      });
    }
    // end
    const actor = await identity.authorize(req);
    if (route === '/snapshot') return json(res,{...await data.snapshot(actor.token),...metadata,mode:'kf',name:instance.project.name});
    const query = await body(req,4096);
    if (query.revision !== releaseId) throw new ClientError(409,'运行 App 已切换版本，请重新打开。');
    const result = route === '/history' ? await data.history(actor.token,query) : await data.alarmHistory(actor.token,query);
    return json(res,{...result,appId,revision:releaseId});
  });
}
// end
