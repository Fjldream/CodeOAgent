// modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

export async function startBindingFixture(root=fileURLToPath(new URL('../src',import.meta.url))) {
  const {createStore}=await import(root+'/project-store.mjs');
  const {createDevelopment}=await import(root+'/services.mjs');
  const {listen}=await import(root+'/http.mjs');
  const {createBindingCatalog}=await import(root+'/../center/binding-catalog.mjs');
  const trace={tables:[],plans:0,writes:0,revoked:false,offline:false,unit:'℃',type:4};
  const apps=['东泵房','西泵房','受限站'].map((appName,index)=>({
    appName,appId:'pump-'+index,projectId:'source-'+index,projectType:3,httpPort:8100+index,canOperate:true
  }));
  async function call(token,path,body) {
    assert.equal(token,'fixture-only');
    if (path.endsWith('opsResourceData')) return {appResource:apps,nodeResource:[{nodeId:'test',address:'test'}],
      nodeProApp:[{nodeId:'test',appPros:apps}]};
    if (path.endsWith('getAllDataSource')) return apps.map(app=>({guid:app.projectId,name:app.appName,config:{dataType:['实时']}}));
    if (path.endsWith('permissions')) return {items:body.projects.map(project=>({...project,
      hasProjectPermission:project.projectId!=='source-2' && !(trace.revoked && project.projectId==='source-1')}))};
    if (path.includes('getTagList?guid=')) {
      const id=path.split('=').pop();
      trace.tables.push(id);
      assert.notEqual(id,'source-2');
      if (trace.offline && id==='source-0') throw Error('模拟点表不可用');
      return [{TagName:'TT01',TagDescription:'供水温度',Group:'供水',DataType:trace.type,Unit:trace.unit},
        ...(id==='source-0' ? [{TagName:'PT01',TagDescription:'出口压力',Group:'供水',DataType:4,Unit:'MPa'}] : [])];
    }
    throw Error('意外请求 '+path);
  }
  const catalog=createBindingCatalog({nodeId:'test',nodeAddress:'test',bindingSources:[]},undefined,call);
  const path=mkdtempSync(join(tmpdir(),'kf-binding-'));
  const store=createStore(path);
  const tenant='test', id='binding-review', owner='editor';
  const draft=store.create(tenant,id,'点位绑定测试',{schema:2,pressure:null,alarm:null,variables:[],dataSources:[]},'default',owner,2);
  const file='src/views/home/HomePage.vue';
  const generateEdit=async req=>{
    if (req.stage==='dialogue') {
      const {edit,input,signal}=req.dialogue;
      return edit(input.message,signal);
    }
    if (req.stage==='plan') {
      trace.plans++;
      const name=req.message.includes('PT01') ? 'PT01' : 'TT01';
      const spec={name,type:'数值',unit:name==='PT01' ? 'MPa' : '℃'};
      if (req.message.includes('西泵房')) spec.source='西泵房';
      return {intent:'edit',message:'在首页展示供水读数。',tasks:[
        {kind:'patch',file,instruction:'显示实时点值和单位。',data:'realtime',points:[name],pointSpecs:[spec]}]};
    }
    trace.writes++;
    const point=req.projectPoints.find(item=>req.pointNames.includes(item.alias));
    assert(point?.unit && point.type==='4');
    const after='<script setup>\nimport {usePoint} from "@kf/client"\nconst reading=usePoint('+JSON.stringify(point.alias)+')\n</script>\n'+
      '<template><main><h1>'+point.source+' · '+point.label+'</h1><p>{{reading?.error ? "读取失败" : reading?.quality === 0 ? "坏质量" : reading?.value ?? "—"}} '+point.unit+' {{reading?.sourceTime}}</p></main></template>';
    return {changes:[{before:req.source,after}],realtimePoints:[point.alias],message:'已接入实时点位。'};
  };
  const server=createDevelopment({store,node:{read:()=>null},generateEdit,
    authorize:req=>({tenant,userId:req.headers['x-fixture-user'] || owner,token:'fixture-only'}),
    center:{serveShell:()=>false,bindingCatalog:catalog}});
  const origin=await listen(server,0);
  async function request(action='',payload,user=owner) {
    const method=['/chat','/point-bindings'].includes(action)?'POST':payload?'PUT':'GET';
    const response=await fetch(origin+'/api/ai-client/projects/'+id+action,{method,
      headers:{'content-type':'application/json','x-fixture-user':user},body:payload && JSON.stringify(payload)});
    return {status:response.status,data:await response.json()};
  }
  async function close(){
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    rmSync(path,{recursive:true,force:true});
  }
  const original=(await request('?view=source')).data;
  function edit(message,decisions=[]) {
    const files=original.files;
    return request('/chat',{revision:original.revision,message,file,source:files[file],history:[],paths:Object.keys(files),
      workspace:{outline:[{file,labels:[],uses:[],points:[]}],overrides:{},decisions}});
  }
  return {request,edit,trace,close,draft,original,file};
}

