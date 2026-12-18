// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {once} from 'node:events';
import {listen} from '../src/http.mjs';
import {ClientError,createStore} from '../src/project-store.mjs';
import {createDevelopment} from '../src/services.mjs';
// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
import {hash,newId,runStore} from '../src/run-store.mjs';
// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
import {digest,ordered} from '../src/run-store.mjs';
// end
// end
import {request as socketRequest} from 'node:http';
import {createStudioRuns,connectStudio} from '../src/run-studio.mjs';
import {createWorkBuddyHandler,createWorkBuddyServer} from '../workbuddy/worker.mjs';
import {workBuddyProjectKey} from '../workbuddy/session.mjs';
// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
import {createWorkBuddy} from '../src/workbuddy-provider.mjs';
import {assetPrefix} from '../src/project-assets.mjs';
import {createRequire} from 'node:module';
import {verifiedPendingPoints,mergePointBindings} from '../src/point-binding.mjs';
import {createStudioTools} from '../src/run-studio-tools.mjs';
// Offline by default. The optional installed-schema test uses only the
// SDK's MCP constructors, never the CLI, a model, an account or a session.
function mcpFixture() {
  if (process.env.KF_TEST_MCP === '1') {
    const load = createRequire(new URL('../workbuddy/package.json',import.meta.url));
    const {z} = load('zod');
    const {tool,createSdkMcpServer} = createRequire(load.resolve('@tencent-ai/agent-sdk'))('./mcp/create-sdk-mcp-server.js');
    return {z,tool(name,description,schema,handler) {
      return tool(name,description,schema,args => handler(z.object(schema).parse(args)));
    },createSdkMcpServer(server) {
      assert.equal(createSdkMcpServer(server).type,'sdk');
      return server;
    }};
  }
  const schema = {min:() => schema,max:() => schema,optional:() => schema,strict:() => schema};
  const z = Object.fromEntries(['string','array','object','boolean','enum','literal'].map(key => [key,() => schema]));
  return {z,tool:(name,description,schema,handler) => ({name,handler}),createSdkMcpServer:server => server};
}
const alternative = 'fixture-other-v1';
// end

const model = 'deepseek-v4.1-flash';
const sign = data => createHmac('sha256','synthetic').update(JSON.stringify(data)).digest('hex');
const actor = {tenant:'t1',userId:'user1'};
const owner = sign(['workbuddy',actor.tenant,actor.userId]);
const projectId = 'demo';
const base = '/api/ai-client/projects/'+projectId;
const path = base+'/runs';
const session = randomUUID();
const app = 'src/App.vue';
const preview = async ({files}) => ({html:files[app],mounted:true});
const content = n => '<template><main>第 '+n+' 轮</main></template>';
const writing = async (file,data) => writeFile(file,data,{mode:0o600});

// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
async function fixture(t,{missing=false,credits=0.5,drop=false,pause=false,cleanup='closed',bindingCatalog,exercise,
  // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
  creditBudget,omitCredits=false,holdReceipt=false,render=preview} = {}) {
  // end
  let releaseReceipt,receiptHeld = false;
  const heldReceipt = new Promise(resolve => { releaseReceipt = resolve; });
  // end
  // end
  const dir = await realpath(await mkdtemp(join(tmpdir(),'kf-p7-')));
  const home = join(dir,'worker'), socket = join(dir,'test.sock');
  const servers = [],calls = [],transfers = [],controls = [],errors = [];
  t.after(async () => {
    await Promise.all(servers.map(s => new Promise(resolve => s.close(resolve))));
    await rm(dir,{recursive:true,force:true,maxRetries:2});
  });
  await mkdir(home,{mode:0o700});
  const store = createStore(join(dir,'projects'),{sdbRoot:join(dir,'sdb')});
  store.create(actor.tenant,projectId,'离线试验',{schema:2,pressure:null,alarm:null},'default',actor.userId,2,'',true);
  const draft = store.read(actor.tenant,projectId);
  const env = {KF_WORKBUDDY_ENABLED:'true',KF_WORKBUDDY_SLOTS:'1'};
  await writing(join(dir,'receipts.key'),'synthetic');
  if (!missing) await writing(join(dir,'wb-slot-1'),owner);
  // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
  const binding = {owner,revision:'test-revision',subject:hash('synthetic-profile'),
    models:[{id:model,name:model},{id:alternative,name:'离线备选'}]};
  const catalogue = createWorkBuddy(dir,sign,env,async (slot,job) => {
    assert.equal(job.command,'status');
    assert.equal(job.owner,owner);
    assert.equal(slot,1);
    return {...binding,connected:true};
  });
  async function choice(id,entry = 'studio') {
    let data;
    await catalogue.route({method:'GET'},{writeHead:code => assert.equal(code,200),
      end:body => { data = JSON.parse(body); }},'/workbuddy/status',actor,new URL('http://localhost/?entry='+entry));
    const item = data.models.find(row => row.modelId === id);
    assert.ok(item);
    return {id:item.id,version:item.version,effort:item.effort,provider:item.provider};
  }
  // end
  await writing(join(home,'kf-binding.json'),JSON.stringify(binding));
  const control = (slot,job,signal) => {
    assert.equal(slot,1);
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    if (job.command === 'studio-stop') releaseReceipt();
    // end
    controls.push(job.command);
    return new Promise((resolve,reject) => {
      const exchange = socketRequest({socketPath:socket,method:'POST',path:'/',agent:false,signal},res => {
        const chunks = [];
        res.on('data',chunk => chunks.push(chunk));
        res.once('error',reject);
        res.once('end',() => {
          try {
            assert.equal(res.statusCode,200);
            resolve(JSON.parse(Buffer.concat(chunks).toString()));
          } catch (error) { reject(error); }
        });
      });
      exchange.once('error',reject);
      exchange.end(JSON.stringify(job));
    });
  };
  const open = async (slot,payload) => {
    transfers.push(JSON.parse(payload));
    const res = await connectStudio(slot,payload,socket);
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    if (holdReceipt) {
      // Emulate a receipt already sent but delayed between the worker and
      // the Center until the user explicitly stops the task.
      const chunks = {[Symbol.asyncIterator]:res[Symbol.asyncIterator].bind(res)};
      res[Symbol.asyncIterator] = async function* () {
        for await (const chunk of chunks) {
          if (chunk.includes('"type":"usage"')) {
            receiptHeld = true;
            await heldReceipt;
          }
          yield chunk;
        }
      };
    }
    // end
    if (drop) res.destroy(Error('interrupted'));
    return res;
  };
  const openStudio = async () => ({
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    ...mcpFixture(),
    // end
    query({options,lifecycle,prompt}) {
      const {cwd,resume,abortController} = options;
      const number = calls.push({resume,prompt,cwd,model:options.model});
      lifecycle.track(Promise.resolve(cleanup));
      return {
        connect:async () => {},
        accountInfo:async () => ({userId:'synthetic-profile'}),
        supportedModels:async () => binding.models,
        async *[Symbol.asyncIterator]() {
          try {
            const record = join(home,'.codebuddy','projects',workBuddyProjectKey(cwd));
            await mkdir(record,{recursive:true,mode:0o700});
            const history = join(record,session+'.jsonl');
            if (!resume) await writing(history,'{}\n');
            else {
              assert.equal(resume,session);
              // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
              if (!exercise) assert.equal(await readFile(join(cwd,app),'utf8'),content(number-1));
              // end
            }
            yield {type:'system',subtype:'init',session_id:session,cwd};
            // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
            yield {type:'assistant',message:{model:options.model},session_id:session};
            // end
            const event = {session_id:session,cwd,transcript_path:history,hook_event_name:'PreToolUse',
              tool_name:'Write',tool_use_id:'step',tool_input:{file_path:join(cwd,app),content:content(number)}};
            // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
            // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
            const authorize = (tool_name,tool_input = event.tool_input,tool_use_id = 'step') =>
              options.hooks.PreToolUse[0].hooks[0]({...event,tool_name,tool_input,tool_use_id},tool_use_id);
            const post = (tool_name,tool_input,tool_use_id) =>
              options.hooks.PostToolUse[0].hooks[0]({...event,hook_event_name:'PostToolUse',
                tool_name,tool_input,tool_use_id,tool_response:{success:true}},tool_use_id);
            // end
            // modified by jinlong.feng at 2026-12-18 智能客户端取消开发总时限
            // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
            const writeSource = async (source,id = 'step') => {
              const input = {...event.tool_input,content:source};
              assert.equal((await authorize('Write',input,id)).decision,undefined);
              await writing(input.file_path,input.content);
              return post('Write',input,id);
            };
            const change = (version = number) => writeSource(content(version));
            // end
            // end
            if (exercise) {
              const tools = options.mcpServers.kf.tools;
              async function invoke(name,args) {
                const qualified = 'mcp__kf__'+name;
                assert.ok(options.allowedTools.includes(qualified));
                assert.deepEqual(await authorize(qualified,args),{});
                const result = await tools.find(row => row.name === name).handler(args);
                return JSON.parse(result.content[0].text);
              }
              // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
              const scenario = exercise({invoke,change,number,authorize,post,writeSource,options,store,draft});
              if (scenario?.[Symbol.asyncIterator]) yield* scenario;
              else await scenario;
              // end
            } else await change();
            // end
            yield {type:'user',session_id:session};
            if (pause) await once(abortController.signal,'abort');
            // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
            for (const part of omitCredits ? [] : [credits/2,credits,credits]) {
              // end
              yield {type:'system',subtype:'usage_update',session_id:session,
                _meta:{'codebuddy.ai/turnUsage':{requestId:'request-'+number,total:{
                  credits:part,creditStatus:'known',usage:{input_tokens:1,output_tokens:2}}}}};
            }
            // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
            yield {type:'assistant',message:{model:options.model,content:[{type:'text',text:'第 '+number+' 轮答复'}]},
              session_id:session};
            yield {type:'result',subtype:'success',session_id:session,usage:{input_tokens:1,output_tokens:2},
              ...(number === 1 && {result:'首次开发完成'})};
            // end
          } catch (error) { errors.push(error); throw error; }
        },
      };
    },
  });
  const worker = createWorkBuddyServer(createWorkBuddyHandler(home,() => assert.fail('legacy'),{openStudio}));
  worker.listen(socket);
  await once(worker,'listening');
  servers.push(worker);
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
  const settings = {directory:dir,env,control,open,preview:render,onError:error => errors.push(error)};
  // end
  const startService = async budget => {
    const developmentRuns = createStudioRuns({...settings,creditBudget:budget});
    // end
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    const server = createDevelopment({store,node:{read:() => null},developmentRuns,center:{bindingCatalog,serveShell:() => false,projectAccess:{
      // end
      canEdit:(_project,who) => [actor.userId,'guest'].includes(who.userId),canManage:() => false,
    }},authorize(req) {
      if (!req.headers.authorization) throw new ClientError(401,'匿名');
      return {...actor,userId:req.headers.authorization};
    }});
    servers.push(server);
    const origin = await listen(server,0);
    return async (url,data,user=actor.userId) => {
      const response = await fetch(origin+url,{method:data?'POST':'GET',
        headers:{authorization:user,connection:'close','content-type':'application/json'},
        body:data && JSON.stringify(data),signal:AbortSignal.timeout(8000)});
      return {status:response.status,data:await response.json()};
    };
  };
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  const request = await startService(creditBudget);
  // end
  const input = {mode:'provider',runId:newId(),engine:'workbuddy',prompt:'本地新建',action:'start',revision:draft.revision};
  const read = path+'?runId='+input.runId;
  async function until(client=request,ready=s => s.state!=='running') {
    const end = Date.now()+10000;
    while (Date.now()<end) {
      const row = await client(read);
      assert.equal(row.status,200,JSON.stringify(row));
      if (ready(row.data)) return row.data;
      await wait(20);
    }
    assert.fail('timeout');
  }
  const follow = row => ({mode:'provider',action:'followup',prompt:'第二轮',runId:input.runId,
    revision:draft.revision,attempt:row.attempt,sourceRevision:row.revision});
  const changePolicy = () => writing(join(dir,'workbuddy-'+sign(['policy',actor.tenant])+'.json'),
    JSON.stringify({studio:true,accountModels:true,revision:'different'}));
  // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  const scope = {...actor,projectId,runMode:'provider',directory:store.open(actor.tenant,projectId).directory};
  const journal = runStore(scope,input.runId);
  const reconcile = data => createStudioRuns(settings).project(scope).reconcile({runId:input.runId,...data});
  return {request,startService,input,read,until,follow,errors,calls,controls,transfers,store,draft,env,changePolicy,choice,
    journal,reconcile,receiptHeld:() => receiptHeld};
  // end
  // end
}

// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
// The two field traces contain only relative times, operation names and
// anonymous file ordinals. The SDK, file contents and compiler are fixtures.
test('P9 两轮记录回放：35 份文件、应用保存和服务重启后仍为原会话，允许自主重读',async t=>{
  const trace = JSON.parse(await readFile(new URL('./fixtures/p9-session-events.json',import.meta.url),'utf8'));
  const reads = rows => rows.filter(([,kind])=>kind==='read').map(row=>row[2]);
  const firstRead = reads(trace.first), secondRead = reads(trace.second);
  assert.equal(trace.sameTree,true);
  assert.equal(trace.sameSession,false);
  assert.equal(trace.initialCheckIdle,true);
  assert.deepEqual([trace.total,firstRead.length,secondRead.length],[35,27,20]);
  assert.deepEqual(new Set(firstRead),new Set(secondRead));
  assert.equal(trace.second.find(([,kind])=>kind==='edit')[0],112231);
  const file = n=>'src/fixture'+n+(trace.extensions[n] || '.js');
  const source = (n,step)=>file(n).endsWith('.vue') ? content(step) :
    file(n).endsWith('.css') ? '.fixture{color:red}' : 'export const step = '+step;
  const broken = 'export const step = )';
  const checks = [];
  const f = await fixture(t,{
    render(input) {
      return input.files[file(4)]===broken ?
        {issues:[{file:file(4),line:1,message:'Unexpected token )'}]} : preview(input);
    },
    async exercise({number,authorize,post,invoke,options}) {
      assert.match(options.systemPrompt.append,/按需查看相关源码/);
      assert.doesNotMatch(options.systemPrompt.append,/重新读取 src/);
      const rows = number===1 ? trace.first : trace.second;
      let edits = 0;
      for (const [time,kind,n] of rows) {
        const input = {file_path:file(n)};
        if (kind==='read') assert.deepEqual(await authorize('Read',input,'read'+time+'-'+n),{});
        if (kind==='search') assert.deepEqual(await authorize('Glob',{pattern:'src/**/*'},'list'+time),{});
        if (kind==='read_project') await invoke('read_project',{});
        if (kind==='inspect_preview') {
          const result = await invoke('inspect_preview',{});
          if (!edits) checks.push(result.build.status);
        }
        if (kind==='update') {
          const id = 'edit'+time;
          const target = join(options.cwd,file(n));
          input.old_string = await readFile(target,'utf8');
          input.new_string = number===2 && !edits ? broken : source(n,time);
          assert.deepEqual(await authorize('Edit',input,id),{});
          await writing(target,input.new_string);
          await post('Edit',input,id);
          edits++;
        }
      }
    },
  });
  const edits = {};
  for (let i=1;i<=trace.total-Object.keys(f.draft.files).length;i++) edits[file(i)] = source(i,0);
  const selection = await f.choice(alternative);
  assert.equal((await f.request(path,{...f.input,selection,edits})).status,202);
  const first = await f.until();
  if (f.errors.length) throw f.errors[0];
  assert.equal(first.state,'completed');
  const work = (await f.request(f.read+'&view=files')).data;
  assert.equal(Object.keys(work.files).length,trace.total);
  f.store.save(actor.tenant,projectId,f.draft.revision,{files:{...edits,...work.changes}},actor.userId);
  const saved = f.store.read(actor.tenant,projectId);
  assert.notEqual(saved.revision,f.draft.revision);
  const reopened = await f.startService();
  const follow = {...f.follow(first),selection,revision:saved.revision,prompt:'还是报错，构建不成功。',
    editor:{digest:digest(ordered(saved.files)),edits:{}}};
  assert.equal(follow.editor.digest,first.revision);
  const started = await reopened(path,follow);
  assert.equal(started.status,202,JSON.stringify(started.data));
  assert.equal(started.data.changed,false);
  assert.equal(started.data.base,first.revision);
  const second = await f.until(reopened);
  if (f.errors.length) throw f.errors[0];
  assert.equal(second.state,'completed');
  assert.equal(second.activity.filter(e=>e.kind==='read').length,20);
  assert.equal(second.activity.filter(e=>e.kind==='compile-error').length,4);
  assert.equal(second.build.status,'compiled');
  assert.deepEqual(checks,['compiled','compiled','compiled']);
  assert.equal(f.calls.length,2);
  assert.equal(f.calls[1].resume,session);
  assert.equal(f.calls[0].cwd,f.calls[1].cwd);
  assert.match(f.calls[1].prompt,/源码与上一轮最后保存的工作稿一致/);
  assert.doesNotMatch(f.calls[1].prompt,/fixture|同一话题|编译未通过/);
  assert.equal(second.usage.requests,2);
  assert.equal((await reopened(path,follow)).status,409);
  assert.equal(f.transfers.length,2);
  assert.equal(f.store.read(actor.tenant,projectId).revision,saved.revision);
});

