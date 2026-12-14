// modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
export async function exercisePointBinding({url,executablePath,request,asset,screenshot,expectedEntry}) {
// end
  const {chromium,expect}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const profile=await mkdtemp(join(tmpdir(),'kf-isolated-binding-'));
  const id='binding-review', prefix='/api/ai-client/projects/'+id;
  const target=url.replace(/\/?$/,'/')+'#/main/client-ai-workbench?group=default&project='+id;
  const banner='src/views/home/HomePage.vue';
  const errors=[], receipts=[];
  let context, page, calls=0, saves=0, user='editor';
  const btn=name=>page.getByRole('button',{name,exact:true});
  async function boot() {
    context=await chromium.launchPersistentContext(profile,{executablePath,ignoreHTTPSErrors:true,
      args:['--no-proxy-server'],viewport:{width:1540,height:950}});
    await context.routeWebSocket(/\/(ws|socket\.io)(\/|\?|$)/,ws=>ws.close());
    await context.route('**/*',async route=>{
      const req=route.request(), uri=new URL(req.url()), path=uri.pathname;
      if (!path.startsWith('/api/') && !(asset && path.includes('/api/'))) {
        if(uri.origin!==new URL(url).origin || !['GET','HEAD'].includes(req.method())) return route.abort();
        return asset ? asset(route,uri) : route.continue();
      }
      try {
        let data={errorCode:0,data:path.endsWith('oemConfig')?{subItemList:[]}:[]};
        let status=200;
        if(path.endsWith('/projects')) data=[{projectId:id,name:'点位绑定测试',groupId:'default',template:2,hasProjectPermission:true}];
        if([prefix,prefix+'/draft-history',prefix+'/source-tree',prefix+'/point-bindings'].includes(path)){
          const payload=req.method()!=='GET'?req.postDataJSON():undefined;
          const result=await request(path.slice(prefix.length)+uri.search,payload);
          status=result.status;
          data=result.data;
          if(req.method()==='PUT') {saves++; receipts.push(status); if (status!==200) console.error('save',status,JSON.stringify(data).slice(0,250));}
          if(!payload && path===prefix) {
            data.defaultMode='chat';
            data.capabilities={...data.capabilities,chat:true,workspaceEdit:true,conversationHistory:false};
          }
        }
        if(path.endsWith('/model-catalog')) data={models:[],defaultId:''};
        if(path.endsWith('/model-catalog/preference')) data={selection:null};
        if(path.endsWith('/chat') || path.endsWith('/edit')){
          calls++;
          const input=req.postDataJSON();
          // Exercise the real planner, point directory, draft store and preview with an injected generator only.
          const response=await request('/chat',input);
          status=response.status;
          // modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
          if (expectedEntry) {
            assert.ok(['native','assistant'].includes(expectedEntry));
            assert.equal(path,expectedEntry==='native' ? prefix+'/chat' : '/api/assistant/smart-client/'+id+'/edit');
            data=response.data;
            assert.equal(data.projectId,id);
            assert.equal(data.revision,input.revision);
            assert.ok(data.requestId);
            if (expectedEntry==='assistant') assert.ok(data.model);
            console.log('verified workbench route and receipt',path,calls);
          } else {
            data={...response.data,projectId:id,revision:input.revision,requestId:'fixture-'+calls,model:'fixture'};
          }
          // end
        }
        return await route.fulfill({status,json:data});
      } catch(error) {errors.push(error.message);await route.abort().catch(()=>{});}
    });
    page=await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('requestfailed',req=>{ if(!req.url().includes('api/') && req.failure()?.errorText!=='net::ERR_ABORTED') console.log('failed asset',req.url().slice(-86)); });
    page.on('pageerror',error=>errors.push(error.message));
    page.on('dialog',dialog=>dialog.accept());
    await page.addInitScript(identity=>{
      if(window===window.top)sessionStorage.setItem('userStore',JSON.stringify({loginInfo:{access_token:'test-only',userId:identity},userInfo:{tenantId:'test',userType:'03'}}));
    },user);
    await page.goto(target,{waitUntil:'domcontentloaded'});
    await expect(btn('草稿记录').or(btn('恢复草稿 · 1'))).toBeVisible({timeout:20000});
  }
  try {
    await boot();
    const send=async text=>{
      await page.getByLabel('页面修改要求').fill(text);
      await btn('发送').click();
    };
    const visible=()=>page.frameLocator('.viewport iframe:not(.staged)').getByRole('heading');
    await send('首页显示 PT01 的实时压力，单位 MPa');
    await expect(visible()).toHaveText('东泵房 · 出口压力',{timeout:15000});
    await expect(page.getByText(/已绑定 PT01/).first()).toBeVisible();
    assert.equal(calls,1);
    assert.equal(saves,0);
    await btn('保存草稿').click();
    await expect(btn('保存草稿')).toHaveCount(0);
    assert.equal((await request()).data.bindings.variables[0].alias,'PT01');
    await send('首页改为展示 TT01 的实时温度，单位 ℃');
    const panel=page.locator('.question-panel');
    await expect(panel.getByRole('radio')).toHaveCount(2);
    assert(!(await panel.innerText()).includes('受限站'));
    await expect(visible()).toHaveText('东泵房 · 出口压力');
    await panel.getByText(/西泵房/).first().click();
    if(screenshot) await panel.screenshot({path:screenshot,animations:'disabled'});
    await btn('提交回答').click();
    await expect(visible()).toHaveText('西泵房 · 供水温度',{timeout:15000});
    await expect(page.getByText(/已绑定 TT01/).first()).toBeVisible();
    await btn('保存草稿').click();
    await expect(btn('保存草稿')).toHaveCount(0);
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(visible()).toHaveText('西泵房 · 供水温度',{timeout:15000});
    const reading=page.frameLocator('.viewport iframe:not(.staged)').locator('main p');
    for(const [patch,text] of [
      [{value:0,quality:192},/^0 ℃/],
      [{value:0,quality:0},/^坏质量 ℃/],
      [{value:null,quality:192},/^— ℃/],
      [{value:null,error:'模拟中断'},/^读取失败 ℃/],
      [{value:22.5,quality:192,error:null},/^22\.5 ℃/],
    ]) {
      await reading.evaluate((_,patch)=>{
        const sdk=window.__KF_STUDIO_PREVIEW__;
        const {variables}=sdk.snapshot;
        sdk.snapshot={...sdk.snapshot,variables:{...variables,TT01:{...variables.TT01,...patch}}};
        window.dispatchEvent(new Event('kf-snapshot-change'));
      },patch);
      await expect(reading).toHaveText(text);
    }
    const saved=(await request('?view=source')).data;
    assert.match(saved.files[banner],/usePoint\("TT01"\)/);
    assert.deepEqual(saved.bindings.variables.map(point=>point.alias),['PT01','TT01']);
    assert.equal(saved.bindings.dataSources.length,2);
    assert.deepEqual(receipts,[200,200]);
    assert.equal(calls,3);
    assert.deepEqual(errors,[]);
    console.log('PASS unique, choose, preview, save, reload, zero, bad quality, missing, outage and recovery',calls,saves);
  } catch(error) {
    console.error(errors,receipts,await page?.locator('body').innerText().then(value=>value.slice(-850)).catch(()=>{}));
    throw error;
  } finally {
    await context?.close();
    await rm(profile,{recursive:true,force:true});
  }
}
// end
