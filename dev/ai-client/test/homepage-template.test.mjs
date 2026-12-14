// modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
import assert from 'node:assert/strict';
import test from 'node:test';
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
// end
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {projectPageLayout, workspaceOutline} from '../../../devFront/src/ai-client/variable-usage.js';
import {generateWorkspaceEdit} from '../src/workspace-edit.mjs';
import {createStore} from '../src/project-store.mjs';
import {emptyBindings} from '../center/binding-catalog.mjs';

const app = 'src/App.vue', home = 'src/pages/HomePage.vue';
function fresh(t) {
  const root=mkdtempSync(join(tmpdir(),'kf-home-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const store=createStore(root);
  store.create('tenant','new','首页测试',emptyBindings(),'default','user',2);
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
  // Exercise the original single-page scaffold as a saved customer project.
  const prior = store.read('tenant','new');
  const files = Object.fromEntries([app,home,'src/main.js'].map(file => [file,readFileSync(new URL('../blank/'+file,import.meta.url),'utf8')]));
  return {...prior,files};
  // end
}
function input(project) {
  return {file:app,source:project.files[app],paths:Object.keys(project.files),message:'修改首页',
    selection:'',history:[],workspace:{outline:workspaceOutline(project.files),overrides:{}}};
}
const task=(file,kind)=>({file,kind,instruction:'修改画面',data:'none',points:[]});
test('新骨架能找到实际首页；另名入口、改名的首页和旧的业务 App 按源码识别',t=>{
  const {files,folders}=fresh(t);
  assert.deepEqual(projectPageLayout(files),{entry:app,home});
  assert(folders.includes('src/components') && folders.includes('src/assets'));
  const renamed='src/views/Overview.vue';
  const varied={...files,'src/Shell.vue':files[app].replace('./pages/HomePage.vue','@/views/Overview.vue'),
    [renamed]:files[home],'src/main.js':files['src/main.js'].replace('./App.vue','./Shell.vue')};
  assert.deepEqual(projectPageLayout(varied),{entry:'src/Shell.vue',home:renamed});
  assert.deepEqual(projectPageLayout({...files,[app]:files[home]}),{entry:app,home:app});
  assert.equal(projectPageLayout({...files,[app]:files[app].replace('<HomePage />','<h1>保留入口内容</h1><HomePage />')}).home,app);
});
test('简单需求只改挂载首页，复杂需求在同一首页组装，显式导航任务可操作入口',async t=>{
  const project=fresh(t);
  for(const mode of ['simple','dashboard','navigation']){
    const component='src/components/StatusCard.vue';
    // modified by jinlong.feng at 2026-12-11 智能客户端按页面组织生成文件
const tasks=mode==='dashboard'?[{...task(component,'create'),extraction:'interaction',instruction:'展开设备详情并切换巡检记录'},task(app,'patch')]:
      [{...task(app,'patch'),...(mode==='navigation' && {changeMount:true})}];
// end
    const result=await generateWorkspaceEdit(async req=>{
      if(req.stage==='plan'){
        assert.equal(req.projectLayout.home,home);
        assert(req.paths.includes('src/main.js'));
        assert.equal(req.source,'');
// modified by jinlong.feng at 2026-12-11 智能客户端按页面组织生成文件
        const pageStructure = mode === 'dashboard' ? {mode:'composed', owners:[component]} : {mode:'single',owners:[home]};
// end
        return {intent:'edit',message:'更新',pageStructure,tasks};
      }
      if(req.stage==='create')return {source:'<template><div>巡检状态</div></template>'};
      if(mode==='navigation')return {changes:[{before:'<HomePage />',after:'<nav>页面</nav><HomePage />'}]};
      assert.equal(req.file,home);
      return {changes: mode==='simple' ? [{before:'<h1>首页</h1>',after:'<h1>巡检</h1>'}] : [
        {before:'<template>',after:"<script setup>import StatusCard from '../components/StatusCard.vue'</script>\n<template>"},
        {before:'<h1>首页</h1>',after:'<h1>巡检</h1><StatusCard />'}]};
    },{...input(project),message:mode==='dashboard'?'修改首页并添加单独维护的设备状态':'修改首页'},project);
    assert.deepEqual(Object.keys(result.updated),[mode==='navigation'?app:home]);
    assert.deepEqual(Object.keys(result.files),mode==='dashboard'?[component]:[]);
  }
});
test('规划分工矛盾先重排；只导入而未渲染的区块不能交稿', async t=>{
  const project = fresh(t), component = 'src/components/Inspection.vue';
  let attempts = 0;
// modified by jinlong.feng at 2026-12-11 智能客户端按页面组织生成文件
  const tasks = [{...task(component,'create'),basis:'设备巡检',extraction:'interaction'},task(home,'patch')];
// end
  const render = async req => {
    if (req.stage === 'plan') {
      attempts++;
      return {intent:'edit', message:'分区', tasks, pageStructure:{mode:'composed', owners:attempts === 1 ? [home,home] : [home,component]}};
    }
    if (req.stage === 'create') return {source:'<template><section>设备巡检</section></template>'};
    return {changes:[{before:'<template>',after:"<script setup>import Inspection from '../components/Inspection.vue'</script>\n<template>"}]};
  };
  await assert.rejects(generateWorkspaceEdit(render,{...input(project),message:'在首页添加设备巡检'},project), /尚未挂载.*Inspection/);
  assert.equal(attempts,2);
});
test('简单首页改稿不会重建仅在历史中提过的区块', async t=>{
  const project=fresh(t), component='src/components/Archive.vue';
  let plans=0;
  const result=await generateWorkspaceEdit(async req=>{
    if(req.stage==='plan' && ++plans===1) return {intent:'edit',message:'分区',pageStructure:{mode:'composed',owners:[home,component]},
      tasks:[{...task(component,'create'),basis:'归档列表'},task(home,'patch')]};
    if(req.stage==='plan') return {intent:'edit',message:'首页标题',pageStructure:{mode:'single',owners:[home]},tasks:[task(home,'patch')]};
    assert.equal(req.file,home);
    return {changes:[{before:'<h1>首页</h1>',after:'<h1>巡检台</h1>'}]};
  },{...input(project),message:'首页标题改为巡检台',history:[{role:'user',text:'新增归档列表'}]}, project);
  assert.equal(plans,2);
  assert.deepEqual(Object.keys(result.updated),[home]);
  assert.deepEqual(result.files,{});
});
// end
