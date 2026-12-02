// modified by jinlong.feng at 2026-11-24 KF自定义报警脚本与对话收尾
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {customAlarmScript,customAlarmQuery,alarmPredicate,alarmScriptTarget} from '../src/custom-alarm-script.ts';
import {relay,type ModelRun} from '../src/opencode.ts';
import {entryTools} from '../src/query-tools.ts';
import type {Context} from '../src/shared.ts';

const target:Context = {kind:'alarm',projectId:'sample',object:'',dirty:false};
const reader = {
  async require(_token:string, ctx:Context){assert.equal(ctx.projectId,'sample');},
  async call(_token:string, route:string, query:Record<string,string> = {}){
    assert.equal(query.guid,'sample');
    if (route === '/alarm/allTags') return [{Name:'TestValue'}, {Name:'备用点'}];
    if (route === '/alarm/customConfig') return [{name:'试用规则',id:'native-id'}];
    assert.equal(route,'/alarm/customScript'); assert.equal(query.alarmItemId,'native-id');
    return 'return $Alarm.TestValue > 9;';
  },
};
test('从日志或其他编辑器续接唯一可见报警工程，多个目标和明确要求选择时才询问',()=>{
  const log:Context={kind:'general',projectId:'',object:'',dirty:false};
  const previous=new Map([[target.projectId,target]]);
  assert.equal(alarmScriptTarget(log,previous,'current'),target);
  assert.equal(alarmScriptTarget(log,previous,'choose'),undefined);
  previous.set('second',{...target,projectId:'second'});
  assert.equal(alarmScriptTarget(log,previous,'previous'),undefined);
  assert.equal(alarmScriptTarget(target,previous,'current'),target);
  assert.equal(alarmScriptTarget(log,new Map(),'current'),undefined);
});
test('自定义报警核对真实词典、用户条件及指定报警项，不猜阈值或借用其他工程权限',async()=>{
  assert.ok(entryTools('general').includes('prepare_custom_alarm'));
  for(const [args,words,status] of [
    [{},['编写自定义报警'],'point'],
    [{points:['TestValue']},['针对 TestValue'],'condition'],
    [{points:['Missing']},['针对 Missing'],'missing'],
    [{points:['备用点']},['针对 TestValue'],'point'],
    [{points:['TestValue'],needsState:true},['TestValue 大于 9 触发，低于 6 恢复'],'state'],
    [{item:'试用规则'},['请回读试用规则'],'saved'],
  ] as const){
    const result=await customAlarmScript(reader,'ordinary',target,customAlarmQuery(args),[...words]);
    assert.equal(result.status,status);
  }
  assert.equal((await customAlarmScript(reader,'ordinary',undefined,customAlarmQuery({}),[])).status,'target');
  await assert.rejects(customAlarmScript({...reader,require:async()=>{throw Error('无权');}},'ordinary',target,customAlarmQuery({}),[]),/无权/);
  await assert.rejects(customAlarmScript({...reader,call:async()=>null},'ordinary',target,customAlarmQuery({}),[]),/未能回读/);
  const words=['TestValue 大于 9 触发，其他值恢复'];
  const result=await customAlarmScript(reader,'ordinary',target,customAlarmQuery({points:['TestValue'],condition:words[0],expression:'$Alarm.TestValue > 9'}),words);
  assert.equal(result.status,'draft');assert.match(result.text,/return \(\$Alarm\.TestValue > 9\);/);
  assert.throws(()=>alarmPredicate('$Alarm.TestValue > 3',['TestValue'],words[0]));
  assert.throws(()=>alarmPredicate('$Alarm.Other > 9',['TestValue'],words[0]));
  assert.throws(()=>alarmPredicate('$Alarm.TestValue > 9 // comment',['TestValue'],words[0]));
});

