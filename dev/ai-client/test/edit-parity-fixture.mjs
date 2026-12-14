// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const local = fileURLToPath(new URL('../src/',import.meta.url));
const load = (root,path) => import(pathToFileURL(join(root,path)));
const home = 'src/views/home/HomePage.vue';
const page = 'src/views/duty/DutyPage.vue';
const registry = 'src/router/pages.js';
const goal = '新增值班记录页，登记到页面导航，保留原首页。';
const projectId = 'edit-parity';
const tenant = 'sandbox';
const owner = 'test-editor';
const pageSource = '<template><main><h1>值班记录</h1><p>本班记录</p></main></template>';
const fragment = '<h1>首页</h1>';
const replacement = '<h1>值班首页</h1>';
// Header-only JPEG fixture for validating the personal attachment boundary.
const image = Buffer.from([255,216,255,192,0,11,8,0,12,0,24,1,1,17,0,255,217]).toString('base64');
const announcement = '我会新增值班记录页并接入页面导航，保留首页。';

async function close(server) {
  if (!server?.listening) return;
  await new Promise(resolve=>{
    server.close(resolve);
    server.closeAllConnections();
  });
}

async function checked(response,status=200) {
  const data = await response.json();
  assert.equal(response.status,status,JSON.stringify(data).slice(0,400));
  return data;
}

async function* events(response) {
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-type'),/application\/x-ndjson/);
  let pending = '';
  for await (const text of response.body.pipeThrough(new TextDecoderStream())) {
    const lines = (pending+text).split('\n');
    pending = lines.pop();
    for (const line of lines) if (line.trim()) yield JSON.parse(line);
  }
  assert.equal(pending.trim(),'');
}

// This builder copies the exact submitted sources. The project service still owns the
// revision checks, staging, release manifest and hash verification.
async function buildFixture(draft,site) {
  await mkdir(site,{recursive:true});
  for (const file of [home,page,registry]) {
    const source = await readFile(join(draft,file),'utf8');
    await mkdir(dirname(join(site,file)),{recursive:true});
    await writeFile(join(site,file),source);
  }
  await writeFile(join(site,'index.html'),'<main>值班记录</main>');
}

