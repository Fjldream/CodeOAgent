// modified by jinlong.feng at 2026-12-02 智能客户端现场接入
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createStore, ClientError } from '../src/project-store.mjs';
import { createNode } from '../src/node-app.mjs';
import { createDevelopment } from '../src/services.mjs';
import { listen } from '../src/http.mjs';

test('智能工程按租户和创建者隔离，读取、保存、部署、运行与快照共用同一权限边界', async t => {
  const root = await mkdtemp(join(tmpdir(),'kf-smart-auth-'));
  const users = {
    owner:{tenant:'one',userId:'1'}, other:{tenant:'one',userId:'2'},
    admin:{tenant:'one',userId:'3',admin:true}, external:{tenant:'two',userId:'3',admin:true},
  };
  // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
  let finishEdit, markStarted;
  const editStarted = new Promise(resolve => { markStarted = resolve; });
  const editFinished = new Promise(resolve => { finishEdit = resolve; });
  t.after(finishEdit);
  // end
  const service = createDevelopment({
    // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
    async generateEdit() { markStarted(); await editFinished; return {message: '已完成'}; },
    // end
    store:createStore(join(root,'projects')), node:createNode(join(root,'apps')),
    async authorize(req) {
      const user = users[req.headers.authorization];
      if (!user) throw new ClientError(401,'需要登录');
      return user;
    },
    // modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理
    center:{serveShell:()=>false,bindingCatalog:{resolve:async (_actor,bindings)=>({bindings})},defaultBindings:{
    // end
      pressure:{source:'rt',tag:'p',label:'压力',unit:'kPa',alias:'pressure'},
      alarm:{serverId:'alarm',tagId:'p-1',tag:'p',alias:'alarm'},
    }},
  });
  t.after(async () => { await new Promise(resolve => { service.close(resolve); service.closeAllConnections(); }); await rm(root,{force:true,recursive:true}); });
  const base = await listen(service,0) + '/api/ai-client/projects';
  const request = (user, suffix = '', method = 'GET', data) => fetch(base + suffix, {method,headers:{Authorization:user,'Content-Type':'application/json'},body:data&&JSON.stringify(data)});
  const created = await request('owner','','POST',{name:'供水站'});
  assert.equal(created.status,201);
  const project = await created.json(), path = '/' + project.projectId;
  assert.equal((await request('owner',path)).status,200);
  // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
  assert.equal((await request('admin',path)).status,404);
  // end
  for (const account of ['other','external']) {
    assert.deepEqual(await (await request(account)).json(),[]);
    for (const [suffix,method] of [['','GET'],['','PUT'],['/deploy','POST'],['/installed','GET'],['/snapshot','POST']]) {
      assert.equal((await request(account,path+suffix,method)).status,404);
    }
  }
  assert.equal((await request('anonymous')).status,401);
  // modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理
  const blank = await (await request('owner','','POST',{name:'目录测试',template:'blank'})).json();
  const blankPath = '/' + blank.projectId;
  const draft = await (await request('owner',blankPath)).json();
  assert.equal(draft.capabilities.sourceTree,true);
  const snapshot = {revision:draft.revision,files:draft.files,folders:['src/empty'],bindings:draft.bindings};
  assert.equal((await request('other',blankPath+'/source-tree','PUT',snapshot)).status,404);
  assert.equal((await request('owner',blankPath+'/source-tree','PUT',snapshot)).status,200);
  assert.deepEqual((await (await request('owner',blankPath)).json()).folders,snapshot.folders);
  assert.equal((await request('owner',blankPath+'/source-tree','PUT',snapshot)).status,409);
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
  const target = await (await request('owner','','POST',{name:'删除验证',description:'验收说明',groupId:'qa',template:'blank'})).json();
  const selected = '/' + target.projectId;
  assert.equal(target.description,'验收说明');
  const remove = {confirm:true, groupId:'qa', revision:target.revision};
  for (const who of ['external','other']) assert.equal((await request(who,selected,'DELETE',remove)).status,404);
  assert.equal((await request('owner',selected,'DELETE',{...remove,confirm:false})).status,400);
  assert.equal((await request('owner',selected,'DELETE',{...remove,groupId:'default'})).status,404);
  assert.equal((await request('owner',selected,'DELETE',{...remove,revision:blank.revision})).status,409);
  const opened = await (await request('owner',selected)).json();
  const chat = request('owner',selected+'/chat','POST',{revision:target.revision,message:'处理中',file:'src/App.vue',source:opened.files['src/App.vue']});
  await editStarted;
  try { assert.equal((await request('owner',selected,'DELETE',remove)).status,409); }
  finally { finishEdit(); }
  assert.equal((await chat).status,200);
  assert.deepEqual(await (await request('owner',selected,'DELETE',remove)).json(),{projectId:target.projectId,deleted:true});
  assert.equal((await request('owner',selected,'DELETE',remove)).status,200);
  assert.equal((await request('owner',selected)).status,404);
  assert.equal((await request('owner',selected,'PUT',{revision:target.revision,name:'旧页保存'})).status,404);
  assert.equal((await (await request('owner')).json()).some(row=>row.projectId === target.projectId),false);
  assert.equal((await request('owner',blankPath)).status,200);
  // end
});
// end
