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
