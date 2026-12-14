// modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readContext } from '../src/shared.ts';
import { readGuideTopic, readSkill, topicGuide } from '../src/skills.ts';

const workbench = { kind: 'general', guideModule: 'smart-client' };
const binary = process.env.KF_OPENCODE_BINARY ||
  fileURLToPath(new URL('../node_modules/opencode-ai/bin/opencode.exe', import.meta.url));

test('智能客户端指引按主题取材，工作台上下文不提供工程身份', () => {
  const topic = readGuideTopic({ module: 'smart-client', sections: ['data', 'history', 'data', 'APIs'], symbol: 'SQLQuery' });
  assert.deepEqual(topic, { module: 'smart-client', sections: ['data', 'history'] });
  const guide = topicGuide(topic!).steps.join('\n');
  assert.match(guide, /工程配置 → 数据源 → 新建/);
  assert.match(guide, /queryHistory\(alias, start, end, sourceId\?\)/);
  assert.doesNotMatch(guide, /SQLQuery|保存草稿.*再点「发布」/);
  const context = readContext({ ...workbench, projectId: 'UntrustedProject' });
  assert.equal(context.projectId, '');
  assert.match(readSkill(context.guideModule!).title, /从新建到运行/);
  assert.match(readSkill(context.guideModule!, 'water').title, /供水站/);
  assert.match(readSkill('page').title, /二维客户端/);
});

test('开发助手回读操作指引，自由提问从其他入口取材并承接发布追问', {
  skip: !existsSync(binary) && '需安装本平台 OpenCode 运行文件', timeout: 45000,
}, async t => {
  const first = '在智能客户端只想改预览里的一张设备卡，应该点哪里？';
  const second = '然后怎么确认节点已经用上这次发布？';
  const editAnswer = '在最新预览点「选取组件」，再点设备卡，发送局部修改要求。';
  const releaseAnswer = '在「节点运行」打开「工程版本」，刷新状态后对照最近发布与目标实例的运行版本。';
  const reviews: string[] = [];
  const questions: { question: string; entry: string; recentTurns: { question: string }[] }[] = [];
  const centerRequests: string[] = [];
  const endpoint = createServer(async (req, res) => {
    const path = new URL(req.url!, 'http://localhost').pathname;
    const json = (value: unknown) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));
    if (path !== '/v1/chat/completions') {
      centerRequests.push(path);
      if (path === '/api/user/userInfo') return json({ errorCode: 0, data: { tenantId: 1, userId: 21, userType: '03' } });
      return res.writeHead(404).end();
    }
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const { stream, messages } = JSON.parse(Buffer.concat(chunks).toString());
    const system = messages[0].content;
    const last = messages.at(-1).content;
    if (stream) {
      const content = messages.findLast((message: { role: string }) => message.role === 'user')?.content.includes(second)
        ? releaseAnswer : editAnswer;
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      for (const [delta, finish_reason] of [[{ role: 'assistant', content }, null], [{}, 'stop']]) {
        res.write('data: ' + JSON.stringify({ id: 'guide', object: 'chat.completion.chunk', created: 1,
          model: 'fixture', choices: [{ index: 0, delta, finish_reason }] }) + '\n\n');
      }
      return res.end('data: [DONE]\n\n');
    }
    const input = JSON.parse(last);
    const following = input.question === second;
    const guide = { module: 'smart-client', sections: [following ? 'release' : 'editing'] };
    let response: unknown = { mode: 'other' };
    if (system.includes('先独立判定每个原话片段的交付性质')) response = { outputs: [{ action: 'ordinary' }] };
    else if (system.startsWith('逐项核对用户这轮实际想拿到的结果')) response = { outputs: [{ result: '操作指引', guide }] };
    else if (system.startsWith('你是 KF 开发对话的工作记忆整理器')) {
      questions.push({ question: input.question, entry: input.entry, recentTurns: input.recentTurns });
      response = {
        clauses: input.clauses.map(({ n }: { n: number }) => ({ n, action: 'question' })),
        delivery: { kind: following ? 'concept' : 'plan-design', quote: input.question,
          turns: following ? [1] : [], usesSelection: false, guide },
      };
    }
    else if (system.startsWith('核对本轮客户最终要拿到的每一个交付')) response = {
      items: [{ quote: input.question, reply: 1, format: 'answer', matches: true }],
    };
    else if (input.observations?.lookup_reference) {
      reviews.push(JSON.stringify(input.observations.lookup_reference));
      response = { kind: 'approve', basis: ['lookup_reference'] };
    }
    return json({ choices: [{ message: { content: JSON.stringify(response) } }] });
  });
  endpoint.listen(0, '127.0.0.1');
  await once(endpoint, 'listening');
  t.after(() => { endpoint.closeAllConnections(); endpoint.close(); });
  const origin = 'http://127.0.0.1:' + (endpoint.address() as { port: number }).port;
  const directory = await mkdtemp(join(tmpdir(), 'kf-smart-client-guide-'));
  const service = spawn(process.execPath, [fileURLToPath(new URL('../src/server.ts', import.meta.url))], {
    env: { ...process.env, KF_CENTER_ORIGIN: origin, KF_AGENT_PORT: '0', KF_AGENT_DATA_DIR: directory,
      KF_AGENT_ENABLE_MODEL: 'true', KF_MODEL_BASE_URL: origin + '/v1', KF_MODEL_ID: 'fixture', KF_MODEL_API_KEY: '',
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
  async function api(path: string, data?: object) {
    const res = await fetch(base + '/api/assistant/' + path, {
      method: data ? 'POST' : 'GET', headers: { authorization: 'Bearer synthetic', 'content-type': 'application/json' },
      body: data && JSON.stringify(data),
    });
    assert.ok(res.ok, path + ' ' + res.status);
    return res;
  }
  const localGuide = await (await api('tools/lookup_reference', { context: workbench })).json();
  assert.match(localGuide.title, /智能客户端/);
  assert.match(localGuide.steps.join('\n'), /AI 开发.*选取组件/);
  assert.equal(reviews.length, 0);

  const { chatId } = await (await api('plans', { title: '设备画面' })).json();
  async function ask(question: string, context: object) {
    const requestId = randomUUID();
    await api('chats/' + chatId + '/turns', { requestId, question, context, intent: 'ask' });
    await (await api('runs/' + requestId + '/events')).text();
    return (await (await api('chats/' + chatId)).json()).turns.at(-1);
  }
  const edit = await ask(first, { kind: 'general' });
  assert.equal(edit.answer, editAnswer);
  assert.deepEqual(edit.source.basis, ['lookup_reference']);
  assert.match(reviews[0], /图片、点选改稿与代码编辑/);
  assert.doesNotMatch(reviews[0], /更新到节点/);
  const release = await ask(second, workbench);
  assert.equal(release.answer, releaseAnswer);
  assert.deepEqual(release.source.guide, { module: 'smart-client', sections: ['release'] });
  assert.match(reviews.at(-1)!, /更新到节点/);
  assert.doesNotMatch(reviews.at(-1)!, /选取组件/);
  assert.ok(questions.some(turn => turn.question === second && turn.entry === 'smart-client' &&
    turn.recentTurns.some(prior => prior.question === first)));
  assert.ok(centerRequests.includes('/api/user/userInfo'));
  assert.ok(centerRequests.every(path => path === '/api/user/userInfo' || path.includes('model-catalog')), centerRequests.join('\n'));
});
// end
