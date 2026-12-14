// modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL, fileURLToPath} from 'node:url';

const local = fileURLToPath(new URL('../src/',import.meta.url));
const load = (root,path)=>import(pathToFileURL(join(root,path)));

// Exercise the installed handlers against one disposable project. Only the OpenCode executable is simulated.
export async function memoryFixture(project,entry,native=local,assistant=local) {
  const {createDevelopment} = await load(native,'services.mjs');
  const {createStore} = await load(native,'project-store.mjs');
  const {listen} = await load(native,'http.mjs');
  const {configuredChat} = await load(entry==='native' ? native : assistant,'chat.mjs');
  const edit = entry==='assistant' && (await load(assistant,'../../agent/src/smart-client-edit.ts')).editSmartClient;
  const root = await mkdtemp(join(tmpdir(),'kf-memory-fixture-'));
  const binary = join(root,'simulated.cjs');
  await writeFile(binary,'#!'+process.execPath+'\n'+String.raw`
    const fs=require('node:fs'), path=require('node:path');
    (async()=>{
      let raw='';
      for await(const data of process.stdin) raw+=data;
      const request=JSON.parse(raw);
      if(request.userMessage==='请让我选择首页的展示周期') {
        const config=JSON.parse(fs.readFileSync(path.join(process.env.XDG_CONFIG_HOME,'opencode','opencode.json')));
        const {url,headers}=config.mcp.studio;
        if(!url.startsWith('http://127.0.0.1:')) throw Error('模拟工具必须在回环地址');
        const response=await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},
          body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'ask_user',
            arguments:{kind:'choice',question:'首页默认周期？',choices:['按周汇总','按月汇总']}}})});
        if(!response.ok || (await response.json()).result.isError) throw Error('模拟问题失败');
      }
      const resumed=process.argv.includes('--session');
      fs.writeFileSync(path.join(__dirname,'receipt.json'),JSON.stringify({request,resumed}));
      const text=[...request.projectMemory.requirements,...request.projectMemory.todos].join('，') || '已核对工程页面。';
      console.log(JSON.stringify({type:'text',sessionID:'ses_memorytest',part:{text}}));
    })().catch(()=>process.exitCode=1);
  `,{mode:0o700});
  const previous = process.env.KF_AGENT_DATA_DIR;
  if (edit) process.env.KF_AGENT_DATA_DIR = join(root,'assistant');
  const {projectId,revision} = project;
  const tenant='memory-test', userId='101';
  const store = createStore(join(root,'native'));
  store.create(tenant,projectId,project.name,{schema:2,pressure:null,alarm:null,variables:[],dataSources:[]},'default',userId,2);
  const data = {...store.read(tenant,projectId),...project,tenant};
  const generateEdit = configuredChat({KF_AI_ENABLE_CHAT:'true',KF_OPENCODE_BINARY:binary,
    KF_MODEL_ID:'simulated',KF_MODEL_BASE_URL:'http://127.0.0.1:1'});
  assert.equal(typeof generateEdit,'function');
  const service = createDevelopment({
    store:{...store,open:(...args)=>({...store.open(...args),revision}),read:()=>data},
    node:{read:()=>null},center:{serveShell:()=>false},authorize:()=>({tenant,userId}),generateEdit,
  });
  const base = await listen(service,0)+'/api/ai-client/projects/'+projectId;
  async function send(path,method='GET',body) {
    const res = await fetch(base+path,{method,headers:{'Content-Type':'application/json'},
      body:body && JSON.stringify(body),signal:AbortSignal.timeout(15000)});
    const payload = await res.json();
    assert.equal(res.status,200,JSON.stringify(payload).slice(0,300));
    return payload;
  }
  const receipts=[];
  async function request(path,method,body) {
    if (path==='/memory') return send(path,method,body);
    assert.equal(path,edit ? '/edit' : '/chat');
    const center = {call:(token,url,query)=>{
      assert.equal(url,'/ai-client/projects/'+projectId);
      assert.equal(query.view,'source');
      return send('?view=source');
    }};
    const result = edit ? await edit(center,userId,userId,projectId,body,'simulated',generateEdit)
      : await send(path,method,body);
    const receipt = JSON.parse(await readFile(join(root,'receipt.json'),'utf8'));
    const {usage,...actual} = receipt.request.projectMemory;
    assert.ok(usage.includes('待办'));
    assert.deepEqual(actual,body.projectMemory);
    assert.equal(receipt.request.userMessage,body.conversation.text);
    receipts.push(receipt);
    return result;
  }
  async function close() {
    if (edit) {
      if (previous===undefined) delete process.env.KF_AGENT_DATA_DIR;
      else process.env.KF_AGENT_DATA_DIR = previous;
    }
    await new Promise(resolve=>{service.close(resolve);service.closeAllConnections();});
    await rm(root,{recursive:true,force:true});
  }
  return {request,receipts,close};
}
// end
