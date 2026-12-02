// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
import assert from 'node:assert/strict';
import test from 'node:test';
import {bindMemoryPlan, checkSubmission, draftQuery, memorySetup, periodSetting} from '../src/script-authoring.ts';

const numberVar = {name:'启动基准',type:'Number' as const,initial:0,purpose:'本次启动的毫秒时间戳'};
const savedRef = '@variable:0123456789abcdef';
const existing = new Map([[savedRef,{kind:'variable' as const,name:'RunSeconds',trigger:{mode:'memory' as const}}]]);
const system = {host:'system',code:'global["@variable:new1"] = Date.now()'};
const period = {host:'period',periodSetting:{interval:1,unit:'s'},code:'global["'+savedRef+'"] = Math.floor((Date.now()-global["@variable:new1"])/1000)'};
test('同一答复绑定待建变量与已保存变量，单独标记，不改变词典', () => {
  const batch = draftQuery({memoryVariables:[numberVar],drafts:[system,period]});
  const plan = bindMemoryPlan(batch.memoryVariables!,existing,new Set(['RunSeconds']));
  const checked = batch.drafts.map(d => checkSubmission(d,plan.bindings));
  assert.ok(checked.every(r => !r.errors.length));
  assert.match(checked[0].eventAnswer!,/系统_应用程序启动时/);
  assert.match(checked[1].code!,/global\["RunSeconds"\].*global\["启动基准"\]/);
  assert.equal(periodSetting('period', batch.drafts[1].periodSetting),'固定周期触发，时间间隔 1 秒。');
  assert.equal(plan.unused.size,0);
  const setup = memorySetup(batch.memoryVariables!,plan.reused);
  assert.match(setup,/启动基准（待新建）.*内存数字.*初值 0/);
  assert.match(setup,/已从数据词典回读，可直接复用：RunSeconds/);
  assert.equal(existing.size,1);
  assert.deepEqual(draftQuery(batch),batch);
  assert.equal(memorySetup([],new Set()),'');
});

test('拒绝同名、错误初值、虚构 IO、非法时间间隔与占位变量', () => {
  for (const v of [{...numberVar,type:'IO_Number'}, {...numberVar,initial:'0'}, {...numberVar,name:'a/b'}])
    assert.throws(()=>draftQuery({drafts:[period],memoryVariables:[v]}));
  for (const name of ['RunSeconds','Date','endResponse','__proto__','SourceAlias'])
    assert.throws(()=>bindMemoryPlan([{...numberVar,name}],existing,new Set(['SourceAlias'])));
  assert.throws(()=>bindMemoryPlan([numberVar,numberVar],existing,new Set()));
  assert.throws(()=>draftQuery({drafts:[{...period,periodSetting:{interval:0,unit:'s'}}]}));
  const plan=bindMemoryPlan([numberVar],existing,new Set());
  for (const code of ['global.Stray = 3','global["Stray"] = 3','global["@variable:new2"] = 1'])
    assert.ok(checkSubmission({host:'period',code},plan.bindings).errors.length);
  checkSubmission({host:'period',code:'// global["@variable:new1"]\nconst note = "@variable:new1";'},plan.bindings);
  assert.deepEqual([...plan.unused],[numberVar.name]);
  assert.ok(checkSubmission({host:'period',code:'global.Fictitious = 4'},existing,true).errors.length);
});
test('离散与字符串变量支持数据改变触发；条件表达式中的独占引用被计入', () => {
  const vars=[{name:'开关',type:'Boolean' as const,initial:false,purpose:'事件使能'},{name:'状态',type:'String' as const,initial:'',purpose:'显示当前阶段'}];
  const data = draftQuery({memoryVariables:vars,drafts:[{host:'dataChange',triggerRef:'@variable:new1',code:'global["@variable:new2"] = "已更新";'}]});
  const plan=bindMemoryPlan(data.memoryVariables!,existing,new Set());
  const result=checkSubmission(data.drafts[0],plan.bindings);
  assert.deepEqual(result.errors,[]); assert.equal(result.expression,'开关'); assert.equal(plan.unused.size,0);
  assert.match(memorySetup(vars,plan.reused),/内存离散 · 初值 false/);
  assert.match(memorySetup(vars,plan.reused),/内存字符串 · 初值 留空/);
  const conditionPlan=bindMemoryPlan(vars,existing,new Set());
  const body='global["@variable:new2"] = "处理中";';
  const condition=draftQuery({drafts:[{host:'condition',code:body,condition:{expression:'global["@variable:new1"] === true',interval:1,unit:'s',exist:body,out:body}}]});
  assert.deepEqual(checkSubmission(condition.drafts[0],conditionPlan.bindings).errors,[]);
  assert.equal(conditionPlan.unused.size,0);
});
// end
