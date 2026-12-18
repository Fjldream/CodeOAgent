// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy多页面自主开发验证
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, realpath, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {pagesLimits, pagesOptions} from './pages.mjs';

function options(authorize = async () => ({}), cwd = '/work') {
  return {cwd,abortController:new AbortController(),systemPrompt:{append:'测试要求'},
    hooks:{PreToolUse:[{hooks:[authorize]}]}};
}

function fixture(input) {
  const metrics = {tools:[]};
  const config = pagesOptions(input,metrics);
  const guard = config.hooks.PreToolUse[0].hooks[0];
  const event = (name, payload) => ({
    hook_event_name:'PreToolUse', session_id:'session', cwd:input.cwd, transcript_path:'fixture',
    tool_name:name, tool_use_id:'call', tool_input:typeof payload === 'string' ? {file_path:payload} : payload,
  });
  return {metrics,guard,event,invoke:(name,payload) => guard(event(name,payload),'call')};
}

function blocked(result) {
  assert.equal(result.decision,'block');
  assert.equal(result.hookSpecificOutput.permissionDecision,'deny');
}

test('只从空会话派发一次，限定模型、用量、运行时间和声明的工具', () => {
  assert.deepEqual(pagesLimits,{attempts:1,credits:5,concurrency:1,durationMs:210000,
    idleMs:75000,previewMs:30000,maxOutputBytes:4194304});
  assert.ok(Object.isFrozen(pagesLimits));
  const input = {...options(),model:'other',fallbackModel:'other',maxTurns:50,requestTimeoutMs:1,
    tools:['Bash'],allowedTools:['Grep'],settingSources:['user'],persistSession:true,
    env:{UNTRUSTED:'value'},mcpServers:{extra:{}},extraArgs:{resume:'other'}};
  const config = pagesOptions(input,{tools:[]});
  assert.equal(config.cwd,input.cwd);
  assert.equal(config.abortController,input.abortController);
  assert.equal(config.systemPrompt,input.systemPrompt);
  assert.equal(config.model,'deepseek-v4.1-flash');
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  assert.equal(Object.hasOwn(config,'maxTurns'),false);
  // end
  assert.equal(config.persistSession,false);
  assert.equal(config.strictMcpConfig,true);
  assert.deepEqual(config.mcpServers,{});
  assert.equal(config.permissionMode,'dontAsk');
  assert.deepEqual(config.settingSources,[]);
  assert.deepEqual(config.tools,['Read','Write','Edit','Glob']);
  assert.deepEqual(config.allowedTools,config.tools);
  for (const key of ['resume','sessionId','fallbackModel','requestTimeoutMs','extraArgs'])
    assert.equal(config[key],undefined);
  assert.equal(config.env.UNTRUSTED,undefined);
  assert.equal(config.env.CODEBUDDY_MAX_RETRIES,'0');
  assert.equal(config.env.CODEBUDDY_MODEL_401_MAX_RETRIES,'0');
  assert.equal(config.env.CODEBUDDY_RETRY_WATCHDOG,'0');
});

test('拒绝继承会话、缺少授权、已停止或没有专属目录的配置', () => {
  const stopped = new AbortController();
  stopped.abort();
  for (const change of [{resume:'session'},{resume:''},{continue:true},{sessionId:'id'},{forkSession:true},
    {cwd:'/'},{cwd:'relative'},{hooks:null},{hooks:{PreToolUse:[]}},{abortController:stopped}])
    assert.throws(() => pagesOptions({...options(),...change},{tools:[]}));
});

test('根目录及 src 查找、多个页面与业务文件的每次操作都交给原始守卫', async () => {
  const seen = [];
  const {guard,metrics,event} = fixture(options(async (request,id) => {
    seen.push({request,id});
    return {};
  }));
  const requests = [
    event('Glob',{pattern:'*'}),event('Glob',{path:'.',pattern:'src/**/*.vue'}),
    event('Glob',{path:'/work',pattern:'src/**/*.{vue,js,css}'}),
    event('Glob',{path:'src',pattern:'**/*'}),event('Read','/work/src/main.js'),
    event('Write','src/views/Overview.vue'),event('Write','src/views/Detail.vue'),
    event('Edit','/work/src/views/Overview.vue'),event('Write','src/data.js'),event('Write','src/styles.css'),
  ];
  for (const [index,request] of requests.entries()) {
    const id = request.tool_use_id = 'call-'+index;
    assert.deepEqual(await guard(request,id),{});
    assert.equal(seen[index].request,request);
    assert.equal(seen[index].id,id);
  }
  assert.deepEqual(metrics,{tools:requests.map(request => request.tool_name)});
});

test('越界、错误工具编号及引擎拒绝都只保留计数，后续合法操作仍可执行', async () => {
  const input = options(async event => {
    if (event.tool_name === 'Edit') throw Error('private');
    if (event.session_id !== 'session' || event.tool_name === 'Write' || event.tool_name === 'Glob')
      return {decision:'block',reason:'private'};
    return {};
  });
  const {invoke,guard,event,metrics} = fixture(input);
  const blockedRequests = [
    event('Read','/outside/private.js'),event('Read','src/../private.json'),
    event('Glob',{path:'/outside',pattern:'*'}),event('Glob',{pattern:'../private'}),
    event('Write','src/main.js'),event('Write','src/private.txt'),event('Edit','src/example.js'),
    event('Bash',{}),event('Grep',{path:'src',pattern:'private'}),
    {...event('Read','src/example.js'),session_id:'stale'},
    {...event('Read','src/example.js'),cwd:'/outside'},
    {...event('Read','src/example.js'),tool_use_id:'stale'},
  ];
  for (const request of blockedRequests) {
    const result = await guard(request,'call');
    blocked(result);
    assert.doesNotMatch(JSON.stringify(result),/private|outside/);
  }
  assert.deepEqual(await invoke('Read','src/example.js'),{});
  input.abortController.abort();
  blocked(await invoke('Read','src/example.js'));
  assert.deepEqual(metrics,{tools:['Read'],denied:blockedRequests.length+1});
});

test('缺失的可选根文档单独计数，始终不授予根文件访问权', async t => {
  const cwd = await mkdtemp(join(await realpath(tmpdir()),'kf-pages-'));
  t.after(() => rm(cwd,{recursive:true,force:true}));
  await mkdir(join(cwd,'src'));
  const {metrics,invoke} = fixture(options(async () => ({}),cwd));
  for (const file of ['package.json','./README.md',join(cwd,'AGENTS.md')])
    blocked(await invoke('Read',file));
  assert.deepEqual(metrics,{tools:[],missingReads:3});
  await writeFile(join(cwd,'package.json'),'{}');
  blocked(await invoke('Read','package.json'));
  blocked(await invoke('Write','README.md'));
  assert.deepEqual(await invoke('Write','src/Overview.vue'),{});
  assert.deepEqual(metrics,{tools:['Write'],missingReads:3,denied:2});
});
// end
