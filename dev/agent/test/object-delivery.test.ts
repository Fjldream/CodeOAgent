// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
import test from 'node:test';
import assert from 'node:assert/strict';
import {engineeringQuery} from '../src/engineering-query.ts';
import {appTarget,matchApp} from '../src/runtime.ts';
const context={kind:'calculation',projectId:'demo',object:'',dirty:false} as const;
const day={appId:'a',nodeId:'n1',name:'DayScreen',deployed:'已部署',process:'运行中'};
const query=(words:string,target:any,apps=[day])=>engineeringQuery({require:async()=>{},runtime:async()=>({at:'now',publications:[],apps})} as any,
  'ordinary',context,{action:'verify',dataset:'runtime',targetApp:target},undefined,words,()=>{},async()=>null);
test('指定缺失或已撤权的实例不能由同工程运行实例代答',async()=>{
  for(const visible of [[day],[]]){
    const r=await query('查 App NightMissing 的进程',undefined,visible);
    assert.match(r.answer,/NightMissing.*未核实/);assert.doesNotMatch(r.answer,/DayScreen|运行中/);
  }
});
test('同名按节点消歧，实例标识精确定位，全工程列表保留',async()=>{
  const both=[day,{...day,appId:'b',nodeId:'n2'}];
  const ambiguous=await query('查 App DayScreen',undefined,both);
  assert.match(ambiguous.answer,/n1.*n2/);assert.doesNotMatch(ambiguous.answer,/运行中/);
  const identified=appTarget('查 App DayScreen 节点 n2',{app:'DayScreen',node:'n2'})!;
  assert.equal(matchApp(identified,both).selected?.appId,'b');
  const one=await query('查 App DayScreen 节点 n2',identified,both);
  assert.match(one.answer,/DayScreen（n2）.*运行中/);assert.doesNotMatch(one.answer,/n1/);
  assert.match(one.answer,/业务输出|业务验证/);
  assert.equal(matchApp({app:'b'},both).selected?.nodeId,'n2');
  assert.match((await query('整个工程的实例',undefined,both)).answer,/n1[\s\S]*n2/);
});
// end

// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
import {Center} from '../src/center.ts';
import {calculateEngineering,itemResults,reviewEngineeringAnswer,type Requirement} from '../src/engineering-calculation.ts';
import {Store} from '../src/store.ts';
import {afterDecision,applyWorkspace,formatBackground,selectBackground,visibleWorkspace,type Operation} from '../src/plan-background.ts';
import {ruleRequirements} from '../src/plan-background-turn.ts';
import {createServer} from 'node:http';
import {once} from 'node:events';

test('权限目录先匹配，状态接口仅接收选中标识，读完撤权不能展示实例或画面',async()=>{
  const center=new Center('http://127.0.0.1');
  center.require=async()=>{};
  let listing=0,revoke=false;
  const ids:string[][]=[];
  center.call=async(_token,path,_query,body)=>{
    if(path.endsWith('opsResourceData')){
      listing++;
      return {appResource:[{projectId:'demo',projectType:0,canOperate:!(revoke && listing>1),appId:'a',appName:'DayScreen'}],
        nodeProApp:[{nodeId:'n',appPros:[{appId:'a'}]}]};
    }
    if(path.endsWith('displayAppListStatus')){ids.push((body as {appIds:string[]}).appIds);return [{appId:'a',appStatus:'running',appDeployStatus:1}];}
    return {};
  };
  const inspect=(app:string)=>center.runtime('ordinary',context,undefined,undefined,{app});
  assert.match((await inspect('NightMissing')).targetIssue!,/未核实/);assert.deepEqual(ids,[]);
  assert.equal((await inspect('DayScreen')).apps[0].process,'运行中');
  revoke=true;listing=0;
  const stale=await inspect('DayScreen');assert.equal(stale.apps.length,0);assert.equal(stale.screen,undefined);
  assert.match(stale.targetIssue!,/未核实/);assert.deepEqual(ids,[['a'],['a']]);
});

