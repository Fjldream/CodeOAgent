// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {applySelectedDataEdit} from '../src/selected-data-edit.mjs';
import {elementRange} from '../../../devFront/src/ai-client/element-locations.js';
import {selectedSetupContext,hasSelectedAlarmRead} from '../../../devFront/src/ai-client/variable-usage.js';
import {checkSelectedDataReceipt} from '../../../devFront/src/ai-client/selected-edit-receipt.js';

const file='src/DeviceCard.vue';
const card='<script setup>defineProps({name:String})</script><template><article class="unit-card"><h3>{{name}}</h3><span>演示值</span></article></template>';
const regionId='vue.0', leafId='vue.0.1';
function patched(input, alias='入口') {
  const region=elementRange(file,input.source,regionId);
  const receipt={
    setupEnd:selectedSetupContext(file,input.source).setupEnd,regionElementId:regionId,
    guardExpression:input.workspace.selectedInstance.guardExpression,
    setup:"import {usePoint} from '@kf/client'\nconst point = usePoint("+JSON.stringify(alias)+")",
    element:input.source.slice(region.start,region.end).replace('<span>演示值</span>','<span>已接入 {{point?.value}} · {{point?.quality}}</span>'),
  };
  const source=applySelectedDataEdit(input.source,region,receipt);
  return {message:'已接入变量',file,source,files:{},updated:{[file]:source},workspaceResult:true,selectedDataEdit:receipt};
}

test('按同一 AST 复算点选收据，拒绝其他文件、脚本替换和换错实例', () => {
  const input={file,source:card,selection:leafId,workspace:{selectedInstance:{
    regionElementId:regionId,instanceCount:2,guardExpression:'$.vnode.key === 0'}}};
  const good=patched(input);
  checkSelectedDataReceipt(input,good);
  for(const bad of [{...good,source:good.source.replace('defineProps','badProps')},{...good,files:{'src/Other.vue':'x'}},
    {...good,selectedDataEdit:{...good.selectedDataEdit,guardExpression:'$.vnode.key === 1'}},
    {...good,selectedDataEdit:{...good.selectedDataEdit,setupEnd:-1}}]) {
    assert.throws(()=>checkSelectedDataReceipt(input,bad));
  }
  assert.equal(selectedSetupContext(file,'<template><p>test</p></template>').setupEnd,-1);
  assert.throws(()=>selectedSetupContext(file,'<script src="./external.js"></script><template><p/></template>'));
});

test('报警的多源调用识别命名及别名导入，已指定的单源区分对待', () => {
  const source=call=>'<script setup>import * as kf from "@kf/client";import {useAlarms as all} from "@kf/client";const data='+call+'</script><template><p>{{data}}</p></template>';
  assert(hasSelectedAlarmRead(file,source('all()'),'useAlarms',true));
  assert(!hasSelectedAlarmRead(file,source('all("s1")'),'useAlarms',true));
  assert(hasSelectedAlarmRead(file,source('all("s1")'),'useAlarms',false));
  assert(hasSelectedAlarmRead(file,source('kf.queryAlarmHistory(start,end,filter || undefined)'),'queryAlarmHistory',true));
  assert(!hasSelectedAlarmRead(file,source('kf.queryAlarmHistory(start,end,"s1")'),'queryAlarmHistory',true));
  assert(!hasSelectedAlarmRead(file,source('local.queryAlarmHistory(start,end)'),'queryAlarmHistory',true));
});

