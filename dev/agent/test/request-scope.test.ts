// modified by jinlong.feng at 2026-11-24 请求脚本范围与回包校验
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkDraft,checkDraftHosts,hasUncheckedScript} from '../src/script-authoring.ts';

test('新请求仅交付请求式正文，续写多事件任务仍须交齐', () => {
  const request = {host:'request'}, startup = {host:'system'}, period = {host:'period'};
  assert.throws(() => checkDraftHosts([request,startup],['request']), /移除本轮未要求的 system/);
  assert.throws(() => checkDraftHosts([period],['system','period']), /补交 system/);
  checkDraftHosts([request],['request']);
  checkDraftHosts([period,startup],['system','period']);
});

test('请求式脚本保留 KF 传入的 OutParam，包括解构赋值和闭包中的写入', () => {
  const check=(body:string)=>checkDraft('request',body+'\nendResponse(RequestID);',new Map());
  for(const code of ['OutParam = {time:Date.now()}', '({time:OutParam}={time:1})', 'OutParam ||= {}',
    'var OutParam = {}', 'for (OutParam of []) {}', '(() => {OutParam = {}})()'])
    assert.ok(check(code).errors.some(e=>e.includes('原有 OutParam')),code);
  for(const code of ['OutParam.time = Date.now()', 'Object.assign(OutParam, {time:Date.now()})',
    'const out=OutParam;out.time=Date.now()', 'function local(OutParam){OutParam=1;} OutParam.time=Date.now()'])
    assert.deepEqual(check(code).errors,[],code);
});
// end
// modified by jinlong.feng at 2026-11-24 请求脚本范围与回包校验
test('已在回答里写出脚本时仍须校验，单问接口用法不触发交付', () => {
  const code='正文如下\n```js\nOutParam.time=Date.now();\n```';
  assert.ok(hasUncheckedScript(code,'我还需要写一个请求式脚本，响应返回当前服务器的时间','focused'));
  assert.ok(hasUncheckedScript(code,'按刚才的口径继续','resume-script'));
  assert.equal(hasUncheckedScript(code,'endResponse 的参数是什么意思？','focused'),false);
  assert.equal(hasUncheckedScript('请选择输入设备。','写一个脚本','script'),false);
});
// end
