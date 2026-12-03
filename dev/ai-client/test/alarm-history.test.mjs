// modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
import test from 'node:test';
import assert from 'node:assert/strict';
import { alarmHistoryRecords, supportsAlarmArchive } from '../center/alarm-history.mjs';
import { createVariableDirectory } from '../center/project-variables.mjs';
import { receiveHistory } from '../center/history-bridge.js';
import { generatePointEdit } from '../src/point-edit.mjs';
import { capabilityExample } from '../src/capability-catalog.mjs';

const range = {start:'2026-01-01T00:00:00.000Z',end:'2026-01-01T01:00:00.000Z'};
const record = (EventType,EventTime) => ({EventType,TagName:'A',AlarmType:0,AlarmTime:'2026-01-01 07:59:55.200',EventTime});
const raw = [3,1,2,0,3].map(code=>record(code,'2026-01-01 08:01:01.002'));

test('历史报警按事件时间取区间，相同点同刻多条保留，只有恢复记录有恢复时间', () => {
  const events = alarmHistoryRecords({errorCode:0,data:[raw, [record(0,'2025-12-31 19:00:00'),record(5,'2026-01-01 08:01:02')]]},range);
  assert.deepEqual(events.map(e=>e.eventType),['删除','确认','恢复','发生','删除']);
  assert(events.every(e=>e.onset==='2025-12-31T23:59:55.200Z' && e.alarmType===0));
  assert.deepEqual(events.map(e=>e.recovery),[null,null,'2026-01-01T00:01:01.002Z',null,null]);
  assert.deepEqual(alarmHistoryRecords({errorCode:0,data:'[]'},range),[]);
  assert.throws(()=>alarmHistoryRecords({errorCode:-1},range),{status:502});
  assert.throws(()=>alarmHistoryRecords({errorCode:0,data:[record(3,'bad')]},range),{status:502});
});

test('历史报警源独立配置，核对账号及目标实例，只向绑定来源发送归档只读请求',async () => {
  let allowed=true,offline=false;
  const definition={guid:'p',name:'归档工程',type:'KingSCADA4.0',config:{dataType:['报警']}};
  assert(!supportsAlarmArchive({...definition,config:{dataType:['历史']}}));
  const app={projectId:'p',appId:'a',appName:'归档实例',projectType:3,port:12002,canOperate:true};
  const api=async (token,path)=>{
    assert.equal(token,'ordinary');
    if(path.includes('opsResource'))return {nodeResource:[{nodeId:'node',address:'addr'}],nodeProApp:[{nodeId:'node',appPros:[app]}],appResource:[app]};
    if(path.includes('getAllDataSource'))return [definition];
    if(path.includes('permissions'))return {items:[{projectId:'p',projectType:3,hasProjectPermission:allowed}]};
    assert.fail(path);
  };
  const sourceApi=createVariableDirectory({nodeId:'node',nodeAddress:'addr'},api,async (url,opts)=>{
    assert.equal(url,'http://127.0.0.1:12002/api/v2/historyalarmdata');
    assert.equal(decodeURIComponent(opts.headers.datasourcename),'归档工程');
    const params=JSON.parse(opts.body);assert.deepEqual(params.recordType,['ALM','ALMACK','ALMRESUME','ALMRESET']);
    assert.equal(params.startTime,'2026-01-01 08:00:00.000');
    return offline ? Response.error() : Response.json({errorCode:0,data:raw});
  });
  const actor={token:'ordinary'};
  assert.deepEqual(await sourceApi.directory(actor),[]);const [option]=await sourceApi.alarmArchiveSources(actor);
  const bindings={alarmArchive:await sourceApi.resolveArchive(actor,option.ref)};
  assert.equal((await sourceApi.alarmHistory(actor,bindings,{...range,source:'other',port:42})).events.length,5);
  await assert.rejects(sourceApi.alarmHistory(actor,{},range),{status:409});
  offline=true;await assert.rejects(sourceApi.alarmHistory(actor,bindings,range),{status:502});
  allowed=false;assert.deepEqual(await sourceApi.alarmArchiveSources(actor),[]);
  await assert.rejects(sourceApi.alarmHistory(actor,bindings,range),{status:403});
});

test('报警桥只将时间与版本传给宿主，换版后丢弃回包',async()=>{
  const frame={contentWindow:{}}, replies=[];
  const host={frame,revision:'a',appId:'p',readAlarms:async query=>{
    assert.deepEqual(query,{...range,revision:'a'});host.revision='b';
    return {appId:'p',revision:'a',events:[]};
  }};
  const handle=receiveHistory(()=>host);
  const event={source:frame.contentWindow,ports:[{postMessage:v=>replies.push(v),close(){}}],data:{...range,channel:'kf-alarm-history',revision:'a',appId:'p',source:'other',port:42}};
  await handle({...event,source:{}});assert.equal(replies.length,0);
  await handle(event);assert.match(replies[0].error,/切换/);
});

test('AI 页引用与编辑器示例共用无变量参数的归档接口，实时订阅无法通过归档调用核对',async()=>{
  const file='src/pages/Archive.vue', example=capabilityExample('alarmArchive',{file});
  const source='<script setup>'+example.script+'</script><template>'+example.template+'</template>';
  const input={file,message:'查询历史报警',source:'<template><main/></template>',pointIntent:'alarmHistory'};
  const project={template:2,bindings:{},files:{[file]:input.source}};
  const ok=await generatePointEdit(async()=>({source,file,message:'已实现'}),input,project);assert.equal(ok.source,source);
  const failed=await generatePointEdit(async()=>({source:'<template>暂无报警</template>',message:'完成'}),input,project);
  assert(!failed.source);assert.match(failed.message,/归档/);
});
// end
