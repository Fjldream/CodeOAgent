// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { station } from './fixtures/handoff-station.ts';
import { applyGoal, commitGoal, goalView, readGoalTurn, storedGoal } from '../src/plan-goal.ts';
import { project } from '../src/handoff-catalog.ts';
const general = {kind:'general',projectId:'',object:'',dirty:false} as const;
const title = '我要做供水站出口压力超限报警';
const start = {action:'start',title,goals:['alarm'],subject:'出口压力'};
// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
test('既有无前端字段的方案继续原生流程，新目标默认智能客户端且显式换端只重核相关步骤', async t => {
  const f = station(false);
  t.after(() => f.store.db.close());
  const question = '我要用已有采集点做监控画面';
  const created = applyGoal(readGoalTurn({action:'start',title:question,input:'point',goals:['screen'],fresh:true},question,false)!,undefined,general,[]);
  assert.equal(created.query.frontend,'smart-client');
  const smart = project('smart-client','ui');
  f.reader.allowed = async () => true;
  const legacy = {...created,query:{input:'point' as const,goals:['screen' as const]},lastStage:'release' as const,
    reported:{point:'有点',realtime:'实时源已核对',client:'原生画面新建',screen:'旧控件已做好',release:'旧版已发布'}};
  const continued = applyGoal(readGoalTurn({action:'continue'},'继续',true)!,legacy,smart,[]);
  assert.equal(continued.query.frontend,'client');
  assert.equal(continued.reported.screen,'旧控件已做好');
  const intent = readGoalTurn({action:'continue',frontend:{kind:'smart-client',quote:'改用智能客户端'}},'这一步改用智能客户端',true)!;
  const changed = applyGoal(intent,legacy,general,[]);
  assert.equal(changed.query.frontend,'smart-client');
  assert.deepEqual(changed.reported,{point:'有点',realtime:'实时源已核对'});
  assert.match((await goalView(f.reader,'ordinary',changed,general)).next,/智能客户端.*AI 开发/);
});
// end

test('空方案直接起步，跨入口或新对话保持目标，不替用户认领工程', async () => {
  const s = station(false);
  s.reader.allowed = async () => true;
  const first = readGoalTurn({...start,input:'device',fresh:true},title,false)!;
  const goal = applyGoal(first,undefined,general,[]);
  const a = await goalView(s.reader,'ordinary',goal,general);
  assert.match(a.next,/数采设备/);
  const b = await goalView(s.reader,'ordinary',goal,project('alarm','alarm'));
  assert.equal(b.next,a.next); assert.match(b.facts.join(' '),/当前入口尚未用于/);
  assert.equal(s.requests.length,0);
  assert.equal(s.store.db.prepare('select count(*) n from plan_handoffs').get()!.n,0);
  s.store.db.close();
});

test('半成品只按保存的引用查点，确认业务点后跳过数采配置，切工程复读，换绑和撤权可见', async () => {
  const s = station(true);
  const alarm = project('alarm','alarm'), rt = project('datasource','rt');
  const goal = applyGoal(readGoalTurn(start,title,false)!,undefined,alarm,[]);
  const a = await goalView(s.reader,'ordinary',goal,alarm);
  assert.match(a.next,/完整点名.*P_OUT/);
  assert.match(a.facts.join(' '),/RtAlarm.*WaterRT/);
  const confirm = readGoalTurn({action:'continue',point:'P_OUT'},'就用 P_OUT',true)!;
  const chosen = applyGoal(confirm,goal,alarm,[]);
  const b = await goalView(s.reader,'ordinary',chosen,alarm);
  assert.equal(b.point,'P_OUT');assert.match(b.next,/报警属性/);
  chosen.lastPath=b.path;
  const c = await goalView(s.reader,'ordinary',chosen,rt);
  assert.equal(c.next,b.next);assert.equal(c.path,b.path);
  s.fixture.upstream='';assert.match((await goalView(s.reader,'ordinary',chosen,rt)).next,/上游数采/);
  s.denied.add('alarm');await assert.rejects(goalView(s.reader,'ordinary',chosen,rt),/权限/);
  s.store.db.close();
});

