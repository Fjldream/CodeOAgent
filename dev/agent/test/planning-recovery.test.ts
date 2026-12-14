// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
import test from 'node:test';
import assert from 'node:assert/strict';
import {planningJson} from '../src/task-memory.ts';

const relay = {url:'http://127.0.0.1:34567/v1/chat/completions', key:'test', model:'fixture'};
test('只读规划网关暂时失败重试一次，原样发送，不重复提交工程操作', async t => {
  const requests: string[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    requests.push(String(init.body));
    if (requests.length === 1) return new Response('', {status:503});
    return Response.json({choices:[{message:{content:'{"ok":true}'}}]});
  });
  assert.deepEqual(await planningJson(relay, new AbortController().signal, 'plan', {}), {ok:true});
  assert.equal(requests.length, 2);
  assert.equal(requests[0], requests[1]);
});

test('中止、鉴权、余额、限流和非回环请求不重试，连续网关失败最多两次', async t => {
  let attempts = 0, status = 429, detail = '';
  t.mock.method(globalThis, 'fetch', async () => {
    attempts++;
    return new Response(detail, {status});
  });
  for (status of [401,402,403,429,502]) {
    attempts = 0;
    detail = status === 502 ? '模型服务限流或额度不足。' : '';
    await assert.rejects(planningJson(relay, new AbortController().signal, 'plan', {}));
    assert.equal(attempts, 1);
  }
  detail = '';
  attempts = 0;
  await assert.rejects(planningJson({...relay,url:'https://models.invalid/v1/chat/completions'}, new AbortController().signal, 'plan', {}));
  assert.equal(attempts, 1);
  attempts = 0;
  await assert.rejects(planningJson(relay, AbortSignal.timeout(20), 'plan', {}));
  assert.equal(attempts, 1);
  attempts = 0;
  await assert.rejects(planningJson(relay, new AbortController().signal, 'plan', {}));
  assert.equal(attempts, 2);
});
// end