async function exercise(root,entry,nativeRoot,assistantRoot) {
  const {createStore,publishedRelease} = await load(nativeRoot,'project-store.mjs');
  const {createDevelopment} = await load(nativeRoot,'services.mjs');
  const {listen,http,body,json} = await load(nativeRoot,'http.mjs');
  const {pointUsage} = await load(nativeRoot,'point-edit.mjs');
  const usage = await pointUsage();
  const store = createStore(join(root,entry));
  store.create(tenant,projectId,'值班台',{schema:2,pressure:null,alarm:null,variables:[],dataSources:[]},'default',owner,2);
  const stages = [];
  let resume;
  const pause = new Promise(resolve=>{resume=resolve;});
  const generate = async request=>{
    if (request.fragment) {
      stages.push('fragment');
      assert.equal(request.source,fragment);
      assert.equal(request.referenceImage,image);
      return {message:'已修改标题',file:home,source:replacement};
    }
    assert.equal(request.referenceImage,undefined,'参考图不得泄漏到下一轮');
    if (request.message==='调整应用入口') {
      stages.push('invalid-addition');
      return {message:'增加文件',file:request.file,source:request.source,files:{'src/views/../private.vue':pageSource}};
    }
    stages.push(request.stage);
    if (request.stage==='dialogue') {
      const {input,edit,signal,files} = request.dialogue;
      assert.equal(input.conversation.preview,'首页');
      assert(files[home]);
      if (input.message==='现在首页是什么？') return {message:'首页',dialogueReply:true};
      return edit(input.message,signal,announcement);
    }
    if (request.stage==='plan') return {intent:'edit',message:announcement,keep:[home],tasks:[
      {file:page,kind:'create',data:'none',instruction:'新增值班记录页。'},
      {file:registry,kind:'patch',data:'none',instruction:'在现有页面清单中登记值班记录。'}
    ]};
    if (request.file===page) return {source:pageSource};
    assert.equal(request.file,registry);
    await pause;
    return {changes:[
      {before:'export const defaultPageId',after:"import DutyPage from '../views/duty/DutyPage.vue';\nexport const defaultPageId"},
      {before:'component: HomePage },',after:"component: HomePage },\n  {id:'duty',title:'值班记录',component:DutyPage},"}
    ]};
  };
  const development = createDevelopment({
    store, node:{read:()=>null}, center:{serveShell:()=>false,
      projectAccess:{canEdit:(_,actor)=>[owner,'second-editor'].includes(actor.userId)}},
    authorize:req=>({tenant,userId:req.headers['x-editor'] || owner}), generateEdit:generate, build:buildFixture
  });
  let assistant;
  try {
    const base = await listen(development,0)+'/api/ai-client/projects/'+projectId;
    const headers = {'Content-Type':'application/json'};
    const send = (url,input,method='POST',stream=false,editor=owner)=>fetch(url,{
      method,headers:{...headers,'x-editor':editor,...(stream && {Accept:'application/x-ndjson'})},
      body:JSON.stringify(input),signal:AbortSignal.timeout(15000)
    });
    const read = (editor=owner)=>fetch(base+'?view=source',{headers:{'x-editor':editor}}).then(response=>checked(response));
    let endpoint = base+'/chat';
    if (entry==='assistant') {
      const {editSmartClient} = await load(assistantRoot,'../../agent/src/smart-client-edit.ts');
      const {serveEdit,editRequestByteLimit} = await load(assistantRoot,'edit-stream.mjs');
      const {HttpError} = await load(assistantRoot,'../../agent/src/shared.ts');
      const center = {call:async(token,path,query)=>{
        assert([owner,'second-editor'].includes(token));
        if (path==='/ai-client/projects/'+projectId+'/reference-image') {
          const res=await fetch(base+'/reference-image?id='+encodeURIComponent(query.id),{headers:{'x-editor':token}});
          const data=await res.json();
          if (!res.ok) throw new HttpError(res.status,data.error);
          return data;
        }
        assert.equal(path,'/ai-client/projects/'+projectId);
        assert.equal(query.view,'source');
        return read(token);
      }};
      // Match the shared /edit streaming adapter but inject a local generator.
      assistant=http(async (req,res,url)=>{
        assert.equal(url.pathname,'/api/assistant/smart-client/'+projectId+'/edit');
        const input = await body(req,editRequestByteLimit);
        const editor=req.headers['x-editor'] || owner;
        try {
          await serveEdit(req,res,input,[editor,projectId],json,(notify,signal)=>
            editSmartClient(center,editor,editor,projectId,input,'fixture',generate,notify,signal));
        } catch (error) {
          if (!error.status) throw error;
          json(res,{error:error.message},error.status);
        }
      });
      endpoint=await listen(assistant,0)+'/api/assistant/smart-client/'+projectId+'/edit';
    }
    const original=await read();
    const {revision,files}=original;
    const payload={
      revision,file:home,source:files[home],selection:'',history:[],paths:Object.keys(files),
      message:goal,conversation:{topic:'initial',text:goal,preview:'首页',questionPanel:true},
      workspace:{outline:usage.workspaceOutline(files),overrides:{}},
      planEvents:true,activityEvents:true,taskLinkEvents:true
    };
    const question='现在首页是什么？';
    const readonly=await checked(await send(endpoint,{...payload,message:question,
      conversation:{...payload.conversation,text:question}}));
    assert.equal(readonly.message,'首页');
    assert.equal(readonly.source,undefined);
    assert.deepEqual(stages,['dialogue']);
    const unsafe='src/views/../forbidden.vue';
    const rejected=await send(endpoint,{...payload,paths:[...payload.paths,unsafe]});
    await rejected.json();
    assert.equal(rejected.status,400,'受限路径应在调用模型前拒绝');
    assert.equal((await read('second-editor')).revision,revision);
    const {id:referenceId}=await checked(await send(base+'/reference-image',{encoded:image}));
    const source=files[home];
    const start=source.indexOf(fragment);
    assert(start>=0);
    const selected={file:home,revision,source,message:'按参考图调整标题',referenceId,
      selection:'title',history:[],range:{start,end:start+fragment.length}};
    await checked(await send(endpoint,{...selected,range:{start,end:source.length+1}}),400);
    await checked(await send(endpoint,selected,'POST',false,'second-editor'),404);
    assert.deepEqual(stages,['dialogue']);
    const edited=await checked(await send(endpoint,selected));
    assert.equal(edited.source,source.replace(fragment,replacement));
    await checked(await send(endpoint,{file:'src/App.vue',source:files['src/App.vue'],revision,
      message:'调整应用入口',selection:'',history:[]}),422);
    assert.deepEqual(stages,['dialogue','fragment','invalid-addition']);
    assert.equal((await read()).revision,revision);

    const taskId='f'.repeat(32);
    const turn={...payload,workspace:{...payload.workspace,retainCompleted:true,taskId}};
    const first=await send(endpoint,{...turn,editId:'a'.repeat(32)},'POST',true);
    assert.equal(first.headers.get('x-kf-edit-task'),taskId);
    // Leaving the stream closes the first HTTP observer while the registry edit is blocked.
    let detached=false;
    for await (const event of events(first)) {
      if (event.type==='error') assert.fail(event.message);
      if (event.state==='files-completed' && event.count===1) { detached=true; break; }
    }
    assert(detached,'没有收到第一个文件完成回执');
    assert.equal((await read()).revision,revision);
    const second=await send(endpoint,{...turn,editId:'b'.repeat(32)},'POST',true);
    assert.equal(second.headers.get('x-kf-edit-task'),taskId);
    let result,continued=false;
    for await (const event of events(second)) {
      if (event.type==='error') assert.fail(event.message);
      if (event.state==='files-completed' && event.count===1) {
        continued=true;
        resume();
      }
      if (event.type==='result') result=event.result;
    }
    assert(continued,'接回任务应先返回已完成文件数');
    assert(result?.workspaceResult);
    assert.equal(result.files[page],pageSource);
    const replay=await checked(await send(endpoint,turn));
    assert.deepEqual(replay.files,result.files);
    assert.deepEqual(replay.updated,result.updated);
    assert.deepEqual(stages,['dialogue','fragment','invalid-addition','dialogue','plan','create','patch']);
    const candidate={...files,...result.updated,...result.files,[result.file]:result.source};
    assert.equal(candidate[home],files[home]);
    assert.equal(usage.projectPageLayout(candidate).pages.find(row=>row.id==='duty')?.file,page);
    assert(usage.mountedVueFiles(candidate,'src/main.js').has(page));
    const saved=await checked(await send(base,{revision,files:candidate},'PUT'));
    const reopened=await read();
    assert.equal(reopened.revision,saved.revision);
    assert.deepEqual(reopened.files,candidate);
    const release=await checked(await send(base+'/publish',{revision:saved.revision}),201);
    const published=publishedRelease(store,tenant,projectId,release.releaseId);
    assert.equal(published.release.revision,saved.revision);
    const delivered={};
    for (const file of [home,page,registry]) {
      delivered[file]=await readFile(join(published.directory,'site',file),'utf8');
      assert.equal(delivered[file],candidate[file]);
    }
    return {stages,page,files:Object.keys(candidate).sort(),
      digest:createHash('sha256').update(JSON.stringify(delivered)).digest('hex')};
  } finally {
    resume();
    await close(assistant);
    await close(development);
  }
}

export async function verifyEditParity(nativeRoot=local,assistantRoot=nativeRoot) {
  const root=await mkdtemp(join(tmpdir(),'kf-edit-parity-'));
  const previous=process.env.KF_AGENT_DATA_DIR;
  try {
    process.env.KF_AGENT_DATA_DIR=join(root,'assistant-data');
    const native=await exercise(root,'native',nativeRoot,assistantRoot);
    const assistant=await exercise(root,'assistant',nativeRoot,assistantRoot);
    assert.deepEqual(assistant,native);
    return {entries:['/chat','/edit'],page,stages:native.stages,deliveryHash:native.digest};
  } finally {
    if (previous===undefined) delete process.env.KF_AGENT_DATA_DIR;
    else process.env.KF_AGENT_DATA_DIR=previous;
    await rm(root,{recursive:true,force:true});
  }
}
// end
