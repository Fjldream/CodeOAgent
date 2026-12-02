// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveScriptVariables,verifyVariableReturn} from '../src/script-variables.ts';
import {deliveredCallGuide} from '../src/request-guide.ts';
import {completeScriptDelivery} from '../src/script-delivery.ts';
const names=[{name:'$Ticks',type:'Number'}];
test('词典原名优先，单一大小写匹配可用，同时保留美元符号',()=>{
  assert.equal(resolveScriptVariables('p',names,['$ticks'])[0].name,'$Ticks');
  assert.throws(()=>resolveScriptVariables('p',names,['ticks']),/没有回读/);
  assert.throws(()=>resolveScriptVariables('p',[...names,{name:'$ticks'}],['$TICKS']),/多个/);
});
test('最终正文在两个独立变量值下返回对应值，固定样例不能通过',async()=>{
  const v=resolveScriptVariables('p',names,['$ticks'])[0];
  const r=await verifyVariableReturn('OutParam.t=global["$Ticks"];endResponse(RequestID);',v,'t');
  assert.deepEqual(r,[{value:17,response:{t:17}},{value:29,response:{t:29}}]);
  await assert.rejects(verifyVariableReturn('OutParam.t=17;endResponse(RequestID);',v,'t'),/随已保存变量/);
});
test('请求体修订而脚本和变量环境相同时只做一次正文校验',async()=>{
  let checks=0,attempts=0;
  const result=await completeScriptDelivery({host:'request',http:true,items:['调用']},async()=>JSON.stringify({
    drafts:[{host:'request',code:'OutParam.v=InParam.n;endResponse(RequestID);'}],call:{name:'Verify',input:++attempts===1?{}:{n:3},expected:{v:3}}
  }),async p=>{checks++;return {body:p.drafts[0].code,errors:[]};},async()=>({covered:[true],bodyMatches:true}));
  assert.ok(result.complete);assert.equal(checks,1);assert.equal(attempts,2);
});
test('只缺说明时单独修订说明，保留脚本校验结果',async()=>{
  let drafts=0,checks=0,notes=0;
  const result=await completeScriptDelivery({host:'period',http:false,items:['正文','验证']},async()=>{drafts++;return JSON.stringify({drafts:[{host:'period',code:'x',periodSetting:{interval:1,unit:'s'}}]});},async()=>{checks++;return {body:'已核对',errors:[]};},async()=>({bodyMatches:true,covered:[true,false],issues:['补验证说明']}),async()=>{notes++;return '说明';});
  assert.equal(result.complete,false);assert.deepEqual([drafts,checks,notes],[1,1,2]);
});
test('续问调用使用上轮已交付的请求体和双值回执，无须重写业务脚本',()=>{
  const answer=deliveredCallGuide('OutParam.v=global["Actual"];endResponse(RequestID);',{value:29,response:{v:29}});
  assert.match(answer,/POST http/);assert.match(answer,/"InParam": \{\}/);assert.match(answer,/\{"v":29\}/);
  assert.doesNotMatch(answer,/InParam.a|OutParam.sum/);
});
// end
