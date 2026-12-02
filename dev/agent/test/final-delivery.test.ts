// modified by jinlong.feng at 2026-11-27 统一出口逐项交付复核
import test from 'node:test';
import assert from 'node:assert/strict';
import {deliveryProfile,readExitItems,reviewDeliveries,type ExitItem} from '../src/final-delivery.ts';
import type {AnswerSource} from '../src/model-answer.ts';
function row(answer:string,source:Partial<AnswerSource>={}){return {answer,source:{kind:'local' as const,...source}};}
const command:ExitItem={reply:1,quote:'给命令',format:'command',language:'cmd',matches:true};
const cmd=row('```cmd\ncurl.exe -X POST "%KF_URL%"\n```');
test('HTTP 查询成品不能代替 CMD，即便语义复核误判已完成',async()=>{
  const old=row('```http\nPOST /sample\n```');
  const result=await reviewDeliveries([old],[command],async()=>cmd,rowNotice);
  assert.deepEqual(result.replies,[cmd]);assert.equal(result.checks[0].status,'repaired');
});
function rowNotice(text:string){return row(text,{kind:'system'});}
test('复核同句两项保留已交付规则，仅补缺失的合规报警正文',async()=>{
  const saved=row('已保存的报警规则',{basis:['inspect_alarm_rule']});
  const script=row('```js\nreturn true;\n```',{basis:['prepare_custom_alarm'],receipt:{kind:'draft',projectId:'test'}});
  const result=await reviewDeliveries([saved],[{reply:1,quote:'查规则',format:'answer',matches:true},
    {reply:1,quote:'写脚本',format:'script',route:{kind:'custom-alarm'},matches:true}],async()=>script,rowNotice);
  assert.deepEqual(result.replies,[saved,script]);assert.deepEqual(result.checks.map(x=>x.status),['delivered','repaired']);
});
test('查单个参数时全部参数与错误位置均应补交',async()=>{
  const guide={module:'calculation' as const,symbol:'example'};
  const full=row('第 1 个参数、第 3 个参数',{guide:{...guide,inquiry:{aspect:'parameters'}},basis:['lookup_reference']});
  const only=row('第 3 个参数 x',{guide:{...guide,inquiry:{aspect:'parameter',position:3}},basis:['lookup_reference']});
  const result=await reviewDeliveries([full],[{reply:1,quote:'第三个',format:'parameter',position:3,symbol:'example',matches:true}],async()=>only,rowNotice);
  assert.deepEqual(result.replies,[only]);
});
test('不能重做写入、披露原始脚本或静默丢弃未交付项',async()=>{
  const saved=row('已保存',{workspaceAction:'adopt'});
  const system=await reviewDeliveries([saved],[command],async()=>{throw Error('should never replay');},rowNotice);
  assert.equal(system.checks[0].status,'limited');assert.deepEqual(system.replies,[saved]);
  const result=await reviewDeliveries([row('已查')],[command],async()=>undefined,rowNotice);
  assert.equal(result.checks[0].status,'missing');
  assert.throws(()=>readExitItems({items:[command]},'给命令再写脚本',1,['给命令','写脚本']));
  assert.doesNotMatch(JSON.stringify(deliveryProfile(row('内部代号XX128\n```js\nsecret()\n```'),'怎么写脚本')),/XX128|secret/);
});
test('上游校验退回也进入补交流程，成功后仅返回新成品',async()=>{
  const rejected=row('校验未通过',{kind:'system'});
  const result=await reviewDeliveries([rejected],[command],async()=>cmd,rowNotice);
  assert.deepEqual(result.replies,[cmd]);assert.equal(result.checks[0].status,'repaired');
});
// end
