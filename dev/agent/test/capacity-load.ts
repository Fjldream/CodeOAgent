// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
const binary = process.env.KF_OPENCODE_BINARY ||
  fileURLToPath(new URL('../node_modules/opencode-ai/bin/opencode.exe', import.meta.url));

const options = {
  skip: !existsSync(binary) && '需安装本平台 OpenCode 运行文件', timeout: 150000,
};
test('双租户八路普通账号问答，超额限流、排空后恢复与历史隔离', options,
  t => runScenario(t, 'capacity'));
test('模型无应答时结束问答，记录中断并释放并发名额', options,
  t => runScenario(t, 'stalled'));

async function runScenario(t: TestContext, scenario: 'capacity' | 'stalled') {
  const first = '在智能客户端只想改预览里的一张设备卡，应该点哪里？';
  const editAnswer = '在最新预览点「选取组件」，再点设备卡，发送局部修改要求。';
  const gate=Promise.withResolvers<void>();
  let reachedModel = false;
  const endpoint = createServer(async (req, res) => {
    const path = new URL(req.url!, 'http://localhost').pathname;
    const json = (value: unknown) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));
    if (path !== '/v1/chat/completions') {

      if (path === '/api/user/userInfo') return json({ errorCode:0,data:{tenantId:String(req.headers.authorization).includes('group1')?2:1,userId:21+Number(req.headers.authorization?.at(-1)),userType:'03'}});
      return res.writeHead(404).end();
    }
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const { stream, messages } = JSON.parse(Buffer.concat(chunks).toString());
    reachedModel = true;
    await gate.promise;
    if (res.destroyed) return;
    const system = messages[0].content;
    const last = messages.at(-1).content;
    if (stream) {
      const content = editAnswer;
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      for (const [delta, finish_reason] of [[{ role: 'assistant', content }, null], [{}, 'stop']]) {
        res.write('data: ' + JSON.stringify({ id: 'guide', object: 'chat.completion.chunk', created: 1,
          model: 'fixture', choices: [{ index: 0, delta, finish_reason }] }) + '\n\n');
      }
      return res.end('data: [DONE]\n\n');
    }
    const input = JSON.parse(last);
    const guide = { module: 'smart-client', sections: ['editing'] };
    let response: unknown = { mode: 'other' };
    if (system.includes('先独立判定每个原话片段的交付性质')) response = { outputs: [{ action: 'ordinary' }] };
    else if (system.startsWith('逐项核对用户这轮实际想拿到的结果')) response = { outputs: [{ result: '操作指引', guide }] };
    else if (system.startsWith('你是 KF 开发对话的工作记忆整理器')) {
      response = {
        clauses: input.clauses.map(({ n }: { n: number }) => ({ n, action: 'question' })),
        delivery: { kind: 'plan-design', quote: input.question,
          turns: [], usesSelection: false, guide },
      };
    }
    else if (system.startsWith('核对本轮客户最终要拿到的每一个交付')) response = {
      items: [{ quote: input.question, reply: 1, format: 'answer', matches: true }],
    };
    else if (input.observations?.lookup_reference) {
      response = { kind: 'approve', basis: ['lookup_reference'] };
    }
    return json({ choices: [{ message: { content: JSON.stringify(response) } }] });
  });
  endpoint.listen(0, '127.0.0.1');
  await once(endpoint, 'listening');
  t.after(() => { gate.resolve(); endpoint.closeAllConnections(); endpoint.close(); });
  const origin = 'http://127.0.0.1:' + (endpoint.address() as { port: number }).port;
  const directory = await mkdtemp(join(tmpdir(), 'kf-smart-client-guide-'));
  const service = spawn(process.execPath, [fileURLToPath(new URL('../src/server.ts', import.meta.url))], {
    env: { ...process.env, KF_CENTER_ORIGIN: origin, KF_AGENT_MAX_CONCURRENT:'8',KF_AGENT_PORT:'0', KF_AGENT_DATA_DIR: directory,
      KF_AGENT_ENABLE_MODEL: 'true', KF_MODEL_BASE_URL: origin + '/v1', KF_MODEL_ID: 'fixture', KF_MODEL_API_KEY: '',
      KF_AGENT_ASK_IDLE_SECONDS: scenario === 'stalled' ? '5' : '180',
      KF_OPENCODE_BINARY: binary },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  service.stderr.on('data', chunk => { stderr += chunk; });
  t.after(async () => {
    if (service.exitCode === null && !service.signalCode) {
      const exited = once(service, 'exit');
      service.kill();
      await exited;
    }
    await rm(directory, { recursive: true, force: true });
    if (stderr && t.signal.aborted) t.diagnostic(stderr);
  });
  const [line] = await Promise.race([once(service.stdout, 'data'), once(service, 'exit')]);
  const base = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(base, stderr);

  const {readFile,writeFile,unlink}=await import('node:fs/promises');
  const status=async()=>JSON.parse(await readFile(join(directory,'service-status.json'),'utf8'));
  async function send(i:number,path:string,data?:object) {
    const token='synthetic-group'+Math.floor(i/4)+'-'+(i%4);
    return fetch(base+'/api/assistant/'+path,{headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      method:data?'POST':'GET',body:data?JSON.stringify(data):undefined});
  }
  const jobs=await Promise.all(Array.from({length:9},async(_,i)=>{
    const {chatId}=await (await send(i,'plans',{title:'模拟任务'})).json();
    assert.ok(chatId);
    return {i,chatId,id:randomUUID()};
  }));
  const other=await send(4,'chats/'+jobs[0].chatId);
  assert.ok([403,404].includes(other.status));
  const submit=({i,chatId,id}:typeof jobs[number])=>send(i,'chats/'+chatId+'/turns',{requestId:id,question:first,context:{kind:'general'},intent:'ask'});
  if (scenario === 'stalled') {
    const [job] = jobs;
    assert.equal((await submit(job)).status, 202);
    await (await send(job.i, 'runs/'+job.id+'/events')).text();
    const history = await (await send(job.i, 'chats/'+job.chatId)).json();
    const turn = history.turns.at(-1);
    assert.ok(reachedModel);
    assert.equal(turn.status, 'interrupted');
    assert.match(turn.answer, /未收到问答进展/);
    const counters = await status();
    assert.equal(counters.active, 0);
    assert.equal(counters.failed, 1);
    return;
  }
  const accepted=await Promise.all(jobs.slice(0,8).map(submit));
  assert.ok(accepted.every(r=>r.status===202));
  const overflow=await submit(jobs[8]); assert.equal(overflow.status,429);
  assert.equal((await status()).active,8);
  await writeFile(join(directory,'drain'),'');
  const maintenance=await submit(jobs[8]);assert.equal(maintenance.status,503);
  gate.resolve();
  const outcomes=await Promise.all(jobs.slice(0,8).map(async job=>{
    await (await send(job.i,'runs/'+job.id+'/events')).text();
    const turn=(await (await send(job.i,'chats/'+job.chatId)).json()).turns.at(-1);
    return [turn.status,turn.answer===editAnswer];
  }));
  t.diagnostic('并发结果 '+JSON.stringify({outcomes,status:await status(),other:other.status,overflow:overflow.status,drain:maintenance.status}));
  assert.ok(outcomes.every(row=>row[0]==='done'&&row[1]));
  await unlink(join(directory,'drain'));
  assert.equal((await submit(jobs[8])).status,202);
  await (await send(8,'runs/'+jobs[8].id+'/events')).text();
  assert.equal((await status()).completed,9);
}
// end
