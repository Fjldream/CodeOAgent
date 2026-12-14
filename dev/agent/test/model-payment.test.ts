// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { bindModel } from '../src/model-connection.ts';
import type { Center } from '../src/center.ts';
import { modelStats } from '../src/model-usage.ts';

test('模型拒付时立即终止本轮，拦截后续工具调用，保留下一轮独立选择', async t => {
  let calls = 0;
  const upstream = http.createServer((request, response) => {
    request.resume();
    if (++calls === 1) response.writeHead(402).end('private provider message');
    else response.writeHead(200).end('{"usage":{"prompt_tokens":1,"completion_tokens":1}}');
  });
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  t.after(() => upstream.close());
  const address = upstream.address();
  assert.ok(address && typeof address !== 'string');
  const center = {
    origin: 'http://127.0.0.1:' + address.port,
    call: async () => ({ticket:'a'.repeat(64), modelId:'local'}),
  } as unknown as Center;
  const failures: Error[] = [];
  async function start() {
    const model = await bindModel(center, 'test', undefined, false, null, reason => failures.push(reason));
    assert.ok(model);
    t.after(model.close);
    const {url, key} = model.settings;
    return () => fetch(url, {
      method: 'POST',
      headers: {authorization: 'Bearer ' + key},
      body: '{"stream":true}',
    });
  }
  const first = await start();
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await first();
    assert.equal(response.status, 402);
    const body = await response.text();
    assert.match(body, /切换模型/);
    assert.doesNotMatch(body, /private/);
  }
  assert.equal(failures.length, 1);
  assert.equal(calls, 1);
  assert.equal(modelStats().errors['402'], 1);
  const next = await start();
  const result = await next();
  assert.equal(result.status, 200);
  await result.text();
  assert.equal(calls, 2);
});
// end
