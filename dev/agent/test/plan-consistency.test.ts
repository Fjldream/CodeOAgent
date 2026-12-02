// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
import assert from 'node:assert/strict';
import test from 'node:test';
import {station} from './fixtures/handoff-station.ts';
import {commitGoal,goalAnswer} from '../src/plan-goal.ts';
import {completeScriptDelivery} from '../src/script-delivery.ts';

test('同名写回点换寄存器、设备或访问权限只复核本跳；旧回执留在原地址',async t=>{
  const f=station(true);
  t.after(()=>f.store.db.close());
  const native={deviceName:'SimPLC',deviceId:'d1',tagId:'p2',regAddress:'2',regName:'HR',tagDataType:'float',accessType:2};
  const call=f.reader.call.bind(f.reader);
  f.reader.call=async(...args)=>{
    const rows=await call(...args);
    if(args[1]==='/collect/variables') for(const row of rows) if(row.tagName==='P_AVG') Object.assign(row,native);
    return rows;
  };
  f.fixture.calc=true;
  const plan=await f.confirm();
  const first=await f.run('datasource','focus',{version:plan.version,point:'P_OUT',output:'P_AVG',appId:'calc-app'});
  const bridge=await f.run('calculation','bridge',{version:first.version,chatId:f.plan.chatId});
  assert.equal((await f.run('datasource','status')).bridgeKey,bridge.bridgeKey);
  native.regAddress='3';
  const changed=await f.run('datasource','status');
  assert.notEqual(changed.bridgeKey,bridge.bridgeKey);
  assert.deepEqual(changed.steps.filter(s=>s.review).map(s=>s.key),['writeback']);
  assert.equal((await f.run('calculation','status')).canBridge,false);
  await assert.rejects(f.run('calculation','bridge',{version:changed.version,chatId:f.plan.chatId}),/复核|核实/);
  const step=changed.steps.find(s=>s.key==='writeback');
  assert.match(step.detail,/地址 3/);
  assert.ok(changed.history.some(r=>r.key==='writeback' && r.detail.includes('地址 2')));
  const ack=await f.run('calculation','ack',{version:changed.version,ack:step.key,signature:step.signature});
  assert.equal(ack.canBridge,true);
  native.deviceId='d2';
  const moved=await f.run('calculation','status');
  assert.deepEqual(moved.steps.filter(s=>s.review).map(s=>s.key),['writeback']);
  native.accessType=0;
  const denied=await f.run('datasource','status');
  assert.equal(denied.canBridge,false);
  await assert.rejects(f.run('calculation','ack',{version:denied.version,ack:'writeback',signature:moved.steps.find(s=>s.key==='writeback').signature}));
  assert.equal(denied.steps.find(s=>s.key==='point').status,'已回读');
});

test('报警任务独立于计算候选；绑定回读后对话清单刷新和新会话给同一步',async t=>{
  const f=station(false); t.after(()=>f.store.db.close());
  const goal={title:'这次只做报警',query:{goals:['alarm'] as ['alarm'],input:'point' as const},point:'P_OUT',origins:[],anchors:[],notes:[]};
  commitGoal(f.store,f.plan.id,0,goal,'alarm-task',f.plan.chatId);
  const discover=await f.run('alarm','discover',{chatId:f.plan.chatId});
  assert.deepEqual(discover.choices.map(r=>r.kind).sort(),['alarm','collection','datasource']);
  const b=await f.run('alarm','confirm',{version:0,members:{collection:'io',datasource:'rt',alarm:'alarm'},chatId:f.plan.chatId});
  assert.match(b.next,/WaterRT.*WaterIO/);
  f.fixture.upstream='io';
  const fresh=f.store.createChat(f.owner,f.plan.id,'新对话');
  const from=await f.run('datasource','status',{chatId:fresh});
  assert.match(from.next,/WaterAlarm.*WaterRT/);
  assert.equal(from.steps.find(s=>s.key==='upstream').status,'已回读');
  assert.equal(from.taskView.next,from.next);
  assert.ok(goalAnswer(from.taskView,goal,'next').includes(from.next));
  assert.equal((await f.run('alarm','status',{chatId:f.plan.chatId})).next,from.next);
  assert.ok(!from.steps.some(s=>s.key==='calculation'));
  commitGoal(f.store,f.plan.id,0,{...goal,title:'改做计算',query:{input:'point',goals:['calculate']}},'calc-task',f.plan.chatId);
  const calc=await f.run('datasource','status',{chatId:f.plan.chatId});
  assert.ok(calc.steps.some(s=>s.key==='calculation'));
});

