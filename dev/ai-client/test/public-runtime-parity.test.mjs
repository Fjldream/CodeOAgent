// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {runtimeFiles} from '../src/runtime-files.mjs';
import {invokeSource} from '../src/public-operation.mjs';
import {alarmTransitions,summarizeAlarms,selectedCondition} from '../src/alarm-source.mjs';
import {readLiveSources} from '../src/multi-source-data.mjs';

const {readDocument} = createRequire(import.meta.url)('../connector/public-read-table.cjs');

test('个人文件在工程与账号间隔离，修改需核对版本，目录不可意外覆盖',t=>{
  const root=mkdtempSync(join(tmpdir(),'kf-file-check-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const invoke=(action,path,args={})=>runtimeFiles(root,'u1',{action,path,...args});
  const folder=invoke('mkdir','巡检');
  const first=invoke('write','巡检/记录.json',{text:'{"压力":0}'});
  assert.equal(invoke('read',first.path).text,'{"压力":0}');
  assert.deepEqual(runtimeFiles(root,'u2',{action:'list',path:''}),[]);
  assert.deepEqual(runtimeFiles(join(root,'other'),'u1',{action:'list',path:''}),[]);
  assert.throws(()=>invoke('write',first.path,{text:'误改'}),/版本/);
  assert.throws(()=>invoke('remove',folder.path,{version:folder.version}),/清空/);
  const copied=invoke('copy','巡检',{to:'archive',version:folder.version});
  const moved=invoke('move',copied.path,{to:'交接',version:copied.version});
  const record=invoke('list',moved.path)[0];
  assert.equal(record.path,'交接/记录.json');
  assert.deepEqual(invoke('remove',record.path,{version:record.version}),{removed:true});
  assert.throws(()=>invoke('read','../outside'));
  assert.throws(()=>invoke('write','invalid/file',{text:'a'}));
});

test('KS 与报警工程的确认、删除和恢复各自保留来源、事件时间并去重',async()=>{
  const base={N:'Tag1',TagName:'Tag1',TagID:'point-1',ConditionID:'condition',AlarmType:2,
    AlarmServerID:'A',AlarmDateTime:'2026-12-03 09:00:00'};
  const kinds=['AlarmEvent','AckEvent','RecoverEvent','DeleteEvent'];
  const rows=kinds.map((name,i)=>({...base,AlarmEventType:name,EventType:i,
    EventDateTime:'2026-12-03 09:00:0'+i,AlarmEventTime:'2026-12-03 09:00:0'+i}));
  const sources=['events','ks'].map((driver,i)=>({appId:String(i),source:driver,driver,liveAlarm:{ref:driver}}));
  const result=await readLiveSources(sources,s=>({events:[],alarmTransitions:alarmTransitions([...rows,rows[0]],s,'A')}));
  assert.equal(result.alarmTransitions.length,8);
  assert.equal(new Set(result.alarmTransitions.map(row=>row.id)).size,8);
  for (const item of result.alarmTransitions) assert.equal(item.recovery,item.eventCode===2 ? item.eventTime : null);
  assert.deepEqual(alarmTransitions(rows,{driver:'events'},'B'),[]);
});

test('报警源迟到的发生、确认和恢复不能复活已删除事件',()=>{
  for (const driver of ['ks','events']) {
    const base={N:'P',TagID:'P',ConditionID:'C',AlarmType:1,AlarmDateTime:'2026-12-03 09:00:00',AlarmServerID:'A'};
    const rows=['AlarmEvent','AckEvent','RecoverEvent','DeleteEvent'].map((name,i)=>({...base,EventType:i,AlarmEventType:name,
      EventDateTime:'2026-12-03 09:00:0'+i,AlarmEventTime:'2026-12-03 09:00:0'+i}));
    assert.deepEqual(summarizeAlarms([rows[3],rows[1],rows[2],rows[0]],{driver},'A').events,[]);
    assert.ok(summarizeAlarms([rows[2],rows[0],rows[1]],{driver},'A').events[0].recovery);
  }
});

test('读取来源、分组和点位字段时使用原生报警接口',async()=>{
  const target={driver:'events',source:'报警',dataSourceName:'报警源'};
  const request=async (url,options)=>{
    assert.equal(new URL(url).pathname,'/api/v2/getalarmconfigoftag');
    assert.deepEqual(JSON.parse(options.body),{tag_name:'温度',attribute:['limit']});
    return Response.json({errorCode:0,data:[{limit:0}]});
  };
  const query={operation:'readAlarmConfig',args:{tag:'温度',fields:['limit']}};
  assert.deepEqual(await invokeSource('user',target,'http://localhost',query,request),[{limit:0}]);
  await assert.rejects(invokeSource('user',{...target,driver:'ks'},'http://localhost',query,request),/报警工程/);
});

test('工作台演练和撤权不发送点值，实际操作只接受当前工程别名和固定原生请求',async()=>{
  const t={ref:'s',sourceId:'s',appId:'a',projectId:'p',realtime:true,source:'设备',dataSourceName:'设备'};
  const b={variables:[{alias:'出口',tag:'P01',sourceId:'s',appId:'a',projectId:'p'}]};
  const q={operation:'writePoint',source:'a',args:{aliases:['出口'],value:0}};
  let calls=0;
  const upstream=async (url,options)=>{
    calls++;assert.equal(new URL(url).pathname,'/api/v2/writebackdata');
    assert.deepEqual(JSON.parse(options.body),{tag:[{N:'P01',V:0}]});
    return Response.json({errorCode:0,data:{written:1}});
  };
  const run=(target,query)=>invokeSource('ordinary',target,'http://localhost',query,upstream,b);
  assert.equal((await run(t,q)).simulated,true);assert.equal(calls,0);
  q.args.apply=true;await assert.rejects(run(t,q));q.confirmed=true;
  await assert.rejects(run(t,q));assert.equal(calls,0);
  await assert.rejects(run({...t,mayControl:true},{...q,args:{...q.args,aliases:['其他']}}));
  assert.equal((await run({...t,mayControl:true},q)).receipt.written,1);assert.equal(calls,1);
});

test('文档查询绑定数据库配置及集合，Redis 保留空键与零字符串',async()=>{
  class DatasourceIORedis {getConStatus(){return true} connectionHandle={call:async()=>['0',null]}}
  const redis=new DatasourceIORedis();
  assert.deepEqual(await readDocument(redis,'redis',{command:'MGET',keys:['a','b']}),['0',null]);
  await assert.rejects(readDocument(redis,'redis',{command:'SET',keys:['a','1']}));
  const expected={设备:'泵',小时:0};
  const mongo={getConStatus:()=>true,connectionInfo:{dbName:'kf'},connectionHandle:{db:name=>{
    assert.equal(name,'kf');return {collection:name=>{assert.equal(name,'maintenance');return {find:filter=>{
      assert.equal(filter.小时,0);return {limit:n=>{assert.equal(n,1);return {toArray:async()=>[expected]}}};
    }}}};
  }}};
  assert.deepEqual(await readDocument(mongo,'mongo',{collection:'maintenance',filter:{小时:0},limit:1}),[expected]);
  await assert.rejects(readDocument(mongo,'mongo',{collection:'maintenance',filter:{小时:{operator:'code'}},limit:1}));
});

test('报警工程的确认和删除绑定当前条件，旧发生记录不能作用于新一次报警',async()=>{
  const base={N:'Tag1',TagID:'actual-tag',ConditionID:'actual-condition',AlarmType:2,AlarmServerID:'A',AlarmEventType:'AlarmEvent'};
  const occurs=['2026-12-03 10:00:00','2026-12-03 10:15:00'].map(time=>({...base,AlarmDateTime:time,AlarmEventTime:time}));
  const view=summarizeAlarms(occurs,{driver:'events'},'A');
  const id=event=>JSON.stringify(['source',event.id]);
  assert.throws(()=>selectedCondition(view,'source',id(view.events[1])));
  assert.throws(()=>selectedCondition(view,'other',id(view.events[0])));
  const condition=selectedCondition(view,'source',id(view.events[0]));
  const target={driver:'events',operatorName:'operator',mayControl:true,selectedCondition:condition,source:'A',dataSourceName:'A'};
  for (const operation of ['ackAlarmCondition','deleteAlarmCondition']) {
    const query={operation,args:{eventId:id(view.events[0]),remark:'checked',apply:true},confirmed:true};
    const result=await invokeSource('user',target,'http://localhost',query,async(url,options)=>{
      const ack=operation==='ackAlarmCondition';assert.equal(options.method,ack?'POST':'DELETE');
      assert.equal(new URL(url).pathname,ack?'/api/v2/confirmtagalarm':'/api/v2/deletealarm');
      assert.deepEqual(JSON.parse(options.body).tagArray,[{tag_id:'actual-tag',condition_id:'actual-condition',alarm_type:2}]);
      if (ack) assert.equal(JSON.parse(options.body).operator_name,'operator');
      return Response.json({errorCode:0,data:{received:true}});
    });
    assert.deepEqual(result.receipt,{received:true});
  }
});

test('KH 补录保留零值、质量码和源时间，批内重复时刻拒绝发送',async()=>{
  const point={tag:'T1',appId:'app',projectId:'p',sourceId:'s',alias:'进水'};
  const target={...point,source:'KH',historyDriver:'kh4',mayControl:true,dataSourceName:'KH'};
  const record={time:'2026-12-03T01:02:03.004Z',value:0,quality:0};
  const query={operation:'appendHistory',confirmed:true,args:{apply:true,aliases:['进水'],records:[record]}};
  const send=async(url,options)=>{
    assert.equal(new URL(url).pathname,'/api/v1/historydata');
    assert.deepEqual(JSON.parse(options.body),{T1:[{DataValue:0,QualityStamp:'0',TimeStamp:'2026-12-03 09:02:03.004'}]});
    return Response.json({errorCode:0,data:[{code:0}]});
  };
  const run=()=>invokeSource('user',target,'http://localhost',query,send,{variables:[point]});
  assert.equal((await run()).requiresReadback,true);
  query.args.records=[record,record];await assert.rejects(run(),/重复/);
});

test('MQTT 限于登记的请求脚本，设备修改须明确提交，保留模型与设备响应',async()=>{
  const target={scripts:['getMqttDeviceModelList','deleteMqttDevice'],source:'MQTT',dataSourceName:'MQTT',mayControl:true};
  const query={operation:'mqttDeviceDirectory',args:{kind:'models'}};
  let count=0;
  const read=async(url,options)=>{count++;assert.equal(new URL(url).pathname,'/getMqttDeviceModelList');assert.deepEqual(JSON.parse(options.body).InParam,{});return Response.json({models:['model-a']});};
  assert.deepEqual(await invokeSource('user',target,'http://localhost',query,read),{models:['model-a']});
  const change={operation:'changeMqttDevice',args:{action:'delete',input:{deviceName:'test'}}};
  assert.equal((await invokeSource('user',target,'http://localhost',change,read)).simulated,true);
  change.args.apply=true;await assert.rejects(invokeSource('user',target,'http://localhost',change,read),/确认/);
  await assert.rejects(invokeSource('user',target,'http://localhost',{operation:'callCalculation',args:{script:'deleteMqttDevice',input:{deviceName:'test'}}},read),/changeMqttDevice/);
  assert.equal(count,1);
});
test('报警字段在提交前后回读，保持旧值、KF 拒绝和未生效的区别',async()=>{
  const target={driver:'events',source:'独立报警',dataSourceName:'独立报警源',mayControl:true};
  let field='高限', writes=0, rejected=false, ignored=false;
  const upstream=async(url,options)=>{
    const path=new URL(url).pathname;
    const body=JSON.parse(options.body);
    if (path.endsWith('/getalarmconfigoftag')) {
      assert.deepEqual(body,{tag_name:'验收点',attribute:['HiString']});
      return Response.json({errorCode:0,data:{error_code:200,datas:{HiString:field}}});
    }
    assert.equal(path,'/api/v2/setalarmconfigoftag');
    assert.deepEqual(body,[{tag_name:'验收点',attribute:['HiString'],value:['超过高限']}]);
    writes++;
    if (rejected) return Response.json({errorCode:0,data:{error_code:400,message:'点位不可写'}});
    if (!ignored) field='超过高限';
    return Response.json({errorCode:0,data:{error_code:200,datas:''}});
  };
  const args={tag:'验收点',field:'HiString',expected:'高限',value:'超过高限'};
  const run=(changes={},confirmed=true)=>invokeSource('ordinary',target,'http://localhost',{
    operation:'updateAlarmField',args:{...args,...changes},confirmed
  },upstream);
  assert.equal((await run()).simulated,true);
  await assert.rejects(run({apply:true},false),/确认/);
  await assert.rejects(run({apply:true,expected:'过时文本'}),/原值已经变化/);
  await assert.rejects(run({apply:true,field:'HiPriority',expected:1,value:1000}),/类型/);
  assert.equal(writes,0);
  rejected=true;
  await assert.rejects(run({apply:true}),/点位不可写/);
  rejected=false;ignored=true;
  await assert.rejects(run({apply:true}),/回读/);
  ignored=false;
  assert.equal((await run({apply:true})).value,'超过高限');
  assert.equal(writes,3);
});

test('上传文件只在本人当前工程中可见，版本和扩展名必须匹配',t=>{
  const root=mkdtempSync(join(tmpdir(),'kf-binary-check-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const call=(user,action,args={})=>runtimeFiles(root,user,{action,path:'手册.pdf',...args});
  const base64=Buffer.from('%PDF-1.7\nmanual').toString('base64');
  const file=call('one','upload',{base64});
  assert.equal(call('one','blob').base64,base64);
  assert.equal(call('one','download').mime,'application/pdf');
  assert.throws(()=>call('two','blob'),/找不到/);
  assert.throws(()=>call('one','upload',{base64,version:'旧版本'}),/版本/);
  assert.throws(()=>call('one','upload',{path:'手册.jpg',base64}),/扩展名/);
  assert.notEqual(call('one','upload',{base64,version:file.version}).version,file.version);
});
// end
