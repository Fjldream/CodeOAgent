// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStore} from '../src/project-store.mjs';
import {createDevelopment} from '../src/services.mjs';
import {listen} from '../src/http.mjs';
import {createVariableDirectory} from '../center/project-variables.mjs';

// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
test('工程变量按同机节点的唯一实际部署归属解析，迁移节点使旧引用失效',async () => {
  const settings = {nodeId:'primary',nodeAddress:'station'};
  const apps = ['primary-source','peer-source','remote-source','duplicate','revoked'].map(name => ({
    appId:name,appName:name,projectId:name,projectType:3,httpPort:8100,canOperate:true,
  }));
  const nodes = [
    {nodeId:'primary',address:'station'},
    {nodeId:'peer',address:'station'},
    {nodeId:'remote',address:'other'},
  ];
  const owners = [
    {nodeId:'primary',appPros:[apps[0],apps[3]]},
    {nodeId:'peer',appPros:[apps[1],apps[3],apps[4]]},
    {nodeId:'remote',appPros:[apps[2]]},
  ];
  const directory = createVariableDirectory(settings,async (_token,path,body) => {
    if (path.includes('opsResourceData')) return {appResource:apps,nodeResource:nodes,nodeProApp:owners};
    if (path.includes('getAllDataSource')) return apps.map(app => ({guid:app.projectId,name:app.appName,config:{dataType:['实时']}}));
    if (path.includes('permissions')) return {items:body.projects.map(project => ({...project,hasProjectPermission:project.projectId !== 'revoked'}))};
    throw Error(path);
  });
  const actor = {token:'ordinary'};
  const before = await directory.directory(actor);
  assert.deepEqual(before.map(source => source.name),['primary-source','peer-source']);
  owners[1].appPros = owners[1].appPros.filter(app => app !== apps[1]);
  owners[0].appPros.push(apps[1]);
  const after = await directory.directory(actor);
  assert.equal(after[0].id,before[0].id);
  assert.notEqual(after[1].id,before[1].id);
  await assert.rejects(directory.directory(actor,before[1].id),{status:403});
  nodes[0].address = 'other';
  assert.deepEqual(await directory.directory(actor),[]);
});
// end

test('工程变量按来源、分组批量解析，同名须更名，运行回读按来源合并并复核授权',async () => {
  const actor={token:'ordinary'}, nodeId='node', nodeAddress='field';
  const apps=['A','B'].map((name,i)=>({appName:name,appId:'app'+name,projectId:name,projectType:3,httpPort:8001+i,canOperate:true}));
  const allowed=new Set(['A','B']);
  const tags=Array.from({length:20},(_,i)=>({TagName:'P'+i,Group:i<10?'进水':'出水',DataType:2}));
  const requests=[];
  const catalog=createVariableDirectory({nodeId,nodeAddress},async (token,path,body)=>{
    assert.equal(token,'ordinary');
    if(path.includes('opsResourceData'))return {nodeResource:[{nodeId,address:nodeAddress}],nodeProApp:[{nodeId,appPros:apps}],appResource:apps};
    if(path.includes('getAllDataSource'))return apps.map(a=>({guid:a.projectId,name:a.appName,type:'工业数据源_网络模式',config:{dataType:['实时']}}));
    if(path.includes('permissions'))return {items:body.projects.map(p=>({...p,hasProjectPermission:allowed.has(p.projectId)}))};
    return tags;
  },async (url,{body})=>{
    const {tag}=JSON.parse(body); requests.push([url,tag.length]);
    return {ok:true,json:async()=>({errorCode:0,data:tag.map((N,i)=>({N,V:String(i+5),Q:192,T:'2026-12-02 10:00:00'}))})};
  });
  const [a,b]=await catalog.directory(actor);
  const batch=(await catalog.directory(actor,a.id)).map(p=>({...p,alias:p.tag}));
  const [second]=await catalog.directory(actor,b.id);
  await assert.rejects(catalog.resolve(actor,[...batch,{...second,alias:'p0'}]),{status:409});
  await assert.rejects(catalog.resolve(actor,[batch[0],{...batch[0],alias:'copy'}]),{status:409});
  const saved=await catalog.resolve(actor,[...batch,{...second,alias:'另一个点'}]);
  assert.equal(saved.length,21);assert.equal(saved[10].group,'出水');
  const values=await catalog.read(actor,saved);
  assert.deepEqual(requests.map(r=>r[1]),[20,1]);assert.equal(values.P0.value,5);assert.equal(values['另一个点'].quality,192);
  allowed.delete('A');await assert.rejects(catalog.read(actor,saved),{status:403});assert.equal(requests.length,2);
  assert.equal((await catalog.directory(actor)).length,1);
});
test('追加变量只提交一次草稿，保留报警和源码；过期提交不会覆盖较新版本',async t => {
  const root = await mkdtemp(join(tmpdir(),'kf-append-variables-'));
  const store = createStore(root);
  const alarm = {tag:'P',tagId:'1',serverId:'alarm',alias:'原报警',ref:'old'};
  store.create('test','project','原工程',{schema:2,pressure:null,alarm},'default','owner',2);
  const first = store.read('test','project');
  const service = createDevelopment({store,authorize:async()=>({tenant:'test',userId:'owner'}),
    center:{serveShell:()=>false,bindingCatalog:{additionalVariables:async (_actor,additions)=>additions}}});
  t.after(async()=>{await new Promise(resolve=>service.close(resolve)); await rm(root,{recursive:true,force:true});});
  const url = await listen(service,0)+'/api/ai-client/projects/project/variables';
  const save = () => fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({revision:first.revision,additions:[{alias:'进水压力',ref:'point'}],bindings:{alarm:null},files:{'src/App.vue':'变更'}})});
  assert.equal((await save()).status,200);
  const after = store.read('test','project');
  assert.deepEqual(after.bindings.alarm,alarm);assert.deepEqual(first.files,after.files);
  assert.deepEqual(after.bindings.variables,[{alias:'进水压力',ref:'point'}]);
  assert.equal((await save()).status,409);assert.equal(store.read('test','project').revision,after.revision);
});
// end