test('请求式按展示入参验收所走分支及预期回包，错误样例须修订',async()=>{
  const spec={host:'request' as const,items:['加法与调用'],http:true};
  const code='OutParam.sum = Number(InParam.a) + Number(InParam.b); endResponse(RequestID);';
  for(const [input,expected] of [[{a:2},{sum:null}],[{a:2,x:3},{sum:5}],[{InParam:{a:2,b:3}},{sum:5}],[{a:2,b:3},{sum:6}]]) {
    let calls=0;
    const result=await completeScriptDelivery(spec,async feedback=>{
      if(calls>0) assert.ok(feedback?.issues.length);
      const call=++calls===1?{input,expected}:{input:{a:2,b:3},expected:{sum:5}};
      return JSON.stringify({drafts:[{host:'request',code}],call:{name:'Add',...call}});
    },async()=>({body:code,errors:[]}),async()=>({bodyMatches:true,covered:[true]}));
    assert.equal(calls,2);
    assert.equal(result.complete,true);assert.match(result.answer,/"sum": 5/);
  }
  const optional='OutParam.sum=(InParam.a ?? 2) + (InParam.b ?? 3); endResponse(RequestID);';
  const result=await completeScriptDelivery(spec,async()=>JSON.stringify({drafts:[{host:'request',code:optional}],call:{name:'Add',input:{},expected:{sum:5}}}),async()=>({body:optional,errors:[]}),async()=>({bodyMatches:true,covered:[true]}));
  assert.equal(result.complete,true);
});
// end
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
import {eventJournal} from '../src/alarm-events.ts';
test('方案报警验证只接受当前绑定后的同一目标实例、点和等级的发生恢复，撤权后隐藏',async t=>{
  const f=station(true);t.after(()=>f.store.db.close());
  const read=f.reader.call;
  f.reader.call=async(...args)=>{
    const data=await read(...args);
    if(args[1]==='/alarm/tags') for(const row of data) Object.assign(row,{AlarmEnable:true,Type:0,
      AlarmItem:{LimitEnable:true,HiEnable:true,HiLimit:80,LimitAlarmDeadEnable:false,LimitAlarmDelayEnable:false}});
    return data;
  };
  const goal={title:'这次只做报警',query:{goals:['alarm'] as ['alarm'],input:'point' as const},point:'P_OUT',origins:[],anchors:[],notes:[]};
  commitGoal(f.store,f.plan.id,0,goal,'task',f.plan.chatId);
  const b=await f.confirm();
  assert.equal(b.layers?.runtime,'目标 App 待验证');
  const now=Date.now();
  const target={name:'alarm-instance',projectId:'alarm',appId:'alarm-app',nodeId:'node-1',origin:'http://test.invalid'};
  const report=(app:typeof target,age:number,recovered:boolean,level='Restricted_High')=>{
    const at=new Date(now+age).toISOString();
    eventJournal(f.store.db,f.owner,{target:app,tag:{id:'rule',name:'P_OUT'},source:undefined,
      rows:[{condition:'condition-17',level,onset:at,recovery:recovered?new Date(now+age+1).toISOString():undefined,layer:'实例历史'}],
      checkedAt:new Date(now+100).toISOString()} as any);
  };
  report(target,-60000,true);
  report({...target,appId:'elsewhere'},1,true);
  report(target,2,true,'Restricted_Low');
  report(target,3,false);
  assert.equal((await f.run('datasource','status')).layers?.runtime,'目标 App 待验证');
  report(target,3,true);
  const ok=await f.run('collection','status');
  assert.equal(ok.layers?.runtime,'目标 App 已验证');
  assert.ok(ok.runtimeReceipts?.some(line=>line.includes('condition-17') && line.includes('恢复')));
  f.denied.add('instance');
  assert.equal((await f.run('alarm','status')).layers?.runtime,'目标 App 待验证');
});
test('实际分支允许跳过未使用的字段及合法的空回包字段，初值可用于请求示例',async()=>{
  const spec={host:'request' as const,items:['脚本及调用'],http:true};
  for(const packet of [
    {code:'OutParam.result=InParam.mode === "sum" ? InParam.a + InParam.b : null; endResponse(RequestID);',input:{mode:'skip'},expected:{result:null}},
    {code:'global["DemoCount"] += 1; OutParam.count=global["DemoCount"]; endResponse(RequestID);',input:{},expected:{count:1},memoryVariables:[{name:'DemoCount',type:'Number',initial:0,purpose:'示例计数'}]}
  ]) {
    const result=await completeScriptDelivery(spec,async()=>JSON.stringify({drafts:[{host:'request',code:packet.code}],memoryVariables:packet.memoryVariables,
      call:{name:'Demo',input:packet.input,expected:packet.expected}}),async()=>({body:packet.code,errors:[]}),async()=>({bodyMatches:true,covered:[true]}));
    assert.equal(result.complete,true);
  }
});
// end
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
test('并列写回点保持各自指纹；旧方案缺少地址确认时保留历史并要求复核',async t=>{
  const f=station(true); t.after(()=>f.store.db.close());f.fixture.calc=true;
  let type='Float',address='2';
  const read=f.reader.call;
  f.reader.call=async(...args)=>{
    const rows=await read(...args);
    if(args[1]==='/collect/variables' && args[2]?.projectId==='io'){
      Object.assign(rows.find(p=>p.tagName==='P_AVG'),{regAddress:address,tagDataType:type});
      rows.push({deviceName:'PLC2',tagName:'OTHER',regAddress:'8',accessType:2});
    }
    return rows;
  };
  let board=await f.confirm();
  const select=async(name:string)=>{board=await f.run('calculation','focus',{version:board.version,point:'P_OUT',output:name,appId:'calc-app'});return board;};
  const other=await select('OTHER');
  await select('P_AVG');
  const snapshot=board.points!.find(p=>p.name==='P_AVG')!.definition;
  address='3';
  await assert.rejects(f.run('calculation','focus',{version:board.version,point:'P_OUT',output:'P_AVG',outputDefinition:snapshot,appId:'calc-app'}));
  assert.equal((await f.run('calculation','status')).canBridge,false);
  assert.equal((await select('OTHER')).bridgeKey,other.bridgeKey);
  assert.equal(board.canBridge,true);
  await select('P_AVG');
  const pending=board.steps!.find(s=>s.key==='writeback')!;
  board=await f.run('calculation','ack',{version:board.version,ack:'writeback',signature:pending.signature});
  type='Long';
  assert.deepEqual((await f.run('datasource','status')).steps!.filter(s=>s.review).map(s=>s.key),['writeback']);
  // Represent an older installation with no writeback observation. Do not delete historical runs.
  f.store.db.prepare("DELETE FROM handoff_observations WHERE plan=? AND step='writeback'").run(f.plan.id);
  const legacy=await f.run('calculation','status');
  assert.equal(legacy.canBridge,false);
  assert.equal(legacy.steps!.find(s=>s.key==='writeback')!.status,'待复核');
  assert.ok(legacy.history!.some(r=>r.key==='point'));
});
test('不一致的回包用尽修订次数后标明本轮缺项',async()=>{
  const code='OutParam.value=6; endResponse(RequestID);';
  let drafts=0;
  await assert.rejects(completeScriptDelivery({host:'request',items:['正文与调用'],http:true},async()=>{
    drafts++;return JSON.stringify({drafts:[{host:'request',code}],call:{name:'Value',input:{},expected:{value:5}}});
  },async()=>({body:code,errors:[]}),async()=>({bodyMatches:true,covered:[true]})),/未通过核对.*预期回包.*实际回包/);
  assert.equal(drafts,3);
});
// end
