// modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
import test from 'node:test';
import assert from 'node:assert/strict';
import {runtimeData} from '../runtime/data.mjs';
import {configuredSetpoint} from '../src/setpoint-access.mjs';

const target = {sourceId:'source',appId:'app',projectId:'source-project',appName:'KS',dataSourceName:'KS',
  address:'127.0.0.1',port:8123,realtime:true};
const row = {appId:target.appId,projectId:target.projectId,source:'KS',point:{ref:target.sourceId}};
const variable = {...target,tag:'test',alias:'设定值',ref:'point',type:'2'};
function setup() {
  const bindings = {dataSources:[row],variables:[{...variable},{...variable,ref:'other',tag:'other',alias:'其他点'}]};
  const project = {runtimeUsers:['1','2'],setpointAccess:{operators:['2'],point:configuredSetpoint(bindings,'point')}};
  const calls = [];
  const app = runtimeData({project,bindings,sources:{variables:[target],dataSources:[{...row,point:target}]},
    discover:async()=>({unProxyedURL:'127.0.0.1:8123'}),permitOperation:async()=>({reason:'SHARED'}),
    request:async(url,options)=>{
      calls.push({url,data:JSON.parse(options.body)});
      return Response.json(url.endsWith('writebackdata') ? {errorCode:0,data:[0]} :
        {errorCode:0,data:[{N:'test',V:7,Q:192,T:'2026-12-11 09:30:30'}]});
    }});
  const invoke=(userId,operation,alias,overrides={})=>app.invoke('session',{
    operation,source:'app',confirmed:true,args:{aliases:[alias],value:12,apply:true,...overrides},
  },'已登录用户',userId);
  return {bindings,project,calls,invoke};
}

test('按登录身份和冻结点位判定，巡检员及其他点都无法写入',async()=>{
  const {invoke,bindings,calls}=setup();
  assert.deepEqual(await invoke('1','setpointPermission','设定值'),{allowed:false,role:'巡检员'});
  assert.deepEqual(await invoke('2','setpointPermission','设定值'),{allowed:true,role:'值班员'});
  await assert.rejects(invoke('1','writePoint','设定值'),{status:403});
  await assert.rejects(invoke('2','writePoint','其他点'),{status:403});
  await assert.rejects(invoke('2','writeField','设定值',{field:'Value'}),{status:403});
  bindings.variables[0].tag='换绑点';
  await assert.rejects(invoke('2','writePoint','设定值'),{status:403});
  assert.equal(calls.length,0);
});

test('授权用户写入后独立回读，保留与提交值不同的实际值',async()=>{
  const {invoke,calls}=setup();
  const result=await invoke('2','writePoint','设定值');
  assert.deepEqual(result.receipt,[0]);
  assert.equal(result.readback.value,7);
  assert.deepEqual(calls.map(c=>c.data),[{tag:[{N:'test',V:12}]},{tag:['test']}]);
});
// end
