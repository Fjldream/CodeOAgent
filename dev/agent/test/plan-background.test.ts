// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
import assert from 'node:assert/strict';
import test from 'node:test';
import {Store} from '../src/store.ts';
import {setPlanDescription} from '../src/plan-goal.ts';
import {applyWorkspace,visibleWorkspace,decisionChanges,draftPatch,formatBackground,type Operation,type Workspace} from '../src/plan-background.ts';
import {savedAlarmProject} from '../src/plan-project-status.ts';
import {station} from './fixtures/handoff-station.ts';
import type {Context} from '../src/shared.ts';
const general:Context={kind:'general',projectId:'',object:'',dirty:false};
const alarm:Context={...general,kind:'alarm',projectId:'alarm'};
function setup(t:any) {
  const store=new Store(':memory:');t.after(()=>store.db.close());
  const {id:plan,chatId:chat}=store.createPlan('developer','试验');
  const read=(id=chat,guard=async(_row:any)=>true)=>visibleWorkspace(store,'developer',plan,id,guard);
  const apply=(ws:Workspace,op:Operation,entry=general,id=chat)=>store.transaction(()=>applyWorkspace(store,'developer',plan,id,ws,op,entry,[]));
  return {store,plan,chat,read,apply};
}
const body={goal:['供水站低压报警'],conditions:['模拟采集'],scope:['首期只做低压报警'],route:['模拟采集接入实时源，再绑定报警工程'],pending:['现场阈值待定'],acceptance:['核对同一报警的发生和恢复时间']};

