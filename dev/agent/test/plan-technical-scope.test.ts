// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
import test from 'node:test';
import assert from 'node:assert/strict';
import {planPacket,technicalAdoptions,reviewTechnicalScope} from '../src/plan-technical-scope.ts';

test('方案模型的 JSON 暂时不完整时重取，同一操作只交付完整材料',async()=>{
  let attempts=0;
  const result=await planPacket(async()=>{if (!attempts++) throw new SyntaxError();return {edits:[]};},'复核',{});
  assert.equal(attempts,2);assert.deepEqual(result,{edits:[]});
  await assert.rejects(planPacket(async()=>{throw new SyntaxError();},'复核',{}),/未写入方案/);
  await assert.rejects(planPacket(async()=>{throw Error('已撤权');},'复核',{}),/撤权/);
});
const identity=(s:string)=>s;
const history=[{question:'请写试算示例',answer:'输出为 raw * 1.25'}];
test('没有明确采用时，问过的示例正文不会交给草稿生成或引用匹配',async()=>{
  const result=await technicalAdoptions('按确认的首期出草稿',history,async(_,input)=>{
    assert.deepEqual(input,{question:'按确认的首期出草稿'});return {quotes:[]};
  },identity);
  assert.deepEqual(result,[]);
});
test('明确采用的技术口径需要本轮原话和同会话材料两处逐字对应',async()=>{
  const quote='把刚才的公式用于本方案';
  const resolve=(id:number)=>technicalAdoptions(quote,history,async(_,input:any)=>input.choices?{id}:{quotes:[quote]},identity);
  assert.deepEqual(await resolve(2),[{quote,text:quote+'（采用内容：输出为 raw * 1.25）'}]);
  await assert.rejects(resolve(3),/指明/);
  await assert.rejects(technicalAdoptions('先不选',history,async()=>({quotes:[quote]}),identity),/原话/);
});
const draft={goal:['班组看近期读数'],conditions:[],scope:['超限标色'],route:[],pending:['确认试算公式','确认脚本并核对交班时间'],acceptance:['阈值处测试']};
test('草稿和修订稿发布前可移除整项或行内技术要求，保留独立业务约束',async()=>{
  const checked=await reviewTechnicalScope(draft,{},async()=>({edits:[{row:3,keep:[]},{row:4,keep:['核对交班时间']}]}),identity);
  assert.deepEqual(checked,{...draft,pending:['核对交班时间']});
  assert.equal(draft.pending.length,2);
});
test('复核越界、捏造正文和重复行号均不能发布草稿',async()=>{
  for (const edits of [[{row:99,keep:[]}],[{row:2,keep:['另加函数']}],[{row:3,keep:[]},{row:3,keep:[]}]])
    await assert.rejects(reviewTechnicalScope(draft,{},async()=>({edits}),identity),/未保存/);
});
// end