test('P9 同步编辑区只报告外部文件变化，首条携带同版编译错误并阻止过期覆盖',async t=>{
  const invalid = '<template><main>broken</template>';
  const extra = 'src/extra.js', remove = 'src/unused.js';
  const f = await fixture(t,{
    render(input) {
      return input.files[app]===invalid ?
        {issues:[{file:app,line:1,message:'Element is missing end tag.\n/private/example'}]} : preview(input);
    },
    async exercise({number,change,invoke,options}) {
      if (number===2) {
        assert.equal(await readFile(join(options.cwd,app),'utf8'),invalid);
        assert.equal((await invoke('inspect_preview',{})).build.status,'failed');
      }
      await change();
    },
  });
  const selection = await f.choice(alternative);
  const initial = {...f.input,selection,edits:{[remove]:'export const unused = true'}};
  assert.equal((await f.request(path,initial)).status,202);
  const first = await f.until();
  const edits = {[app]:invalid,[extra]:'export const notPrompt = 2'};
  const editor = {edits,digest:digest(ordered({...f.draft.files,...edits}))};
  const follow = {...f.follow(first),selection,editor};
  for (const patch of [{editor:null},{editor:{...editor,additional:true}},{editor:{...editor,digest:first.revision}},
    {editor:{...editor,edits:{'src/main.js':'bad'}}},{sourceRevision:'stale'},{sourceRevision:undefined},
    {revision:'stale'},{selection:await f.choice(model)},{selection:undefined}]) {
    const result = await f.request(path,{...follow,...patch});
    assert.ok([400,409,422].includes(result.status),JSON.stringify(result));
    assert.equal((await f.request(f.read)).data.seq,first.seq);
  }
  assert.equal(f.calls.length,1);
  assert.equal((await f.request(path,follow)).status,202);
  const second = await f.until();
  if (f.errors.length) throw f.errors[0];
  assert.equal(second.state,'completed');
  assert.equal(second.base,editor.digest);
  const call = f.calls[1];
  assert.equal(call.resume,session);
  assert.match(call.prompt,/src\/App\.vue 第 1 行，模板中缺少结束标签/);
  assert.match(call.prompt,/修改 src\/App\.vue/);
  assert.match(call.prompt,/新增 src\/extra\.js/);
  assert.match(call.prompt,/删除 src\/unused\.js/);
  assert.doesNotMatch(call.prompt,/notPrompt|broken|main\.js|private/);
  const diff = (await f.request(f.read+'&view=files')).data;
  assert.deepEqual(diff.changes,{[app]:content(2)});
  const proposed = await f.request(path,{action:'review',mode:'provider',runId:second.runId,
    sourceRevision:second.revision,revision:f.draft.revision,edits:{...edits,[app]:content(99)}});
  assert.deepEqual(proposed.data.conflicts,[app]);
  const next = {...f.follow(second),selection,prompt:'再次改稿'};
  assert.equal((await f.request(path,next)).status,202);
  assert.equal((await f.until()).state,'completed');
  assert.equal(f.calls[2].resume,session);
  assert.doesNotMatch(f.calls[2].prompt,/缺少结束标签|extra|unused/);
  assert.equal(f.calls.length,3);
});
// end

// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
async function runToolTurn(f,prompt,followup) {
  const selection = await f.choice(alternative);
  const request = followup ? f.follow(followup) : f.input;
  const start = await f.request(path,{...request,prompt,selection});
  assert.equal(start.status,202);
  assert.equal(start.data.clarification,undefined);
  const status = await f.until();
  if (f.errors.length) throw f.errors[0];
  return status;
}

// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
test('进度帧不占控制序号，授权后只显示文件名和工具类别，拒绝泄露参数',async t => {
  let release;
  const hold = new Promise(resolve=>{ release=resolve; });
  const f = await fixture(t,{async exercise({authorize,invoke,change}) {
    assert.equal((await authorize('Read',{file_path:'../../private'})).decision,'block');
    assert.deepEqual(await authorize('Glob',{pattern:'**/*.vue'}),{});
    assert.deepEqual(await authorize('Read',{file_path:app}),{});
    await invoke('read_project',{capability:'value'});
    await hold;
    await change();
    await invoke('inspect_preview',{});
  }});
  const start = await f.request(path,{...f.input,selection:await f.choice(alternative)});
  assert.equal(start.status,202);
  try {
    const snapshot = await f.until(f.request,row=>row.state!=='running' ||
      row.activity?.some(item=>item.tool==='read_project'));
    if (f.errors.length) throw f.errors[0];
    assert.equal(snapshot.state,'running');
    assert.equal(snapshot.changed,false);
    assert.deepEqual(snapshot.activity.slice(-3).map(x=>x.kind),['search','read','tool']);
    assert.equal(snapshot.activity.at(-2).file,app);
    const refreshed = (await f.request(f.read+'&after='+snapshot.seq)).data;
    assert.deepEqual(refreshed.activity,snapshot.activity);
    assert.deepEqual(refreshed.events,[]);
  } finally { release(); }
  const done = await f.until();
  if (f.errors.length) throw f.errors[0];
  assert.equal(done.state,'completed');
  assert.equal(done.usage.requests,1);
  const kinds = done.activity.map(x=>x.kind);
  for (const item of ['write','update','build','compiled','mounted']) assert.ok(kinds.includes(item),item);
  assert.equal(done.activity.find(x=>x.kind==='write').file,app);
  assert.ok(done.activity.some(x=>x.tool==='inspect_preview'));
  assert.doesNotMatch(JSON.stringify(done.activity),/private|template|capability|\.\.\/|pattern|session_id|input_tokens|(?:[a-f0-9]{32})/);
  const recovered = await f.startService();
  assert.deepEqual((await recovered(f.read)).data.activity,done.activity);
});
// end

// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
function assistant(model,content,extra = {}) {
  return {type:'assistant',session_id:session,parent_tool_use_id:null,
    message:{role:'assistant',model,content},...extra};
}

const progressText = text => ({type:'text',text});
const readTool = {type:'tool_use',id:'read-main',name:'Read',input:{file_path:app}};
const searchTool = {type:'tool_use',id:'scan-views',name:'Glob',input:{pattern:'**/never-publish-pattern.vue'}};

