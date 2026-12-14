// modified by jinlong.feng at 2026-12-12 智能客户端业务交互验收
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {generateWorkspaceEdit} from '../src/workspace-edit.mjs';
import {normalizeInteraction} from '../src/interaction-checks.mjs';

const file='src/App.vue';
const checks=[
  {kind:'filter',target:'设备名',value:'泵',region:'设备清单',expect:'供水泵',exclude:'机房'},
  {kind:'dialog',target:'详情',row:'供水泵',expect:'供水泵正常',close:'关闭'},
  {kind:'query',target:'时间段',value:'昨天',submit:'查询',region:'能耗',expect:'96 千瓦时'},
];
test('验收条件只允许声明式操作，保留有效项并明确记录未验收的项',async()=>{
  assert.equal(normalizeInteraction({...checks[1],selector:'body'}),undefined);
  assert.equal(normalizeInteraction({...checks[2],submit:'写入'}),undefined);
  assert.equal(normalizeInteraction({kind:{toString:0}}),undefined);
  const source='<template><p>概况</p></template>';
  const reply=await generateWorkspaceEdit(async request=>{
    if (request.stage==='plan') return {intent:'edit',message:'更新设备概况。',tasks:[
      {file,kind:'patch',instruction:'增加交互',data:'none',points:[],checks:[...checks,{kind:'raw',code:'bad'}]}]};
    assert.deepEqual(request.tasks[0].checks,checks);
    return {changes:[{before:'概况',after:'设备概况'}]};
  },{file,source,paths:[file],message:'给设备概况增加搜索、详情弹窗和条件查询',history:[],
    workspace:{outline:[{file,labels:[],uses:[],points:[]}],overrides:{}}},
    {template:2,name:'设备',files:{[file]:source},bindings:{variables:[]}});
  assert.deepEqual(reply.review[0].checks,checks);
  assert.equal(reply.review[0].unverifiedInteraction,true);
});

const devicePage=`<script setup>
      import {ref} from 'vue'
      const word=ref(''), detail=ref(''), period=ref('今天'), result=ref('今天');
      </script><template><main>
        <input placeholder="设备名" v-model="word">
        <ul aria-label="设备清单"><li v-for="item in ['机房','供水泵'].filter(name=>name.includes(word))">
        {{item}}<button @click="detail=item">详情</button></li></ul>
        <div v-if="detail" role="dialog">{{detail}}正常<button @click="detail=''">关闭</button></div>
        <select v-model="period" aria-label="时间段"><option>今天</option><option>昨天</option></select>
        <button @click="result=period">查询</button><button>确认写入</button>
        <p aria-label="能耗">{{result==='今天'?'60':'96'}} 千瓦时</p>
      </main></template>`;
