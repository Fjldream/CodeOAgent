// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {writeFile} from 'node:fs/promises';
import {digest,url,staticAsset} from './transport.mjs';
// modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
import {checkPage as checkDefaultPage,dimensions,reference} from './checks.mjs';
// end
const {expect}=createRequire(new URL('../../../../agent-app/package.json',import.meta.url))('@playwright/test');
const models=[{id:'isolated',name:'模拟端点',connection:'隔离验收',efforts:[],image:true,version:'fixture-v1'}];
const brief=error=>String(error.message || error).replace(/\x1B\[[0-9;]*m/g,'').slice(0,400);
const fileDigest=files=>digest(JSON.stringify(Object.entries(files).sort(([a],[b])=>a.localeCompare(b))));
const button=(page,name)=>page.getByRole('button',{name,exact:typeof name==='string'});
const viewport={width:1600,height:970};
const sourceKey='src/views/home/HomePage.vue';

// modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
export async function exercise({browser,entry,item,worker,output,review,checkPage=checkDefaultPage}) {
  // end
  const projectId=randomUUID();
  const project={projectId,name:'隔离验收'+item.id};
  const started=Date.now();
  const evidence={id:item.id,entry,projectId,steps:[],edits:[],exceptions:[],problems:[],tokens:0};
  const mark=name=>evidence.steps.push([name,Date.now()-started]);
  const request=(...args)=>worker.call('request',...args);
  const root=url(entry);
  const context=await browser.newContext({viewport});
  const trace=[];
  let page,revision,reopened,submitted,published,selection,initial;
  let stage='create';
  const capture=async (name,target=page)=>{
    if (target && output) await target.screenshot({path:join(output,entry+'-'+item.id+'-'+name+'.png'),timeout:5000}).catch(()=>{});
  };
  const problem=(where,e)=>evidence.problems.push({where,reason:brief(e)});
  const check=async (label,observe)=>{
    try {const result=await observe();mark(label);return result;}
    catch(error){problem(label,error);return null;}
  };
  try {
    const policy=await worker.call('open',entry,item,project);
    if (item.kind==='alarm') {
      assert.deepEqual(policy,{viewer:false,operator:true,other:false});
      evidence.policy=policy;
    }
    const created=await request('/','GET');
    assert.equal(created.status,200,created.body?.error);
    initial=created.body;
    revision=initial.revision;
    assert.ok(initial.files[sourceKey] && initial.projectId===projectId && initial.template===2);
    mark('create');
    await context.addInitScript(()=>{
      if(window===window.top && location.protocol==='https:') sessionStorage.setItem('userStore',JSON.stringify({
        loginInfo:{access_token:'isolated-browser',userId:'101'},userInfo:{tenantId:'evaluation',userType:'03'}
      }));
    });
    await context.routeWebSocket(/.*/,socket=>socket.close());
    await context.route('**/*',async route=>{
      const req=route.request(),uri=new URL(req.url()),path=uri.pathname,method=req.method();
      if (uri.origin!==new URL(root).origin) return route.abort();
      try {
        if (!path.includes('/api/')) {
          if (!['GET','HEAD'].includes(method) || !uri.href.startsWith(root)) return route.abort();
          return await route.fulfill(await staticAsset(entry,uri));
        }
        const body=req.postData() && req.headers()['content-type']?.includes('json') ? req.postDataJSON() : undefined;
        const key='/projects/'+projectId;
        const edit=/\/(chat|edit)$/.test(path);
        const publish=path.endsWith('/ops/publish');
        if (edit || publish || path.includes(key)) {
          let endpoint=path.slice(path.indexOf(key)+key.length) || '/';
          if (edit) {
            endpoint=path.endsWith('/chat')?'/chat':'/edit';
            assert.equal(endpoint,entry==='native'?'/chat':'/edit');
            assert.ok(evidence.edits.length<6,'超过预期的自动重试次数');
            assert.equal(body.revision,revision);
          } else if (publish) {
            assert.equal(body.guid,projectId);
            assert.equal(body.projectType,7);
            assert.equal(body.revision,revision);
            assert.ok(submitted && reopened,'必须人工点保存、重新打开再发布');
            endpoint='/publish';
          }
          const res=await request(endpoint+uri.search,method,publish?{revision}:body);
          if (method!=='GET' || res.status>=400) trace.push([method,endpoint,res.status,res.body?.error]);
          if (edit && Array.isArray(res.body)) {
            const last=res.body.at(-1), usage=last.result?.usage || last.usage;
            const event={type:last.type,task:body.workspace?.taskId,meter:body.taskMeter?.id,receipt:usage?.total,
              matched:body.message.includes(item.prompt)?'first':item.followup && body.message.includes(item.followup)?'second':'other',
              image:!!body.referenceId,reason:last.message,pause:last.taskPause,retained:last.checkpoint?.files,
              files:[...Object.keys(last.result?.files||{}),...Object.keys(last.result?.updated||{})]};
            event.promptId=digest(body.message).slice(0,16);
            event.taskResult=last.result?.message?.slice(0,240);
            evidence.edits.push(event);
            return await route.fulfill({status:res.status,headers:res.headers,body:res.body.map(e=>JSON.stringify(e)).join('\n')+'\n'});
          }
          let data=res.body;
          if (endpoint==='/' && method==='GET' && !uri.search && data.files) {
            if (submitted) reopened=data;
          }
          if (endpoint==='/' && method==='PUT' && res.status===200) {
            submitted=body;
            revision=data.revision;
          }
          if (publish && res.status===201) {published=data;data={errorCode:0,data};}
          return await route.fulfill({status:res.status,json:data});
        }
        let data={errorCode:0,data:path.endsWith('oemConfig')?{companyName:'KingFusion',subItemList:[]}:[]};
        if(path.endsWith('/projects')) data=[initial];
        if(path.endsWith('/model-catalog')) data={models,defaultId:models[0].id};
        if(path.endsWith('/model-catalog/preference')) {
          if(method==='POST')selection=body.selection;
          data={selection};
        }
        if(path.endsWith('/assistant/workspace')) data={owner:'101',plans:[]};
        if (path.endsWith('/oemImg/leftIcon.png')) return route.fulfill({status:204});
        return await route.fulfill({json:data});
      } catch(error){
        if(!page?.isClosed() && !/closed|aborted|disposed/i.test(error.message)) evidence.exceptions.push(brief(error));
        await route.fulfill({status:502,json:{error:'隔离评测请求失败'}}).catch(()=>{});
      }
    });
    page=await context.newPage();
    page.setDefaultTimeout(9500);
    page.on('pageerror',e=>evidence.exceptions.push(brief(e)));
    stage='open';
    await page.goto(root+'#/main/client-ai-workbench?group=default&project='+projectId,{waitUntil:'domcontentloaded',timeout:45000});
    const editor=page.getByRole('textbox',{name:'页面修改要求'});
    async function enterChat() {
      const tab=page.locator('.el-radio-button').filter({hasText:'AI 开发'}).first();
      await tab.waitFor({timeout:23000});
      if (!await tab.locator('input').isChecked()) await tab.click();
      await editor.waitFor({timeout:16000});
    }
    await enterChat();
    mark(stage);
    const frame=page.locator('.studio .viewport iframe:not(.staged)').last().contentFrame();
    const save=page.locator('.draft-save');
    if (item.kind==='image') {
      stage='image';
      const buffer=await reference(context,item);
      evidence.imageHash=digest(buffer);
      await page.locator('input[aria-label="选择图片文件"]').setInputFiles({name:item.id+'.png',mimeType:'image/png',buffer});
      await page.locator('.studio').getByText(item.id+'.png',{exact:false}).first().waitFor();
      mark(stage);
    }
    async function send(text,round) {
      stage=round;
      await editor.fill(text);
      const previous=evidence.edits.length;
      await button(page,'发送').click();
      if (item.kind==='long') {
        const resume=button(page,/继续任务/);
        await resume.waitFor();
        assert.equal(evidence.edits.at(-1).pause,'rate-limit');
        assert.ok(evidence.edits.at(-1).retained.length>0);
        mark('paused');
        await resume.click();
      }
      await expect.poll(()=>evidence.edits.length,{timeout:13500}).toBeGreaterThan(previous);
      await expect.poll(()=>evidence.edits.at(-1).type,{timeout:6500}).toBe('result');
      await expect(save).toBeEnabled({timeout:18000});
      await expect(frame.locator('main h1')).toHaveText(item.title,{timeout:9000});
      assert.equal(evidence.edits[previous].matched,round);
      mark(round);
    }
    await send(item.prompt,'first');
    if(item.followup) {
      stage='first-preview';
      await checkPage(frame,item,{first:true});
      mark(stage);
      await send(item.followup,'second');
    }
    stage='preview';
    evidence.preview=await check('preview',()=>checkPage(frame,item));
    if (!evidence.preview || item.id.endsWith('01') || item.id.startsWith('F')) await capture('preview');
    evidence.feedback=await page.locator('body').innerText().then(text=>text.slice(-480));
    stage='save';
    await save.click();
    await expect(save).toHaveCount(0,{timeout:12500});
    assert.ok(submitted && revision!==initial.revision,'未收到新草稿版本');
    assert.equal(submitted.revision,initial.revision);
    evidence.revision=revision;
    mark(stage);
    stage='reopen';
    await page.reload({waitUntil:'domcontentloaded'});
    await enterChat();
    await check('reopen-content',()=>checkPage(frame,item,{full:false}));
    assert.equal(reopened?.revision,revision);
    for (const [file,content] of Object.entries(submitted.files)) assert.equal(reopened.files[file],content,file);
    assert.ok(Object.keys(submitted.files).includes(sourceKey));
    evidence.sourceHash=fileDigest(reopened.files);
    evidence.variables=reopened.bindings?.variables?.length || 0;
    evidence.pages=Object.keys(reopened.files).filter(path=>path.startsWith('src/views/') && path.endsWith('.vue')).length;
    if (item.kind==='long') assert.ok(evidence.pages>=4);
    if (item.kind==='multi') assert.ok(evidence.pages>=2);
    mark(stage);
    stage='publish';
    await button(page,'发布').click();
    await expect.poll(()=>published?.revision,{timeout:24000}).toBe(revision);
    assert.ok(published.releaseId && published.projectId===projectId);
    evidence.releaseId=published.releaseId;
    mark(stage);
    stage='deploy';
    const deployed=await request('/deploy','POST',{releaseId:published.releaseId,expected:null});
    assert.equal(deployed.status,200);
    evidence.status=deployed.body;
    for (const [key,value] of Object.entries({registered:true,revision,releaseId:published.releaseId,
      conflict:409,otherEditor:404,unauthenticated:401,denied:403,revoked:403,sourceHash:evidence.sourceHash}))
      assert.equal(deployed.body[key],value,key);
    const installed=await request('/__runtime/','GET');
    assert.equal(installed.status,200);
    assert.equal(digest(installed.body),deployed.body.siteHash);
    mark(stage);
    stage='runtime';
    const running=await context.newPage();
    running.setDefaultTimeout(4500);
    running.on('pageerror',e=>evidence.exceptions.push(brief(e)));
    await running.setViewportSize({width:1440,height:920});
    await running.setContent('<style>body{margin:0}iframe{border:0;width:100%;height:100%;display:block}</style><iframe sandbox="allow-scripts"></iframe>');
    await running.locator('iframe').evaluate((frame,html)=>{frame.srcdoc=html;},installed.body);
    const app=running.locator('iframe').contentFrame();
    evidence.runtime=await check('runtime',()=>checkPage(app,item));
    if (item.id.endsWith('01') || !evidence.runtime) await capture('runtime',running);
    if (review) {
      evidence.special=await check('special',()=>review(app,item,evidence.runtime || {}));
      if (evidence.special?.pass!==true) await capture('specific',running);
      if (item.kind==='trend') evidence.liveBound=evidence.variables>0;
    }
    evidence.layout=[];
    for (const width of [1440,820,390]) {
      await running.setViewportSize({width,height:width===390 ? 844:920});
      const size=await check('width-'+width,()=>dimensions(app,width));
      if(size) evidence.layout.push(size);
    }
    if (['multi','long','interaction'].includes(item.kind)) await check('mobile',()=>checkPage(app,item));
    if (evidence.problems.length) await capture('mobile',running);
    mark('end');
  } catch(error) {
    problem(stage,error);
    evidence.text=await page?.locator('body').innerText({timeout:900}).then(t=>t.slice(-450)).catch(()=>undefined);
    await capture('failure');
  } finally {
    await context.close().catch(()=>{});
    evidence.calls=await worker.call('close');
    evidence.tokens=evidence.calls.reduce((n,c)=>n+(c.tokens || 0),0);
    const totals=new Map(evidence.edits.filter(e=>e.meter).map(e=>[e.meter,e.receipt]));
    if (evidence.tokens!==[...totals.values()].reduce((a,b)=>a+b,0))
      problem('meter',Error('累计回执未与模拟用量对齐'));
    evidence.ms=Date.now()-started;
    evidence.trace=trace;
  }
  if (item.kind==='long') await check('resume',async()=>{
    assert.ok(evidence.edits[0].task && evidence.edits[0].task===evidence.edits[1]?.task);
    assert.equal(evidence.calls.filter(c=>c.limited).length,1);
    for(const file of evidence.edits[0].retained) assert.equal(evidence.calls.filter(c=>c.file===file && !c.limited && ['patch','create'].includes(c.stage)).length,1,file);
  });
  if (item.kind==='image' && !(evidence.edits[0]?.image && evidence.calls.some(c=>c.reference)))
    problem('reference',Error('未验证图像进入模型'));
  return evidence;
}
// end
