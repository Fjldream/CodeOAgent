// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const http = require('node:http');
const https = require('node:https');
const crypto = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');

const operations = new Set();
const keyPattern = /^[A-Za-z0-9_-]{1,128}$/;
const versionPattern = /^[a-f0-9]{32}$/;

async function exists(file) {
  try { await fs.access(file); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

function healthy(port, appId, releaseId, transport) {
  return new Promise(resolve => {
    const request = transport.client.get({host:'127.0.0.1', port, path:'/health', agent:false, ...transport.options}, response => {
      let body = '';
      response.on('data', chunk => {
        body += chunk;
        if (body.length > 4096) request.destroy(new Error('invalid health response'));
      });
      response.on('error', () => resolve(false));
      response.on('end', () => {
        try {
          const state = JSON.parse(body);
          resolve(response.statusCode === 200 && state.ok === true && state.appId === appId && state.releaseId === releaseId);
        } catch { resolve(false); }
      });
    });
    request.setTimeout(750, () => request.destroy(new Error('health timeout')));
    request.on('error', () => resolve(false));
  });
}

async function launch(control, pm2, app) {
  const project = control.getDeployDir(app, 'Project');
  const exe = control.getDeployDir(app, 'AppExe');
  const nativeExe = path.resolve(exe, '../../kingclient/exe');
  const config = JSON.parse(await fs.readFile(path.join(nativeExe,'config/config_server.json'),'utf8'));
  let transport = {client:http};
  if (config.http_type === 'https') {
    const certificate = await fs.readFile(path.resolve(nativeExe,config.ssl_cert));
    const pinned = new crypto.X509Certificate(certificate).fingerprint256;
    transport = {client:https,options:{ca:certificate,checkServerIdentity:(_host,peer) =>
      peer.fingerprint256 === pinned ? undefined : Error('实例证书不匹配')}};
  }
  const result = await pm2.pm2StartSync({
    name:app.appName, interpreter:control.getDeployDir(app, 'node'), script:'index.js',
    cwd:exe, args:[project, global.logRetainTime], disable_logs:true,
  });
  if (result.code !== 0) throw Error('智能客户端进程启动失败');
  for (let attempt = 0; attempt < 35; attempt++) {
    if (await healthy(Number(app.port), app.appId, app.projectVersion, transport)) return;
    await sleep(200);
  }
  await pm2.pm2StopSync(app.appName);
  throw Error('节点未确认智能客户端实例及运行版本');
}

async function stop(pm2, appName) {
  const processes = await pm2.pm2Describe(appName);
  if (!Array.isArray(processes)) throw Error('读取运行进程状态失败');
  if (processes.some(process => process.pm2_env?.status !== 'stopped')) {
    if ((await pm2.pm2StopSync(appName)).code !== 0) throw Error('停止智能客户端进程失败');
  }
}

function externalConfig(app, station) {
  return {
    expose:{port:Number(app.port)},
    runOptions:{protocol:station.gateway.startsWith('https://') ? 1 : 0},
    tenant:{tenantId:app.tenantId}, APPName:app.appName, appId:app.appId, projectId:app.projectId,
    projectVersion:app.projectVersion,
    kingGateWay:{host:station.gateway},
    opsProxy:{host:station.proxy},
    oauth:{client_id:station.oauth.clientId, client_secret:station.oauth.clientSecret},
    redis:{host:station.redisHost,pwd:station.redisPassword},
  };
}

async function deploy(control, app, appMng, pm2, station) {
  if (![app.tenantId, app.appId, app.projectId].every(value => value != null && keyPattern.test(String(value))) ||
      !versionPattern.test(app.projectVersion) || !Number.isInteger(Number(app.port)) ||
      Number(app.port) < 1 || Number(app.port) > 65535 || app.debug || app.isLoadApp) throw Error('无效的智能客户端实例');
  // Native project download uses a single file-transfer client inside the Node agent.
  if (operations.size) throw Error('节点正在处理智能客户端部署，请稍后重试');
  operations.add(app.appId);
  const active = path.dirname(control.getDeployDir(app, 'Project'));
  const previous = active + '.previous';
  let staging;
  let replaced = false;
  let hadActive = false;
  let wasRunning = false;
  let stopped = false;
  let former;
  try {
    if (await exists(previous)) {
      // Recovery after a process interruption between the two directory renames.
      if (!await exists(active)) await fs.rename(previous, active);
    }
    const oldIndex = appMng.findAppBaseById(app.appId);
    if (oldIndex !== -1) former = appMng.appsBaseInfo[oldIndex];
    if (former && (former.projectId !== app.projectId || String(former.tenantId) !== String(app.tenantId) ||
        former.appName !== app.appName || former.projectType !== 7)) throw Error('运行实例身份不匹配');
    if (appMng.findAppBaseByName(app.appName) !== oldIndex) throw Error('运行实例名称已占用');
    hadActive = await exists(active);
    const manifestFile = path.join(active,'project/release/manifest.json');
    if (hadActive && !await exists(manifestFile)) throw Error('实例目录需要核对');
    const installed = hadActive ? JSON.parse(await fs.readFile(manifestFile, 'utf8')) : null;
    if (installed && (String(installed.tenant) !== String(app.tenantId) || installed.projectId !== app.projectId)) throw Error('原部署工程身份不匹配');
    if (app.expectedVersion !== undefined && (installed?.releaseId ?? null) !== app.expectedVersion) throw Error('运行版本已变化，请刷新后重新部署');
    const processes = await pm2.pm2Describe(app.appName);
    if (!Array.isArray(processes) || (!former && processes.length)) throw Error('节点发现同名进程，部署已取消');
    wasRunning = processes.some(process => process.pm2_env?.status === 'online');
    if ((!wasRunning || Number(former?.port) !== Number(app.port)) && await control.checkPortsOcupied(Number(app.port))) throw Error('运行端口已占用');

    const exe = control.getDeployDir(app, 'AppExe');
    await fs.access(path.join(exe, 'index.js'));
    const { verifiedRelease } = await import(pathToFileURL(path.join(exe, 'lib/src/project-store.mjs')).href);
    await fs.mkdir(path.dirname(active),{recursive:true});
    staging = await fs.mkdtemp(active + '.incoming-');
    if (!await control.projectDownLoad.opsInterface.downloadProject(app, staging)) throw Error('发布版本下载失败');
    const release = verifiedRelease(path.join(staging, 'project/release'));
    if (release.projectId !== app.projectId || String(release.tenant) !== String(app.tenantId) || release.releaseId !== app.projectVersion) throw Error('下载的发布版本与部署命令不一致');
    await fs.writeFile(path.join(staging, 'project/externalconfig.json'), JSON.stringify(externalConfig(app, station)), {mode:0o600,flag:'wx'});

    if (wasRunning) { await stop(pm2, app.appName); stopped = true; }
    if (hadActive) {
      await fs.rm(previous,{force:true,recursive:true});
      await fs.rename(active, previous);
    }
    await fs.rename(staging, active);
    replaced = true;
    if (wasRunning) await launch(control, pm2, app);
    if (former) {
      former.setProjectVersion(app.projectVersion);
      former.setPort(app.port);
      former.setAppDeployStatus(1);
      appMng.save();
    } else {
      await appMng.createAppBase({...app,appDeployStatus:1,appStatus:0,expectedAppStatus:0}, (code) => {
        if (code !== 0) throw Error('登记运行实例失败');
      });
    }
    return {cmdStatus:2,message:'智能客户端已部署',appId:app.appId,releaseId:release.releaseId};
  } catch (error) {
    if (replaced && wasRunning) await stop(pm2, app.appName);
    if (replaced) await fs.rm(active,{recursive:true,force:true});
    if (hadActive && !await exists(active) && await exists(previous)) await fs.rename(previous, active);
    if (stopped && former) await launch(control,pm2,former);
    throw error;
  } finally {
    try { if (staging) await fs.rm(staging,{recursive:true,force:true}); }
    finally { operations.delete(app.appId); }
  }
}
module.exports = {deploy,launch,stop};
// end
