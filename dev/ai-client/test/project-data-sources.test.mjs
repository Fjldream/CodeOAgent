// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import test from 'node:test';
import {alarmSourceReader} from '../src/alarm-source.mjs';
import {runtimeData} from '../runtime/data.mjs';
import {generatePointEdit} from '../src/point-edit.mjs';
import {createBindingCatalog} from '../center/binding-catalog.mjs';

const range = {start:'2026-12-02T02:00:00.000Z',end:'2026-12-02T02:30:00.000Z'};
test('导入点的来源、历史值源、实时报警源和归档源可分别指定，冻结和运行按各自身份读取',async()=>{
  const ids = ['point','history','live','archive'];
  const apps=ids.map((name,i)=>({projectId:name,appId:name+'-a',appName:name,projectType:3,port:19000+i,canOperate:true}));
  const catalog=createBindingCatalog({bindingSources:[],nodeId:'station',nodeAddress:'127.0.0.1'},null,async(_token,url)=>{
    if(url.includes('opsResource')) return {nodeResource:[{nodeId:'station',address:'127.0.0.1'}],nodeProApp:[{nodeId:'station',appPros:apps}],appResource:apps};
    if(url.includes('getAllDataSource')) return ids.map(name=>({guid:name,name,type:'KingSCADA4.0',config:{dataType:name==='point'?['实时']:['实时','历史','报警']}}));
    if(url.includes('permissions'))return {items:ids.map(projectId=>({projectId,projectType:3,hasProjectPermission:true}))};
    if(url.includes('getTagList'))return [{TagName:'T1',Group:'A',DataType:'float'}];
    throw Error(url);
  });
  const actor={token:'reader'};
  const options=await catalog.projectDataSources(actor);
  assert(!options.historySource.some(row=>row.source==='point'));
  const [imported]=await catalog.variableDirectory(actor,(await catalog.variableDirectory(actor)).find(r=>r.name==='point').id);
  const bindings = (await catalog.resolve(actor,{schema:2,pressure:null,alarm:null,variables:[{...imported,alias:'温度'}],
    ...Object.fromEntries([['historySource','history'],['liveAlarmSource','live'],['alarmArchive','archive']].map(([key,name])=>[key,options[key].find(r=>r.source===name)]))})).bindings;
  const sources=await catalog.deployedSources(actor,bindings);
  assert.deepEqual([sources.variables[0].appName,sources.history.appName,sources.liveAlarm.targets[0].appName,sources.archive.appName],ids);
  const requests=[];
  const runtime=(overrides={})=>runtimeData({bindings:{...bindings,...overrides},sources,
    discover:async (token,name)=>({unProxyedURL:'127.0.0.1:'+apps.find(a=>a.appName===name).port}),
    request:async(url,opts)=>{
      requests.push(url.port);assert.equal(opts.headers.Authorization,'Bearer reader');
      return Response.json({errorCode:0,data:url.pathname.endsWith('historyalarmdata')?[]:[{N:'T1',records:{T:'2026-12-02 10:01:00',V:8,Q:192}}]});
    }});
  assert.equal((await runtime().history('reader',{alias:'温度',...range})).points[0].value,8);
  assert.deepEqual((await runtime().alarmHistory('reader',range)).events,[]);
  assert.deepEqual(requests,['19001','19003']);
  await assert.rejects(runtime({historySource:null}).history('reader',{alias:'温度',...range}),{status:409});
  await assert.rejects(catalog.history(actor,{...bindings,historySource:null},{alias:'温度',...range}),{status:409});
  await assert.rejects(catalog.resolve(actor,{...bindings,liveAlarmSource:{ref:'unlisted'}}),{status:403});
});
test('只有本轮使用的未配置来源才提示，配置后生成读取已保存来源',async()=>{
  const project={template:2,files:{},bindings:{historySource:null,liveAlarmSource:null,alarmArchive:null,variables:[{alias:'T',tag:'T',source:'设备'}]}};
  for(const [kind,label] of [['history','历史数据'],['liveAlarm','实时报警'],['alarmHistory','历史报警']]){
    const result=await generatePointEdit(()=>assert.fail('缺来源不发改稿'),{pointIntent:kind,file:'src/App.vue',source:'',message:'添加读取'},project);
    assert.match(result.message,new RegExp(label));
  }
  project.bindings.liveAlarmSource={source:'报警站'};
  const reply=await generatePointEdit(async request=>{assert.equal(request.configuredSources.liveAlarm,'报警站');return {message:'读取工程订阅'};},
    {pointIntent:'liveAlarm',file:'src/App.vue',source:'',message:'显示实时报警'},project);
  assert.equal(reply.message,'读取工程订阅');
});
test('KS 报警订阅核对实例和来源，区分发生、恢复、删除和拒绝订阅',()=>{
  let socket,request;
  class Socket extends EventEmitter { constructor(){super();socket=this;} send(data){request=JSON.parse(data);} terminate(){this.emit('close');} }
  const read=alarmSourceReader(Socket);
  const get=()=>read('reader',{driver:'ks',ref:'src'},'instance','origin','ws://localhost/');
  assert(get().alarmError);socket.emit('open');
  const common={N:'T',AlarmDateTime:'2026-12-02 10:01:00',EventDateTime:'2026-12-02 10:01:01',AlarmType:0};
  const send=(fields,source='origin')=>socket.emit('message',JSON.stringify({appName:'instance',dataSourceName:source,dataType:1,...fields}));
  socket.emit('message',JSON.stringify({requestId:request.requestId,errorCode:0,data:{appName:'instance',dataSourceName:'origin',dataType:1,firstData:[{...common,EventType:0}]}}));
  assert.equal(get().events[0].recovery,null);
  send({data:[{...common,EventType:2}]},'other');assert.equal(get().events[0].recovery,null);
  send({data:[{...common,EventType:2}]});assert.equal(get().events[0].recovery,'2026-12-02T02:01:01.000Z');
  send({data:[{...common,EventType:3}]});assert.deepEqual(get().events,[]);
  socket.emit('message',JSON.stringify({requestId:request.requestId,errorCode:-1}));
  assert.match(get().alarmError,/拒绝/);socket.terminate();
});
// end
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
test('按原生报警工程关联发现新的事件数据源，双工程权限和实例唯一后才可用',async()=>{
  const actor={token:'normal'}, nodes=[{nodeId:'n',address:'station'}];
  const event={appId:'event',projectId:'pe',projectType:3,appName:'生产事件',port:18000,canOperate:true};
  const parent={appId:'alarm',projectId:'pa',projectType:4,appName:'报警运行一',port:18001,canOperate:true};
  const apps=[event,parent];let upstreamAllowed=true;
  const catalog=createBindingCatalog({nodeAddress:'station',nodeId:'n',bindingSources:[]},null,async(token,url,query)=>{
    assert.equal(token,actor.token);
    if(url.includes('opsResource'))return {nodeResource:nodes,nodeProApp:[{nodeId:'n',appPros:apps}],appResource:apps};
    if(url.endsWith('getAllDataSource'))return [{name:'生产事件源',guid:'pe',type:'AlarmEngineering',config:{alarmProject:'报警配置'}}];
    if(url.endsWith('allProjects'))return [{name:'报警配置',guid:'pa'}];
    if(url.endsWith('permissions'))return {items:query.projects.map(p=>({...p,hasProjectPermission:p.projectType===3 || upstreamAllowed}))};
    throw Error(url);
  });
  const choices=await catalog.projectDataSources(actor);
  assert.equal(choices.historySource.length,0);assert.equal(choices.alarmArchive.length,0);
  const choice=choices.liveAlarmSource[0];assert.equal(choice.source,event.appName);
  const frozen=await catalog.deployedSources(actor,{liveAlarmSource:choice});
  assert.deepEqual(frozen.liveAlarm.targets.map(row=>row.appId),['alarm','event']);
  upstreamAllowed=false;assert.deepEqual((await catalog.projectDataSources(actor)).liveAlarmSource,[]);
  await assert.rejects(catalog.deployedSources(actor,{liveAlarmSource:choice}),{status:403});
  upstreamAllowed=true;apps.push({...parent,appId:'another'});assert.deepEqual((await catalog.projectDataSources(actor)).liveAlarmSource,[]);
});
// end
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
test('普通账号可保留已撤权的另外两项配置，保存草稿仍使用原始身份，读取和发布另行验权',async()=>{
  const catalog=createBindingCatalog({bindingSources:[]},null,async()=>assert.fail('保留或清除不应重新挑选数据源'));
  const archive={ref:'a',source:'归档',appId:'one'},live={ref:'b',source:'事件',appId:'two'};
  const previous={schema:2,pressure:null,alarm:null,alarmArchive:archive,liveAlarmSource:live,historySource:{ref:'c'}};
  const incoming={schema:2,pressure:null,alarm:null,liveAlarmSource:{ref:'b',source:'other'},historySource:null};
  const saved=(await catalog.resolve({token:'ordinary'},incoming,false,true,previous)).bindings;
  assert.deepEqual(saved,{...previous,historySource:null});
});
// end