test('卷号长度、上下限、每站取一卷、合格数与合计分别按实际交付检查',async()=>{
  const rows=[['北','N1',2],['北','N2',6],['北','N3',8],['南','S1',7],['南','S2',15],['西','W1',1]]
    .map(([group,name,n])=>({group:String(group),name:String(name),key:String(name),defaultValue:String(n)}));
  const question='下限 5，每站选一卷最短卷，列卷号和长度、合格数、总卷数和总米数。改上限为 6，比较差值。';
  const checks:Requirement[]=[{kind:'filter',quote:'下限 5',bound:'min',value:5},{kind:'group',quote:'每站'},
    {kind:'min',quote:'最短卷'},{kind:'rows',quote:'卷号和长度',columns:['name','defaultValue']},
    {kind:'eligibleCount',quote:'合格数'},{kind:'selectedCount',quote:'总卷数'},{kind:'total',quote:'总米数'}];
  const approve=async(_s:string,input:any)=>({items:input.items.map(()=>'ok'),additional:[]});
  await assert.rejects(reviewEngineeringAnswer(question,checks,{delivered:['rows'],columns:['name']},[],approve),/交付未齐/);
  await assert.rejects(reviewEngineeringAnswer(question,[{quote:question,kind:'other'}],{delivered:['rows']},[],approve),/交付未齐/);
  const params={groupBy:'group',field:'defaultValue',pick:'min',min:5,show:['rows','total']};
  const run=(p:object,asked=checks,prior?:any)=>calculateEngineering({...params,...p},rows,'variables',[0,1,2,3,4,5],question,[],asked,prior);
  const first=run({});assert.deepEqual(first.kept,[1,3]);assert.equal(first.receipt.total,13);
  assert.match(first.answer,/西.*合格 0/);assert.match(first.answer,/共合格 4 项，实际选中 2 项/);
  assert.ok(itemResults(checks,first.outline).every(c=>c.status==='delivered'));
  const second=run({max:6},[...checks,{kind:'change',quote:'差值'}],first.receipt);
  assert.equal(second.receipt.total,6);assert.match(second.answer,/减少 7/);
  assert.equal(itemResults([{kind:'filter',quote:'上限',bound:'max',value:7}],second.outline)[0].status,'missing');
  rows[2].defaultValue='6';const tied=run({});
  assert.equal(tied.receipt.total,undefined);assert.match(tied.answer,/并列/);
  assert.equal(itemResults(checks,tied.outline).find(c=>c.format==='selectedCount')?.status,'missing');
});

test('出稿实际使用同轮新快照，旧草稿不能只前移版本；跨会话保留原验收和未修订决定',async t=>{
  const store=new Store(':memory:');t.after(()=>store.db.close());
  const {id:plan,chatId:chat}=store.createPlan('ordinary','试验');
  const act=(ws:any,op:Operation,id=chat)=>store.transaction(()=>applyWorkspace(store,'ordinary',plan,id,ws,op,context,[]));
  const read=(id=chat)=>visibleWorkspace(store,'ordinary',plan,id,async()=>true);
  const second=store.createChat('ordinary',plan);
  act(await read(),{type:'adopt',changes:[{section:'acceptance',text:'同一报警发生和恢复'}]});
  const old=await read(), decision:Operation={type:'adopt',changes:[{section:'conditions',text:'已有实时源'},{section:'scope',text:'只做报警'}]};
  const projected=afterDecision(old,decision,chat,context,[]);
  const body={goal:['供水站'],conditions:['已有实时源'],scope:['只做报警'],route:['实时源接入报警工程'],pending:[],acceptance:['同一报警发生和恢复']};
  act(old,decision);
  assert.deepEqual((await read()).versions,projected.versions);
  assert.throws(()=>act(projected,{type:'draft',body,basedOn:old.versions}),/背景已变化/);
  act(projected,{type:'draft',body,basedOn:projected.versions});
  const unseen=await read(second);
  assert.throws(()=>act(unseen,{type:'confirm',version:1},second),/查看/);
  const draft=await read();
  act(draft,{type:'revise',body:{...body,goal:['泵房']},basedOn:draft.versions});
  assert.throws(()=>act(draft,{type:'confirm',version:1}),/修改/);
  act(await read(),{type:'confirm',version:2});
  const fresh=await read(second);const answer=formatBackground(fresh);
  for(const word of ['已有实时源','只做报警','同一报警发生和恢复','泵房'])assert.ok(answer.includes(word));
  assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM plan_tasks').get()?.n,0);
});

