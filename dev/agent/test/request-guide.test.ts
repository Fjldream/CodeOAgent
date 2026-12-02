// modified by jinlong.feng at 2026-11-24 请求接口配置说明与调用指导
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { deliveredRequestBody, requestGuide, requestParameters } from '../src/request-guide.ts';
import type { Center } from '../src/center.ts';

const context = {kind:'calculation', projectId:'project', object:'', dirty:false} as const;
const draft = 'OutParam.person = {name:"张三", age:30, address:"上海"};\nendResponse(RequestID);';
const row = {GUID:'request-id', name:'test', functionName:'Different', whetherenable:'是'};
function fixture(rows = [row], saved = draft, permitted = true) {
  const app = {projectType:0, projectId:'project', appId:'app', appName:'计算实例', port:23501, canOperate:permitted};
  const center = {
    require: async () => {},
    evidence: async () => ({digest:createHash('sha256').update(saved).digest('hex'), title:'请求式脚本 / test'}),
    call: async (_token: string, path: string) => {
      switch (path) {
        case '/calculation/projectJsonData': return rows;
        case '/calculation/scriptData': return {context:saved};
        case '/opscenter/api/v1/opsResourceData': return {appResource:[app],nodeResource:[{nodeId:'node',address:'127.0.0.1'}],nodeProApp:[{nodeId:'node',appPros:[{appId:'app'}]}]};
        case '/opscenter/api/v1/displayAppListStatus': return [{appId:'app',nodeId:'node',appDeployStatus:1,appStatus:'running'}];
        default: throw new Error(path);
      }
    },
  };
  return center as unknown as Center;
}

test('请求设置解释给出默认值和令牌检查语义', async () => {
  const report = await requestGuide(fixture(), '', context, 'request-whitelist');
  assert.match(report.answer, /默认选「否」.*有效令牌.*「是」.*免做/);
});
test('从已校验的请求式交付取回本轮关联草稿，区分输入、输出和动态读取', () => {
  assert.equal(deliveredRequestBody('脚本 → 请求式计算脚本（已通过静态检查）\n```js\n'+draft+'\n```'),draft);
  assert.equal(deliveredRequestBody('脚本 → 系统脚本\n```js\n'+draft+'\n```'),undefined);
  assert.deepEqual(requestParameters(draft), {inputs:[],outputs:['person'],dynamic:false});
  assert.deepEqual(requestParameters('const x=InParam.a; read(InParam); function f(InParam){return InParam.b}'), {inputs:['a'],outputs:[],dynamic:true});
  assert.equal(requestParameters('/* 请求式计算脚本 */'), undefined);
});
test('唯一已保存并有权的运行 App 显示请求 URL 和普通账号请求体', async () => {
  const report = await requestGuide(fixture(),'u',context,'request-call',draft);
  assert.match(report.answer,/POST http:\/\/127.0.0.1:23501\/test/);
  assert.doesNotMatch(report.answer,/Different/);
  assert.match(report.answer,/"RequestType":"normal","RequestID":1001,"InParam":\{\}/);
  assert.match(report.answer,/响应字段包括 person/);
  assert.equal(report.dependencies[0].runtimeApp,'app');
});
test('无权的 App 地址不会披露，区分已保存输入和先前生成的响应', async () => {
  const report = await requestGuide(fixture([row],'OutParam.result=InParam.value;',false),'u',context,'request-call',draft);
  assert.match(report.answer,/草稿.*InParam 可传 \{\}.*person/);
  assert.match(report.answer,/已保存正文与这份草稿不同/);
  assert.match(report.answer,/已保存的脚本从 InParam 读取 "value"/);
  assert.doesNotMatch(report.answer,/127\.0\.0\.1|23501|"RequestID":1001/);
  assert.deepEqual(report.dependencies,[]);
});
test('多个请求脚本或失效选区不拼接其他接口地址', async () => {
  const center = fixture([row,{...row,GUID:'second',name:'other'}]);
  const multiple = await requestGuide(center,'u',context,'request-call',draft);
  assert.match(multiple.answer,/test、other/);
  for (const report of [multiple, await requestGuide(center,'u',{...context,kind:'request',object:'gone'},'request-call'),
      await requestGuide(center,'u',context,'request-call',draft,'absent')]) {
    assert.doesNotMatch(report.answer,/23501|\/test\b/);
  }
  assert.match((await requestGuide(center,'u',context,'request-call',draft,'test')).answer,/23501\/test/);
});
// end
