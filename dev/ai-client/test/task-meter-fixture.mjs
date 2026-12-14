// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import assert from 'node:assert/strict';
import {existsSync,appendFileSync,mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {project as source,home,chart} from './visual-task-fixture.mjs';

const local = fileURLToPath(new URL('../src/',import.meta.url));
const load=(root,file)=>import(pathToFileURL(join(root,file)));
export const sample = {...source,projectId:'meter-check'};
const {projectId,revision}=sample;
const tenant='simulation',userId='101';
const tokens={input:60,output:10,reasoning:5,cache:{read:20,write:5}};
const announcement='我会更新能耗标题和用电趋势标题。';

function simulator(root) {
  const log=join(root,'steps');
  const started=Promise.withResolvers();
  const gate=Promise.withResolvers();
  const generate=async request=>{
    const {stage,file,onUsage}=request;
    if (stage==='dialogue' && request.dialogue.input.message==='模拟占用') {
      started.resolve();
      await gate.promise;
      return {message:'已完成',dialogueReply:true};
    }
    const step=stage==='patch' ? file : stage;
    const prior=existsSync(log) ? readFileSync(log,'utf8').trim().split('\n') : [];
    const repeated=prior.includes(step);
    if (step===chart && !repeated) {
      appendFileSync(log,step+'\n');
      if (process.env.KF_METER_TEST_CRASH==='chart') process.exit(73);
      throw Object.assign(new Error('模拟 429'),{status:429,taskPause:'rate-limit',retryAfterSeconds:2});
    }
    assert.ok(step===chart || !repeated,'已完成步骤不得再次请求模型 '+step);
    appendFileSync(log,step+'\n');
    const receipt={id:step,tokens,cost:0.01,reason:'stop'};
    await onUsage(receipt);
    await onUsage(receipt); // replay of the exact same provider event
    if (stage==='dialogue') {
      const {input,signal,edit}=request.dialogue;
      return edit(input.message,signal,announcement);
    }
    if (stage==='plan') return {intent:'edit',message:announcement,tasks:[home,chart].map(path=>({
      file:path,kind:'patch',data:'none',points:[],instruction:'更新标题'}))};
    assert.ok([home,chart].includes(file));
    const before=sample.files[file];
    return {changes:[{before,after:file===home ? before.replace('能耗','园区能耗') :
      before.replace('用电趋势','本月用电趋势')}]};
  };
  return {generate,gate,started};
}

// Run each request in a separate worker process with the same private data directory.
// This restarts the simulated host without touching either installed system service.
export async function simulateEdit(root,entry,input,native=local,assistant=local) {
  const {createStore}=await load(native,'project-store.mjs');
  const {createDevelopment}=await load(native,'services.mjs');
  const {http,listen,body,json}=await load(native,'http.mjs');
  const {pointUsage}=await load(native,'point-edit.mjs');
  const store=createStore(join(root,'service'));
  if (!existsSync(join(root,'created'))) {
    store.create(tenant,projectId,sample.name,{schema:2,pressure:null,alarm:null,variables:[],dataSources:[]},'default',userId,2);
    mkdirSync(join(root,'created'));
  }
  const {generate,gate,started}=simulator(root);
  const project={...store.read(tenant,projectId),...sample,tenant};
  const server=createDevelopment({
    store:{...store,open:(...args)=>({...store.open(...args),revision}),read:()=>project},
    node:{read:()=>null},center:{serveShell:()=>false},authorize:()=>({tenant,userId}),generateEdit:generate,
  });
  const previous=process.env.KF_AGENT_DATA_DIR;
  let shared;
  try {
    const origin=await listen(server,0)+'/api/ai-client/projects/'+projectId;
    let endpoint=origin+'/chat';
    if (entry==='assistant') {
      process.env.KF_AGENT_DATA_DIR=join(root,'assistant');
      const {editSmartClient}=await load(assistant,'../../agent/src/smart-client-edit.ts');
      const {serveEdit,editRequestByteLimit}=await load(assistant,'edit-stream.mjs');
      const center={call:async(token,path,query)=>{
        assert.equal(path,'/ai-client/projects/'+projectId);
        assert.equal(query.view,'source');
        const result=await fetch(origin+'?view=source');
        assert.equal(result.status,200);
        return result.json();
      }};
      shared=http(async (req,res)=>{
        const edit=await body(req,editRequestByteLimit);
        return serveEdit(req,res,edit,[userId,projectId],json,(notify,signal)=>
          editSmartClient(center,userId,userId,projectId,edit,'test-model',generate,notify,signal));
      });
      endpoint=await listen(shared,0)+'/api/assistant/smart-client/'+projectId+'/edit';
    }
    const send=async payload=>{
      const result=await fetch(endpoint,{method:'POST',body:JSON.stringify(payload),
        headers:{Accept:'application/x-ndjson','Content-Type':'application/json'},signal:AbortSignal.timeout(12000)});
      assert.equal(result.status,200);
      return (await result.text()).split('\n').filter(Boolean).map(line=>JSON.parse(line));
    };
    const outline=(await pointUsage()).workspaceOutline(sample.files);
    const payload=input.workspace ? input : {...input,workspace:{taskId:input.taskMeter.id,outline,overrides:{},retainCompleted:true},
      revision,file:home,source:sample.files[home],paths:Object.keys(sample.files),selection:'',history:[],
      conversation:{topic:'initial',text:input.message,preview:'首页',questionPanel:true},
      planEvents:true,taskLinkEvents:true,activityEvents:true};
    if (payload.message!=='检查用量') return await send(payload);
    const occupying='e'.repeat(32);
    const first=send({...payload,message:'模拟占用',editId:occupying,taskMeter:{id:occupying},
      conversation:{...payload.conversation,text:'模拟占用',topic:'1800000000000-'+occupying},
      workspace:{...payload.workspace,taskId:occupying}});
    try {
      await Promise.race([started.promise,first.then(()=>{throw Error('模拟占用未生效');})]);
      return await send(payload);
    } finally { gate.resolve();await first; }
  } finally {
    for (const instance of [server,shared]) if (instance?.listening)
      await new Promise(resolve=>{instance.close(resolve);instance.closeAllConnections();});
    if (previous===undefined) delete process.env.KF_AGENT_DATA_DIR;
    else process.env.KF_AGENT_DATA_DIR=previous;
  }
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const [folder,entry,native,assistant]=process.argv.slice(2);
  let data='';
  for await(const chunk of process.stdin) data+=chunk;
  process.env.KF_AI_TASK_TOKEN_BUDGET=process.env.KF_METER_TEST_CRASH==='chart' ? '1000' : '300';
  const events=await simulateEdit(folder,entry,JSON.parse(data),native,assistant);
  console.log(JSON.stringify(events));
}
// end