test('同方案目标跨对话持久化，另一方案与另一账号隔离，并发更新拒绝覆盖', () => {
  const dir=mkdtempSync(join(tmpdir(),'kf-goal-'));
  const s = station(false,join(dir,'goals.db'));
  try {
    const goal = applyGoal(readGoalTurn(start,title,false)!,undefined,general,[]);
    const chat = s.store.createChat(s.owner,s.plan.id,'第二段');
    commitGoal(s.store,s.plan.id,0,goal);
    s.reopen();
    assert.equal(storedGoal(s.store,s.owner,String(s.store.chat(s.owner,chat).plan)).goal?.title,title);
    assert.throws(()=>commitGoal(s.store,s.plan.id,0,goal),/另一段对话/);
    assert.throws(()=>storedGoal(s.store,'someone',s.plan.id));
    assert.equal(storedGoal(s.store,s.owner,s.store.createPlan(s.owner,'其他方案').id).goal,undefined);
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
    assert.equal(readGoalTurn({...start,title:'猜测的目标'},title,false),undefined);
// end
  } finally {s.store.db.close();rmSync(dir,{recursive:true,force:true});}
});
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
test('仅受理模型选定且参数有效的方案动作，省略时不从词语推定方案',()=>{
  for (const question of ['我要做供水站出口压力超限报警','我切到数采工程了，下一步做什么？',
    '我想看这张报表用了哪个数据集','我想查这个画面按钮绑定了哪个变量','脚本该怎么写']) {
    assert.equal(readGoalTurn(undefined,question,true),undefined);
  }
  assert.equal(readGoalTurn({action:'start',title,input:'传感器',goals:'alarm'},title,false),undefined);
  for (const input of ['device',['device']]) assert.deepEqual(readGoalTurn({...start,input},title,false)?.query,{input:'device',goals:['alarm']});
  assert.equal(readGoalTurn({...start,input:['device','database']},title,false),undefined);
});
// end
test('原生网络模式的工程 ID 与实时标签可从报警和数采两端回读，点名独立于运行回执', async () => {
  const s = station(true);
  const native = s.reader.call;
  s.reader.call = async (token,path,params,body) => {
    const data=await native(token,path,params,body);
    if (path === '/dataSource/project') return data.map((row:any)=>({...row,projectData:{type:'工业数据源_网络模式',
      config:{engineeringId:'io',newWorkDateType:'KingIOServerLinux',getVariableListMethod:'restful',dataType:['实时']}}}));
    return path.endsWith('/getAllDataSource') ? data.map(({guid,name}:any)=>({guid,name,type:'工业数据源_网络模式'})) : data;
  };
  for (const entry of [project('alarm','alarm'),project('collection','io')]) {
    const goal=applyGoal(readGoalTurn({...start,point:'P_OUT'},title+'，点名是 P_OUT',false)!,undefined,entry,[]);
    const result=await goalView(s.reader,'u',goal,entry);
    assert.equal(result.point,'P_OUT');assert.match(result.facts.join(' '),/WaterRT 已保存的数采目标是 WaterIO/);
  }
  s.store.db.close();
});
test('业务描述不能当成客户给出的点名，明确指定的中文点名继续支持', () => {
  const proposed={...start,point:'出口压力'};
  assert.equal(readGoalTurn(proposed,title,false)?.point,undefined);
  assert.equal(readGoalTurn(proposed,title+'，点名是出口压力',false)?.point,'出口压力');
  assert.equal(readGoalTurn({action:'continue',point:'出口压力'},'出口压力',true)?.point,'出口压力');
});
test('只把用户对已回读限值的确认应用到对应版本', () => {
  const title='我要做超限报警';
  const goal=applyGoal(readGoalTurn({...start,title},title,false)!,undefined,general,[]);
  goal.lastRule='previous-saved-rule';
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
  const update=readGoalTurn({action:'continue',ruleAcceptance:'高报警限值符合现场要求'},'高报警限值符合现场要求，下一步做什么？',true)!;
// end
  assert.equal(applyGoal(update,goal,general,[]).acceptedRule,'previous-saved-rule');
  assert.equal(readGoalTurn({action:'continue',ruleAcceptance:'限值符合要求'},'这个限值符合要求吗？',true)?.acceptRule,false);
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
  assert.equal(readGoalTurn({action:'continue',ruleAcceptance:'限值不符合要求'},'限值不符合要求，下一步怎么改？',true)?.acceptRule,false);
// end
});
// end
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
import {extractMemory} from '../src/task-memory.ts';
import {canUseTool,type ModelRun} from '../src/opencode.ts';
import {progressAnswer} from '../src/plan-goal.ts';
test('模型选择交付物，专项意图排除冲突 planTask 与总览工具，不写方案状态',async t=>{
  const history:never[]=[];
  let kind='focused';
  t.mock.method(globalThis,'fetch',async(_url,init)=>{
    const {question,clauses}=JSON.parse(JSON.parse(String(init?.body)).messages[1].content);
    return Response.json({choices:[{message:{content:JSON.stringify({
      clauses:clauses.map((c:any)=>({n:c.n,action:'skip'})),delivery:{kind,quote:question,turns:[]},
      planTask:{action:'continue'},focus:[],
    })}}]});
  });
  for (const [intent,q] of [['focused','我想查画面按钮绑定了哪个变量'],['variables','把它的词典列出来'],
    ['script','换成请求式代码'],['alarm-events','它最近恢复过吗'],['plan-progress','我们做到哪里了'],['plan-guide','下一步怎么做']]){
    kind=intent;
    const result=await extractMemory({url:'http://localhost/v1',key:'',model:'fixture'},new AbortController().signal,
      q,[],undefined,undefined,s=>s,false,[],'已有方案',s=>s,{entry:'alarm',history});
    assert.equal(result.delivery?.kind,intent);
    assert.equal(Boolean(result.planTask),intent==='plan-guide');
    assert.ok(!canUseTool({delivery:intent,contextKind:'alarm',observations:{},tools:0} as ModelRun,'inspect_solution_overview'));
    assert.ok(!canUseTool({delivery:intent,contextKind:'alarm',observations:{},tools:0} as ModelRun,'plan_solution'));
  }
  const status=progressAnswer(undefined,undefined,[{kind:'draft',projectId:'a',point:'P_OUT'},{kind:'no-events',projectId:'a',point:'P_OUT'}]);
  assert.match(status,/已交付.*P_OUT[\s\S]*没有匹配的运行事件回执[\s\S]*下一步/);
});
// end

// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
import {planDescription,setPlanDescription,readableTasks} from '../src/plan-goal.ts';
import {sourceSetupReference} from '../src/skills.ts';
import {readTurnDecision} from '../src/authoring-intent.ts';

test('历史任务保留、个人说明独立编辑、新会话无默认任务',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'kf-plan-tasks-'));
  const s=station(false,join(dir,'plan.db'));
  try {
    const goal=applyGoal(readGoalTurn(start,title,false)!,undefined,general,[]);
    s.store.db.prepare('INSERT INTO plan_goals(plan,version,body) VALUES(?,?,?)').run(s.plan.id,2,JSON.stringify(goal));
    s.reopen();
    const chat=s.store.createChat(s.owner,s.plan.id,'单独咨询');
    assert.deepEqual(planDescription(s.store,s.owner,s.plan.id),{text:'',version:0});
    const purpose='园区能源监测与设备运行管理';
    setPlanDescription(s.store,s.owner,s.plan.id,purpose,0);
    assert.throws(()=>setPlanDescription(s.store,s.owner,s.plan.id,'并发覆盖',0),/已更新/);
    assert.throws(()=>planDescription(s.store,'其他账号',s.plan.id));
    commitGoal(s.store,s.plan.id,0,{...goal,title:'冷机功率统计'},'power',chat);
    commitGoal(s.store,s.plan.id,0,{...goal,title:'每日抄表'},'daily',chat);
    s.reopen();
    assert.equal((await readableTasks(s.store,s.reader,s.owner,'u',s.plan.id)).length,3);
    const next=s.store.createChat(s.owner,s.plan.id,'新会话');
    assert.equal(s.store.db.prepare('SELECT task FROM chat_task_focus WHERE chat=?').get(next),undefined);
    assert.equal(s.store.db.prepare('SELECT task FROM chat_task_focus WHERE chat=?').get(chat)?.task,'daily');
    assert.equal(planDescription(s.store,s.owner,s.plan.id).text,purpose);
    assert.equal(storedGoal(s.store,s.owner,s.plan.id).goal?.title,title);
  } finally {s.store.db.close();rmSync(dir,{recursive:true,force:true});}
});

