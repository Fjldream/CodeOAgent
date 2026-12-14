// modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,posix} from 'node:path';

export async function exerciseDraftRecovery({url,executablePath,request,asset,screenshot}) {
  const {chromium,expect}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const profile=await mkdtemp(join(tmpdir(),'kf-isolated-recovery-'));
  const id='draft-recovery', prefix='/api/ai-client/projects/'+id;
  const target=url.replace(/\/?$/,'/')+'#/main/client-ai-workbench?group=default&project='+id;
  const logo='src/assets/logo.png', banner='src/views/home/HomePage.vue';
  const errors=[], receipts=[];
  let context, page, calls=0, saves=0, user='editor';
  const btn=name=>page.getByRole('button',{name,exact:true});
  const restore=()=>btn('恢复到编辑区');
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
        if(path.endsWith('/projects')) data=[{projectId:id,name:'草稿保护测试',groupId:'default',template:2,hasProjectPermission:true}];
        if([prefix,prefix+'/draft-history',prefix+'/source-tree'].includes(path)){
          const payload=req.method()==='PUT'?req.postDataJSON():undefined;
          const result=await request(path.slice(prefix.length)+uri.search,payload);
          status=result.status;
          data=result.data;
          if(payload) {saves++; receipts.push(status);}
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
          assert.equal(input.file,banner);
          assert(input.paths.includes(logo));
          const src=posix.relative(posix.dirname(banner),logo);
          data={projectId:id,revision:input.revision,file:banner,requestId:'test',model:'fixture',
            source:input.source.replace('</main>','<strong>恢复验收</strong><img alt="测试标志" src="./'+src+'"/></main>'),message:'已插入测试标志。'};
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
  const reload=async()=>{await page.reload({waitUntil:'domcontentloaded'});await expect(btn('恢复草稿 · 1')).toBeVisible({timeout:15000});};
  const backed=async()=>expect(page.getByLabel('本机已备份')).toBeAttached({timeout:10000});
  async function recover() {
    await btn('恢复草稿 · 1').click();
    await expect(restore()).toBeEnabled();
    await page.getByRole('button',{name:/新增.*logo.png/}).click();
    await expect.poll(()=>page.locator('.kf-draft-dialog img').evaluate(el=>el.naturalWidth)).toBe(12);
    if(screenshot) await page.screenshot({path:screenshot});
    await restore().click();
    await expect(page.getByRole('dialog',{name:'草稿记录'})).toBeHidden();
    await backed();
    const img=page.frameLocator('.viewport iframe:not(.staged)').getByAltText('测试标志');
    await expect(img).toBeVisible({timeout:15000});
    await expect.poll(()=>img.evaluate(el=>el.naturalWidth)).toBe(12);
    await expect(page.locator('.kf-draft-records')).toHaveText('草稿记录');
    assert.equal(saves,0);
  }
  try {
    const original=(await request()).data;
    await boot();
    const image=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');canvas.width=12;canvas.height=8;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#357abb';ctx.fillRect(0,0,12,8);return canvas.toDataURL();
    });
    await page.getByLabel('选择图片文件').setInputFiles({name:'logo.png',mimeType:'image/png',buffer:Buffer.from(image.split(',')[1],'base64')});
    await expect(page.getByLabel('移除参考图',{exact:true})).toBeEnabled();
    await page.getByLabel('页面修改要求').fill('把这张图放到首页');
    await btn('发送').click();
    await expect(page.frameLocator('.viewport iframe:not(.staged)').getByAltText('测试标志')).toBeVisible({timeout:15000});
    await backed();
    assert.equal((await request()).data.revision,original.revision);
    await reload();
    await recover();
    console.log('刷新恢复代码和原图通过，服务器草稿未改变');
    // This is a disposable Chromium process with a private profile. No unload handler can run.
    const cdp=await context.newCDPSession(page);
    const closed=context.waitForEvent('close',{timeout:15000});
    void cdp.send('Browser.crash').catch(()=>{});
    await closed;
    console.log('模拟浏览器进程已退出');
    const remote='src/composables/Remote.js';
    const parallel=(await request('',{revision:original.revision,files:{[remote]:'export default 42'}})).data;
    user='another';
    await boot();
    await btn('草稿记录').click();
    await page.getByText('本地恢复点',{exact:true}).click();
    await expect(page.getByText('此浏览器没有其他未保存的修改')).toBeVisible();
    await context.close();
    console.log('隔离账号检查完成');
    user='editor';
    await boot();
    await recover();
    await btn('保存草稿').click();
    await expect(btn('保存草稿')).toHaveCount(0);
    const saved=(await request()).data;
    assert.equal(saved.files[remote],'export default 42');
    assert.equal(saved.files[logo],image);
    assert.match(saved.files[banner],/恢复验收/);
    assert.notEqual(saved.revision,parallel.revision);
    console.log('独立浏览器崩溃后重开通过，账号隔离、合并他人独立修改和原图字节一致');
    await page.reload({waitUntil:'domcontentloaded'});
    await btn('草稿记录').click();
    await expect(restore()).toBeEnabled();
    await expect(page.locator('.file-tabs')).toContainText('删除 · '+logo);
    await restore().click();
    await backed();
    assert.equal((await request()).data.revision,saved.revision);
    await btn('保存草稿').click();
    await expect(btn('保存草稿')).toHaveCount(0);
    const reverted=(await request()).data;
    assert.equal(reverted.files[logo],undefined);
    assert.equal(reverted.files[banner],original.files[banner]);
    assert.notEqual(reverted.revision,saved.revision);
    assert.notEqual(reverted.revision,parallel.revision);
    assert.equal((await request('/draft-history?revision='+saved.revision)).data.files[logo],image);
    console.log('历史版本对比、删除图片、另存新版本、旧稿仍可读通过');
    await btn('草稿记录').click();
    await expect(restore()).toBeEnabled();
    await restore().click();
    await backed();
    const concurrent=await request('',{revision:reverted.revision,files:{[banner]:'<template><main>他人的修改</main></template>'}});
    assert.equal(concurrent.status,200);
    await btn('保存草稿').click();
    await expect.poll(()=>receipts.length).toBe(3);
    assert.deepEqual(receipts,[200,200,409]);
    await expect(btn('保存草稿')).toBeEnabled();
    await reload();
    await btn('恢复草稿 · 1').click();
    await expect(page.getByText(/同一处有其他修改/)).toBeVisible();
    await expect(restore()).toBeDisabled();
    await expect(btn('下载副本')).toBeEnabled();
    assert.equal((await request()).data.revision,concurrent.data.revision);
    assert.equal(calls,1);
    assert.deepEqual(errors,[]);
    console.log('并发保存返回 409，重开标出冲突并保留副本。模拟回复次数',calls);
  } catch(error) {
    console.log('browser errors',errors,await page?.locator('body').innerText({timeout:1000}).then(text=>text.slice(-750)).catch(()=>null));
    if (screenshot) await page?.screenshot({path:screenshot+'.error.png',timeout:2000}).catch(()=>{});
    throw error;
  } finally {
    await context?.close().catch(()=>{});
    await rm(profile,{recursive:true,force:true});
  }
}
// end