const frontend=process.env.KF_WORKBENCH_URL, executablePath=process.env.KF_AI_CHROME;
test('原模板内按列表业务主键固定实例，缺键或排序下标均须重新定位', {skip:!frontend||!executablePath},async t=>{
  const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser=await chromium.launch({executablePath});t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('**/selection-host',r=>r.fulfill({contentType:'text/html',body:'<main id="host"></main>'}));
  await page.goto(new URL('/selection-host',frontend).href);
  const fixtures=[
    {key:':key="row.id"',child:false,guard:'row.id === 0'},
    {key:'',child:false}, {key:':key="i"',child:false}, {key:':key="i"',child:true},
  ];
  for(const [index,fixture] of fixtures.entries()){
    await page.evaluate(async ({file,card,fixture,index})=>{
      const {buildPreviewDocument}=await import('/src/ai-client/preview-build.js');
      const repeat='v-for="(row,i) in rows" '+fixture.key;
      const item=fixture.child ? '<DeviceCard '+repeat+' :name="row.name"/>' : '<article '+repeat+'><h3>{{row.name}}</h3><span>演示值</span></article>';
      const files={[file]:card,'src/main.js':"import {createApp} from 'vue';import App from './App.vue';createApp(App).mount('#app')",
        'src/App.vue':'<script setup>import DeviceCard from "./DeviceCard.vue";const rows=[{id:0,name:"甲设备"},{id:2,name:"乙设备"}]</script><template><main>'+item+'</main></template>'};
      const built=buildPreviewDocument(files,index,{schema:2,variables:[]});
      if(built.issues.length)throw Error(JSON.stringify(built.issues));
      const frame=document.createElement('iframe');frame.setAttribute('sandbox','allow-scripts');frame.srcdoc=built.html;
      document.getElementById('host').replaceChildren(frame);
      window.received=new Promise(resolve=>{
        function listen(event){
          if(event.source===frame.contentWindow&&event.data.event==='select'){
            window.removeEventListener('message',listen);resolve(event.data.data.selectedInstance);
          }
        }
        window.addEventListener('message',listen);
      });
    },{file,card,fixture,index});
    await page.frameLocator('iframe').locator('article span').first().click();
    const selected=await page.evaluate(()=>window.received);
    assert.equal(selected.guardExpression,fixture.guard);
    assert.equal(selected.instanceLabel,'甲设备');assert.equal(selected.instanceCount,2);
  }
});

// modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
test('改稿后定位原卡片，显式保存才更新草稿，顶部和对话内保存状态一致', {skip:!frontend||!executablePath,timeout:90000},async t=>{
// end
  const {chromium,expect}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser=await chromium.launch({executablePath});t.after(()=>browser.close());
  for(const ambiguous of [false,true]) {
    const page=await browser.newPage({viewport:{width:1460,height:900}});
    try{
      await page.addInitScript(()=>{if(window===window.top)sessionStorage.setItem('userStore',JSON.stringify({
        loginInfo:{access_token:'fixture-only',userId:'ordinary'},userInfo:{userType:'03',tenantId:'fixture'}}))});
      const project={projectId:'selected-data-'+ambiguous,revision:'1',groupId:'default',name:'设备状态',template:2,defaultMode:'chat',
        capabilities:{chat:true,workspaceEdit:true,editBindings:true},bindings:{schema:2,
          variables:[{alias:'入口',source:'A',tag:'Tag1'},...(ambiguous?[{alias:'出口',source:'B',tag:'Tag1'}]:[])]},
        files:{[file]:card,'src/main.js':"import {createApp} from 'vue';import App from './App.vue';createApp(App).mount('#app')",
          'src/App.vue':'<script setup>import DeviceCard from "./DeviceCard.vue";const devices=[{id:0,name:"甲设备"},{id:1,name:"乙设备"}]</script><template><main><DeviceCard v-for="device in devices" :key="device.id" :name="device.name"/></main></template>'}};
      const requests=[];let saves=0;
      await page.route(new URL('/api/**',frontend).href,async route=>{
        const req=route.request(),path=new URL(req.url()).pathname;
        if(path.endsWith('/edit')||path.endsWith('/chat')){
          const input=req.postDataJSON();requests.push(input);
          const result=ambiguous&&!input.workspace.decisions?.length ? {message:'请选择工程变量',clarification:{kind:'point',key:'Tag1',
            options:[{label:'入口',detail:'A / Tag1',value:'入口'},{label:'出口',detail:'B / Tag1',value:'出口'}]}} : patched(input,ambiguous?'出口':'入口');
          return route.fulfill({json:{...result,revision:'1',projectId:project.projectId,requestId:'test',model:'test'}});
        }
        // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
        if (path.endsWith('/model-catalog')) {
          return route.fulfill({json:{models:[{id:'test',name:'测试模型',connection:'测试'}],defaultId:'test'}});
        }
        if(path.endsWith('/projects'))return route.fulfill({json:[project]});
        // end
        if(path.endsWith('/projects/'+project.projectId)){
          if(req.method()==='PUT'){Object.assign(project,req.postDataJSON(),{revision:'2'});saves++}
          return route.fulfill({json:project});
        }
        return route.fulfill({json:{errorCode:0,data:path.includes('oemConfig')?{subItemList:[]}:[]}});
      });
      await page.goto(new URL('/#/main/client-ai-workbench?group=default&project='+project.projectId,frontend).href);
      const preview=page.frameLocator('.viewport iframe:not(.staged)');
      const cards=preview.locator('article');
      await expect(cards).toHaveCount(2,{timeout:20000});
      async function pick(index){
        await page.getByRole('button',{name:'选取组件',exact:true}).click();
        await cards.nth(index).locator('span').click();
      }
      await pick(0);
      const goal='显示 Tag1，趋势看最近一小时';
      await page.getByRole('textbox',{name:'页面修改要求'}).fill(goal);
      await page.getByRole('button',{name:'发送',exact:true}).click();
      if(ambiguous){
        // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
        const choice = page.getByRole('region',{name:'待回答的问题'});
        await expect(choice).toBeVisible();
        await pick(1);
        await choice.getByRole('radio',{name:/出口/}).check();
        await choice.getByRole('button',{name:'提交回答'}).click();
        // end
      }
      await expect(cards.first()).toContainText('已接入',{timeout:20000});
      await expect(cards.last()).toContainText('演示值');
      assert.equal(requests.length,ambiguous?2:1);assert.equal(saves,0);
      for(const input of requests){
        assert.equal(input.message,goal);assert.equal(input.selection,leafId);
        const instance=input.workspace.selectedInstance;
        assert.equal(instance.file,file);assert.equal(instance.identity,0);assert.equal(instance.regionElementId,regionId);
        assert.equal(instance.instanceLabel,'甲设备');assert.equal(instance.instanceCount,2);
        assert.equal(instance.guardExpression,'$.vnode.key === 0');
        assert.deepEqual(instance.regionRange,elementRange(file,card,regionId));
      }
      if(ambiguous)assert.equal(requests[1].workspace.decisions[0].answer,'出口');
      assert.equal(project.files[file],card);
      // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
      const history = page.getByRole('log');
      const prompt = page.getByRole('textbox',{name:'页面修改要求'});
      const inline = history.getByRole('button',{name:'保存当前工程草稿'});
      await expect(inline).toBeEnabled();
      await expect.poll(() => history.evaluate(node =>
        node.scrollHeight - node.clientHeight - node.scrollTop)).toBeLessThan(3);
      await prompt.fill('下一轮保留的要求');
      await history.getByRole('button',{name:'查看效果'}).click();
      // Only the instance edited in this round should be highlighted, even after picking the other card.
      await expect.poll(() => cards.evaluateAll(nodes => nodes.map(node => node.getAnimations().length)),
        {intervals:[30,50,100]}).toEqual([1,0]);
      await page.keyboard.press('Escape');
      assert.equal(saves,0);
      if (ambiguous) await inline.evaluate(button => { button.click(); button.click(); });
      else await page.getByRole('button',{name:'保存草稿',exact:true}).click();
      await expect(history.getByText('已保存到工程草稿')).toBeVisible();
      await expect(inline).toHaveCount(0);
      await expect(prompt).toHaveValue('下一轮保留的要求');
      assert.equal(saves,1);
      // end
      assert.match(project.files[file],/usePoint\(/);
    } finally {await page.close()}
  }
});
// end