export async function verifyBindings(root) {
  const {mergePointBindings}=await import((root || fileURLToPath(new URL('../src',import.meta.url)))+'/point-binding.mjs');
  const fixture=await startBindingFixture(root);
  const {trace,request,edit,original,file}=fixture;
  const message='在首页展示实时数值 TT01，单位 ℃';
  try {
    const revision=original.revision;
    assert(original.capabilities.pointBinding);
    assert.equal((await request('/point-bindings',{revision,requests:[{name:'TT01'}]},'unauthorized')).status,404);
    const pressure=await edit('在首页展示 PT01 实时压力，单位 MPa');
    assert.equal(pressure.data.bindingPlan?.[0].tag,'PT01',JSON.stringify(pressure.data).slice(0,500));
    assert.match(pressure.data.source,/usePoint\("PT01"\)/);
    assert.equal(trace.writes,1);
    const {data:question}=await edit(message);
    const {key,options}=question.clarification;
    assert.equal(options.length,2);
    assert(options.every(item=>item.label.includes('数值 · ℃')));
    assert.equal(trace.writes,1);
    assert(!trace.tables.includes('source-2'));
    const decision={key,kind:'choice',picked:true,answer:options.find(row=>row.label.includes('西泵房')).value};
    trace.revoked=true;
    assert.match((await edit(message,[decision])).data.message,/已不可用/);
    trace.revoked=false;
    trace.offline=true;
    assert.match((await edit(message)).data.message,/读取失败/);
    const explicit=await edit('首页显示西泵房 TT01 实时温度');
    assert.equal(explicit.data.bindingPlan?.[0].source,'西泵房');
    trace.offline=false;
    trace.unit='°F';
    assert.match((await edit(message)).data.message,/不匹配/);
    trace.unit='℃'; trace.type=1;
    assert.match((await edit(message)).data.message,/不匹配/);
    trace.type=4;
    const result=(await edit(message,[decision])).data;
    assert.equal(result.bindingPlan[0].source,'西泵房');
    assert.match(result.source,/usePoint\("TT01"\)/);
    const bindings=mergePointBindings(original.bindings,result.bindingPlan);
    bindings.variables[0].checkOnSave='realtime';
    const body={revision,files:{...original.files,[file]:result.source},bindings};
    trace.revoked=true;
    const denied=await request('',body);
    assert.equal(denied.status,403,JSON.stringify(denied.data));
    trace.revoked=false; trace.unit='K';
    assert.equal((await request('',body)).status,409);
    assert.equal((await request()).data.revision,revision);
    trace.unit='℃';
    const saved=await request('',body);
    assert.equal(saved.status,200,JSON.stringify(saved.data));
    const reopened=(await request('?view=source')).data;
    assert.equal(reopened.files[file],result.source);
    assert.equal(reopened.bindings.variables[0].source,'西泵房');
    assert.equal(reopened.bindings.dataSources[0].appId,'pump-1');
    assert.equal(reopened.bindings.variables[0].checkOnSave,undefined);
    assert(!trace.tables.includes('source-2'));
    return '唯一点直绑、重名选择、权限隔离、点表掉线、类型单位冲突、撤权及保存重开通过';
  } finally { await fixture.close(); }
}
// end

// modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
export async function verifyAssistantBinding(root=fileURLToPath(new URL('../src',import.meta.url))) {
  const {editSmartClient}=await import(root+'/../../agent/src/smart-client-edit.ts');
  const {lookupPoints}=await import(root+'/point-binding.mjs');
  const file='src/App.vue',source='<template><p>首页</p></template>';
  const revision='a'.repeat(32),id='binding-review';
  const fakeSource={name:'东泵房',realtime:true,id:'ref-1',appId:'pump-0',projectId:'test'};
  const point={tag:'PT01',source:'东泵房',appId:'pump-0',projectId:'test',sourceId:'ref-1',
    ref:'point-ref',label:'出口压力',group:'供水',unit:'MPa',type:'4'};
  let lookups=0;
  const center={call:async(token,path,query,body)=>{
    assert.equal(token,'test-only');
    if (path==='/ai-client/projects/'+id && query.view==='source')
      return {revision,projectId:id,name:'模拟工作台',template:2,files:{[file]:source},
        capabilities:{pointBinding:true},bindings:{schema:2,dataSources:[],variables:[]}};
    assert.equal(path,'/ai-client/projects/'+id+'/point-bindings');
    assert.equal(revision,body.revision);
    lookups++;
    return lookupPoints(body.requests,[fakeSource],async()=>[point]);
  }};
  const request={file,paths:[file],source,message:'显示 PT01 的实时压力，单位 MPa',revision,selection:'',history:[],
    workspace:{outline:[{file,labels:[],uses:[],points:[]}],overrides:{}}};
  const reply=await editSmartClient(center,'test-only','editor',id,request,'mock',async req=>{
    assert(!JSON.stringify(req).includes('test-only'));
    if(req.stage==='plan') return {intent:'edit',message:'展示压力',tasks:[
      {file,kind:'patch',instruction:'展示实时读数',points:['PT01'],data:'realtime',pointSpecs:[{name:'PT01',type:'数值',unit:'MPa'}]}]};
    assert.equal(req.projectPoints[0].unit,'MPa');
    return {changes:[{before:source,after:'<script setup>import {usePoint} from "@kf/client";const p=usePoint("PT01")</script><template><p>{{p?.value}} MPa</p></template>'}]};
  });
  assert.equal(reply.bindingPlan?.[0].tag,'PT01');
  assert.match(reply.source,/usePoint\("PT01"\)/);
  assert.equal(lookups,1);
  return '共享助手按调用人查询点表并交付页面和绑定通过';
}
// end
