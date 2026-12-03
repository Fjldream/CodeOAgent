// modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {listen} from '../src/http.mjs';
import {sendEditStream} from '../src/edit-stream.mjs';
import {editPreview, requestStreamedEdit} from '../../../devFront/src/ai-client/streamed-edit.js';

const file = 'src/App.vue';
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
      return {message:'完成'};
    }, raw && JSON.parse(raw).activityEvents === true);
  });
  const url = await listen(server, 0);
  t.after(() => { server.closeAllConnections(); server.close(); });
  const events = [];
  await requestStreamedEdit(url, 'test', {file}, undefined, event => events.push(event));
  assert.deepEqual(events, [{activity:'processing', operation:'plan'}]);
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