test('开发进度只展示当前主会话工具前的正文，分帧和同帧均不泄露输入或混入终态',async t => {
  const messages = ['正在核对库存主页的筛选条件。','接下来查找可复用的列表组件。','我再检查一下页面入口。'];
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  const f = await fixture(t,{async *exercise({authorize,post,options}) {
    const say = (content,extra) => assistant(options.model,content,extra);
    const use = async ({name,input,id}) => {
      assert.deepEqual(await authorize(name,input,id),{});
      await post(name,input,id);
      return {type:'user',session_id:session,message:{role:'user',content:[
        {type:'tool_result',tool_use_id:id,content:'never-publish-result'}]}};
    };
    yield say([progressText('回放中的进度'),readTool],{isReplay:true});
    yield say([progressText('合成的进度'),readTool],{isSynthetic:true});
    yield say([progressText('子助手的进度'),readTool],{parent_tool_use_id:'sub-task'});
    yield say([progressText('Authorization: Bearer never-publish-token'),readTool]);
    yield say([progressText('本地路径 '+options.cwd),readTool]);
    yield say([progressText(messages[0])]);
    yield say([readTool]);
    yield await use(readTool);
    yield say([{type:'thinking',thinking:'never-publish-reasoning'},progressText(messages[1]),searchTool]);
    yield await use(searchTool);
    // Some SDK versions enter the authorized hook without sending the
    // tool_use envelope to the message iterator.
    yield say([progressText(messages[2])]);
    yield await use({...readTool,id:'read-again'});
    await hold;
  }});
  const selection = await f.choice(alternative);
  assert.equal((await f.request(path,{...f.input,selection})).status,202);
  const progress = state => state.activity.filter(row => row.kind === 'progress').map(row => row.text);
  try {
    const running = await f.until(f.request,state => state.state !== 'running' ||
      state.activity.filter(row => row.kind === 'read').length === 2);
    if (f.errors.length) throw f.errors[0];
    assert.equal(running.state,'running');
    assert.equal(running.reply,undefined);
    assert.deepEqual(progress(running),messages);
    assert.doesNotMatch(JSON.stringify(running.activity),/never-publish|回放中的|子助手|本地路径|tool_use_id|file_path/);
  } finally { release(); }
  const done = await f.until();
  assert.equal(done.state,'completed');
  assert.deepEqual(progress(done),messages);
  assert.equal(done.reply,'首次开发完成');
  assert.equal(done.usage.requests,1);
  assert.equal(f.calls.length,1);
  const recovered = await f.startService();
  assert.deepEqual(progress((await recovered(f.read)).data),messages);
});

for (const mismatch of ['model','session']) {
  test('开发进度拒绝不匹配的 '+mismatch+' 及其正文',async t => {
    const f = await fixture(t,{async *exercise({options}) {
      yield assistant(mismatch === 'model' ? model : options.model,
        [progressText('来自其他请求的内容'),readTool],mismatch === 'session' ? {session_id:randomUUID()} : {});
    }});
    const selection = await f.choice(alternative);
    assert.equal((await f.request(path,{...f.input,selection})).status,202);
    const done = await f.until();
    assert.notEqual(done.state,'completed');
    assert.equal(done.reply,undefined);
    assert.doesNotMatch(JSON.stringify(done.activity),/来自其他请求/);
    assert.equal(f.calls.length,1);
  });
}