test('报警单点进入实际模型请求的文本与记录依赖仅含该点；撤权不能回落至其他任务',async t=>{
  const store=new Store(':memory:');t.after(()=>store.db.close());
  const {id:plan,chatId:chat}=store.createPlan('ordinary','三项任务');
  const read=(denied='')=>visibleWorkspace(store,'ordinary',plan,chat,async row=>JSON.parse(row.context).projectId!==denied);
  for(const [project,text] of [['a','P_OUT 报警高限 600'],['a','P_OUT_2 报警高限 900'],['c','C_AVG 计算脚本'],['r','P_OUT 报表逐日导出']])
    applyWorkspace(store,'ordinary',plan,chat,await read(),{type:'adopt',changes:[{section:'scope',text}]},{...context,projectId:project},[]);
  const question='P_OUT 的已保存报警限值是多少？',requests:string[]=[];
  const endpoint=createServer(async(req,res)=>{const chunks=[];for await(const c of req)chunks.push(c);
    requests.push(JSON.parse(Buffer.concat(chunks).toString()).messages.at(-1).content);
    res.end(JSON.stringify({choices:[{message:{content:'{"ids":[]}'}}]}));});
  endpoint.listen(0,'127.0.0.1');await once(endpoint,'listening');t.after(()=>{endpoint.closeAllConnections();endpoint.close()});
  for(const denied of ['','r','a']){
    const ws=selectBackground(await read(denied),{question,points:['P_OUT'],alarm:true});
    assert.deepEqual(ws.dependencies.map(c=>c.projectId),denied==='a'?[]:['a']);
    const result=await ruleRequirements(ws,question,['P_OUT'],{url:'http://127.0.0.1:'+(endpoint.address() as any).port,model:'fixture',key:''},new AbortController().signal,s=>s);
    if(denied==='a')assert.equal(result,'');else assert.match(result,/600/);
  }
  assert.equal(requests.length,2);assert.doesNotMatch(requests.join(''),/900|C_AVG|报表/);
  assert.match(formatBackground(await read()),/报表/);assert.doesNotMatch(formatBackground(await read('r')),/报表/);
});
// end

// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
test('沿用上轮词条身份查询现状时重新取值，明确沿用上张表时保留旧值',async()=>{
  let high=600,reads=0;
  const reader={require:async()=>{},call:async(_token:string,path:string)=>{
    if(path==='/alarm/group')return [{groupId:'g'}];
    reads++;
    return [{ID:'a',Name:'P_OUT',Type:2,groupId:'g',AlarmEnable:true,
      AlarmItem:{ID:'a',AlarmEnable:true,LimitEnable:true,HiEnable:true,HiLimit:high}}];
  }};
  const run=(previous:any,refreshReferences:boolean)=>engineeringQuery(reader as any,'ordinary',{...context,kind:'alarm'},
    {dataset:'alarms',action:'list',from:previous?'previous':'saved',views:[{}],template:'{{1.limits}}',refreshReferences},previous,
    '这个点的报警限值',()=>{},async()=>null);
  const original=await run(undefined,false);assert.match(original.answer,/600/);
  high=625;
  assert.match((await run(original.state,false)).answer,/600/);
  const refreshed=await run(original.state,true);assert.match(refreshed.answer,/625/);
  assert.deepEqual(refreshed.tools,['inspect_alarm_rule']);assert.equal(reads,2);
});
// end
