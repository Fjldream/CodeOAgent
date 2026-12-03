// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createBindingCatalog} from '../center/binding-catalog.mjs';
import {createDevelopment} from '../src/services.mjs';
import {createStore} from '../src/project-store.mjs';
import {projectSources} from '../src/project-sources.mjs';
import {listen} from '../src/http.mjs';

function site() {
  const allowed = new Set(['one','two','three']);
  const apps = [...allowed].map((projectId, i) => ({
    projectType:3, projectId, appId:'app-'+projectId, appName:i < 2 ? '同名来源' : '单点源',
    canOperate:true, port:16400+i,
  }));
  const tagReads = [];
  const catalog = createBindingCatalog({bindingSources:[], nodeId:'node', nodeAddress:'station'},null,
    async (token,path,body) => {
      assert.equal(token,'ordinary');
      if (path.endsWith('opsResourceData')) return {appResource:apps,
        nodeResource:[{nodeId:'node',address:'station'}],nodeProApp:[{nodeId:'node',appPros:apps}]};
      if (path.endsWith('getAllDataSource')) return apps.map((app,i) => ({guid:app.projectId,
        name:'源工程'+i,type:i < 2 ? 'KingSCADA4.0' : 'KingIOServer',
        config:{dataType:i < 2 ? ['实时','历史','报警'] : ['实时']}}));
      if (path.endsWith('permissions')) return {items:body.projects.map(item =>
        ({...item,hasProjectPermission:allowed.has(item.projectId)}))};
      if (path.includes('getTagList?guid=')) {
        tagReads.push(path);
        return [{TagName:'T',Group:'通道',DataType:'float'}];
      }
      throw Error(path);
    });
  return {catalog,allowed,tagReads};
}
const actor = {token:'ordinary',tenant:'test',userId:'owner'};
const empty = {schema:2,pressure:null,alarm:null,dataSources:[]};

test('仅登记的源可枚举和导入；限制在完整草稿、快速添加与发布三个入口一致', async t => {
  const {catalog, allowed, tagReads} = site();
  const folder = await mkdtemp(join(tmpdir(),'kf-project-sources-'));
  const store = createStore(folder);
  store.create('test','project','多源测试',empty,'default','owner',2);
  const service = createDevelopment({store,authorize:async () => actor,
    center:{serveShell:() => false, bindingCatalog:catalog}});
  t.after(async () => {
    await new Promise(resolve => service.close(resolve));
    await rm(folder,{recursive:true,force:true});
  });
  const base = await listen(service,0)+'/api/ai-client/projects/project';
  async function request(path, method='GET', body) {
    const response = await fetch(base+path,{method,headers:{'Content-Type':'application/json'},
      body:body && JSON.stringify(body)});
    return {status:response.status,body:await response.json()};
  }
  const persisted = () => store.read('test','project');
  const update = bindings => request('','PUT',{revision:persisted().revision,bindings});
  const append = point => request('/variables','PUT',{revision:persisted().revision,additions:[point]});
  const options = (await request('/project-data-sources')).body.availableSources;
  assert.deepEqual(options.map(row => row.appId),['app-one','app-two','app-three']);
  const [first,second,unregistered] = options;
  assert.equal(first.source,second.source);
  assert.deepEqual((await request('/variable-directory')).body,[]);
  assert.equal((await request('/variable-directory?source='+unregistered.point.ref)).status,409);
  assert.equal(tagReads.length,0);
  assert.equal((await update({...empty,dataSources:[first,first]})).status,400);
  assert.equal((await update({...empty,dataSources:[{...first,projectId:'wrong'}]})).status,403);
  const selected = await update({...empty,dataSources:[first,second].map(({appId})=>({appId}))});
  assert.equal(selected.status,200);
  assert.deepEqual(selected.body.bindings.dataSources,[first,second]);
  const saved = selected.body.bindings;
  const pointOptions = (await request('/variable-directory')).body;
  assert.deepEqual(pointOptions.map(s=>s.appId),['app-one','app-two']);
  const forbidden = {sourceId:unregistered.point.ref,ref:'forged',alias:'越界'};
  assert.equal((await append(forbidden)).status,409);
  assert.equal((await update({...saved,variables:[forbidden]})).status,409);
  assert.equal(tagReads.length,0);
  const point = (await request('/variable-directory?source='+first.point.ref)).body[0];
  assert.equal((await append({...point,alias:'温度'})).status,200);
  const used = persisted().bindings;
  assert.equal((await update({...used,dataSources:[second]})).status,409);
  const withoutRegistry = {...used};delete withoutRegistry.dataSources;
  assert.equal((await update({...withoutRegistry,variables:[forbidden]})).status,409);
  const frozen = await catalog.deployedSources(actor,used);
  assert.deepEqual(frozen.variables.map(row=>row.appId),[first.appId]);
  assert.deepEqual(frozen.dataSources.map(row=>[row.appId,row.liveAlarm.targets[0].appId,row.alarmArchive.appId,row.history.appId]),
    [first,second].map(row=>Array(4).fill(row.appId)));
  allowed.delete('one');
  assert.equal((await update(used)).status,200);
  assert.deepEqual((await request('/variable-directory')).body.map(row=>row.appId),[second.appId]);
  assert.equal((await request('/variable-directory?source='+first.point.ref)).status,403);
  await assert.rejects(catalog.deployedSources(actor,used),{status:403});
});

test('旧来源按实例合并；仅在显式保存时转换，已有变量的身份和预览读取权限仍受核对', async () => {
  const {catalog} = site();
  const [first,second] = (await catalog.projectDataSources(actor)).availableSources;
  const [tag] = await catalog.variableDirectory(actor,first.point.ref);
  const legacy = {schema:2,pressure:null,alarm:null,historySource:second.history,
    liveAlarmSource:second.liveAlarm,alarmArchive:first.alarmArchive,variables:[{...tag,alias:'工艺值'}]};
  assert.deepEqual((await catalog.variableDirectory(actor,null,legacy)).map(row => row.appId),[first.appId,second.appId]);
  const synthesized = projectSources(legacy);
  assert.deepEqual(synthesized.map(row=>row.appId),[first.appId,second.appId]);
  const retained = (await catalog.resolve(actor,legacy,false,true,legacy)).bindings;
  assert.equal(Object.hasOwn(retained,'dataSources'),false);
  const migrated = (await catalog.resolve(actor,{...legacy,dataSources:synthesized},false,true,legacy)).bindings;
  assert.deepEqual(migrated.dataSources,[first,second]);
  assert.equal(migrated.historySource,undefined);
});

test('旧预置报警必须明确解除后迁移；撤权或配置失效时仍可解除且不会冻结到新发布包', async () => {
  const {catalog} = site();
  const expired = {schema:2,pressure:null,alarm:{ref:'expired-alarm',serverId:'旧报警站',tag:'P',tagId:'1'}};
  await assert.rejects(catalog.resolve(actor,expired,true,true,expired),{status:409});
  await assert.rejects(catalog.resolve(actor,{...expired,dataSources:[]},true,true,expired),/确认解除/);
  const withoutAlarm = {schema:2,pressure:null,dataSources:[]};
  await assert.rejects(catalog.resolve(actor,withoutAlarm,true,true,expired),/确认解除/);
  const migrated = (await catalog.resolve(actor,{...withoutAlarm,alarm:null},true,true,expired)).bindings;
  assert.deepEqual(migrated,empty);
  const frozen = await catalog.deployedSources(actor,migrated);
  assert.equal(Object.hasOwn(frozen,'alarm'),false);
  assert.deepEqual(frozen.dataSources,[]);
});
// end
