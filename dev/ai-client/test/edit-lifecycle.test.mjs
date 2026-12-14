// modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
// modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
import {configuredChat,ModelDocumentError} from '../src/chat.mjs';
// end
import {serveEdit} from '../src/edit-stream.mjs';
import {body,json,listen} from '../src/http.mjs';
import {requestStreamedEdit} from '../../../devFront/src/ai-client/streamed-edit.js';

// modified by jinlong.feng at 2026-12-04 智能客户端默认采用KF开发态风格
test('规划和写稿收到同一风格默认值，参考图和点选请求使用各自的设计约束', {
  skip:process.platform === 'win32' && '此子进程夹具使用 POSIX 可执行脚本',
},async t => {
  const folder = await mkdtemp(join(tmpdir(),'kf-style-prompt-'));
  t.after(() => rm(folder,{recursive:true,force:true}));
  const binary = join(folder,'prompt.cjs');
  const {readFile} = await import('node:fs/promises');
  const devCenter = await readFile(new URL('../../../devFront/src/style.scss',import.meta.url),'utf8');
  const primary = devCenter.match(/'primary':\s*\('base':\s*(#[0-9a-f]{6})\)/)[1];
  // modified by jinlong.feng at 2026-12-04 智能客户端通用KF默认视觉
  const tokens = ['--app-primary:'+primary,'--app-bg:#e9edf2','--app-text:#18263a','--app-border:#e2e7ed'];
  // end
  await writeFile(binary,'#!'+process.execPath+'\n'+`
    const fs = require('node:fs');
    const path = require('node:path');
    // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
    let input = '';
    process.stdin.setEncoding('utf8').on('data',chunk => { input += chunk; });
    // end
    process.stdin.on('end', () => {
      const config = JSON.parse(fs.readFileSync(path.join(process.env.XDG_CONFIG_HOME,'opencode','opencode.json'),'utf8'));
      const prompt = config.agent.kfclient.prompt;
      // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
      const payload = JSON.parse(input);
      // end
      const result = {message:'已读取',defaultStyle:prompt.includes('KF 开发态默认风格'),
        // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
        sectionsOnly:!Object.hasOwn(payload,'source') && Array.isArray(payload.sourceSections) && prompt.includes('needsFullSource'),
        // end
        projectStyle:prompt.includes('延续配色'),reference:prompt.includes('按本轮文字说明和参考图'),
        selected:prompt.includes('仅调整本轮选区'),starterRule:prompt.includes('.home-page { --app-primary:'),matchesTheme:${JSON.stringify(tokens)}.every(token=>prompt.includes(token)),
        // modified by jinlong.feng at 2026-12-04 智能客户端通用KF默认视觉
        layouts:['列表','表单','详情','总览'].every(kind=>prompt.includes(kind)),
        hierarchy:prompt.includes('首屏优先展示用户最关心的内容') && prompt.includes('突出一个主要操作')};
        // end
      console.log(JSON.stringify({type:'text',part:{text:JSON.stringify(result)}}));
    });
  `,{mode:0o700});
  const generate = configuredChat({KF_AI_ENABLE_CHAT:'true',KF_MODEL_ID:'fixture',KF_MODEL_BASE_URL:'http://localhost',KF_OPENCODE_BINARY:binary});
  const base = {file:'src/App.vue',message:'制作巡检页',source:'<template/>'};
  for (const stage of ['brief','plan','create','patch']) {
    const reply = await generate({...base,stage});
    // modified by jinlong.feng at 2026-12-04 智能客户端通用KF默认视觉
    assert.ok(reply.defaultStyle && reply.projectStyle && reply.hierarchy,stage);
    // end
    if (stage !== 'brief') assert.ok(reply.matchesTheme && reply.layouts,stage);
  }
  const starter = await generate({...base,stage:'patch',projectLayout:{factoryPageStyle:true}});
  // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
  assert.equal(starter.sectionsOnly,false);
  assert.equal((await generate({...base,stage:'patch',source:undefined,sourceSections:['<template/>']})).sectionsOnly,true);
  // end
  assert.ok(starter.starterRule && starter.matchesTheme);
  assert.equal((await generate({...base,stage:'patch'})).starterRule,false);
  const image = Buffer.from([255,216,255,192,0,11,8,0,12,0,24,1,1,17,0,255,217]).toString('base64');
  const reference = await generate({...base,stage:'create',referenceImage:image});
  assert.ok(reference.reference && !reference.defaultStyle);
  const selection = await generate({...base,stage:'patch',selection:'vue.0'});
  assert.ok(selection.selected && !selection.defaultStyle);
  assert.equal((await generate({...base,stage:'answer'})).defaultStyle,false);
  assert.equal((await generate({...base,file:'src/router/pages.js',stage:'patch'})).defaultStyle,false);
});
// end

// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
test('离开工作台不停止长任务，接回后主动停止仍取消同一模型调用', {timeout:15000}, async t => {
  const {editCheckpoints} = await import('../src/edit-checkpoints.mjs');
  const directory = await mkdtemp(join(tmpdir(),'kf-stop-long-'));
  const store = editCheckpoints(directory,['owner','project']);
  const id = 'a'.repeat(32), payload = {workspace:{taskId:id,retainCompleted:true}};
  let workers = 0, stopRequests = 0;
  const server = createServer(async (req,res) => {
    const input = await body(req);
    if (input.stopEdit) stopRequests++;
    await serveEdit(req,res,input,['owner','project'],json,(receive,signal) =>
      store.observe(id,'same base',receive,signal,async (emit,worker) => {
        workers++;
        emit('',{activity:'plan',message:'补齐各页面并接好导航。'});
        await new Promise(resolve => worker.addEventListener('abort',resolve,{once:true}));
        worker.throwIfAborted();
      }));
  });
  const url = await listen(server,0);
  t.after(async () => { server.closeAllConnections(); server.close(); await rm(directory,{recursive:true,force:true}); });
  for (const detach of [true,false]) {
    const controller = new AbortController(), connected = Promise.withResolvers();
    const response = requestStreamedEdit(url,'test',payload,controller.signal,event => {
      if (event.activity === 'plan') connected.resolve();
    });
    await connected.promise;
    controller.abort(detach ? new DOMException('离开工程','TaskDetached') : undefined);
    await assert.rejects(response,{name:detach ? 'TaskDetached' : 'AbortError'});
    assert.equal(stopRequests,detach ? 0 : 1);
  }
  await assert.rejects(requestStreamedEdit(url,'test',payload),/已停止/);
  assert.equal(workers,1);
});
// end

// modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
test('补充收据只展示针对新增要求的计划，接回也沿用最新说明', async t => {
  const {editCheckpoints} = await import('../src/edit-checkpoints.mjs');
  const directory = await mkdtemp(join(tmpdir(),'kf-amend-announcement-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const store = editCheckpoints(directory,['owner','project']);
  const id = 'b'.repeat(32), prior = '将导航放到顶部。', next = '保留底部导航。';
  const events = [];
  const observe = (requirements, run) => store.observe(id,'base',(_, event)=>events.push(event),undefined,run,requirements);
  await observe([],async (_publish,_signal,_saved,write) => {
    await write({editAnnouncement:prior,plan:{message:prior,tasks:[]},completed:{}});
    return {message:'生成候选'};
  });
  await observe(['底部导航保留'],async (publish,_signal,_saved,write) => {
    assert.deepEqual(events,[]);
    await write({editAnnouncement:prior,plan:{message:next,tasks:[]},completed:{},appliedSupplements:1});
    publish('',{activity:'plan',message:next});
    return {message:'已调整'};
  });
  const result = await observe(['底部导航保留'],() => assert.fail('接回已有结果不能重新生成'));
  assert.equal(result.editAnnouncement,next);
  assert.ok(events.some(event=>event.activity==='edit-announcement' && event.message===next));
  assert.ok(events.every(event=>event.message!==prior));
});
// end
test('规划只提前交付面向用户的完整说明，空正文区分输出上限、思考进度和未完成片段', {
  skip:process.platform === 'win32' && '此子进程夹具使用 POSIX 可执行脚本',
}, async t => {
  const folder = await mkdtemp(join(tmpdir(),'kf-plan-response-'));
  t.after(() => rm(folder,{recursive:true,force:true}));
  const binary = join(folder,'fixture.cjs');
  const message = '我会补齐“分析”页面，并接上导航。';
  await writeFile(binary, '#!'+process.execPath+'\n' + `
    let input = '';
    const send = event => console.log(JSON.stringify(event));
    process.stdin.on('data', chunk => input += chunk);
    process.stdin.on('end', () => {
      const mode = JSON.parse(input).message;
      if (mode === 'edit' || mode === 'clarify') {
        const result = {intent:mode, message:${JSON.stringify(message)}, tasks:[{message:'内部任务'}]};
        const text = JSON.stringify(result);
        for (const delta of text) send({type:'kf_text_delta',delta});
        send({type:'text',part:{text}});
      } else {
        if (mode === 'partial') send({type:'kf_text_delta',delta:'{"message":"看似完整但未经交付"}'});
        else send({type:'kf_reasoning_progress'});
        send({type:'step_finish',part:{reason:mode === 'length' ? 'length' : 'stop'}});
      }
    });
  `,{mode:0o700});
  const generate = configuredChat({KF_AI_ENABLE_CHAT:'true',KF_MODEL_ID:'fixture',KF_MODEL_BASE_URL:'http://localhost',KF_OPENCODE_BINARY:binary});
  const drafts = [];
  const request = {stage:'plan',file:'src/App.vue',onPlanPreview:value => drafts.push(value)};
  assert.equal((await generate({...request,message:'edit'})).message,message);
  assert.deepEqual(drafts,['',message]);
  drafts.length = 0;
  await generate({...request,message:'clarify'});
  assert.deepEqual(drafts,['']);
  for (const [mode,expected] of [['length',/输出已达长度上限/],['partial',/正文片段/],['empty',/仅收到了模型思考进度/]]) {
    await assert.rejects(generate({stage:'create',file:'src/views/analysis/AnalysisPage.vue',message:mode}),
      error => error instanceof ModelDocumentError && expected.test(error.message));
  }
});
// end

test('模型产生推理或正文时续时，心跳不续时，停止会终止子进程', {
  skip:process.platform === 'win32' && '此子进程夹具使用 POSIX 可执行脚本',
}, async t => {
  const folder = await mkdtemp(join(tmpdir(),'kf-edit-idle-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const binary = join(folder,'opencode-fixture.cjs');
  await writeFile(binary,'#!'+process.execPath+'\n'+`
    let request='';
    const send = value => console.log(JSON.stringify(value));
    process.stdin.on('data',part=>request+=part);
    process.stdin.on('end',()=>{
      const {message} = JSON.parse(request);
      if (message === 'progress') {
        let increments=0;
        const activity=setInterval(()=>{
          if (++increments <= 13) send({type:'kf_reasoning_progress'});
          else send({type:'kf_text_delta',delta:'代码'});
        },500);
        setTimeout(()=>{clearInterval(activity);send({type:'text',part:{text:'{"message":"完成"}'}});},14000);
      } else {
        send({type:'kf_text_delta',delta:'{"message":"未完成'});
        setInterval(()=>send({type:'heartbeat'}),35);
      }
    });
  `,{mode:0o700});
  const generate=configuredChat({KF_AI_ENABLE_CHAT:'true',KF_MODEL_BASE_URL:'http://localhost',KF_MODEL_ID:'fixture',KF_OPENCODE_BINARY:binary},{idleTimeoutMs:5000});
  const input={file:'src/App.vue',source:'<template/>',history:[]};
  // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
  const activity = [];
  assert.deepEqual(await generate({...input, message:'progress', onDelta:(text, meta) => {
    if (meta) activity.push([text, meta]);
  }}), {message:'完成'});
  assert.deepEqual(activity, [['', {activity:'processing'}]]);
  // end
  const partial=[];
  // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
  await assert.rejects(generate({...input,message:'idle',onDelta:(delta,meta)=>partial.push(meta || delta)}),{status:504});
  assert.deepEqual(partial,[{activity:'processing'}, '{"message":"未完成']);
  // end
  const stop=new AbortController();
  await assert.rejects(generate({...input,message:'stop',signal:stop.signal,onDelta:()=>stop.abort()}),{name:'AbortError'});
});

test('提前停止和带进度的停止按用户、工程、本轮隔离，停止回执后可立即续发',async t=>{
  const started=Promise.withResolvers(),closed=Promise.withResolvers();
  const server=createServer(async (req,res)=>{
    const input=await body(req);
    await serveEdit(req,res,input,[req.headers.authorization,req.url],json,async(delta,signal)=>{
      if (input.message==='follow') return {message:'下一轮可用'};
      started.resolve(input.editId);
      delta('{"message":"半段输出');
      await new Promise(resolve=>{
        if (signal.aborted) resolve();
        else signal.addEventListener('abort',resolve,{once:true});
      });
      closed.resolve();
      signal.throwIfAborted();
    });
  });
  const url=await listen(server,0);
  t.after(()=>{server.closeAllConnections();server.close();});
  const stop = (id,actor='A',path='/project')=>fetch(url+path,{method:'POST',
    headers:{Authorization:'Bearer '+actor,'Content-Type':'application/json'},body:JSON.stringify({stopEdit:id})});
  const early='1'.repeat(32);
  assert.equal((await stop(early)).status,200);
  const late=await fetch(url+'/project',{method:'POST',headers:{Authorization:'Bearer A','Content-Type':'application/json'},
    body:JSON.stringify({editId:early,message:'skip'})});
  assert.equal(late.status,409);
  const abort=new AbortController(),partial=Promise.withResolvers();
  const reply=requestStreamedEdit(url+'/project','A',{message:'wait',file:'src/App.vue'},abort.signal,partial.resolve);
  const id=await started.promise;
  assert.equal((await stop(id,'B')).status,200);
  assert.equal((await stop(id,'A','/other')).status,200);
  await partial.promise;
  abort.abort();
  await assert.rejects(reply,{name:'AbortError'});
  await closed.promise;
  assert.deepEqual(await requestStreamedEdit(url+'/project','A',{message:'follow'}),{message:'下一轮可用'});
});
// end
