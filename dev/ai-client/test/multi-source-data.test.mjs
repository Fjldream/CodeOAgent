// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import test from 'node:test';
import {createVariableDirectory} from '../center/project-variables.mjs';
import {runtimeData} from '../runtime/data.mjs';
import {pointHistorySource,readLiveSources} from '../src/multi-source-data.mjs';

const range = {start:'2026-12-02T02:00:00.000Z',end:'2026-12-02T03:00:00.000Z'};
const instant = '2026-12-02 10:02:03';
const actor = {token:'tester'};
const apps = ['甲','乙'].map((name,i)=>({
  appName:name,appId:'app-'+i,projectType:3,projectId:'project-'+i,port:19000+i,canOperate:true
}));

test('开发态和发布态以工程登记身份选源，同点名不同实例分别读取，跨源部分故障保留',async()=>{
  const errors = new Set(), seen = [];
  const call = async (_token,path) => {
    if (path.endsWith('opsResourceData')) return {nodeResource:[{nodeId:'n',address:'127.0.0.1'}],
      appResource:apps,nodeProApp:[{nodeId:'n',appPros:apps}]};
    if (path.endsWith('getAllDataSource')) return apps.map(app=>({guid:app.projectId,name:app.appName,
      type:'KingSCADA4.0',config:{dataType:['实时','历史','报警']}}));
    if (path.includes('permissions')) return {items:apps.map(app=>({projectId:app.projectId,projectType:3,hasProjectPermission:true}))};
    assert.fail(path);
  };
  const request = async (input, options) => {
    const url = new URL(input);
    assert.equal(options.headers.Authorization,'Bearer tester');
    seen.push(url.port);
    if (errors.has(url.port)) return Response.json({message:'不可读'},{status:403});
    const rows = url.pathname.endsWith('historyalarmdata')
      ? [{TagName:'Tag1',EventType:url.port==='19000'?3:2,EventTime:instant,AlarmTime:instant}]
      : [{N:'Tag1',records:{T:instant,V:Number(url.port),Q:192}}];
    return Response.json({errorCode:0,data:rows});
  };
  const directory = createVariableDirectory({nodeAddress:'127.0.0.1',nodeId:'n'},call,request);
  const options = await directory.historySources(actor);
  const registered = options.map(row=>({appId:row.appId,projectId:row.projectId,source:row.source,history:row,alarmArchive:row}));
  const src = options.map((row,index)=>({...apps[index],sourceId:row.ref,dataSourceName:row.source,
    address:'127.0.0.1',realtime:true,historyDriver:'v2'}));
  const bindings = {dataSources:registered,variables:[{alias:'温度',tag:'Tag1',unit:'℃',
    appId:src[0].appId,projectId:src[0].projectId,sourceId:src[0].sourceId}]};
  const frozen = {variables:src,dataSources:registered.map((row,i)=>({...row,history:src[i],alarmArchive:src[i]}))};
  const runtime = runtimeData({bindings,sources:frozen,request,discover:async(_token,name)=>({
    unProxyedURL:'127.0.0.1:'+apps.find(row=>row.appName===name).port
  })});
  const readers = [
    {history:q=>directory.history(actor,bindings,q),archive:q=>directory.alarmHistory(actor,bindings,q)},
    {history:q=>runtime.history(actor.token,q),archive:q=>runtime.alarmHistory(actor.token,q)}
  ];
  for (const reader of readers) {
    errors.clear();
    const query = {...range,alias:'温度'};
    assert.equal((await reader.history(query)).points[0].value,19000);
    assert.equal((await reader.history({...query,sourceId:'app-1'})).points[0].value,19001);
    const all = await reader.archive(range);
    assert.deepEqual(all.events.map(row=>[row.sourceId,row.source,row.point,row.eventType,row.recovery]),
      [['app-0','甲','Tag1','删除',null],['app-1','乙','Tag1','恢复','2026-12-02T02:02:03.000Z']]);
    assert.deepEqual((await reader.archive({...range,sourceId:'app-1'})).events.map(row=>row.sourceId),['app-1']);
    const count = seen.length;
    await assert.rejects(reader.archive({...range,sourceId:'new-app'}),{status:403});
    await assert.rejects(reader.history({...query,sourceId:'new-app'}),{status:403});
    assert.equal(seen.length,count);
    errors.add('19000');
    const partial = await reader.archive(range);
    assert.equal(partial.events[0].sourceId,'app-1');
    assert.equal(partial.sourceErrors[0].sourceId,'app-0');
    errors.add('19001');
    await assert.rejects(reader.archive(range),{status:403});
  }
  assert.throws(()=>pointHistorySource(registered,{appId:'unknown'}),{status:409});
  assert.equal(pointHistorySource([registered[0]],{appId:'unknown'}).appId,'app-0');
  frozen.dataSources[0].history = src[1];
  await assert.rejects(runtime.history(actor.token,{...range,alias:'温度'}),{status:409});
});

test('发布态实时订阅独立存储，保留相同点名跨源事件、局部故障和账号隔离',async t=>{
  const sockets = [];
  class Socket extends EventEmitter {
    constructor(url) { super(); this.port = new URL(url).port; sockets.push(this); }
    send(data) { this.subscription = JSON.parse(data); }
    terminate() { this.emit('close'); }
  }
  t.after(()=>sockets.forEach(socket=>socket.terminate()));
  const registered = apps.map(app=>({appId:app.appId,projectId:app.projectId,source:app.appName,
    liveAlarm:{ref:app.appId+'-ref',driver:'ks'}}));
  const frozen = registered.map((row,index)=>({...row,liveAlarm:{...row.liveAlarm,targets:[
    {...apps[index],address:'127.0.0.1',dataSourceName:row.source}
  ]}}));
  const runtime = runtimeData({bindings:{dataSources:registered},sources:{variables:[],dataSources:frozen},
    WebSocket:Socket,discover:async(_token,name)=>({unProxyedURL:'127.0.0.1:'+apps.find(row=>row.appName===name).port})});
  const first = await runtime.snapshot(actor.token);
  assert.equal(first.alarmSourceErrors.length,2);
  for (const [i,socket] of sockets.entries()) {
    socket.emit('open');
    const {requestId,datasourcename}=socket.subscription;
    socket.emit('message',JSON.stringify({requestId,errorCode:0,data:{appName:apps[i].appName,
      dataSourceName:datasourcename,dataType:1,firstData:[{TagName:'Tag1',AlarmType:2,
        AlarmDateTime:instant,EventDateTime:instant,EventType:0}]}}));
  }
  const all = await runtime.snapshot(actor.token);
  assert.deepEqual(all.events.map(row=>[row.sourceId,row.source,row.point]),[['app-0','甲','Tag1'],['app-1','乙','Tag1']]);
  assert.equal(new Set(all.events.map(row=>row.id)).size,2);
  sockets[1].emit('message',JSON.stringify({requestId:sockets[1].subscription.requestId,errorCode:-1}));
  const partial = await runtime.snapshot(actor.token);
  assert.equal(partial.events.length,1);
  assert.equal(partial.alarmError,undefined);
  assert.equal(partial.alarmSourceErrors[0].sourceId,'app-1');
  assert.equal(partial.alarmSources.length,2);
  assert.deepEqual((await runtime.snapshot('another-reader')).events,[]);
  const same = await readLiveSources(registered,async()=>({events:[{id:'same',onset:instant}]}));
  assert.equal(new Set(same.events.map(row=>row.id)).size,2);
});
// end
