// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { createStore, publish, publishedRelease, projectSources } from '../src/project-store.mjs';
import { emptyBindings, createBindingCatalog } from '../center/binding-catalog.mjs';

test('空工程新组件能保存、重开、发布，旧工程继续使用原草稿结构', async t => {
  const root = await mkdtemp(join(tmpdir(),'kf-blank-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const store = createStore(root);
  const bindings = emptyBindings();
  const oldBindings = {pressure:{source:'Water',tag:'P',unit:'kPa',label:'压力',alias:'P'},alarm:{tag:'P',tagId:'1',serverId:'A',alias:'a'}};
  store.create('tenant','old','旧工程',oldBindings);
  const old = store.read('tenant','old');
  store.create('tenant','blank','空工程',bindings,'default','user',2);
  const first = store.read('tenant','blank');
  assert.deepEqual(first.bindings,bindings);
  assert(!first.files['src/App.vue'].includes('压力'));
  const component = 'src/components/试样.vue';
  const files = {[component]:'<template><h1>试样</h1></template>','src/App.vue':"<script setup>import Panel from './components/试样.vue'</script><template><Panel/></template>"};
  const {revision} = store.save('tenant','blank',first.revision,{files});
  assert.deepEqual(store.read('tenant','blank').files,{...first.files,...files});
  assert.throws(()=>store.save('tenant','blank',first.revision,{files}),{status:409});
  assert.throws(()=>store.save('tenant','blank',revision,{files:{'src/../bad.js':'1'}}),{status:400});
  const {mkdir,writeFile} = await import('node:fs/promises');
  const release = await publish(store,'tenant','blank',revision,async (directory,site)=>{
    const all = projectSources(directory,first);
    assert.equal(all[component],files[component]);
    await mkdir(site); await writeFile(join(site,'index.html'),all[component]);
  });
  assert.match(await readFile(join(publishedRelease(store,'tenant','blank',release.releaseId).directory,'site','index.html'),'utf8'),/试样/);
  assert.deepEqual(store.read('tenant','old'),old);
});

test('点和报警分别按来源工程、App 和节点过滤，同名点可区分，撤权后停止回读', async () => {
  let allowed = new Set(['p1','a1','e1','p2']);
  const source = (id,port) => ({name:id,projectId:id,projectType:3,appId:id,port});
  const sources = {point:source('p1',4001),alarm:source('a1',4002),events:source('e1',4003)};
  const other = {...sources,point:source('p2',4004)};
  const bindings = {pressure:{source:'p1',tag:'P',unit:'kPa',label:'压力',alias:'p'},alarm:{serverId:'a1',tagId:'t',tag:'P',alias:'a'}};
  const targets = [...Object.values(sources),other.point];
  const catalog = createBindingCatalog({nodeAddress:'test',bindingSources:[{sources,bindings},{sources:other,bindings:{pressure:{...bindings.pressure,source:'p2'}}}]},null,async (_token,path,{projects}={})=>{
    if (projects) return {items:projects.map(p=>({...p,hasProjectPermission:allowed.has(p.projectId)}))};
    return {appResource:targets.map(t=>({...t,canOperate:true})),nodeResource:[{nodeId:'node',address:'test'}],nodeProApp:[{nodeId:'node',appPros:targets}]};
  });
  const actor={token:'session'};
  const visible = await catalog.candidates(actor);
  assert.equal(visible.pressure.length,2); assert.equal(visible.alarm.length,1);
  const chosen = {schema:2,pressure:visible.pressure[1],alarm:null};
  const saved = (await catalog.resolve(actor,chosen)).bindings;
  assert.equal(saved.pressure.source,'p2'); assert.equal(saved.alarm,null);
  allowed.delete('p2'); await assert.rejects(catalog.resolve(actor,saved),{status:403});
  assert.equal((await catalog.candidates(actor)).pressure.length,1);
  assert.equal((await catalog.read(actor,emptyBindings())).point,null);
});
// end