test('数据库工程配置参考沿用所指的历史库型，更换库型时按当前问题回答',()=>{
  const first=sourceSetupReference('怎么建达梦数据源？',[]);
  assert.equal(first.provider,'DM');assert.match(first.text,/5236/);
  assert.equal(sourceSetupReference('就是数据源工程',['DM']).provider,'DM');
  const other=sourceSetupReference('换成 PostgreSQL 呢？',['DM']);
  assert.equal(other.provider,'PostgreSQL');assert.match(other.text,/5432/);
  assert.equal(sourceSetupReference('就是数据源工程',[]).provider,undefined);
  const question='这套方案主要用于车间冷量计量';
  assert.throws(()=>readTurnDecision({kind:'plan-description',quote:question,description:'独立报警'},question,[],s=>s));
  assert.equal(readTurnDecision({kind:'plan-description',quote:question,description:'车间冷量计量'},question,[],s=>s).description,'车间冷量计量');
  const guided=progressAnswer(undefined,undefined,[{kind:'source-guide',projectId:'',provider:'MySQL'}]);
  assert.match(guided,/MySQL.*配置[\s\S]*连接测试与 KF 保存待核实/);
});
// end
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
import {matchingPlanTasks} from '../src/plan-goal.ts';
test('连接配置在选型前保留字段，明确撤销和更换优先，默认端口与指定端口分别回答',()=>{
  const partial=sourceSetupReference('服务器已定',[],{ip:'10.0.0.3',port:'6001'},[],{});
  assert.equal(partial.provider,undefined);
  const receipt={kind:'source-guide' as const,projectId:'',sourceFields:partial.sourceFields};
  const chosen=sourceSetupReference('选达梦',[],{},[receipt],{providerQuote:'达梦'});
  assert.match(chosen.text,/10\.0\.0\.3/);assert.match(chosen.text,/6001/);
  const saved={...receipt,provider:chosen.provider};
  assert.equal(sourceSetupReference('默认端口多少',[],{},[saved],{},'defaultPort').text,'5236。');
  assert.equal(sourceSetupReference('我指定的端口呢',[],{},[saved],{},'port').text,'6001。');
  const change=sourceSetupReference('不用达梦了，改 PostgreSQL',[],{},[saved],{providerQuote:'PostgreSQL',clear:['port']});
  assert.match(change.text,/5432/);assert.doesNotMatch(change.text,/6001|DM/);
  assert.deepEqual(change.sourceFields,{ip:'10.0.0.3'});
  const redis=sourceSetupReference('Redis',[],{},[],{providerQuote:'Redis'});
  assert.match(redis.text,/6379/);assert.doesNotMatch(redis.text,/数据库名/);
  const newTask=sourceSetupReference('另一套 Redis',[],{},[],{providerQuote:'Redis'});
  assert.deepEqual(newTask.sourceFields,{});
});
test('任务按含义匹配时只在给定候选内选择，多个合理候选与无关任务都不自动续做',async t=>{
  const tasks=['温度超限报警','压力超限报警'].map(title=>({goal:{title,subject:title,query:{goals:['alarm']}} as any}));
  let matches=[1];
  t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:JSON.stringify({matches})}}]}));
  const choose=()=>matchingPlanTasks(tasks,'接着做高温告警','高温告警',{model:'test',key:'',url:'http://localhost/model'},new AbortController().signal,s=>s);
  assert.deepEqual(await choose(),[tasks[0]]);
  matches=[1,2];assert.deepEqual(await choose(),tasks);
  matches=[3];assert.deepEqual(await choose(),[]);
  matches=[];assert.deepEqual(await choose(),[]);
});
// end

// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
import {intervalAnswer} from '../src/turn-evidence.ts';
test('按追问指定的单位展示实际间隔，缺失值仍待回读',()=>{
  assert.equal(intervalAnswer(1,'min','只说间隔几秒就行。'),'60 秒。');
  assert.equal(intervalAnswer('250','ms','多少秒？'),'0.25 秒。');
  assert.equal(intervalAnswer('2','s','间隔是多少毫秒？'),'2000 毫秒。');
  assert.equal(intervalAnswer(1,'hour','间隔多久？'),'1 小时。');
  assert.match(intervalAnswer(null,'s','间隔是多少秒'),/未读到/);
});
// end