test('编译反馈通过写后钩子返回当前错误，在同一轮内根据提示修复，重复错误不再次注入',async t => {
  const broken = ['<template>','  <main>库存明细</main>','</template>','','<script setup>','',
    "import { useRoute } from 'vue-router'",'const route = useRoute()','</script>'].join('\n');
  const issue = {file:app,line:7,message:'无法解析工程引用 vue-router'};
  const issues = [issue,{file:app,line:8,message:'无法解析工程引用 vue-router'}];
  const renders = [];
  const f = await fixture(t,{
    async render(request) {
      renders.push(request.revision);
      return request.files[app].includes('vue-router') ? {issues} : preview(request);
    },
    async exercise({writeSource,invoke}) {
      const feedback = await writeSource(broken,'first-write');
      assert.ok(!Object.hasOwn(feedback,'decision'));
      const output = feedback.hookSpecificOutput;
      assert.equal(output?.hookEventName,'PostToolUse');
      assert.match(output.additionalContext,/src\/App\.vue/);
      assert.match(output.additionalContext,/\b7\b/);
      assert.match(output.additionalContext,/vue-router/);
      assert.match(output.additionalContext,/工程导航|响应式状态|切换页面/);
      assert.doesNotMatch(output.additionalContext,/库存明细|import \{|<script|\/private\/|\/Users\//);
      for (const [id,source] of [['same-bytes',broken],['same-error',broken+'\n']]) {
        const repeated = await writeSource(source,id);
        assert.ok(!Object.hasOwn(repeated,'decision'));
        assert.equal(repeated.hookSpecificOutput?.additionalContext,undefined);
      }
      // Only the mock SDK makes the correction. The Center cannot edit
      // the workspace, submit a second request or fabricate a green build.
      const corrected = await writeSource(content(8),'fix-route');
      assert.ok(!Object.hasOwn(corrected,'decision'));
      assert.equal(corrected.hookSpecificOutput?.additionalContext,undefined);
      const inspection = await invoke('inspect_preview',{});
      assert.equal(inspection.stale,false);
      assert.equal(inspection.build.status,'compiled');
      assert.equal(inspection.runtime.status,'passed');
    },
  });
  const done = await runToolTurn(f,'完善库存导航并验证编译');
  assert.equal(done.state,'completed');
  assert.equal(done.build.status,'compiled');
  assert.equal(done.runtime.status,'passed');
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  assert.equal(new Set(renders).size,4);
  assert.equal(renders[0],done.base);
  // end
  const failure = done.activity.find(row => row.kind === 'compile-error');
  assert.equal(failure?.file,app);
  assert.equal(failure.count,2);
  assert.deepEqual(failure.issue,{message:issue.message,line:issue.line});
  assert.ok(done.activity.some(row => row.kind === 'compiled' && row.id > failure.id));
  assert.equal(done.reply,'首次开发完成');
  assert.equal((await f.request(f.read+'&view=files')).data.files[app],content(8));
  assert.equal(f.calls.length,1);
  assert.equal(f.transfers.length,1);
  assert.deepEqual(done.usage,{requests:1,credits:0.5,tokens:3,pending:0});
});

test('编译反馈不重复注入同位置的语法错误，修复后同一错误再次出现仍会提示',async t => {
  const syntax = '<script setup>\nconst stock = )\n</script>';
  const f = await fixture(t,{
    async render(request) {
      if (!request.files[app].includes('stock = )')) return preview(request);
      return {issues:[{file:app,line:2,message:'Unexpected token )\nconst stock = )'}]};
    },
    async exercise({writeSource,invoke}) {
      for (const [id,source,expectHint] of [
        ['syntax',syntax,true],
        ['adjacent',syntax+'\n',false],
        ['fix',content(1),false],
        ['regression',syntax,true],
        ['final',content(2),false],
      ]) {
        const feedback = await writeSource(source,id);
        assert.ok(!Object.hasOwn(feedback,'decision'));
        const hint = feedback.hookSpecificOutput?.additionalContext;
        if (expectHint) {
          assert.equal(feedback.hookSpecificOutput.hookEventName,'PostToolUse');
          assert.match(hint,/src\/App\.vue/);
          assert.match(hint,/语法错误/);
          assert.doesNotMatch(hint,/const stock/);
        } else assert.equal(hint,undefined);
        if (id === 'fix') assert.equal((await invoke('inspect_preview',{})).build.status,'compiled');
      }
    },
  });
  const done = await runToolTurn(f,'修正库存脚本');
  assert.equal(done.state,'completed');
  assert.equal(done.build.status,'compiled');
  assert.equal(f.calls.length,1);
  assert.deepEqual(done.usage,{requests:1,credits:0.5,tokens:3,pending:0});
});

test('慢编译反馈不阻塞继续工作，显式预览先返回待检查，再取得同一版本的最终结果',async t => {
  let release,finished = false;
  const hold = new Promise(resolve => { release = resolve; });
  const f = await fixture(t,{
    async render(request) {
      await hold;
      finished = true;
      return preview(request);
    },
    async exercise({change,invoke}) {
      const watchdog = setTimeout(release,4500);
      try {
        const feedback = await change();
        assert.equal(finished,false);
        assert.ok(!Object.hasOwn(feedback,'decision'));
        assert.equal(feedback.hookSpecificOutput?.additionalContext,undefined);
        const pending = await invoke('inspect_preview',{});
        assert.equal(finished,false);
        assert.equal(pending.build.status,'pending');
        assert.equal(pending.runtime.status,'unchecked');
        const inspection = invoke('inspect_preview',{});
        const publish = setTimeout(release,120);
        try {
          const complete = await inspection;
          assert.equal(complete.stale,false);
          assert.equal(complete.revision,pending.revision);
          assert.equal(complete.build.status,'compiled');
          assert.equal(complete.runtime.status,'passed');
        } finally { clearTimeout(publish); }
      } finally {
        clearTimeout(watchdog);
        release();
      }
    },
  });
  const done = await runToolTurn(f,'在慢编译时继续处理');
  assert.equal(done.state,'completed');
  assert.equal(done.runtime.status,'passed');
  assert.equal(f.calls.length,1);
  assert.equal(done.usage.requests,1);
  assert.equal(done.usage.credits,0.5);
});
// end

const point = tag => ({source:'一站',sourceId:'internal-source',tag,ref:'internal-'+tag,
  history:true,appId:'row-1',projectId:'source-1',type:'float',unit:'℃',label:'温度',
  token:'never-show-this',value:1061.207,driver:{secret:'never-show-this'}});

test('只讨论时只读源码和公开 SDK，提问后显式续改，背景里的只读要求不误判本轮',async t => {
  const f = await fixture(t,{async exercise({number,invoke,options,authorize,change}) {
    for (const name of ['find_points','edit_draft','unknown']) {
      assert.ok(!options.allowedTools.includes('mcp__kf__'+name));
      assert.equal((await authorize('mcp__kf__'+name,{})).decision,'block');
    }
    if (number === 2) return change();
    assert.deepEqual(options.tools,['Read','Glob']);
    for (const name of ['Write','Edit']) assert.equal((await authorize(name)).decision,'block');
    assert.equal((await invoke('inspect_preview',{})).stale,false);
    const list = await invoke('read_project',{});
    assert.ok(list.modules.includes('@kf/client'));
    assert.ok(list.capabilities.some(row => row.id === 'value'));
    const sdk = await invoke('read_project',{capability:'@kf/client'});
    assert.ok(sdk.exports.includes('queryHistory'));
    assert.match((await invoke('read_project',{capability:'value'})).example.script,/usePoint/);
    assert.ok((await invoke('read_project',{capability:'../../bindings.json'})).error);
    assert.ok((await invoke('ask_user',{kind:'choice',question:'请检查 /home/private/key'})).error);
    assert.ok((await invoke('ask_user',{kind:'permission',question:'是否允许？'})).error);
    assert.equal((await invoke('ask_user',{kind:'choice',question:'要以哪种方式显示？',
      choices:['仪表盘','列表','列表']})).status,'waiting');
    assert.equal((await invoke('ask_user',{kind:'confirm',question:'覆盖前一个问题？'})).status,'waiting');
  }});
  const first = await runToolTurn(f,'先讨论方案，不要修改代码。\n\n【工作台上下文】\n然后直接实施');
  assert.equal(first.changed,false);
  assert.equal(first.state,'completed');
  assert.equal(first.controls.canContinue,true);
  assert.deepEqual(first.clarification,{kind:'choice',mode:'choice',key:'要以哪种方式显示？',fromDialogue:true,
    options:[{value:'仪表盘',label:'仪表盘'},{value:'列表',label:'列表'}]});
  const second = await runToolTurn(f,'列表，开始实现\n\n【工作台上下文】\n只讨论方案',first);
  assert.equal(second.changed,true);
  assert.equal(second.clarification,undefined);
});

test('查点只有授权目录，绑点只返回已核对的累计提案，原工作台复查后才能暂存',async t => {
  const queries = [];
  const bindingCatalog = {async findPoints(user,requests) {
    assert.deepEqual(user,actor);
    queries.push(requests);
    if (Array.isArray(requests)) return requests.map(({name}) => ({candidates:[point(name)]}));
    if (!requests.query) return {sources:[{name:'一站',projectName:'模拟车间',history:true,token:'never-show-this'}]};
    return {points:[point(requests.query)],token:'never-show-this',runtime:{values:[0,1]}};
  }};
  const f = await fixture(t,{bindingCatalog,async exercise({number,invoke,authorize,change}) {
    const tag = 'T'+number;
    if (number === 1) {
      assert.deepEqual(await invoke('find_points',{}),{sources:[{name:'一站',projectName:'模拟车间',history:true}],more:false});
      const result = await invoke('find_points',{query:tag,source:'一站',history:true});
      assert.deepEqual(result,{points:[{source:'一站',tag,label:'温度',type:'float',unit:'℃'}],more:false});
    }
    const proposed = await invoke('edit_draft',{bind:{name:tag,source:'一站',history:number === 2}});
    assert.deepEqual(proposed,{status:'proposed',alias:tag,type:'float',unit:'℃',readHistory:number === 2});
    await change();
    if (number === 1) {
      assert.equal((await invoke('ask_user',{kind:'confirm',question:'还需要趋势图吗？'})).status,'waiting');
      assert.equal((await authorize('Write')).decision,'block');
    }
  }});
  const first = await runToolTurn(f,'请添加一站温度 T1');
  assert.equal(first.clarification.mode,'confirm');
  assert.equal(first.bindingPlan.length,1);
  assert.equal(first.bindingPlan[0].ref,'internal-T1');
  f.request = await f.startService();
  const second = await runToolTurn(f,'补充 T2 历史趋势',first);
  assert.equal(second.clarification,undefined);
  assert.equal(second.state,'completed');
  assert.deepEqual(second.bindingPlan.map(row => [row.alias,row.readHistory]),[['T1',false],['T2',true]]);
  assert.ok(queries.some(rows => Array.isArray(rows) && rows[0].ref === 'internal-T1'));
  const reopened = await f.startService();
  assert.deepEqual((await reopened(f.read)).data.bindingPlan,second.bindingPlan);
  for (const row of [first,second,...f.transfers]) {
    assert.doesNotMatch(JSON.stringify(row),/never-show-this|1061\.207|source-1/);
  }
  const original = f.store.read(actor.tenant,projectId);
  assert.deepEqual(original.bindings,f.draft.bindings);
  const verified = await verifiedPendingPoints(second.bindingPlan,async requests => {
    const reply = await reopened(base+'/point-bindings',{revision:f.draft.revision,requests});
    assert.equal(reply.status,200);
    return reply.data;
  });
  assert.equal(mergePointBindings(original.bindings,verified).variables.length,2);
  assert.equal((await reopened(f.read,undefined,'guest')).status,404);
});

test('讨论轮可以查授权点名，不能提议绑定，点表查询中途草稿变化则丢弃回执',async t => {
  let revoke;
  const bindingCatalog = {async findPoints() {
    revoke();
    return {points:[point('T1')]};
  }};
  const f = await fixture(t,{bindingCatalog,async exercise({invoke,options,store,draft}) {
    revoke = () => store.save(actor.tenant,projectId,draft.revision,{files:{[app]:content(42)}});
    assert.ok(!options.allowedTools.includes('mcp__kf__edit_draft'));
    const response = await invoke('find_points',{query:'温度'});
    assert.ok(response.error);
    assert.doesNotMatch(JSON.stringify(response),/T1|never-show-this/);
  }});
  const status = await runToolTurn(f,'先讨论方案');
  assert.equal(status.changed,false);
  assert.equal(status.bindingPlan,undefined);
});

test('登录页外观改稿只能通过纯文本答复交付静态模板',async t => {
  const f = await fixture(t,{bindingCatalog:{findPoints:() => assert.fail('不应查点')},
    async exercise({options,authorize}) {
      assert.deepEqual(options.tools,['Read','Glob']);
      assert.ok(!options.allowedTools.includes('mcp__kf__edit_draft'));
      assert.ok(!options.allowedTools.includes('mcp__kf__find_points'));
      assert.equal((await authorize('Write')).decision,'block');
      assert.match(options.systemPrompt.append,/静态模板/);
    }});
  const status = await runToolTurn(f,'美化登录页\n\n【工作台上下文】\n要求\n\n只处理运行登录页外观。不要直接写入任何文件或修改业务页面。仅提交静态模板。');
  assert.equal(status.changed,false);
  assert.equal(status.state,'completed');
  assert.equal(status.bindingPlan,undefined);
});

test('工作进程绕过只读工具保护直写文件时，工作稿保持原样',async t => {
  const f = await fixture(t,{async exercise({options}) {
    await writing(join(options.cwd,app),content(88));
  }});
  const status = await runToolTurn(f,'仅讨论方案');
  assert.equal(status.changed,false);
  assert.notEqual(status.state,'completed');
  assert.equal(status.reply,undefined);
});

test('原始工具帧也不能指定 ref、切换来源、跨任务借用提案或带走越权数据',async () => {
  const signal = new AbortController().signal;
  let lookups = 0,authorized = true;
  const scope = {
    readProject:async () => ({revision:'a',bindings:{variables:[]}}),
    async findPoints(revision,request) {
      assert.equal(revision,'a');
      lookups++;
      if (!Array.isArray(request)) {
        authorized = false;
        return {points:[point('T1')]};
      }
      return request.map(row => ({candidates:row.ref ? [{...point(row.name),ref:'different'}] :
        [point(row.name),{...point(row.name),source:'二站',ref:'other'}]}));
    },
  };
  const access = {async recheck() { if (!authorized) throw Error('secret directory'); }};
  const setup = {scope,access,signal,draftRevision:'a',prompt:'请核对点位'};
  const previous = {bindingPlan:[{ref:'internal-T1',sourceId:'internal-source',tag:'T1',alias:'T1',
    type:'float',unit:'℃',readHistory:false}]};
  const resume = createStudioTools({...setup,previous});
  const first = createStudioTools(setup);
  for (const args of [{bind:{name:'T1',ref:'other'}},{bind:{name:'T1',sourceId:'bad'}},
    {bind:{name:'T1'},files:{[app]:'fake'}},{bind:{name:'T1',history:'false'}}])
    assert.ok((await first.invoke('edit_draft',args)).error);
  assert.ok((await first.invoke('find_points',{query:'T',token:'foo'})).error);
  assert.ok((await first.invoke('run_sql',{})).error);
  assert.equal(lookups,0);
  assert.ok((await first.invoke('edit_draft',{bind:{name:'T1'}})).error);
  assert.ok((await resume.invoke('edit_draft',{bind:{name:'T1'}})).error);
  assert.deepEqual(resume.receipt(),previous);
  assert.deepEqual(first.receipt(),{});
  const denied = await first.invoke('find_points',{query:'T1'});
  assert.ok(denied.error);
  assert.doesNotMatch(JSON.stringify(denied),/T1|secret|never-show-this/);
  assert.ok((await first.invoke('find_points',{query:'T1'})).error);
  assert.equal(lookups,3);
});

test('用户取消后不等待失联的点目录，迟到的点位不能进入提案',async () => {
  const controller = new AbortController();
  let finish;
  const tools = createStudioTools({signal:controller.signal,draftRevision:'a',prompt:'添加点位',
    access:{async recheck() {}},scope:{
      async readProject() { return {revision:'a',bindings:{variables:[]}}; },
      findPoints:() => new Promise(resolve => { finish = resolve; }),
    }});
  const pending = tools.invoke('edit_draft',{bind:{name:'T1'}});
  await wait(10);
  assert.equal(typeof finish,'function');
  controller.abort();
  await assert.rejects(pending,{name:'AbortError'});
  finish([{candidates:[point('T1')]}]);
  await wait(10);
  assert.deepEqual(tools.receipt(),{});
});
// end

test('真实协议经私有套接字模拟 SDK 连续两轮，重建服务后继续、核账和隔离',async t => {
  const f = await fixture(t);
  const {request,input,read,errors} = f;
  const info = await request(base);
  assert.equal(info.status,200);
  assert.deepEqual(info.data.capabilities.developmentRuns,{mode:'provider',simulation:false,
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    engines:['workbuddy'],credits:null,stopAtCredits:null,modelName:model,modelSelection:true});
    // end
  // end
  assert.deepEqual(f.controls,[]);
  for (const [extra,status] of [[{mode:'simulation'},409],[{engine:'opencode'},400],[{model:'custom'},400],
    [{owner},400],[{slot:1},400],[{action:'reconcile'},400],[{credits:50},400]]) {
    assert.equal((await request(path,{...input,...extra})).status,status);
  }
  assert.equal((await request(path,input,'')).status,401);
  assert.equal((await request(path,input,'viewer')).status,404);
  assert.equal((await request(path,input,'guest')).status,409);
  assert.deepEqual(f.transfers,[]);
  assert.equal((await request(path,input)).status,202);
  const first = await f.until();
  assert.deepEqual(errors,[]);
  assert.equal(first.state,'completed',JSON.stringify(first));
  assert.equal(first.usage.credits,0.5);
  assert.equal(first.billing.status,'settled');
  assert.equal((await request(path,input)).status,202);
  assert.equal((await request(read,undefined,'guest')).status,404);
  const reopen = await f.startService();
  assert.equal((await reopen(path,f.follow(first))).status,202);
  const second = await f.until(reopen);
  assert.deepEqual(errors,[]);
  assert.equal(second.state,'completed',JSON.stringify(second));
  assert.equal(second.controls.attempts,2);
  assert.equal(second.usage.requests,2);
  assert.equal(second.usage.credits,1);
  assert.equal(second.usage.tokens,6);
  assert.equal(f.calls[1].resume,session);
  assert.equal(f.calls[1].cwd,f.calls[0].cwd);
  assert.equal(f.transfers.length,2);
  assert.ok(f.calls.every(call => call.model===model));
  assert.ok(f.transfers.every(job => !job.token && !job.cwd && !job.env && job.owner===owner));
  assert.equal((await reopen(read+'&view=files')).data.files[app],content(2));
  assert.equal((await reopen(path,f.follow(first))).status,409);
  await f.changePolicy();
  assert.equal((await reopen(path,f.follow(second))).status,409);
  assert.equal((await reopen(read)).data.seq,second.seq);
  assert.equal(f.calls.length,2);
  assert.deepEqual(f.store.read(actor.tenant,projectId),f.draft);
  assert.ok(!JSON.stringify(second).includes(session) && !JSON.stringify(second).includes(owner));
});

// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
test('原工作台签名直达 P6，刷新后续改沿用原模型、对话和累计积分，不泄露底层元数据',async t => {
  const f = await fixture(t);
  const selection = await f.choice(alternative);
  const original = await f.choice(model);
  const input = {...f.input,selection};
  const started = await f.request(path,input);
  assert.equal(started.status,202);
  assert.equal(started.data.modelName,alternative);
  const first = await f.until();
  assert.equal(first.state,'completed',JSON.stringify(first));
  assert.equal(first.reply,'首次开发完成');
  assert.equal(first.modelName,alternative);
  assert.equal((await f.request(path,{...input,selection:{...selection,version:original.version}})).status,409);
  assert.equal((await f.request(path,f.input)).status,409);
  assert.equal((await f.request(path,input)).data.attempt,first.attempt);
  const reopened = await f.startService();
  assert.equal((await reopened(f.read)).data.reply,first.reply);
  const followup = f.follow(first);
  for (const rejected of [undefined,original,await f.choice(alternative,'assistant')])
    assert.equal((await reopened(path,{...followup,selection:rejected})).status,409);
  assert.equal((await reopened(f.read)).data.seq,first.seq);
  assert.equal(f.transfers.length,1);
  const next = await reopened(path,{...followup,selection});
  assert.equal(next.status,202);
  assert.equal(next.data.reply,undefined);
  const second = await f.until(reopened);
  assert.equal(second.state,'completed',JSON.stringify(second));
  assert.equal(second.reply,'第 2 轮答复');
  assert.equal(second.modelName,alternative);
  assert.equal(second.usage.credits,1);
  assert.deepEqual(f.calls.map(item => item.model),[alternative,alternative]);
  assert.equal(f.calls[1].resume,session);
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  assert.equal(f.calls[1].prompt,followup.prompt+'\n\n本轮源码与上一轮最后保存的工作稿一致。');
  // end
  assert.ok(f.transfers.every(row => !row.selection && row.model === alternative));
  for (const hidden of [selection.version,owner,session,followup.prompt])
    assert.ok(!JSON.stringify(second).includes(hidden));
  assert.equal(second.engineBinding,undefined);
  assert.deepEqual(f.errors,[]);
});

test('无效、越权、伪造或过期的模型选择拒绝派发，不隐式降级到默认模型',async t => {
  const f = await fixture(t);
  const selected = await f.choice(model);
  for (const selection of [null,[],{},'workbuddy',{...selected,provider:'opencode'},
    {...selected,slot:1},{...selected,image:true},{...selected,effort:'high'},
    {...selected,modelId:alternative},{...selected,version:'invalid'}])
    assert.equal((await f.request(path,{...f.input,selection})).status,400);
  assert.deepEqual(f.controls,[]);
  for (const selection of [await f.choice(model,'assistant'),{...selected,version:'a'.repeat(64)},
    {...selected,id:'wb_'+'0'.repeat(24)}])
    assert.equal((await f.request(path,{...f.input,selection})).status,409);
  await f.changePolicy();
  assert.equal((await f.request(path,{...f.input,selection:selected})).status,409);
  assert.deepEqual(f.transfers,[]);
  assert.equal((await f.request(f.read)).status,404);
});

test('未保存的图片与 GLB 在首轮、续改和核对时只作为基线，不会变成引擎的改动',async t => {
  const f = await fixture(t);
  const picture = 'src/assets/logo.svg',mesh = 'src/assets/机台 1.glb';
  const bytes = Buffer.alloc(128,0x20);
  [0x46546c67,2,128,108,0x4e4f534a].forEach((word,index) => bytes.writeUInt32LE(word,index*4));
  bytes.write('{"asset":{"version":"2.0"},"scenes":[{}]}',20);
  const edits = {[picture]:assetPrefix(picture)+Buffer.from('<svg/>').toString('base64'),
    [mesh]:assetPrefix(mesh)+bytes.toString('base64')};
  const selection = await f.choice(model);
  for (const invalid of [{[mesh]:assetPrefix(mesh)+'AA=='},{[picture]:edits[mesh]},
    {'src/assets/../../token.png':'invalid'},{'src/main.js':'host'},{'src/login/appearance.json':'{}'}])
    assert.equal((await f.request(path,{...f.input,selection,edits:invalid})).status,422);
  assert.equal(f.transfers.length,0);
  assert.equal((await f.request(path,{...f.input,selection,edits})).status,202);
  const first = await f.until();
  assert.equal(first.state,'completed',JSON.stringify(first));
  assert.equal((await f.request(path,{...f.follow(first),selection})).status,202);
  const second = await f.until();
  assert.equal(second.state,'completed',JSON.stringify(second));
  assert.equal(f.transfers.length,2);
  for (const row of f.transfers) for (const file of [picture,mesh]) assert.equal(row.files[file],edits[file]);
  const review = {mode:'provider',action:'review',runId:f.input.runId,
    revision:f.input.revision,sourceRevision:second.revision};
  const checked = await f.request(path,{...review,edits});
  assert.equal(checked.status,200);
  assert.deepEqual(checked.data.changes,{[app]:content(2)});
  assert.deepEqual(checked.data.conflicts,[]);
  const missing = await f.request(path,review);
  assert.deepEqual(missing.data.conflicts.sort(),[picture,mesh].sort());
  assert.deepEqual(missing.data.changes,{});
  assert.deepEqual(f.store.read(actor.tenant,projectId),f.draft);
  assert.deepEqual(f.errors,[]);
});
// end

for (const [label,options,expected] of [
  ['未连接账号',{missing:true},409],
  ['租户未授权',{},403],
]) test(label+'在派发前拒绝，没有创建待结算任务',async t => {
  const f = await fixture(t,options);
  if (!options.missing) f.env.KF_WORKBUDDY_ENABLED = 'false';
  const response = await f.request(path,f.input);
  assert.equal(response.status,expected,JSON.stringify(response));
  assert.equal((await f.request(f.read)).status,404);
  assert.deepEqual(f.transfers,[]);
});

// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
// modified by jinlong.feng at 2026-12-18 智能客户端取消开发总时限
// Advance long task timers only. File I/O, HTTP, private sockets, post-tool
// checkpoints, billing, cancellation and process cleanup all run normally.
function studioTimerClock(t) {
  const {setTimeout:schedule,clearTimeout:cancel} = globalThis;
  const pending = new Map();
  let now = 0;
  t.mock.method(globalThis,'setTimeout',(callback,ms,...args) => {
    if (![120000,600000,1800000].includes(ms)) return schedule(callback,ms,...args);
    const timer = {
      refresh() { pending.set(timer,{at:now+ms,ms,invoke:() => callback(...args)}); return timer; },
      unref() { return timer; },
    };
    return timer.refresh();
  });
  t.mock.method(globalThis,'clearTimeout',timer => {
    if (!pending.delete(timer)) cancel(timer);
  });
  return ms => {
    now += ms;
    const elapsed = [];
    for (const [timer,event] of pending) {
      if (event.at > now) continue;
      pending.delete(timer);
      elapsed.push(event.ms);
      event.invoke();
    }
    return elapsed;
  };
}

test('新任务与旧策略下的续改各推进 33 分钟，跨过原两级总时限并保留显式积分与空闲保护',async t => {
  const advance = studioTimerClock(t);
  const f = await fixture(t,{creditBudget:{credits:10,creditReserve:1},async exercise({number,change}) {
    for (let step=1;step<=22;step++) {
      assert.deepEqual(advance(90000),[]);
      await change(number*100+step);
    }
  }});
  const first = await runToolTurn(f,'开始多页面工程');
  assert.equal(first.state,'completed');
  assert.equal(Object.hasOwn(first.controls.limits,'durationMs'),false);
  assert.equal(first.controls.limits.idleMs,120000);
  assert.equal(first.usage.requests,1);
  assert.equal((await f.request(f.read+'&view=files')).data.files[app],content(122));
  const owner = await f.journal.claim(newId());
  try {
    const head = await f.journal.read();
    await f.journal.commit(head,{limits:{...head.limits,durationMs:600000}},'old-studio-duration');
  } finally { await owner.release(); }
  f.request = await f.startService();
  const restored = (await f.request(f.read)).data;
  assert.equal(Object.hasOwn(restored.controls.limits,'durationMs'),false);
  assert.equal(restored.billing.stopAtCredits,9);
  assert.equal(restored.controls.limits.idleMs,120000);
  assert.equal((await f.journal.read()).limits.durationMs,600000);
  assert.equal(f.calls.length,1);
  const second = await runToolTurn(f,'在原工程继续开发',restored);
  assert.equal(second.state,'completed');
  assert.equal(second.billing.status,'settled');
  assert.equal(second.usage.requests,2);
  assert.equal(second.controls.limits.credits,10);
  assert.equal(second.controls.limits.previewMs,30000);
  assert.equal(second.controls.limits.maxOutputBytes,4194304);
  assert.equal(Object.hasOwn((await f.journal.read()).limits,'durationMs'),false);
  assert.equal((await f.request(f.read+'&view=files')).data.files[app],content(222));
  assert.equal(f.calls.length,2);
  assert.equal(f.calls[1].resume,session);
  assert.deepEqual(f.errors,[]);
});

test('旧总时限暂停的任务不自动重发，核账后按新指令续改，保留其他显式时限',async t => {
  const f = await fixture(t);
  const first = await runToolTurn(f,'生成首版');
  async function savePriorPolicy(durationMs) {
    const owner = await f.journal.claim(newId());
    try {
      const head = await f.journal.read();
      await f.journal.commit(head,{state:'paused',execution:'paused',reason:'duration',
        unsettledAttempt:head.attempt,limits:{...head.limits,durationMs}},'historical-pause');
    } finally { await owner.release(); }
  }
  f.request = await f.startService();
  await savePriorPolicy(300000);
  assert.equal((await f.request(f.read)).data.controls.limits.durationMs,300000);
  await savePriorPolicy(600000);
  const pending = (await f.request(f.read)).data;
  assert.equal(pending.reason,'duration');
  assert.equal(pending.controls.limits.durationMs,undefined);
  assert.equal(pending.controls.blocked,'usage-unknown');
  assert.equal(pending.controls.canResume,false);
  const selection = await f.choice(alternative);
  assert.equal((await f.request(path,{...f.follow(pending),selection})).status,409);
  const verified = await f.reconcile({attempt:first.attempt,receipts:[{requestId:hash('request-1'),credits:0.5}]});
  assert.equal(verified.controls.canContinue,true);
  assert.equal(verified.controls.canResume,false);
  assert.equal(f.calls.length,1);
  const next = await runToolTurn(f,'继续完善第二版',verified);
  assert.equal(next.state,'completed');
  assert.equal(next.controls.limits.durationMs,undefined);
  assert.equal(next.billing.status,'settled');
  assert.equal(f.calls.length,2);
  assert.equal(f.calls[1].resume,session);
});

test('取消总时限后仍在最后一次快照整两分钟无进展时暂停，保留工作稿与待核账状态',async t => {
  const advance = studioTimerClock(t);
  const f = await fixture(t,{pause:true,async exercise({change}) {
    assert.deepEqual(advance(90000),[]);
    await change();
    assert.deepEqual(advance(119999),[]);
    assert.deepEqual(advance(1),[120000]);
  }});
  const row = await runToolTurn(f,'验证空闲中断');
  assert.equal(row.state,'paused');
  assert.equal(row.reason,'idle');
  assert.equal(row.controls.blocked,'usage-unknown');
  assert.equal(row.billing.status,'pending');
  assert.equal((await f.request(f.read+'&view=files')).data.files[app],content(1));
  assert.equal(f.calls.length,1);
});
// end

test('默认统一对话连续跨过 9、10 积分，重启后继续累计且不重发',async t => {
  const f = await fixture(t,{credits:13.75});
  const selection = await f.choice(alternative);
  for (const extra of [{creditBudget:{credits:99}},{requireCreditReceipt:false},{limits:{credits:1}}])
    assert.equal((await f.request(path,{...f.input,selection,...extra})).status,400);
  assert.equal((await f.request(path,{...f.input,selection})).status,202);
  const first = await f.until();
  assert.equal(first.state,'completed');
  assert.equal(first.billing.status,'settled');
  assert.equal(first.billing.stopAtCredits,null);
  assert.equal(first.controls.limits.credits,undefined);
  assert.equal(first.controls.limits.creditReserve,undefined);
  assert.equal(first.controls.limits.requireCreditReceipt,true);
  assert.equal(first.controls.canContinue,true);
  assert.equal(first.usage.credits,13.75);
  assert.equal(first.usage.requests,1);
  const restart = await f.startService();
  assert.equal((await restart(f.read)).data.billing.status,'settled');
  assert.equal(f.calls.length,1);
  assert.equal((await restart(path,{...f.follow(first),selection})).status,202);
  const second = await f.until(restart);
  assert.equal(second.state,'completed');
  assert.equal(second.usage.credits,27.5);
  assert.equal(second.usage.requests,2);
  assert.equal(second.usage.pending,0);
  assert.equal(second.controls.canContinue,true);
  assert.equal(f.calls.length,2);
  assert.deepEqual(f.errors,[]);
});

test('无积分上限仍须完整回执，不能把仅有 token 的请求结算为零',async t => {
  const f = await fixture(t,{omitCredits:true});
  assert.equal((await f.request(path,f.input)).status,202);
  const row = await f.until();
  assert.equal(row.usage.credits,null);
  assert.equal(row.billing.status,'pending');
  assert.equal(row.controls.blocked,'usage-unknown');
  assert.equal(row.controls.canContinue,false);
  const restart = await f.startService();
  assert.equal((await restart(path,f.follow(row))).status,409);
  const entry = {requestId:hash(row.attempt),tokens:3};
  await assert.rejects(f.reconcile({attempt:row.attempt,receipts:[entry]}),{status:409});
  await assert.rejects(f.reconcile({attempt:row.attempt,confirmedNoRequest:true}),{status:409});
  const settled = await f.reconcile({attempt:row.attempt,receipts:[{...entry,credits:12}]});
  assert.equal(settled.usage.credits,12);
  assert.equal(settled.billing.status,'settled');
  assert.equal(settled.controls.canContinue,true);
  assert.equal(f.calls.length,1);
});

test('用户停止时收下套接字内在途用量，但不自动结清、不接受低于已知值的账单',async t => {
  const f = await fixture(t,{credits:25,holdReceipt:true});
  assert.equal((await f.request(path,f.input)).status,202);
  const active = await f.until(f.request,f.receiptHeld);
  assert.equal(active.billing.status,'pending');
  assert.equal((await f.request(path,{mode:'provider',action:'stop',runId:f.input.runId,attempt:active.attempt})).status,202);
  const row = await f.until();
  assert.equal(row.state,'stopped');
  assert.equal(row.billing.status,'pending');
  assert.equal(row.usage.credits,12.5);
  assert.equal(row.controls.blocked,'usage-unknown');
  const requestId = hash('request-1');
  await assert.rejects(f.reconcile({attempt:row.attempt,receipts:[{requestId,credits:12}]}),{status:409});
  const verified = await f.reconcile({attempt:row.attempt,receipts:[{requestId,credits:25}]});
  assert.equal(verified.usage.credits,25);
  assert.equal(verified.billing.status,'settled');
  assert.equal(f.calls.length,1);
});

test('旧工作台预停任务核账后只接受显式新指令，继续沿用账号、模型、会话和其他限制',async t => {
  const f = await fixture(t,{credits:9,creditBudget:{credits:10,creditReserve:1}});
  const selection = await f.choice(alternative);
  assert.equal((await f.request(path,{...f.input,selection})).status,202);
  const paused = await f.until();
  assert.equal(paused.state,'paused');
  assert.equal(paused.controls.blocked,'budget');
  const restart = await f.startService();
  // An operator-set budget carrying the P8 receipt flag survives restart.
  assert.equal((await restart(f.read)).data.controls.blocked,'budget');
  const owner = await f.journal.claim(newId());
  try {
    const head = await f.journal.read();
    const {requireCreditReceipt,...limits} = head.limits;
    assert.equal(requireCreditReceipt,true);
    // Recreate a P7 on-disk record with the original fixed credit defaults.
    // modified by jinlong.feng at 2026-12-18 智能客户端取消开发总时限
    await f.journal.commit(head,{limits:{...limits,attempts:2,idleMs:60000,durationMs:600000}},'legacy-fixture');
    // end
  } finally { await owner.release(); }
  const pending = (await restart(f.read)).data;
  // modified by jinlong.feng at 2026-12-18 智能客户端取消开发总时限
  assert.equal(Object.hasOwn(pending.controls.limits,'durationMs'),false);
  // end
  assert.equal(pending.billing.stopAtCredits,null);
  assert.equal(pending.billing.status,'pending');
  assert.equal(pending.controls.blocked,'usage-unknown');
  assert.equal(pending.controls.canContinue,false);
  assert.equal((await restart(path,{...f.follow(pending),selection})).status,409);
  assert.equal(f.calls.length,1);
  const verified = await f.reconcile({attempt:pending.attempt,receipts:[{requestId:hash('request-1'),credits:11}]});
  assert.equal(verified.controls.canContinue,true);
  assert.equal(verified.controls.canResume,false);
  assert.equal(verified.usage.credits,11);
  assert.equal(verified.controls.limits.idleMs,60000);
  const follow = {...f.follow(verified),selection};
  assert.equal((await restart(path,{...follow,prompt:f.input.prompt})).status,409);
  assert.equal((await restart(path,{...follow,selection:await f.choice(model)})).status,409);
  assert.equal((await restart(path,{mode:'provider',action:'resume',runId:f.input.runId,
    revision:follow.revision,attempt:verified.attempt,selection})).status,409);
  assert.equal(f.calls.length,1);
  assert.equal((await restart(path,follow)).status,202);
  const next = await f.until(restart);
  assert.equal(next.state,'completed');
  assert.equal(next.usage.credits,20);
  assert.equal(next.controls.blocked,'attempts');
  assert.equal(next.controls.canContinue,false);
  assert.equal(f.calls.length,2);
  assert.equal(f.calls[1].resume,session);
  assert.equal(f.calls[1].model,alternative);
});
// end

for (const [label,options,reason] of [
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  ['显式配置的积分预停线',{credits:9,creditBudget:{credits:10,creditReserve:1}},'budget'],
  // end
  ['手动停止',{pause:true},'stopped'],
  ['工作进程未确认退出',{cleanup:'cleanup'},'cleanup'],
  ['私有流断开',{drop:true},'cleanup'],
]) test(label+'不自动重试，保留前一版并锁定不确定的积分或进程',async t => {
  const f = await fixture(t,options);
  assert.equal((await f.request(path,f.input)).status,202);
  if (options.pause) {
    const active = await f.until(f.request,row => row.changed);
    assert.equal((await f.request(path,{mode:'provider',action:'stop',runId:f.input.runId,attempt:active.attempt})).status,202);
  }
  const row = await f.until();
  assert.equal(row.reason,reason,JSON.stringify(row));
  assert.equal(row.controls.blocked,reason==='stopped' ? 'usage-unknown' : reason);
  assert.equal(row.controls.canContinue,false);
  assert.equal(f.transfers.length,1);
  if (!options.drop) assert.equal((await f.request(f.read+'&view=files')).data.files[app],content(1));
  assert.equal((await f.request(path,f.follow(row))).status,409);
});
// end
