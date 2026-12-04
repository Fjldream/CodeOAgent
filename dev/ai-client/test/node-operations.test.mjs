// modified by jinlong.feng at 2026-12-02 智能客户端运维调度
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore, publish } from '../src/project-store.mjs';
import { createNode } from '../src/node-app.mjs';
import { createDevelopment } from '../src/services.mjs';
import { body, http, json, listen } from '../src/http.mjs';
import { executeOnNode, resolveTarget, sendToNode } from '../center/node-dispatch.mjs';

// modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
test('按节点签收命令，旧回执、跨工程账号和错误节点被拒绝，部署最新内容保留停止状态', async t => {
// end
  const root = await mkdtemp(join(tmpdir(),'kf-ops-'));
  const store = createStore(join(root,'projects')), node = createNode(join(root,'node'));
  const settings = {nodeId:'n1',nodeAddress:'127.0.0.1',nodeSocket:join(root,'node.sock')};
  const worker = http(async (req,res) => json(res, executeOnNode(settings,store,node,await body(req))));
  await new Promise(resolve => worker.listen(settings.nodeSocket,resolve));
  const resources = async () => ({nodeResource:[{nodeId:'n1',address:'127.0.0.1',nodeStatus:'running'}]});
  // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
  const service = createDevelopment({store,node,build: (...args) => build(...args),authorize:req => ({userId:req.headers.authorization,tenant:'t1'}),
    // end
    center:{serveShell:()=>false, installed:active=>active.deployment, operations:{
      nodeId:'n1',target:(actor,selected)=>resolveTarget(resources,settings,actor,selected),
      send:command=>sendToNode(settings.nodeSocket,command),
    }}});
  t.after(async () => {
    for (const server of [service,worker]) await new Promise(resolve => {server.close(resolve);server.closeAllConnections();});
    await rm(root,{force:true,recursive:true});
  });
  const bindings={pressure:{source:'rt',tag:'p',label:'压力',unit:'kPa',alias:'p'},alarm:{serverId:'am',tagId:'id',tag:'p',alias:'a'}};
  const project = store.create('t1','station','供水站',bindings,'default','owner');
  const build = async (_,site) => { await mkdir(site); await writeFile(join(site,'index.html'),'<p>供水站</p>'); };
  const one = await publish(store,'t1','station',project.revision,build);
  const base = await listen(service,0) + '/api/ai-client/';
  const endpoint='ops/nodes/n1/apps';
  const query=(path, data, user='owner')=>fetch(base+path,{method:data?'POST':'GET',headers:{Authorization:user,'Content-Type':'application/json'},body:data && JSON.stringify(data)});
  const send=(action,data,user)=>query(endpoint+'/station/'+action,data,user);
  const state=async response => { assert.equal(response.status,200);return response.json(); };
  assert.equal((await query('ops/nodes/n2/apps')).status,404);
  assert.deepEqual((await state(await query(endpoint,undefined,'other'))).apps,[]);
  assert.equal((await send('deploy',{expected:null,expectedCommand:null,releaseId:one.releaseId},'other')).status,404);
  // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
  const first=await state(await send('deploy',{expected:null,expectedCommand:null}));
  assert.equal(first.releaseId,one.releaseId);
  // end
  assert.equal(first.nodeId,'n1'); assert.equal(first.status,'running');
  const stop=await state(await send('stop',{expected:first.releaseId,expectedCommand:first.commandId}));
  assert.equal(stop.status,'stopped');
  assert.equal((await query('projects/station/installed')).status,409);
  assert.equal((await query('projects/station/snapshot',{})).status,409);
  assert.equal((await send('start',{expected:first.releaseId,expectedCommand:first.commandId})).status,409);
  // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
  const two = await publish(store,'t1','station',project.revision,build);
  assert.equal((await send('deploy',{expected:first.releaseId,expectedCommand:stop.commandId,releaseId:one.releaseId})).status,409);
  const next=await state(await query('projects/station/deploy',{expected:first.releaseId}));
  assert.equal(next.status,'stopped');
  assert.equal(next.releaseId,two.releaseId);
  assert.equal((await send('rollback',{expected:next.releaseId,expectedCommand:next.commandId})).status,404);
  await state(await send('start',{expected:next.releaseId,expectedCommand:next.commandId}));
  // end
  assert.equal((await query('projects/station/installed')).status,200);
  assert.equal(store.read('t1','station').revision,project.revision);
  // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
  const saved = store.save('t1', 'station', project.revision, {name:'供水站试点'});
  const expected = {revision:saved.revision, expectedReleaseId:two.releaseId};
  // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
  assert.equal((await query('projects/station/update', expected)).status, 409);
  const change = await query('projects/station/update', {...expected, redeploy:true});
  // end
  assert.equal(change.status, 201);
  const changed = await change.json();
  assert.equal((await (await query('projects')).json())[0].status, 'updated');
  assert.equal((await query('projects/station/unpublish', expected)).status, 409);
  assert.equal((await query('projects/station/unpublish', {...expected,expectedReleaseId:changed.releaseId})).status, 200);
  assert.equal((await (await query('projects')).json())[0].status, 'unPublished');
  assert.equal((await query('projects/station/installed')).status, 200);
  assert.equal(node.read('t1','station').deployment.releaseId, changed.releaseId);
  assert.equal((await query('projects/station/deploy', {expected:two.releaseId})).status, 409);
  // end
  await assert.rejects(resolveTarget(async()=>({nodeResource:[]}),settings,{},'n1'),{status:404});
  await assert.rejects(resolveTarget(async()=>({nodeResource:[{nodeId:'n1',address:'127.0.0.1',nodeStatus:'stopped'}]}),settings,{},'n1'),{status:409});
});
// end
