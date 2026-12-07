// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStore} from '../src/project-store.mjs';
import {generateWorkspaceEdit} from '../src/workspace-edit.mjs';
import {emptyBindings} from '../center/binding-catalog.mjs';
import {mountedVueFiles,projectPageLayout,workspaceOutline} from '../../../devFront/src/ai-client/variable-usage.js';

const registry='src/router/pages.js', home='src/views/home/HomePage.vue', alarm='src/views/alarms/AlarmPage.vue';
// modified by jinlong.feng at 2026-12-04 接回任务按钮与局部改稿规划
// modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
test('局部改标题或删顶部按钮时忽略多余的首页分工，保留底部导航',async t => {
  const draft = newDraft(t);
  const layout = 'src/layouts/AppLayout.vue';
  const bottom = 'src/components/BottomNav.vue';
  draft.files[bottom] = '<template><nav aria-label="底部导航"><button>首页</button></nav></template>';
  draft.files[home] = '<script setup>import BottomNav from "../../components/BottomNav.vue"</script><template><h1>用电</h1><BottomNav/><nav v-if="false">旧导航</nav></template>';
  const action = file => ({kind:'patch',file,instruction:'调整现有控件',data:'none'});
  for (const local of [true,false]) {
    const calls = [];
    const result = await generateWorkspaceEdit(async req => {
      calls.push(req.stage);
      if (req.stage === 'plan') {
        assert.match(req.outline.find(item => item.file === layout).navigation[0],/页面导航.*el-button.*v-for/);
        assert.equal(req.outline.find(item => item.file === layout).navigation[1],'slot');
        assert.match(req.outline.find(item => item.file === bottom).navigation[0],/底部导航/);
        assert.equal(req.outline.find(item => item.file === home).navigation,undefined);
        return {intent:'edit',message:'调整已有控件',keep:[bottom],
          pageStructure:{mode:'composed',owners:[home,home]},tasks:[action(local ? home : layout)]};
      }
      const before = local ? '<h1>用电</h1>' : req.source.match(/<nav\b[\s\S]*?<\/nav>/)[0];
      return {changes:[{before,after:local ? '<h1>今日用电</h1>' : ''}]};
    },{...request(draft),message:local ? '更改首页标题' : '最上方的这几个按钮删掉，有下方导航栏就行'},draft);
    assert.deepEqual(calls,['plan','patch']);
    assert.deepEqual(Object.keys(result.updated),[local ? home : layout]);
    if (!local) assert.doesNotMatch(result.updated[layout],/<nav\b/);
  }
});
// end
// end
// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
test('首次文件失败保留计划，随后导航验收失败也能单独修正导航',async t => {
  const {editCheckpoints} = await import('../src/edit-checkpoints.mjs');
  const {ClientError} = await import('../src/project-store.mjs');
  const draft = newDraft(t);
  const dir = mkdtempSync(join(tmpdir(),'kf-long-navigation-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const store = editCheckpoints(dir,['user','project']);
  const input = request(draft);
  input.workspace.retainCompleted = true;
  const calls = [];
  let round = 0;
  const model = async step => {
    calls.push(step.stage === 'plan' ? 'plan' : step.file);
    if (step.stage === 'plan') return {intent:'edit',message:'接入告警页。',tasks:[
      {file:registry,kind:'patch',instruction:'登记告警页',data:'none'},
      {file:alarm,kind:'create',instruction:'新增告警页',data:'none'}]};
    if (round === 1) throw new ClientError(504,'模型连接中断。');
    if (step.file === alarm) return {source:'<template><p>告警</p></template>'};
    if (round === 2) return {changes:[{before:'component: HomePage },',after:'component: HomePage }, // 待接入'}]};
    assert.match(step.message,/上次导航校验失败/);
    return {changes:[
      {before:'export const defaultPageId',after:"import AlarmPage from '../views/alarms/AlarmPage.vue';\nexport const defaultPageId"},
      {before:'component: HomePage },',after:"component: HomePage },\n{id:'alarms',title:'告警',component:AlarmPage},"}]};
  };
  const run = () => {
    input.workspace.taskId = String(++round).repeat(32);
    return generateWorkspaceEdit(model,input,draft,undefined,undefined,store);
  };
  for (const expected of [[],[alarm]]) {
    await assert.rejects(run(),error => {
      assert.deepEqual(error.checkpoint.files,expected);
      assert.equal(error.checkpoint.next,registry);
      input.workspace.checkpoint = error.checkpoint.id;
      return true;
    });
  }
  const result = await run();
  assert.deepEqual(calls,['plan',registry,registry,alarm,registry]);
  assert.equal(projectPageLayout({...draft.files,...result.updated,...result.files}).pages[1].file,alarm);
});
// end
function newDraft(t) {
  const dir=mkdtempSync(join(tmpdir(),'kf-app-pages-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const store=createStore(dir);
  store.create('tenant','new','值班台',emptyBindings(),'default','user',2);
  return store.read('tenant','new');
}
function request(project) {
  return {file:home,source:project.files[home],message:'新增报警页',selection:'',history:[],paths:Object.keys(project.files),
    workspace:{outline:workspaceOutline(project.files),overrides:{}}};
}
test('多页工程根据实际登记定位首页，已保存的旧工程按各自的入口处理',t=>{
  const {files}=newDraft(t);
  assert.equal(projectPageLayout(files).home,home);
  assert.equal(projectPageLayout(files).registry,registry);
  const moved='src/views/Other.vue';
  const renamed={...files,[moved]:files[home],[registry]:files[registry].replace('../views/home/HomePage.vue','../views/Other.vue')};
  assert.equal(projectPageLayout(renamed).home,moved);
  assert(mountedVueFiles(files,'src/main.js').has('src/styles/theme.css'));
  assert.equal(projectPageLayout({...files,'src/App.vue':'<template><p>手写入口</p></template>'}).home,'src/App.vue');
});
test('新增页面需要真实登记，重复标识不能交稿，主题只变更样式文件',async t=>{
  const draft=newDraft(t), theme='src/styles/theme.css';
  const planned=(file,kind)=>({file,kind,instruction:'按要求修改',data:'none',points:[]});
  for(const mode of ['add','duplicate','theme']){
    const result=generateWorkspaceEdit(async req=>{
      if(req.stage==='plan') return {intent:'edit',message:'完成需求',tasks:mode==='theme'?[planned(theme,'patch')]:[planned(alarm,'create'),planned(registry,'patch')]};
      if(req.stage==='create')return {source:'<template><div>报警</div></template>'};
      // modified by jinlong.feng at 2026-12-04 智能客户端还原空工程模板
      if(req.file===theme)return {changes:[{before:'--app-primary: #245aa5;',after:'--app-primary: #215e46;'}]};
      // end
      return {changes:[{before:'export const defaultPageId',after:"import AlarmPage from '../views/alarms/AlarmPage.vue';\nexport const defaultPageId"},
        {before:'component: HomePage },',after:"component: HomePage },\n  {id:'"+(mode==='duplicate'?'home':'alarms')+"', title:'报警',component:AlarmPage},"}]};
    },request(draft),draft);
    if(mode==='duplicate'){await assert.rejects(result,/清单/);continue;}
    const edit=await result;
    if(mode==='theme'){assert.deepEqual(Object.keys(edit.updated),[theme]);continue;}
    const after={...draft.files,...edit.updated,...edit.files};
    assert.equal(projectPageLayout(after).pages[1].file,alarm);
    assert(mountedVueFiles(after,'src/main.js').has(alarm));
    assert.equal(after[home],draft.files[home]);
  }
});
// end

// modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
test('规划漏接页面时先补好实际登记文件，再依次生成各页与入口',async t => {
  const draft = newDraft(t);
  const analysis = 'src/views/energy/Analysis.vue';
  const pages = [analysis,alarm];
  const create = pages.map(file => ({role:'page',kind:'create',file,instruction:'新增业务页',data:'none'}));
  const calls = [];
  const model = async request => {
    calls.push(request.stage === 'plan' ? 'plan' : request.file);
    if (request.stage === 'plan') {
      const tasks = [...create];
      if (calls.length === 2) {
        assert.match(request.message,/漏了页面登记/);
        assert.ok(request.message.includes(registry));
        tasks.push({file:registry,kind:'patch',instruction:'登记分析和告警页',data:'none'});
      }
      return {intent:'edit',message:'新增分析和告警页，接入现有导航。',tasks};
    }
    if (request.stage === 'create') return {source:'<template><h1>业务页</h1></template>'};
    return {changes:[
      {before:'export const defaultPageId',after:"import Analysis from '../views/energy/Analysis.vue';\nimport AlarmPage from '../views/alarms/AlarmPage.vue';\nexport const defaultPageId"},
      {before:'component: HomePage },',after:"component: HomePage },\n{id:'analysis',title:'分析',component:Analysis},\n{id:'alarm',title:'告警',component:AlarmPage},"}
    ]};
  };
  const result = await generateWorkspaceEdit(model,{...request(draft),message:'新增分析和告警两个页面并接上导航'},draft);
  assert.deepEqual(calls,['plan','plan',...pages,registry]);
  assert.deepEqual(projectPageLayout({...draft.files,...result.updated,...result.files}).pages.map(item => item.file),[home,...pages]);
});

// modified by jinlong.feng at 2026-12-04 智能客户端默认 macOS 页面风格
test('新页规划和写稿沿用当前草稿的主题与首页样式，样式摘录只包含 CSS',async t => {
  const draft = newDraft(t), input = request(draft), themeFile = 'src/styles/theme.css';
  const css = '.home-page { background: #102b25; color: #ffc857; }';
  input.source = '<script setup>const internalLabel = "设备甲"</script><template><h1>巡检</h1></template><style scoped>'+css+'</style>';
  input.workspace.overrides[themeFile] = ':root { --app-primary: #ffc857; }';
  input.workspace.outline = workspaceOutline({...draft.files,...input.workspace.overrides,[home]:input.source},[home]);
  const result = await generateWorkspaceEdit(req => {
    if (req.stage === 'plan' || req.stage === 'create') {
      assert.equal(req.related[home],css);
      assert.equal(req.related[themeFile],input.workspace.overrides[themeFile]);
    }
    if (req.stage === 'plan') return {intent:'edit',message:'沿用首页设计补上告警页。',tasks:[
      {file:alarm,kind:'create',data:'none',instruction:'创建告警页'},
      {file:registry,kind:'patch',data:'none',instruction:'登记告警页'}]};
    if (req.stage === 'create') return {source:'<template><h1>告警</h1></template>'};
    return {changes:[
      {before:'export const defaultPageId',after:"import Alarm from '../views/alarms/AlarmPage.vue';\nexport const defaultPageId"},
      {before:'component: HomePage },',after:"component: HomePage },\n{id:'alarm',title:'告警',component:Alarm},"}
    ]};
  },input,draft);
  assert.deepEqual(Object.keys(result.updated),[registry]);
});
// end

// modified by jinlong.feng at 2026-12-04 智能客户端默认采用KF开发态风格
test('规划和写稿辨认出厂首页和主题，不把已有页面或同色定制主题视为空白',async t=>{
  for (const change of ['stock','theme','home','layout']) {
    const draft = newDraft(t);
    const themeFile = 'src/styles/theme.css';
    if (change === 'theme') draft.files[themeFile] += '\n:root { --customer-spacing: 12px; }';
    if (change === 'layout') draft.files['src/layouts/AppLayout.vue'] += '\n<style scoped>nav { color: purple; }</style>';
    if (change === 'home') draft.files[home] = draft.files[home].replace('<h1>首页</h1>','<h1>工程资料</h1>');
    const edit = await generateWorkspaceEdit(async req=>{
      assert.equal(Boolean(req.projectLayout?.factoryPageStyle),change === 'stock',req.stage);
      if (req.stage === 'plan') return {intent:'edit',message:'添加资料列表',tasks:[
        {kind:'patch',file:home,data:'none',instruction:'添加资料列表'}]};
      return {changes:[{before:'</main>',after:'<p>资料列表</p></main>'}]};
    },request(draft),draft);
    assert.deepEqual(Object.keys(edit.updated),[home]);
  }
});
// end

test('旧任务已生成的页面缺少登记步骤，接回时只补登记',async t => {
  const {editBase,editCheckpoints} = await import('../src/edit-checkpoints.mjs');
  const draft = newDraft(t), input = request(draft);
  const directory = mkdtempSync(join(tmpdir(),'kf-old-page-plan-'));
  t.after(() => rmSync(directory,{recursive:true,force:true}));
  const checkpoints = editCheckpoints(directory,['user','project']);
  const source = '<template><h1>已完成的告警页</h1></template>';
  const plan = {intent:'edit',message:'新增告警页并接入导航',tasks:[{file:alarm,kind:'create',instruction:'生成告警页',data:'none'}]};
  input.workspace.retainCompleted = true;
  input.workspace.checkpoint = await checkpoints.save({base:editBase(input,draft,draft.files),plan,completed:{[alarm]:source}});
  const calls = [];
  const result = await generateWorkspaceEdit(req => {
    calls.push([req.stage,req.file]);
    return {changes:[
      {before:'export const defaultPageId',after:"import Alarm from '../views/alarms/AlarmPage.vue';\nexport const defaultPageId"},
      {before:'component: HomePage },',after:"component: HomePage },\n{id:'alarm',title:'告警',component:Alarm},"}
    ]};
  },input,draft,undefined,undefined,checkpoints);
  assert.deepEqual(calls,[['patch',registry]]);
  assert.equal(result.files[alarm],source);
  assert.deepEqual(projectPageLayout({...draft.files,...result.updated,...result.files}).pages.map(item => item.file),[home,alarm]);
});
// end

// modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
test('四页改稿第三页连续失败，重新进入后只生成剩余文件并重新验证整个导航',async t=>{
  const {editCheckpoints} = await import('../src/edit-checkpoints.mjs');
  const {ModelDocumentError} = await import('../src/chat.mjs');
  const draft = newDraft(t), original = structuredClone(draft.files);
  const folder = mkdtempSync(join(tmpdir(),'kf-resume-test-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const store = () => editCheckpoints(folder,['owner','energy']);
  const pages = [['device','设备','DevicePage'],['alarm','告警','AlarmPage'],['analysis','分析','AnalysisPage'],['user','用户','UserPage']]
    .map(([id,title,component])=>({id,title,component,file:'src/views/'+id+'/'+component+'.vue'}));
  const tasks = pages.map(page=>({file:page.file,kind:'create',data:'none',instruction:'实现'+page.title+'页'}));
  tasks.push({file:registry,kind:'patch',data:'none',instruction:'注册四个页面'});
  const input = request(draft);
  input.message = '把其他四个页面补齐并接上导航';
  input.workspace.retainCompleted = true;
  const calls = [];
  let failAnalysis = true;
  const model = async payload => {
    calls.push(payload.stage==='plan'?'plan':payload.file);
    if (payload.stage==='plan') return {intent:'edit',message:'我会补齐四页并接好导航。',tasks};
    const page = pages.find(p=>p.file===payload.file);
    if (page?.id==='analysis' && failAnalysis) {
      const reason = payload.compactRepair?'最终正文为空':'模型输出已到上限';
      throw Object.assign(new ModelDocumentError(reason),{modelReceipt:{finishReason:payload.compactRepair?'stop':'length',finalBytes:0}});
    }
    if (page) return {source:'<template><main>'+page.title+'</main></template>'};
    return {changes:[
      {before:'export const defaultPageId',after:pages.map(p=>"import "+p.component+" from '../"+p.file.slice(4)+"';").join('\n')+'\nexport const defaultPageId'},
      {before:'component: HomePage },',after:'component: HomePage },\n'+pages.map(p=>"{id:'"+p.id+"',title:'"+p.title+"',component:"+p.component+"},").join('\n')},
    ]};
  };
  let checkpoint;
  await assert.rejects(generateWorkspaceEdit(model,input,draft,undefined,undefined,store()),error=>{
    checkpoint = error.checkpoint;
    assert.deepEqual(checkpoint.files,pages.slice(0,2).map(p=>p.file));
    assert.equal(checkpoint.next,pages[2].file);
    assert.deepEqual(error.attempts.map(a=>[a.number,a.file,a.finishReason]),[1,2,3].map(n=>[n,pages[2].file,n<3?'length':'stop']));
    return error.repairExhausted;
  });
  assert.deepEqual(calls,['plan',pages[0].file,pages[1].file,...Array(3).fill(pages[2].file)]);
  assert.deepEqual(draft.files,original);
  const resume = {...input,workspace:{...input.workspace,checkpoint:checkpoint.id}};
  calls.length=0;
  const run=(req,checkpoints=store())=>generateWorkspaceEdit(model,req,draft,undefined,undefined,checkpoints);
  await assert.rejects(run({...resume,source:resume.source+'<!--手改-->'}),/已有变化/);
  await assert.rejects(run(resume,editCheckpoints(folder,['other','energy'])),/找不到/);
  await assert.rejects(run(resume,editCheckpoints(folder,['owner','other'])),/找不到/);
  assert.deepEqual(calls,[]);
  failAnalysis=false;
  const result=await run(resume);
  assert.deepEqual(calls,[pages[2].file,pages[3].file,registry]);
  assert.deepEqual(Object.keys(result.files),pages.map(p=>p.file));
  assert.deepEqual(projectPageLayout({...draft.files,...result.files,...result.updated}).pages.map(p=>p.id),['home',...pages.map(p=>p.id)]);
  assert.deepEqual(draft.files,original);
});
// end
