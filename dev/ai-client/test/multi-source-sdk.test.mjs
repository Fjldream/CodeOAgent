// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
import assert from 'node:assert/strict';
import test from 'node:test';
import { receiveHistory } from '../center/history-bridge.js';
import { capabilityExample } from '../src/capability-catalog.mjs';
import { generatePointEdit } from '../src/point-edit.mjs';
import { hasPointRead } from '../../../devFront/src/ai-client/variable-usage.js';

const file = 'src/Page.vue';
const period = {start:'2026-12-02T00:00:00Z',end:'2026-12-02T01:00:00Z'};
test('编辑器和助手能核对按实例查询的源码，并保留不限定来源的报警示例', () => {
  for (const [capability,method] of [['history','queryHistory'],['alarmArchive','queryAlarmHistory']]) {
    const {script,template} = capabilityExample(capability,{alias:'进口',file,sourceId:'station-A',multiSource:true});
    const files = {[file]:'<script setup>\n'+script+'\n</script><template>'+template+'</template>'};
    assert(script.includes('"station-A"'));
    assert(hasPointRead(files,file,capability==='history'?'进口':undefined,undefined,method));
  }
  const all = capabilityExample('alarm',{multiSource:true});
  const one = capabilityExample('alarm',{multiSource:true,sourceId:'station-A'});
  assert(all.script.includes('useAlarms()'));
  assert(all.template.includes('sourceErrors'));
  assert(one.script.includes('useAlarms("station-A")'));
});

test('预览与发布共用的历史桥转发已选实例，未指定时保留全源语义', async () => {
  const frame={contentWindow:{}}, responses=[], sent=[];
  const query=async params=>{sent.push(params);return {...params,appId:'p'};};
  const handler=receiveHistory(()=>({frame,appId:'p',revision:'rev',readAlarms:query,read:query}));
  async function run(channel,params={}) {
    await handler({source:frame.contentWindow,data:{channel,...period,...params,revision:'rev',appId:'p'},
      ports:[{postMessage:data=>responses.push(data),close(){}}]});
  }
  await run('kf-alarm-history');
  await run('kf-alarm-history',{sourceId:'station-B'});
  await run('kf-variable-history',{alias:'进口',sourceId:'station-A'});
  await run('kf-alarm-history',{sourceId:[]});
  assert.deepEqual(sent.map(v=>v.sourceId),[undefined,'station-B','station-A']);
  assert.equal(Object.hasOwn(sent[0],'sourceId'),false);
  assert.match(responses.at(-1).error,/来源标识/);
});

test('多源工程给模型提供授权实例标识与各自能力', async () => {
  const dataSources=[{source:'同名站',appId:'A',liveAlarm:{}},{source:'同名站',appId:'B',liveAlarm:{},history:{}}];
  const info={file,source:'',message:'显示实时报警',pointIntent:'liveAlarm'};
  const project={template:2,files:{[file]:''},bindings:{dataSources}};
  await generatePointEdit(async ({configuredSources})=>{
    assert.equal(configuredSources.dataSources.length,2);
    assert.deepEqual(configuredSources.liveAlarm,[{source:'同名站',appId:'A'},{source:'同名站',appId:'B'}]);
    assert.deepEqual(configuredSources.history,[{source:'同名站',appId:'B'}]);
    return {message:'已读取来源'};
  },info,project);
  const missing=await generatePointEdit(()=>assert.fail('空清单应提示添加兼容来源'),info,{...project,bindings:{dataSources:[]}});
  assert.match(missing.message,/实时报警/);
});
// end
