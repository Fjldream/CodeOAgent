// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { listen } from '../../ai-client/src/http.mjs';
import { Center } from '../src/center.ts';
import { HttpError } from '../src/shared.ts';

test('改稿查询保留业务状态，隐藏上游内容，不改变其他接口的错误处理', async (t) => {
  let status = 200;
  const server = createServer((request, response) => {
    request.resume();
    response.writeHead(status);
    response.end(status === 404 ? 'private upstream text' : JSON.stringify({ error: 'private upstream text' }));
  });
  t.after(() => server.close());
  const center = new Center(await listen(server, 0));
  const path = '/ai-client/projects/fixture_1';
  const source = () => center.call('fixture', path, { view: 'source' });
  const image = () => center.call('fixture', path + '/reference-image', { id: 'image' });
  const points = () => center.call('fixture', path + '/point-bindings', {}, { requests: [] });
  const messages = new Map([
    [400, '改稿查询参数无效。'],
    [404, '未找到可访问的工程或参考图。'],
    [409, '工程草稿已变化，请重新打开工程。'],
    [422, '改稿查询未通过校验，请核对工程配置。'],
  ]);
  for (const [code, message] of messages) {
    status = code;
    for (const query of [source, image, points]) {
      await assert.rejects(query(), (error) =>
        error instanceof HttpError && error.status === code && error.message === message);
    }
  }
  status = 409;
  for (const query of [
    () => center.call('fixture', path),
    () => center.call('fixture', path + '/reference-image', {}, { encoded: 'upload' }),
    () => center.call('fixture', path + '/point-bindings'),
    () => center.call('fixture', path + '/publish', {}, {}),
    () => center.call('fixture', '/other', { view: 'source' }),
  ]) await assert.rejects(query(), { status: 502 });
  for (const code of [401, 403, 500]) {
    status = code;
    await assert.rejects(source(), { status: code === 500 ? 502 : code });
  }
});
// end
