// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import assert from 'node:assert/strict';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import test from 'node:test';
import {configuredChat,repairDocument} from '../src/chat.mjs';
import {listen} from '../src/http.mjs';
import {modelRouting} from '../src/model-provider.mjs';
import {modelPause,writeModelProgressPlugin} from '../src/model-progress.mjs';

const file = 'src/App.vue', source = '<template><main>模拟页</main></template>';
const posix = {skip:process.platform==='win32' && '使用 POSIX 模拟可执行文件'};

async function simulator() {
  const fs = require('node:fs'), path = require('node:path');
  let data = '';
  for await (const chunk of process.stdin) data += chunk;
  const input = JSON.parse(data);
  const mode = input.userMessage || input.message;
  const send = event=>console.log(JSON.stringify(event));
  if (mode==='nested' || mode==='candidate') {
    const config = JSON.parse(fs.readFileSync(path.join(process.env.XDG_CONFIG_HOME,'opencode','opencode.json')));
    const {url,headers} = config.mcp.studio;
    if (!url.startsWith('http://127.0.0.1:')) throw Error('模拟工具必须使用本机回环地址');
    await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{
        name:'edit_draft',arguments:{goal:'增加标题',summary:'我会在首页增加标题。'}}})});
  }
  if (mode==='rate' || mode==='candidate') {
    send({type:'error',error:{data:{statusCode:429,responseHeaders:{'retry-after':'17'}}}});
    return;
  }
  if (mode==='retry') {
    send({type:'session.status',properties:{status:{type:'retry',message:'HTTP 429 Retry-After 13',next:Date.now()+10000}}});
    setInterval(()=>{},5000);
    return;
  }
  for (const part of [
    {id:'one',cost:0.005,tokens:{input:62,output:10,reasoning:25,cache:{write:1,read:39}}},
    {id:'two',tokens:{input:2,output:4,reasoning:1}},
  ]) send({type:'step_finish',part});
  send({type:'text',part:{text:input.userMessage ? '模拟答复' : '{"message":"模拟答复"}'}});
}