test('开发中心和报警工程的空方案不因打开工程、读取规则或问答而增加归属与任务',async t=>{
  const f=station(true);t.after(()=>f.store.db.close());
  for (const entry of [general,alarm]) {
    const p=f.store.createPlan(f.owner,'空方案');
    const ws=await visibleWorkspace(f.store,f.owner,p.id,p.chatId,async()=>true);
    assert.equal(ws.description,'');assert.equal(ws.notes.length,0);assert.equal(ws.draft,undefined);
    const result=await savedAlarmProject(f.reader as any,'ordinary',entry,entry===general?'WaterAlarm':undefined,true);
    assert.match(result.answer,/P_OUT/);assert.match(result.answer,/RtAlarm → WaterRT/);
    assert.match(result.answer,/App.*待实测/);
    for (const table of ['plan_tasks','plan_handoffs']) assert.equal(f.store.db.prepare('SELECT 1 FROM '+table+' WHERE plan=?').get(p.id),undefined);
  }
  f.denied.add('rt');
  assert.doesNotMatch((await savedAlarmProject(f.reader as any,'ordinary',alarm,undefined,true)).answer,/WaterRT/);
});
test('组合决定逐条修改撤销，手填说明与历史来源保留，同名方案及其他账号隔离',async t=>{
  const f=setup(t);
  setPlanDescription(f.store,'developer',f.plan,'全厂设备监控',0);
  let ws=await f.read();
  const text='首期用模拟数据，只做低压报警';
  const changes=decisionChanges([{section:'conditions',text:'用模拟数据'},{section:'scope',text:'只做低压报警'}],ws,text,'adopt');
  f.apply(ws,{type:'adopt',changes});
  const second=f.store.createChat('developer',f.plan);
  ws=await f.read(second);
  assert.equal(ws.notes.length,2);assert.equal(ws.notes[0].origin,f.chat);
  const conditions=ws.notes.find(n=>n.section==='conditions')!;
  f.apply(ws,{type:'adopt',changes:decisionChanges([{...conditions,text:'复用已有实时源'}],ws,'改成复用已有实时源','adopt')},general,second);
  ws=await f.read();
  assert.doesNotMatch(formatBackground(ws),/模拟/);assert.match(formatBackground(ws),/低压/);
  f.apply(ws,{type:'revoke',changes:decisionChanges([{...conditions,text:''}],ws,'撤销来源决定','revoke')});
  ws=await f.read();assert.equal(ws.notes.length,1);assert.equal(ws.description,'全厂设备监控');
  assert.equal(f.store.db.prepare('SELECT COUNT(*) AS n FROM plan_note_events WHERE plan=?').get(f.plan)?.n,4);
  const other=f.store.createPlan('developer','试验');
  assert.equal((await visibleWorkspace(f.store,'developer',other.id,other.chatId,async()=>true)).notes.length,0);
  await assert.rejects(visibleWorkspace(f.store,'someone',f.plan,f.chat,async()=>true));
  await assert.rejects(visibleWorkspace(f.store,'developer',f.plan,other.chatId,async()=>true));
});
test('草稿更新受影响的字段，旧版、未展示版本及背景已变更均不能确认',async t=>{
  const f=setup(t);let ws=await f.read();
  f.apply(ws,{type:'draft',body});ws=await f.read();
  assert.equal(ws.notes.length,0);
  const next=draftPatch({conditions:['已有实时源'],route:['核对实时源和点后绑定报警工程']},ws.draft!.body);
  assert.deepEqual(next.acceptance,body.acceptance);
  f.apply(ws,{type:'revise',body:next});ws=await f.read();
  assert.throws(()=>f.apply(ws,{type:'confirm',version:1}),/版本/);
  const other=f.store.createChat('developer',f.plan);const unseen=await f.read(other);
  assert.throws(()=>f.apply(unseen,{type:'confirm',version:2},general,other),/先在本对话查看/);
  f.apply(unseen,{type:'show',version:2},general,other);
  f.apply(await f.read(other),{type:'confirm',version:2},general,other);
  ws=await f.read();assert.equal(ws.draft?.confirmed,true);assert.match(formatBackground(ws),/现场阈值待定/);
  assert.doesNotMatch(formatBackground(ws),/模拟/);
  assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM plan_tasks').get()?.n,0);
  f.apply(ws,{type:'draft',body:next});ws=await f.read();
  f.apply(ws,{type:'adopt',changes:[{section:'acceptance',text:'双方签字验收'}]});
  assert.throws(()=>f.apply(ws,{type:'confirm',version:3}),/刚被修改/);
  const fresh=await f.read();
  assert.throws(()=>f.apply(fresh,{type:'confirm',version:3}),/背景已变化/);
});
test('跨会话并发采用只成功一次，工程撤权不回落到同一决定的旧版本',async t=>{
  const f=setup(t);let ws=await f.read();
  const op:Operation={type:'adopt',changes:[{section:'conditions',text:'已选输入 A'}]};
  f.apply(ws,op);
  assert.throws(()=>f.apply(ws,op),/刚被修改/);
  ws=await f.read();f.apply(ws,{type:'adopt',changes:[{section:'conditions',id:ws.notes[0].id,text:'已选输入 B'}]},alarm);
  const denied=(row:any)=>Promise.resolve(JSON.parse(row.context).projectId!=='alarm');
  assert.equal((await f.read(f.chat,denied)).notes.length,0);
  f.apply(await f.read(),{type:'draft',body},alarm);
  assert.equal((await f.read(f.chat,denied)).draft,undefined);
});
test('完成答复和个人背景写入在一个事务中，已取消的轮次没有副作用',async t=>{
  const f=setup(t);const ws=await f.read();
  f.store.start('developer',f.chat,'example','保存并举例',general,'ask');
  f.store.finish('example','interrupted','已中断',null);
  f.store.finish('example','done','演示正文',null,undefined,undefined,undefined,undefined,()=>{
    applyWorkspace(f.store,'developer',f.plan,f.chat,ws,{type:'draft',body},general,[]);return '保存成功';
  });
  assert.equal((await f.read()).draft,undefined);
});
test('删除来源对话保留已发表决定及权限范围，删除方案清除决定、草稿和版本记录',async t=>{
  const f=setup(t);f.apply(await f.read(),{type:'adopt',changes:[{section:'scope',text:'只做报警'}]},alarm);
  f.apply(await f.read(),{type:'draft',body},alarm);
  const second=f.store.createChat('developer',f.plan);
  f.store.manageItem('developer','chats',f.chat);
  const ws=await f.read(second);assert.equal(ws.notes[0].origin,null);
  assert.equal((await f.read(second,async()=>false)).notes.length,0);
  f.store.manageItem('developer','plans',f.plan);
  for (const table of ['plan_note_events','plan_draft_versions','plan_draft_views']) assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM '+table).get()?.n,0);
});
// end
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
import {workspaceIntent} from '../src/plan-background.ts';
test('用户原话中的草稿版本优先，即使分类漏填、误填或出现多个版本也不能静默确认',()=>{
  assert.equal(workspaceIntent({action:'confirm'},'确认方案草稿 v1。')?.version,1);
  assert.equal(workspaceIntent({action:'confirm',version:3},'采用第十二版')?.version,12);
  assert.equal(workspaceIntent({action:'confirm'},'确认 v1 或 v2')?.action,'clarify');
  assert.equal(workspaceIntent({action:'confirm'},'之前那版我同意')?.action,'clarify');
});
// end
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
import {updateInheritedTerms} from '../src/plan-background.ts';
test('修改草稿沿用已核实的原词和本轮新词，保留无关验收标准及路线步骤顺序',async t=>{
  const f=setup(t);
  const old={...body,goal:['首期用模拟采集判定供水低压']};
  const route=Array.from({length:12},(_,i)=>'步骤 '+(i+1));
  const changed=updateInheritedTerms({...old,route},old,'改用已有实时源',[{from:'模拟采集',to:'已有实时源'},{from:'供水',to:'燃气'}]);
  assert.deepEqual(changed.goal,['首期用已有实时源判定供水低压']);
  assert.deepEqual(changed.acceptance,body.acceptance);
  f.apply(await f.read(),{type:'draft',body:changed});
  f.apply(await f.read(),{type:'confirm',version:1});
  assert.deepEqual((await f.read()).notes.filter(n=>n.section==='route').map(n=>n.text),route);
});
// end
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
import {sourceReplacement} from '../src/plan-background.ts';
test('规划器遗漏替换字段时，从客户已采用的输入与新原话校对业务目标',()=>{
  const old={...body,conditions:['首期使用离线样本'],goal:['先用离线样本验收机组状态']};
  const next={...old,conditions:['复用实时流，不再使用离线样本']};
  const words='把数据来源改成实时流。';
  const referenced=[{id:'1',section:'conditions' as const,text:'首期用离线样本',version:1,source:'用户决定',origin:null}];
  const pairs=sourceReplacement(words,old,referenced,next);
  assert.deepEqual(updateInheritedTerms(next,old,words,pairs).goal,['先用实时流验收机组状态']);
  assert.deepEqual(sourceReplacement('报警阈值改成 300',old,referenced,old),[]);
});
// end
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
import {answerStandalone} from '../src/standalone-host.ts';
import {requestedOutputs} from '../src/task-memory.ts';
const model={url:'http://localhost/model',key:'test',model:'fixture'};
test('Node 原文件拒绝顶层 return 并按诊断重写，客户端事件按控件方法返回',async t=>{
  const packets=[{code:'return 5;',callable:'sum',demo:true},{code:'function sum(a,b){return a+b;} console.log(sum(2,3));',callable:'sum',demo:true},{object:'stockId',method:'GetInputValue'}];
  t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:JSON.stringify(packets.shift())}}]}));
  const signal=new AbortController().signal;
  const file=await answerStandalone('node','在 Node 里写 sum 并演示',model,signal);
  assert.match(file.answer,/function sum/);assert.match(file.answer,/console.log/);
  const client=await answerStandalone('client','按钮读取 stockId',model,signal);
  assert.match(client.answer,/stockId\.GetInputValue\(\)/);assert.doesNotMatch(client.answer,/InParam|OutParam/);
  assert.equal(packets.length,0);
});
test('写草稿并展示只交付一份新稿，独立脚本的显式宿主覆盖错误的初选',async t=>{
  const packets=[{outputs:[{quote:'整理草稿',action:'draft'},{quote:'给我看草稿',action:'show'}]},
    {outputs:[{action:'script-example',host:'customFunction'}]},{surface:'node'},
    {outputs:[{quote:'改用复核人验收',action:'revise'},{quote:'把新分工写进草稿',action:'revise'},{quote:'给我看草稿',action:'show'}]}];
  t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:JSON.stringify(packets.shift())}}]}));
  const hints={entry:'alarm',seen:0,hasDraft:false,hasBackground:false},signal=new AbortController().signal;
  const draft=await requestedOutputs(model,signal,'整理草稿，给我看草稿',[],hints);
  assert.deepEqual(draft.map(r=>r.workspace?.action),['draft']);
  const node=await requestedOutputs(model,signal,'演示在 Node.js 中运行的独立脚本',[],hints);
  assert.equal(node[0].workspace?.action,'node-example');
  const update='改用复核人验收，把新分工写进草稿，给我看草稿';
  const revision=await requestedOutputs(model,signal,update,[],{...hints,seen:1,hasDraft:true});
  assert.deepEqual(revision.map(r=>[r.workspace?.action,r.quote]),[['revise',update]]);
  assert.equal(packets.length,0);
});
test('按钮事件的操作入口与试算示例可以同轮交付，并回读实际样例结果',async t=>{
  const packets=[{steps:true,localScript:true,method:null},
    {code:'const counts = [2, 3].map(input => ({input, result: input >= 3}));',result:'counts'}];
  t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:JSON.stringify(packets.shift())}}]}));
  const reply=await answerStandalone('client','在哪里给按钮加事件？用 2 和 3 做本地试算，3 起算装满。',model,new AbortController().signal);
  assert.match(reply.answer,/左键单击/);assert.match(reply.answer,/"result": false/);assert.match(reply.answer,/"result": true/);
  assert.ok(reply.tools.includes('check_client_event_sample'));
});
test('把待定项和已定项一起保存，确认时重申待定均只准备一次写入',async t=>{
  const packets=[{confirmShown:false},{outputs:[{action:'adopt',quote:'采用按件登记'},{action:'discuss',quote:'复查人待定'},{action:'draft',quote:'把这些记进背景'}]},{action:'adopt'},{action:'adopt'},
    {confirmShown:false},{outputs:[{action:'confirm',quote:'确认草稿 v2'},{action:'revise',quote:'复查人继续待定'}]},{action:'confirm'}];
  t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:JSON.stringify(packets.shift())}}]}));
  const hints={entry:'general',seen:2,hasDraft:true,hasBackground:true},signal=new AbortController().signal;
  for (const [q,a] of [['采用按件登记，复查人待定，把这些记进背景','adopt'],['确认草稿 v2，复查人继续待定','confirm']]) {
    const outputs=await requestedOutputs(model,signal,q,[],hints);
    assert.deepEqual(outputs.map(o=>[o.workspace?.action,o.quote]),[[a,q]]);
  }
});
test('推迟实施仍可确认草稿，点按钮弹出画面有明确的目标参数',async t=>{
  const packets=[{confirmShown:true},{popup:true,target:'批次核查'}];
  t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:JSON.stringify(packets.shift())}}]}));
  const signal=new AbortController().signal;
  const q='同意这版，工程先别改';
  const outputs=await requestedOutputs(model,signal,q,[],{entry:'general',seen:2,shownDraft:true,hasDraft:true,hasBackground:true});
  assert.deepEqual(outputs.map(x=>x.workspace?.action),['confirm']);
  const reply=await answerStandalone('client','单击后弹出批次核查',model,signal);
  assert.match(reply.answer,/ShowPage\("批次核查", 2,/);
});
// end