test('节点原生依赖提取、脚本包装和报警调度按 false→true→true→false 只产生发生与恢复',async()=>{
  const root=new URL('../../../kf-reference/KingFusion3.6_Node/kingexedb/kingalarm/exe/lib/services/alarm/custom/',import.meta.url);
  const load=(file:string,modules:Record<string,unknown>)=>{
    const sandbox={module:{exports:{} as any},require:(name:string)=>modules[name],setTimeout,clearTimeout,Date};
    vm.runInNewContext(readFileSync(new URL(file,root),'utf8'),sandbox);
    return sandbox.module.exports;
  };
  const runner=load('runner.js',{vm});
  const dep=load('depIndex.js',{});
  const {CustomAlarmScheduler}=load('scheduler.js',{'./runner':runner});
  const code=alarmPredicate('$Alarm.备用点 >= 9',['备用点'],'达到 9 触发，低于 9 恢复');
  const scriptSource='module.exports = async ({ $Alarm, request, Trace }) => {\n'+code+'\n}';
  const deps=Array.from(dep.extractDeps(code));assert.deepEqual(deps,['备用点']);
  const events:string[]=[];
  const scheduler=new CustomAlarmScheduler({getAlarmSnapshot:()=>({}),trace(){},enqueueAlarm(e:any){events.push(e.event_type);}});
  scheduler.init([{id:'sample',raw:{name:'规则'},extends:[],deps,scriptSource,scriptPath:'sample.js'}]);
  for(const value of [8,9,10,8]){
    scheduler.onTagChange('备用点',value,192,Date.now());
    await new Promise(resolve=>setImmediate(resolve));
  }
  assert.deepEqual(events,['AlarmEvent','RecoverEvent']);scheduler.destroy();
});
test('常规工具轮次已用尽后仍有一次仅用于回答的模型调用',async t=>{
  const run:ModelRun={question:'继续',contextKind:'alarm',history:[],knownSelection:false,observations:{get_context:{kind:'alarm'}},read:async()=>null,inspect:async()=>null,requests:5,tools:4,signal:new AbortController().signal};
  const provider=t.mock.method(globalThis,'fetch',async (_url,options)=>{
    const payload=JSON.parse(String(options!.body));assert.equal(payload.tools,undefined);
    return new Response('data: '+JSON.stringify({choices:[{delta:{content:'说明所缺条件'}}]})+'\n\ndata: [DONE]\n\n');
  });
  let output='';
  const reply={writeHead(){},end(text:string){output=text;}};
  const settings={url:'http://localhost/v1',key:'',model:'sample'};
  await relay(run,{tools:[{function:{name:'kf_find_objects'}}]},reply,settings);
  assert.match(output,/说明所缺条件/);
  await assert.rejects(relay(run,{},reply,settings),/次数已用完/);assert.equal(provider.mock.callCount(),1);
});
// end
// modified by jinlong.feng at 2026-11-24 KF自定义报警脚本与对话收尾
import {scriptPurposeQuery,scriptPurposeQuestion,unspecifiedScriptGoal} from '../src/skills.ts';
test('泛指脚本时给出不同业务方向，已有宿主和条件的请求直接办理',()=>{
  for(const q of ['我想写一个自定义脚本','能否帮我编写一段JS脚本？']) assert.equal(unspecifiedScriptGoal(q),true);
  for(const q of ['我想写一个自定义报警脚本','改一下这个脚本','计算温差后写回','写个脚本控制按钮']) assert.equal(unspecifiedScriptGoal(q),false);
  assert.throws(()=>scriptPurposeQuery({choices:['alarm','alarm']}));
  assert.match(scriptPurposeQuestion(['interaction','calculation']),/按钮.*计算.*其他用途/);
});
// end
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
import {readTurnDecision,referencedPoint,relevantTurns,type PriorTurn} from '../src/authoring-intent.ts';
test('按模型本轮原句和选择的有权历史续接，其他工程和猜测的序号不能提供点位',()=>{
  const history:PriorTurn[]=[{question:'原来的规则',entry:'alarm',projectId:'a',basis:[]},
    {question:'列出变量',entry:'alarm',projectId:'a',basis:['find_objects'],receipt:{kind:'variables',count:1,projectId:'a',point:'P_OUT'}}];
  const quote='给刚才那个点写脚本';
  const result=readTurnDecision({kind:'custom-alarm',quote,turns:[2]},quote,history,s=>s);
  assert.deepEqual(relevantTurns(result,history,'a'),[history[1]]);
  assert.equal(referencedPoint(result,relevantTurns(result,history,'a')),'P_OUT');
  assert.deepEqual(relevantTurns(result,history,'b'),[]);
  assert.throws(()=>readTurnDecision({kind:'plan-guide',quote:'原来的规则'},quote,history,s=>s));
  assert.throws(()=>readTurnDecision({kind:'focused',quote,turns:[3]},quote,history,s=>s));
});
// end

test('单阈值按用户原话校验边界，省略已保存的工程链和其他报警限值', async () => {
  for (const [condition,expected] of [
    ['超过200就报警',[false,false,true]],['达到200就报警',[false,true,true]],
  ] as const) {
    const words=['我要新增 TestValue 点的自定义报警，如果'+condition,'脚本该怎么写'];
    const args=customAlarmQuery({points:['TestValue'],condition:'已保存高报警 600',expression:'$Alarm.TestValue >= 600'});
    const result=await customAlarmScript(reader,'ordinary',target,args,words);
    assert.equal(result.status,'draft');
    assert.match(result.text,/^```javascript/);
    assert.doesNotMatch(result.text,/600|采集点|数采目标|发布/);
    const body=result.text.split('\n')[1];
    const predicate=vm.runInNewContext('(function($Alarm){'+body+'})');
    assert.deepEqual([199,200,201].map(value=>predicate({TestValue:value})),expected);
  }
});
// end

// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
test('指代唯一变量时按完整阈值交付，限定状态不得降成单比较',async()=>{
  const args=customAlarmQuery({points:['TestValue']});
  const words=['TestValue','列出变量','给刚才列出来的那个变量写一个自定义报警脚本，超过 200 就报警。'];
  const result=await customAlarmScript(reader,'ordinary',target,args,words);
  assert.equal(result.status,'draft');
  assert.match(result.text,/return \(\$Alarm.TestValue > 200\);/);
  const limited=await customAlarmScript(reader,'ordinary',target,args,['TestValue','只有启泵时才写入自定义报警，超过 200 就报警。']);
  assert.notEqual(limited.status,'draft');
});
// end
