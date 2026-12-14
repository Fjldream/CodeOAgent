// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import assert from 'node:assert/strict';
import {createServer, request} from 'node:http';
import {test} from 'node:test';
// modified by jinlong.feng at 2026-12-03 智能客户端开发态与运行态源码同步
import createDevelopmentProxy from '../../../kf-reference/KingFusion3.6_Center/kingdevopscenter/gateway/lib/services/aiClientService/developmentProxy.js';
// end
import {body, json, listen} from '../src/http.mjs';
import {serveEdit} from '../src/edit-stream.mjs';

async function gatewayFixture(t, handle) {
  const development = createServer(handle);
  await listen(development, 0);
  const proxy = createDevelopmentProxy(development.address().port);
  const prefix = '/api/ai-client';
  const gateway = createServer((req,res) => {
    req.url = req.url.slice(prefix.length);
    proxy(req,res);
  });
  const gatewayURL = await listen(gateway, 0);
  t.after(() => {
    for (const server of [gateway,development]) {
      server.closeAllConnections();
      server.close();
    }
  });
  return gatewayURL + prefix;
}

test('网关保持工程请求的路径、参数、上传数据、开发账号和错误状态', {timeout:10000}, async t => {
  const receiving = Promise.withResolvers();
  const first = Buffer.alloc(16384,0x5e);
  const second = Buffer.from([0xff,0,0xe3]);
  const base = await gatewayFixture(t, async (req,res) => {
    if (req.url.endsWith('/projects')) return json(res,{error:'请登录 KF 开发中心。'},401);
    assert.equal(req.url,'/api/ai-client/projects/test/files?name=%E5%9B%BE.png');
    assert.equal(req.method,'PUT');
    assert.equal(req.headers.authorization,'Bearer actor');
    assert.equal(req.headers['content-type'],'application/octet-stream');
    assert.equal(req.headers.token,undefined);
    assert.equal(req.headers['x-forwarded-host'],undefined);
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
      receiving.resolve();
    }
    assert.deepEqual(Buffer.concat(chunks),Buffer.concat([first,second]));
    res.setHeader('Content-Security-Policy',"default-src 'self'");
    json(res,{saved:true});
  });
  const returned = Promise.withResolvers();
  const upload = request(base+'/projects/test/files?name=%E5%9B%BE.png',{method:'PUT',headers:{
    authorization:'Bearer actor',token:'untrusted','x-forwarded-host':'untrusted','content-type':'application/octet-stream',
  }}, async res => {
    const chunks = [];
    for await (const chunk of res) chunks.push(chunk);
    returned.resolve({status:res.statusCode,policy:res.headers['content-security-policy'],body:JSON.parse(Buffer.concat(chunks))});
  });
  upload.on('error',returned.reject);
  upload.write(first);
  await receiving.promise;
  upload.end(second);
  assert.deepEqual(await returned.promise,{status:200,policy:"default-src 'self'",body:{saved:true}});
  const anonymous = await fetch(base+'/projects');
  assert.equal(anonymous.status,401);
  assert.match((await anonymous.json()).error,/登录/);
});

test('网关及时返回模型增量，停止或断开后结束原请求并接受下一轮', {timeout:10000}, async t => {
  const waiting = new Map();
  const base = await gatewayFixture(t,async (req,res) => {
    const input = await body(req);
    await serveEdit(req,res,input,[req.headers.authorization,req.url],json,async (delta,signal) => {
      if (input.message === 'follow') return {message:'下一轮'};
      const ended = Promise.withResolvers();
      waiting.set(input.editId,ended);
      // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
      delta('', {activity:'processing'});
      delta('修改中');
      // end
      await new Promise(resolve => signal.addEventListener('abort',resolve,{once:true}));
      ended.resolve();
      signal.throwIfAborted();
    });
  });
  const post = (input,{stream,signal}={}) => fetch(base+'/projects/test/chat',{method:'POST',signal,
    headers:{Authorization:'Bearer actor','Content-Type':'application/json',Accept:stream?'application/x-ndjson':'application/json'},
    body:JSON.stringify(input)});
  for (const action of ['stop','disconnect']) {
    const id = (action==='stop'?'1':'2').repeat(32);
    const abort = new AbortController();
    // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    const workspace = action === 'stop' ? {taskId:'a'.repeat(32),retainCompleted:true} : undefined;
    const response = await post({editId:id,message:'start',workspace,activityEvents:action==='stop'},{stream:true,signal:abort.signal});
    assert.equal(response.headers.get('x-kf-edit-task'),workspace?.taskId ?? null);
    // end
    // end
    assert.equal(response.headers.get('x-accel-buffering'),'no');
    const reader = response.body.getReader();
    // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
    let partial = '';
    while (!partial.includes('修改中')) {
      const chunk = await reader.read();
      assert.equal(chunk.done, false);
      partial += new TextDecoder().decode(chunk.value);
    }
    assert.equal(partial.includes('"state":"processing"'), action === 'stop');
    // end
    assert.match(partial,/修改中/);
    if (action === 'stop') {
      assert.deepEqual(await (await post({stopEdit:id})).json(),{stopped:true});
      let tail = '';
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        tail += new TextDecoder().decode(chunk.value);
      }
      assert.match(tail,/"type":"error"/);
    } else {
      abort.abort();
    }
    await waiting.get(id).promise;
    assert.deepEqual(await (await post({message:'follow'})).json(),{message:'下一轮'});
  }
});
// end

// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
test('长任务仅向协商过的客户端在流首确认登记编号', async t => {
  const base = await gatewayFixture(t, async (req,res) => {
    try {
      const input = await body(req);
      await serveEdit(req,res,input,['test'],json,async () => ({message:'完成'}));
    } catch (error) {
      json(res,{message:error.message},error.status || 500);
    }
  });
  const taskId = 'b'.repeat(32);
  const workspace = {taskId,retainCompleted:true};
  for (const [input,status,accepted] of [
    [{workspace,taskLinkEvents:true},200,true],
    [{workspace},200,false],
    [{taskLinkEvents:true},200,false],
    [{workspace:{...workspace,taskId:'invalid'},taskLinkEvents:true},400,false],
  ]) {
    const response = await fetch(base+'/projects/test/chat',{method:'POST',
      headers:{'Content-Type':'application/json',Accept:'application/x-ndjson'},body:JSON.stringify(input)});
    assert.equal(response.status,status);
    const events = (await response.text()).trim().split('\n').filter(Boolean).map(JSON.parse);
    const receipt = {type:'task-link',taskId};
    assert.deepEqual(events.filter(event => event.type === 'task-link'),accepted ? [receipt] : []);
    if (accepted) assert.deepEqual(events[0],receipt);
  }
});
// end