const frontend=process.env.KF_WORKBENCH_URL, executablePath=process.env.KF_AI_CHROME;
test('隔离预览实测筛选与清空、行详情、条件查询，失败只续修对应文件', {skip:!frontend || !executablePath},async t=>{
  const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser=await chromium.launch({executablePath});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('**/interaction-test',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<main>工作稿</main>'}));
  await page.goto(new URL('/interaction-test',frontend).href);
  const results=await page.evaluate(async ({checks,file,source})=>{
    const {reviewInteractions}=await import('/src/ai-client/interaction-review.js');
    const {verifyWithRepairs,checkpointCandidate,restoreCandidate}=await import('/src/ai-client/candidate-repair.js');
    const files={'src/main.js':"import App from './App.vue';import {createApp} from 'vue';createApp(App).mount('#app')",[file]:source};
    const signal=new AbortController().signal;
    const run=(code,items,goal='',stop=signal)=>reviewInteractions({...files,[file]:code},{schema:2},[{file,checks:items}],goal,stop);
    const pass=await run(source,checks);
    const element=await run(source.replace("import {ref} from 'vue'","import {ref} from 'vue';import {ElDialog,ElInput} from 'element-plus';import 'element-plus/dist/index.css'")
      .replace('<input placeholder="设备名" v-model="word">','<ElInput placeholder="设备名" v-model="word"/>')
      .replace('<div v-if="detail" role="dialog">{{detail}}正常<button @click="detail=\'\'">关闭</button></div>',
        '<ElDialog :model-value="!!detail" @close="detail=\'\'">{{detail}}正常</ElDialog>'),checks.slice(0,2));
    const registry='src/router/pages.js', subpage='src/views/DevicePage.vue';
    const routes="import Home from '../views/HomePage.vue';import Device from '../views/DevicePage.vue';"+
      "export const defaultPageId='home';export const pages=[{id:'home',title:'首页',component:Home},{id:'device',title:'设备',component:Device}];";
    const multi={...files,[registry]:routes,[subpage]:source,'src/views/HomePage.vue':'<template><main>首页</main></template>',
      [file]:`<script setup>import {pages,defaultPageId} from './router/pages.js'
      const page=pages.find(item=>item.id===defaultPageId)</script><template><component :is="page.component"/></template>`};
    const secondary=await reviewInteractions(multi,{schema:2},[{file:subpage,checks:[checks[2]]}],'',signal);
    const missing=await run(source,undefined,'加一个筛选和详情弹窗');
    const {row,...anyDetail}=checks[1];
    const ambiguous=await run(source,[anyDetail]);
    const blocked=await run(source,[{...anyDetail,target:'确认写入'}]);
    const wrong=await run(source.replace('name.includes(word)','true'),[checks[0]]);
    const close=await run(source.replace("detail=''","detail='未关'"),[checks[1]]);
    const controller=new AbortController();
    const pending=run(source,checks,'',controller.signal).catch(error=>error.name);
    controller.abort();
    const abort=await pending;
    const reply={file,workspaceResult:true,review:[{file,checks}]};
    const saved=checkpointCandidate(reply,{[file]:source},files,files,"bindings",[]);
    const resumed=restoreCandidate(JSON.parse(JSON.stringify(saved)),files,files,"bindings");
    const repairs=[];
    let code=source.replace('result=period','result=result');
    await verifyWithRepairs({signal,checkCurrent(){},inspect:async()=> (await run(code,[checks[2]])).findings,
      canRepair:path=>path===file,sourceFor:()=>code,repair:async(path,message)=>{
        repairs.push({path,message});
        code=source;
      }});
    return {review:resumed.review,secondary,unchanged:routes===multi[registry],pass,element,missing,ambiguous,blocked,wrong,close,abort,repairs,frames:document.querySelectorAll('iframe').length,
      body:document.body.innerText};
  },{checks,file,source:devicePage});
  assert.deepEqual(results.review,[{file,checks}]);
  assert.deepEqual(results.pass.findings,[]);
  assert.match(results.pass.notes.join(''),/清空后两项恢复.*关闭弹窗.*96 千瓦时/);
  assert.deepEqual(results.element.findings,[]);
  assert.match(results.element.notes.join(''),/清空后两项恢复.*关闭弹窗/);
  assert.deepEqual(results.secondary.findings,[]);
  assert.match(results.secondary.notes.join(''),/96 千瓦时/);
  assert.equal(results.unchanged,true);
  assert.match(results.missing.notes.join(''),/手动核对筛选、弹窗/);
  assert.match(results.ambiguous.notes.join(''),/多个匹配项/);
  assert.match(results.blocked.notes.join(''),/跳过写入/);
  assert.match(results.wrong.findings[0].signature,/filter\/0\/result/);
  assert.match(results.close.findings[0].signature,/dialog\/0\/close/);
  assert.equal(results.abort,'AbortError');
  assert.equal(results.frames,0);
  assert.equal(results.body,'工作稿');
  assert.deepEqual(results.repairs.map(item=>item.path),[file]);
  assert.match(results.repairs[0].message,/96 千瓦时/);
});

test('工作台接收坏查询后只请求修复责任文件，显示复验回执并交付可操作的预览',
  {skip:!frontend || !executablePath,timeout:90000},async t=>{
    const {chromium,expect}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
    const browser=await chromium.launch({executablePath});
    t.after(()=>browser.close());
    const page=await browser.newPage();
    const project={projectId:'interaction-fixture',groupId:'default',name:'设备管理',revision:'draft-1',template:2,
      capabilities:{chat:true,workspaceEdit:true,conversationHistory:true},bindings:{schema:2,variables:[],dataSources:[]},
      files:{[file]:'<template><main>设备管理</main></template>',
        'src/main.js':"import {createApp} from 'vue';import App from './App.vue';createApp(App).mount('#app');"}};
    const requests=[],broken=devicePage.replace('result=period','result=result');
    await page.addInitScript(()=>{
      if(window===window.top) sessionStorage.setItem('userStore',JSON.stringify({
        loginInfo:{access_token:'fixture',userId:'fixture'},userInfo:{tenantId:'test',userType:'03'}}));
    });
    await page.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url()),path=url.pathname;
      if (url.origin!==new URL(frontend).origin) return route.abort();
      if (!path.startsWith('/api/')) return request.method()==='GET'?route.continue():route.abort();
      let json={errorCode:0,data:path.endsWith('oemConfig')?{subItemList:[]}:[]};
      if (path.endsWith('/projects')) json=[project];
      if (path.endsWith('/'+project.projectId)) json=project;
      if (path.endsWith('/conversation')) json=request.method()==='PUT'?{id:request.postDataJSON().id}:{records:[],before:null};
      if (path.endsWith('/model-catalog')) json={models:[],defaultId:''};
      if (path.endsWith('/model-catalog/preference')) json={selection:null};
      if (/\/(chat|edit)$/.test(path)) {
        requests.push(request.postDataJSON());
        if (requests.length>2) return route.fulfill({status:400,json:{message:'模拟修复次数超出预期'}});
        json={projectId:project.projectId,revision:project.revision,model:'fixture',requestId:'fixture-'+requests.length,
          file,source:requests.length===1?broken:devicePage,workspaceResult:true,files:{},updated:{},
          review:requests.length===1?[{file,checks,data:'none'}]:[],message:'设备交互改稿'};
      }
      return route.fulfill({json});
    });
    await page.goto(frontend+'/#/main/client-ai-workbench?group=default&project='+project.projectId,{waitUntil:'domcontentloaded'});
    await page.getByText('AI 开发',{exact:true}).first().click();
    const input=page.getByRole('textbox',{name:'页面修改要求'});
    await input.fill('支持按设备名筛选、打开行详情弹窗、按时间段条件查询能耗');
    await input.press('Enter');
    await expect(page.locator('.studio')).toContainText(/清空后两项恢复.*关闭弹窗.*96 千瓦时/,{timeout:45000});
    assert.equal(requests.length,2);
    assert.equal(requests[1].workspace.repairFile,file);
    assert.equal(requests[1].source,broken);
    assert.match(requests[1].message,/96 千瓦时/);
    const preview=page.frameLocator('.viewport iframe:not(.staged)');
    await preview.getByPlaceholder('设备名').fill('泵');
    await expect(preview.getByText('机房')).toHaveCount(0);
    await preview.getByText('详情',{exact:true}).click();
    await expect(preview.getByRole('dialog')).toContainText('供水泵正常');
    await preview.getByText('关闭',{exact:true}).click();
    await expect(preview.getByRole('dialog')).toHaveCount(0);
    await preview.getByPlaceholder('设备名').fill('');
    await expect(preview.getByText('机房')).toBeVisible();
    await preview.getByLabel('时间段').selectOption({label:'昨天'});
    await preview.getByText('查询',{exact:true}).click();
    await expect(preview.getByLabel('能耗')).toContainText('96 千瓦时');
  });
// end
