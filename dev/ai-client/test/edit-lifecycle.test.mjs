// modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {configuredChat} from '../src/chat.mjs';
import {serveEdit} from '../src/edit-stream.mjs';
import {body,json,listen} from '../src/http.mjs';
import {requestStreamedEdit} from '../../../devFront/src/ai-client/streamed-edit.js';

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
