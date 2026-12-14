// modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {listen} from '../src/http.mjs';
import {sendEditStream} from '../src/edit-stream.mjs';
import {editPreview, requestStreamedEdit} from '../../../devFront/src/ai-client/streamed-edit.js';

const file = 'src/App.vue';
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
test('共享网关长任务仅凭匹配的响应头或首条流回执开放接回', {timeout:10000}, async t => {
  const taskId = 'a'.repeat(32), other = 'b'.repeat(32);
  const headerObserved = Promise.withResolvers();
  const server = createServer(async (req,res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    assert.equal(JSON.parse(body).taskLinkEvents,true);
    if (['/header','/both'].includes(req.url)) res.setHeader('X-KF-Edit-Task',taskId);
    if (req.url === '/wrong-header') res.setHeader('X-KF-Edit-Task',other);
    res.writeHead(200,{'Content-Type':'application/x-ndjson'});
    res.flushHeaders();
    if (req.url === '/header') await headerObserved.promise;
    res.write('\n');
    if (['/frame','/both','/wrong-frame'].includes(req.url)) {
      res.write(JSON.stringify({type:'task-link',taskId:req.url === '/wrong-frame' ? other : taskId}) + '\n');
    }
    res.end('{"type":"activity","state":"thinking"}\n{"type":"result","result":{"message":"完成"}}\n');
  });
  const url = await listen(server,0);
  t.after(() => { server.closeAllConnections(); server.close(); });
  for (const [mode,supported] of [['header',true],['frame',true],['both',true],['wrong-frame',false],['wrong-header',false],['legacy',false]]) {
    const events = [];
    const result = await requestStreamedEdit(url+'/'+mode,'test',{file,workspace:{taskId,retainCompleted:true}},undefined,event => {
      events.push(event);
      if (mode === 'header' && event.activity === 'task-link') headerObserved.resolve();
    });
    assert.deepEqual(events,[{activity:'task-link',supported},{activity:'thinking',operation:undefined}],mode);
    assert.deepEqual(result,{message:'完成'});
  }
});
// end
// modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
test('确认过范围的计划先于实际文件阶段送达，旧版流只收到原有的文件事件', async t => {
  const {serveEdit} = await import('../src/edit-stream.mjs');
  const release = Promise.withResolvers();
  const started = Promise.withResolvers();
  const message = '我会给能源分析页添加导航入口。';
  const server = createServer(async (req,res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    await serveEdit(req,res,JSON.parse(body),[],null,async notify => {
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
      if (JSON.parse(body).conversation) notify('',{activity:'edit-announcement',message:'我会把导航移到底部。'});
      notify('',{activity:'plan-preview',message:'先补能源页。'});
      // end
      notify('',{activity:'plan-preview',message:''});
      // end
      notify('',{activity:'plan',message});
      notify('',{file,operation:'patch',progress:'添加能源分析入口'});
      await release.promise;
      return {message:'完成',file,source:'新稿'};
    });
  });
  const url = await listen(server,0);
  t.after(() => { release.resolve(); server.closeAllConnections(); server.close(); });
  const events = [];
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
  const pending = requestStreamedEdit(url,'test',{file,conversation:{topic:'initial',text:'把导航移到底部'}},undefined,event => {
  // end
    events.push(event);
    if (event.file) started.resolve();
  });
  try {
    await started.promise;
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
    assert.deepEqual(events, [{activity:'edit-announcement',message:'我会把导航移到底部。'},{activity:'plan-preview',message:'先补能源页。'},{activity:'plan-preview',message:''},{activity:'plan',message},
    // end
    // end
      {message:'',blocks:[],file,operation:'patch',progress:'添加能源分析入口'}]);
  } finally { release.resolve(); }
  assert.equal((await pending).source,'新稿');
  const old = await fetch(url,{method:'POST',headers:{Accept:'application/x-ndjson'},
    body:JSON.stringify({activityEvents:true})});
  const records = (await old.text()).trim().split('\n').map(JSON.parse);
  assert.deepEqual(records[0],{type:'stage',file});
  assert.deepEqual(records.map(item => item.type),['stage','result']);
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
  const planOnly = await fetch(url,{method:'POST',headers:{Accept:'application/x-ndjson'},
    body:JSON.stringify({planEvents:true})});
  assert.deepEqual((await planOnly.text()).trim().split('\n').map(line=>JSON.parse(line).type),['plan','stage','result']);
  // end
});
// end
test('未闭合的字符串、转义和多文件补全都只提取展示字段', () => {
  assert.deepEqual(editPreview('{"message":"结果\\u4e', file), {message:'结果',blocks:[]});
  assert.deepEqual(editPreview('{"files":["无效文件"]}',file).blocks,[]);
  const result = editPreview('{"message":"结果\\u4e00","files":{"A.vue":"A\\nB"},"changes":[{"before":"隐藏","after":"新',file);
  assert.deepEqual(result, {message:'结果一',blocks:[{file:'A.vue',code:'A\nB'},{file,code:'新'}]});
});
test('先显示模型增量，收到最终回执后才交付源码，断流和错误均不交付', {timeout:8000}, async t => {
  const receipt = {message:'完成',file,source:'<template>完成</template>'};
  const gate = Promise.withResolvers();
  const partial = Promise.withResolvers();
  const server = createServer(async (req,res) => {
    if (req.url === '/legacy') return res.end(JSON.stringify(receipt));
    if (req.url === '/interrupted') {
      res.writeHead(200,{'Content-Type':'application/x-ndjson'});
      return res.end(JSON.stringify({type:'delta',delta:'{"source":"片段'}));
    }
    await sendEditStream(res, async delta => {
      if (req.url === '/error') throw Error('生成失败');
      delta('{"message":"准备","source":"<template>片段');
      await gate.promise;
      return receipt;
    });
  });
  const base = await listen(server,0);
  t.after(() => { gate.resolve(); server.closeAllConnections(); server.close(); });
  const request = path => requestStreamedEdit(base+path,'test',{file},undefined,partial.resolve);
  const pending = request('/edit');
  assert.deepEqual(await partial.promise,{message:'准备',blocks:[{file,code:'<template>片段'}]});
  gate.resolve();
  assert.deepEqual(await pending,receipt);
  await assert.rejects(request('/interrupted'),/未收到完整改稿/);
  await assert.rejects(request('/error'),/生成失败/);
  assert.deepEqual(await request('/legacy'),receipt);
});
// end

// modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
test('活动标记仅向声明支持的流客户端发送', async t => {
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const part of req) raw += part;
    await sendEditStream(res, async notify => {
      notify('', {activity:'processing', operation:'plan', privateText:'不应下发'});
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
      notify('', {activity:'thinking', operation:'dialogue', privateText:'不应下发'});
      notify('', {activity:'validate', operation:'patch', version:2, file, privateText:'不应下发'});
// end
      return {message:'完成'};
    }, raw && JSON.parse(raw).activityEvents === true);
  });
  const url = await listen(server, 0);
  t.after(() => { server.closeAllConnections(); server.close(); });
  const events = [];
  await requestStreamedEdit(url, 'test', {file}, undefined, event => events.push(event));
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
  assert.deepEqual(events, [{activity:'processing',operation:'plan'},
    {activity:'thinking',operation:'dialogue'},{activity:'validate',operation:'patch',version:2,file}]);
// end
  const legacy = await fetch(url);
  assert.deepEqual((await legacy.text()).trim().split('\n').map(JSON.parse),
    [{type:'result',result:{message:'完成'}}]);
});
// end

// modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
test('同批切换文件及结束时交付最后一段流式代码，已显示的代码只交付一次', {timeout:6000}, async t => {
  const middle = 'src/Middle.vue', last = 'src/Last.vue';
  const middleDisplayed = Promise.withResolvers();
  const receipt = {message:'完成', file, source:'甲乙'};
  const encode = records => records.map(record => JSON.stringify(record)).join('\n') + '\n';
  const server = createServer(async (_req, res) => {
    res.writeHead(200, {'Content-Type':'application/x-ndjson'});
    res.write(encode([
      {type:'delta', delta:'{"source":"甲'},
      {type:'delta', delta:'乙"}'},
      {type:'stage', file:middle},
      {type:'delta', delta:'{"source":"第二份代码"}'},
    ]));
    await middleDisplayed.promise;
    res.end(encode([
      {type:'stage', file:last},
      {type:'delta', delta:'{"source":"最后一份代码"}'},
      {type:'result', result:receipt},
    ]));
  });
  const url = await listen(server, 0);
  t.after(() => { middleDisplayed.resolve(); server.closeAllConnections(); server.close(); });
  const previews = [];
  const result = await requestStreamedEdit(url, 'test', {file}, undefined, preview => {
    previews.push(preview);
    if (preview.blocks?.some(block => block.file === middle)) middleDisplayed.resolve();
  });
  assert.deepEqual(previews, [
    {message:'', blocks:[{file, code:'甲乙'}]},
    {message:'', blocks:[], file:middle},
    {message:'', blocks:[{file:middle, code:'第二份代码'}]},
    {message:'', blocks:[], file:last},
    {message:'', blocks:[{file:last, code:'最后一份代码'}]},
  ]);
  assert.deepEqual(result, receipt);
});
// end

// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
test('连续无效回包通过实际 NDJSON 通道传达修正原因、策略变化及继续操作', async t => {
  const {repairDocument,ModelDocumentError}=await import('../src/chat.mjs');
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
  const server=createServer((_req,res)=>sendEditStream(res, notify=>repairDocument(async request=>{
    request.onThinking();
    request.onValidate();
    // end
    throw new ModelDocumentError('原文锚点重复');
  },{file,message:'调整间距'},notify),true));
  const url=await listen(server,0);
  t.after(()=>{server.closeAllConnections();server.close();});
  const events=[];
  await assert.rejects(requestStreamedEdit(url,'test',{file},undefined,event=>events.push(event)),
    e=>e.name==='RepairExhausted' && /原稿已保留/.test(e.message));
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
  assert.deepEqual(events.map(event => event.activity),
    ['thinking','validate','repair','thinking','validate','repair','thinking','validate']);
  assert.deepEqual(events.filter(event => event.activity === 'validate').map(event => event.version), [1,2,3]);
  assert.deepEqual(events.filter(event => event.activity === 'repair').map(({activity,reason,attempt,compact})=>[activity,reason,attempt,compact]),
  // end
    [['repair','原文锚点重复',2,false],['repair','原文锚点重复',3,true]]);
});
// end
