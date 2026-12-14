// modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,copyFile,rm,symlink,mkdir} from 'node:fs/promises';
import {join,posix} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createStore,publish,publishedRelease} from '../src/project-store.mjs';
import {picturePurpose} from '../../../devFront/src/ai-client/picture-purpose.js';

test('明确展示、参考、否定和待选择的图片用途',()=>{
  for (const text of ['把这张图放到首页','把这张照片作为首页背景','把这张参考图放到首页','不用参考设计，直接展示这张照片']) assert.equal(picturePurpose(text),'asset');
  for (const text of ['照着这张图做','按图生成看板','做一个这样的页面','参考布局，不要插入图片']) assert.equal(picturePurpose(text),'reference');
  for (const text of ['首页用这张图','','参考这个布局，也把图放到首页']) assert.equal(picturePurpose(text),undefined);
});

const frontend=process.env.KF_WORKBENCH_URL,chrome=process.env.KF_AI_CHROME;
test('工作台原图导入、发布、文件树粘贴和参考图分流',{skip:!frontend||!chrome,timeout:120000},async t=>{
  const {chromium,expect}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const directory=await mkdtemp(join(tmpdir(),'kf-image-placement-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const store=createStore(directory),id='picture-test',tenant='test';
  store.create(tenant,id,'图片验收',{schema:2,pressure:null,alarm:null},'default','fixture',2);
  const project=()=>({...store.read(tenant,id),defaultMode:'chat',capabilities:{chat:true,workspaceEdit:true,assets:true,sourceTree:true}});
  const browser=await chromium.launch({executablePath:chrome,args:['--no-proxy-server']});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1640,height:1000}});
  const requests=[],references=[];
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>window===window.top && sessionStorage.setItem('userStore',JSON.stringify({loginInfo:{access_token:'fixture',userId:'fixture'},userInfo:{tenantId:'test',userType:'03'}})));
  await page.route(new URL('/api/**',frontend).href,async route=>{
    const path=new URL(route.request().url()).pathname,method=route.request().method();
    let result={errorCode:0,data:path.endsWith('oemConfig')?{subItemList:[]}:[]};
    if(path.endsWith('/projects')) result=[project()];
    if(path.endsWith('/projects/'+id)) result=method==='PUT' ? store.save(tenant,id,route.request().postDataJSON().revision,route.request().postDataJSON()) : project();
    if(path.endsWith('/model-catalog')) result={models:[],defaultId:''};
    if(path.endsWith('/model-catalog/preference')) result={selection:null};
    if(path.endsWith('/reference-image')) {references.push(route.request().postDataJSON());result={id:'a'.repeat(64)};}
    if(path.endsWith('/chat')||path.endsWith('/edit')){
      const req=route.request().postDataJSON();
      requests.push(req);
      result={projectId:id,revision:req.revision,model:'fixture',requestId:'fixture',message:'已参考图片。',dialogueReply:true};
      if(!req.referenceId){
        const asset=req.paths.find(path=>path.endsWith('.png'));
        const src=posix.relative(posix.dirname(req.file),asset);
        result={...result,file:req.file,message:'已显示图片。',source:req.source.replace('</main>', '<img alt="验收原图" src="./'+src+'"/></main>')};
      }
    }
    await route.fulfill({json:result});
  });
  await page.goto(frontend+'/#/main/client-ai-workbench?group=default&project='+id,{waitUntil:'domcontentloaded'});
  const dataUrl=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=8;canvas.height=6;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#38f';ctx.fillRect(0,0,4,3);return canvas.toDataURL();
  });
  const buffer=Buffer.from(dataUrl.split(',')[1],'base64');
  const attachment={name:'logo.png',mimeType:'image/png',buffer};
  async function send(text) {
    await page.getByLabel('选择图片文件').setInputFiles(attachment);
    // modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
    await expect(page.getByLabel('移除参考图',{exact:true})).toBeEnabled();
    // end
    await page.getByLabel('页面修改要求').fill(text);
    await page.getByRole('button',{name:'发送',exact:true}).click();
  }
  await send('把这张图放到首页');
  await expect.poll(()=>requests.length).toBe(1);
  assert.equal(references.length,0);
  assert.equal(requests[0].referenceId,undefined);
  assert.match(requests[0].conversation.text,/src\/assets\/logo.png/);
  assert(!JSON.stringify(requests[0]).includes(buffer.toString('base64')));
  const preview=page.frameLocator('.viewport iframe:not(.staged)').getByAltText('验收原图');
  await expect(preview).toBeVisible({timeout:10000});
  await expect.poll(()=>preview.evaluate(el=>el.naturalWidth)).toBe(8);
  await page.getByRole('button',{name:'保存草稿',exact:true}).click();
  await expect.poll(()=>project().files['src/assets/logo.png']).toBe(dataUrl);
  const center=join(directory,'center');
  await mkdir(center);
  await symlink(fileURLToPath(new URL('../src/',import.meta.url)),join(directory,'src'),'dir');
  await copyFile(new URL('../center/build.mjs',import.meta.url),join(center,'build.mjs'));
  execFileSync(process.execPath,[fileURLToPath(new URL('../center/prepare-compiler.mjs',import.meta.url)),join(center,'compiler.cjs')]);
  const {buildCenterClient}=await import(pathToFileURL(join(center,'build.mjs')));
  const release=await publish(store,tenant,id,project().revision,buildCenterClient);
  const runtime=await browser.newPage();
  const site=publishedRelease(store,tenant,id,release.releaseId).directory;
  await runtime.route('http://published.test/',route=>route.fulfill({contentType:'text/html',path:join(site,'site/index.html')}));
  await runtime.goto('http://published.test/');
  await expect.poll(()=>runtime.getByAltText('验收原图').evaluate(el=>el.naturalWidth)).toBe(8);
  assert.equal(await runtime.getByAltText('验收原图').getAttribute('src'),dataUrl);
  await runtime.close();
  await send('照着这张图做');
  await expect.poll(()=>requests.length).toBe(2);
  assert.equal(requests[1].referenceId,'a'.repeat(64));
  assert(references[0].encoded.startsWith('/9j/'));
  await send('首页用这张图');
  const panel=page.getByRole('region',{name:'待回答的问题'});
  await expect(panel.getByText('这张图片要怎么用？')).toBeVisible();
  assert.equal(requests.length,2);
  await panel.getByLabel(/参考图片做界面/).check();
  await panel.getByRole('button',{name:'提交回答'}).click();
  await expect.poll(()=>requests.length).toBe(3);
  assert.equal(requests[2].referenceId,'a'.repeat(64));
  await page.getByText('代码编辑',{exact:true}).click();
  const explorer=page.frameLocator('iframe[title="CodinGame 工程代码工作台"]').locator('.explorer-folders-view');
  const assets=explorer.getByText('assets',{exact:true}).first();
  await assets.click({timeout:20000});
  await assets.evaluate((el,url)=>{
    const data=new DataTransfer();
    data.items.add(new File([Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0))],'logo.png',{type:'image/png'}));
    el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
  },dataUrl);
  await page.getByRole('button',{name:'保存草稿',exact:true}).click({timeout:8000});
  await expect.poll(()=>project().files['src/assets/logo_2.png']).toBe(dataUrl);
  // Exercise a native clipboard shortcut in a different folder as well as a named file paste.
  await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(frontend).origin});
  await page.evaluate(async url=>{
    const blob=await (await fetch(url)).blob();
    await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
  },dataUrl);
  await explorer.getByText('src',{exact:true}).first().click();
  await page.keyboard.press(process.platform==='darwin'?'Meta+v':'Control+v');
  await page.getByRole('button',{name:'保存草稿',exact:true}).click({timeout:8000});
  await expect.poll(()=>Object.keys(project().files).some(path=>/^src\/[^/]+\.png$/.test(path))).toBe(true);
  const shortcut=process.platform==='darwin'?'Meta':'Control';
  const selected=explorer.getByText('logo_2.png',{exact:true}).first();
  if (!await assets.isVisible()) await explorer.getByText('src',{exact:true}).first().click();
  if (!await selected.isVisible()) await assets.click();
  await selected.click();
  await page.keyboard.press(shortcut+'+c');
  await explorer.getByText('src',{exact:true}).first().click();
  await page.keyboard.press(shortcut+'+v');
  await page.getByRole('button',{name:'保存草稿',exact:true}).click({timeout:8000});
  await expect.poll(()=>project().files['src/logo_2.png']).toBe(dataUrl);
  assert.deepEqual(errors,[]);
});
// end
