// modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
import test from 'node:test';
import {verifyBindings} from './point-binding-fixture.mjs';

test('按权限找点、同名澄清与草稿保存使用同一份核实过的绑定',async()=>{
  await verifyBindings();
});
// end

// modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
import assert from 'node:assert/strict';
import {verifyAssistantBinding} from './point-binding-fixture.mjs';
import {lookupPoints,mergePointBindings,planPointBindings,verifiedPendingPoints} from '../src/point-binding.mjs';

test('共享助手沿用当前 KF 账号及版本，生成请求不包含令牌',async()=>{
  await verifyAssistantBinding();
});

test('双来源同名点、历史能力、单位大小写、别名冲突和续改重查',async()=>{
  const sources=['东','西'].map((name,i)=>({id:name,appId:name,projectId:name,name,realtime:true,history:!!i}));
  const read=async ({name,history})=>[{ref:name,source:name,sourceId:name,appId:name,projectId:name,tag:'P1',
    type:'4',label:'电机功率',unit:name==='西'?'MW':'mW',history}];
  const findPoints=requests=>lookupPoints(requests,sources,read);
  const [small,large,history]=await findPoints([{name:'P1',unit:'mW'},{name:'P1',unit:'MW'},{name:'电机功率',history:true}]);
  assert.deepEqual([small,large,history].map(r=>r.candidates.map(p=>p.ref)),[['东'],['西'],['西']]);
  const search=(await lookupPoints([{name:'电机'}],sources,read,[],true))[0];
  assert.equal(search.points.length,2);
  assert(!JSON.stringify(search).includes('sourceId'));
  const tasks=[{file:'main.vue',data:'realtime',instruction:'比对两边',points:['P1'],
    pointSpecs:sources.map(({name})=>({name:'P1',source:name}))}];
  const selection=await planPointBindings(tasks,()=>true,{findPoints},[]);
  assert.deepEqual(selection.tasks[0].points,['P1','西_P1']);
  const checked=await verifiedPendingPoints(selection.bindings,findPoints);
  const bindings=mergePointBindings({},checked);
  assert.equal(mergePointBindings(bindings,checked).variables.length,2);
  const changed=requests=>lookupPoints(requests,sources,async source=>(await read(source)).map(row=>({...row,unit:'kW'})));
  await assert.rejects(verifiedPendingPoints(selection.bindings,changed),/变化/);
  assert.match((await planPointBindings(tasks,()=>true,{findPoints:changed},[],selection.pins)).stop.message,/已变化/);
});
// end

// modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {editCheckpoints} from '../src/edit-checkpoints.mjs';
import {configuredChat} from '../src/chat.mjs';
import {withStudioDialogue} from '../src/studio-dialogue.mjs';
import {startBindingFixture} from './point-binding-fixture.mjs';

test('连续对话用只读工具发现可见来源及点位描述，回答查询不改文件', {
  skip:process.platform==='win32' && '使用 POSIX 模拟进程'
},async t=>{
  const folder=await mkdtemp(join(tmpdir(),'kf-lookup-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const fixture=await startBindingFixture();
  t.after(()=>fixture.close());
  const binary=join(folder,'lookup.cjs');
  const script=async()=>{
    const assert=require('node:assert/strict');
    const config=require(process.env.XDG_CONFIG_HOME+'/opencode/opencode.json');
    const {url,headers}=config.mcp.studio;
    for await (const chunk of process.stdin) void chunk;
    async function invoke(args) {
      const result=await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},
        body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'find_points',arguments:args}})});
      const {content,isError}=(await result.json()).result;
      assert(!isError);
      return JSON.parse(content[0].text);
    }
    const directory=await invoke({});
    assert.deepEqual(directory.sources.map(row=>row.name).sort(),['东泵房','西泵房']);
    assert(!JSON.stringify(directory).includes('port'));
    const result=await invoke({source:'东泵房',query:'压力'});
    assert.equal(result.points.length,1);
    const point=result.points[0];
    console.log(JSON.stringify({type:'text',sessionID:'ses_points',part:{text:point.tag+' '+point.unit}}));
  };
  await writeFile(binary,'#!'+process.execPath+'\n('+script.toString()+')().catch(error=>{console.error(error);process.exitCode=1;})',{mode:0o700});
  const generate=configuredChat({KF_AI_ENABLE_CHAT:'true',KF_MODEL_ID:'fixture',KF_MODEL_BASE_URL:'http://localhost',KF_OPENCODE_BINARY:binary});
  const {original,file,request}=fixture;
  const project={...original,findPoints:async requests=>{
    const result=await request('/point-bindings',{revision:original.revision,requests});
    assert.equal(result.status,200);
    return result.data;
  }};
  const message='东泵房哪些点位能看压力？';
  const input={file,message,source:project.files[file],selection:'',history:[],conversation:{topic:'initial',text:message}};
  const reply=await withStudioDialogue(generate,input,project,project.files,editCheckpoints(folder,['test','editor','project']),
    undefined,undefined,()=>assert.fail('只读查询不应进入改稿'));
  assert.match(reply.message,/PT01 MPa/);
  assert.deepEqual(fixture.trace.tables,['source-0']);
  assert.equal((await request()).data.revision,original.revision);
});
// end
