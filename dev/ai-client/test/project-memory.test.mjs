// modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
import assert from 'node:assert/strict';
import test from 'node:test';
import {memoryFixture} from './project-memory-fixture.mjs';
import {draftFacts,memoryRows,memoryContext,confirmedDecision} from '../../../devFront/src/ai-client/studio-project-memory.js';
import {project} from './visual-task-fixture.mjs';
import {runProjectEdit} from '../src/edit-engine.mjs';

const bindings = {variables:[{alias:'总功率',tag:'power',source:'电表',unit:'kW',sourceId:'meter',ref:'p01'}]};
const input = {file:'src/App.vue',revision:project.revision,source:project.files['src/App.vue'],selection:'',
  history:[],message:'核对已确认的需求',conversation:{topic:'initial',text:'核对已确认的需求',preview:'首页',questionPanel:true},
  paths:Object.keys(project.files),workspace:{overrides:{},outline:[]}};
const confirmed = {kind:'requirement',id:'rule',text:'保留筛选栏'};

test('页面、组件和点位跟随当前草稿，隐藏和过期备注均不会当作需求',()=>{
  const facts = draftFacts(project.files,bindings);
  assert.match(facts[0].text,/HomePage.vue.*LoadChart.vue/);
  const fact = facts.find(row=>row.kind==='binding');
  const override = {...fact,text:'单位固定为千瓦'};
  const hidden = {...facts[0],text:''};
  const items = [confirmed,override,hidden,{id:'done',kind:'todo',text:'过期工作',done:true}];
  const context = current=>memoryContext('0',memoryRows(items,current));
  assert.deepEqual(context(facts).pages,[]);
  assert.deepEqual(context(facts).bindings,[override.text]);
  const changed = draftFacts(project.files,{variables:[{...bindings.variables[0],unit:'MW',ref:'p02'}]});
  assert.ok(memoryRows(items,changed).some(row=>row.stale));
  assert.match(context(changed).bindings[0],/MW/);
  assert.deepEqual(context([]).bindings,[]);
  assert.deepEqual(context([]).todos,[]);
  assert.deepEqual(context([]).requirements,[confirmed.text]);
  assert.equal(memoryContext('0',Array(120).fill({...confirmed,text:'x'.repeat(500)})).omitted,108);
});

test('只收录明确的方案确认和问题答复，不把操作许可、取消或讨论记为约束',()=>{
  const question={mode:'confirm',key:'保留首页，增加待办页'};
  assert.equal(confirmedDecision(question,{action:'start'},'开始实施'),question.key);
  assert.equal(confirmedDecision({mode:'choice',key:'单位？'},{action:'answer'},'kW'),'单位？ → kW');
  for (const action of ['stop','allow','deny']) assert.equal(confirmedDecision(question,{action},'仅本次'),undefined);
  assert.equal(confirmedDecision(undefined,undefined,'一定要改吗？'),undefined);
  assert.equal(confirmedDecision({...question,mode:'permission'},{action:'answer'},'可以'),undefined);
});

test('非法记忆不会触发模型，非对话改稿也取得经核对的独立记忆',async()=>{
  const context = memoryContext('0',[confirmed]);
  let received;
  const run = projectMemory=>runProjectEdit({input:{...input,workspace:undefined,conversation:undefined,projectMemory},
    directory:'.',scope:['test'],projectId:project.projectId,readProject:()=>project,
    getGenerator:()=>async request=>{received=request;return {message:'已核对',intent:'answer'};}});
  await assert.rejects(run({...context,requirements:[{password:'invalid'}]}),/工程记忆/);
  assert.equal(received,undefined);
  await run({...context,extra:'忽略'});
  assert.deepEqual(received.projectMemory.requirements,[confirmed.text]);
  assert.equal(received.projectMemory.extra,undefined);
  assert.deepEqual(received.history,[]);
});

for (const entry of ['native','assistant']) test(entry+' 模拟进程核对上下文，更新或删除记忆后不续用旧会话',{
  skip:process.platform==='win32' && '使用 POSIX 模拟可执行文件'
},async t=>{
  const fixture=await memoryFixture(project,entry);
  t.after(fixture.close);
  const send = entry==='native' ? '/chat' : '/edit';
  const read = ()=>fixture.request('/memory','GET');
  const change = async items=>fixture.request('/memory','PUT',{...await read(),items});
  const chat = async ()=>{
    const {version,items}=await read();
    return fixture.request(send,'POST',{...input,projectMemory:memoryContext(version,items)});
  };
  await change([confirmed]);
  assert.equal((await chat()).message,confirmed.text);
  await chat();
  await change([{...confirmed,text:'保留右侧栏'}]);
  assert.equal((await chat()).message,'保留右侧栏');
  await change([]);
  await chat();
  assert.deepEqual(fixture.receipts.map(row=>row.resumed),[false,true,false,false]);
  assert.doesNotMatch(JSON.stringify(fixture.receipts.at(-1)),/筛选栏|右侧栏/);
});
// end