async function harness(t) {
  const folder = await mkdtemp(join(tmpdir(),'kf-meter-event-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const binary = join(folder,'simulator.cjs');
  await writeFile(binary,'#!'+process.execPath+'\n('+simulator.toString()+')();',{mode:0o700});
  const generate = configuredChat({KF_AI_ENABLE_CHAT:'true',KF_MODEL_ID:'simulated',KF_MODEL_BASE_URL:'http://127.0.0.1:1',
    KF_OPENCODE_BINARY:binary},{idleTimeoutMs:4000});
  return (stage,message,onUsage,edit)=>generate({file,source,message,onUsage,stage,dialogue:{
    directory:folder,input:{file,message,conversation:{text:message,topic:'initial'}},project:{name:'隔离模拟'},files:{[file]:source},edit,
  }});
}

for (const stage of ['dialogue','plan']) {
  test(stage+' 等待每个步骤的用量入账，保留缺失费用、推理和缓存信息',posix,async t=>{
    const run = await harness(t);
    const receipts = [];
    const response = await run(stage,'success',async part=>{
      await wait(part.id==='one' ? 20 : 1);
      receipts.push(part);
    });
    assert.equal(response.message,'模拟答复');
    assert.deepEqual(receipts,[
      {id:'one',cost:0.005,tokens:{input:62,output:10,reasoning:25,cache:{write:1,read:39}}},
      {id:'two',tokens:{input:2,output:4,reasoning:1}},
    ]);
  });

  test(stage+' 限流或暂退时停止自动重试，保留暂停原因、等待时间和用量',posix,async t=>{
    const run = await harness(t);
    for (const [mode,delay] of [['rate',17],['retry',13]]) {
      let attempts = 0;
      await assert.rejects(repairDocument(()=>{
        attempts++;
        return run(stage,mode);
      },{stage,file}),{status:429,taskPause:'rate-limit',retryAfterSeconds:delay});
      assert.equal(attempts,1);
    }
    const pause = Object.assign(Error('暂停'),{taskPause:'budget',usage:{input:19}});
    await assert.rejects(run(stage,'budget',async()=>{throw pause;}),error=>error===pause);
  });
}

test('对话内改稿暂停透传预算收据，已有候选稿不受外层对话限流影响',posix,async t=>{
  const run = await harness(t);
  const pause = Object.assign(Error('暂停'),{taskPause:'budget',usage:{input:123}});
  await assert.rejects(run('dialogue','nested',undefined,async()=>{throw pause;}),error=>error===pause);
  const response = await run('dialogue','candidate',undefined,async()=>({message:'已生成',file,source}));
  assert.equal(response.file,file);
  assert.equal(response.source,source);
});

test('回退时间支持秒、HTTP 日期和 OpenCode 暂退事件，不传播上游错误正文',async t=>{
  const values = [
    [{type:'error',error:{statusCode:429,headers:{'retry-after':'12'}}},429,12],
    [{type:'error',error:{statusCode:429,headers:{'retry-after-ms':'2100'}}},429,3],
    [{type:'error',error:{statusCode:429}},429,30],
    [{type:'session.status',properties:{status:{type:'retry',next:Date.now()+8000,message:'private'}}},503,8],
  ];
  for (const [event,status,delay] of values) {
    const pause = modelPause(event);
    assert.equal(pause.status,status);
    assert.equal(pause.retryAfterSeconds,delay);
    assert.doesNotMatch(pause.message,/private/);
  }
  const time = new Date(Date.now()+18000).toUTCString();
  const retry = modelPause({type:'error',error:{data:{statusCode:429,responseHeaders:{'Retry-After':time}}}});
  assert.ok(retry.retryAfterSeconds>=17 && retry.retryAfterSeconds<=18);
  assert.equal(modelPause({type:'error',error:{data:{statusCode:402}}}),undefined);
  const folder = await mkdtemp(join(tmpdir(),'kf-meter-plugin-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const plugin = join(folder,'progress.mjs');
  await writeModelProgressPlugin(plugin,false);
  const {stream} = await import(plugin);
  const callback = await stream();
  const records = [];
  const spy = t.mock.method(process.stdout,'write',text=>{records.push(JSON.parse(text));return true;});
  try {
    await callback.event({event:{type:'session.status',properties:{status:{type:'retry',message:'HTTP 429 private Retry-After 9'}}}});
  } finally { spy.mock.restore(); }
  assert.equal(records.length,1);
  assert.doesNotMatch(JSON.stringify(records),/private/);
  assert.equal(modelPause(records[0]).retryAfterSeconds,9);
});

test('模型代理透传 HTTP 429 和等待秒数，丢弃上游不可信内容',async t=>{
  const serve = async handle=>{
    const server = createServer(handle);
    t.after(()=>server.close());
    return listen(server,0);
  };
  const origin = await serve((req,res)=>{
    res.writeHead(429,{'Retry-After':'23','Content-Type':'application/json'});
    res.end(JSON.stringify({error:{message:'private'}}));
  });
  const router = modelRouting({resolve:()=>({baseURL:origin,modelId:'isolated'})},{});
  const actor = {tenant:'simulated',userId:'owner'};
  const base = await serve((req,res)=>router.route(req,res,new URL(req.url,'http://localhost'),actor));
  const post = (name,data)=>fetch(base+'/api/ai-client/model-catalog/'+name,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const {ticket} = await (await post('lease',{selection:{id:'fixture'}})).json();
  const response = await post('completion',{ticket,completion:{model:'isolated',messages:[]}});
  assert.equal(response.status,429);
  assert.equal(response.headers.get('retry-after'),'23');
  const body = await response.json();
  assert.doesNotMatch(JSON.stringify(body),/private/);
  assert.equal(modelPause({type:'retry',message:body.error.message}).retryAfterSeconds,23);
});
// end
