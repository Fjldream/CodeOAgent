// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy中型业务自主开发验证
import assert from 'node:assert/strict';
import test from 'node:test';
import {pagesLimits, pagesOptions} from './pages.mjs';
import {mediumLimits, mediumOptions} from './medium.mjs';

const options = (authorize = async () => ({})) => ({
  cwd:'/work',abortController:new AbortController(),hooks:{PreToolUse:[{hooks:[authorize]}]},
});

test('独立中型试验只允许一次派发，小型试验仍使用原来的停止条件', () => {
  assert.ok(Object.isFrozen(mediumLimits));
  assert.deepEqual(mediumLimits,{attempts:1,concurrency:1,credits:8,durationMs:330000,
    idleMs:90000,previewMs:30000,maxOutputBytes:4194304});
  assert.equal(pagesLimits.credits,5);
  assert.equal(pagesLimits.durationMs,210000);
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  assert.equal(Object.hasOwn(pagesOptions(options(),{tools:[]}),'maxTurns'),false);
  // end
});

// modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
test('固定模型，禁止注入回合数、续接、重试、切换模型或附加外部工具', () => {
  // end
  const input = {...options(),maxTurns:200,model:'other',fallbackModel:'other',tools:['Bash'],
    env:{CODEBUDDY_MAX_RETRIES:'9'},mcpServers:{custom:{}},extraArgs:{continue:true}};
  const result = mediumOptions(input,{tools:[]});
  assert.equal(result.model,'deepseek-v4.1-flash');
  assert.equal(result.fallbackModel,undefined);
  assert.equal(result.extraArgs,undefined);
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  assert.equal(Object.hasOwn(result,'maxTurns'),false);
  // end
  assert.equal(result.env.CODEBUDDY_MAX_RETRIES,'0');
  assert.equal(result.env.CODEBUDDY_MODEL_401_MAX_RETRIES,'0');
  assert.equal(result.env.CODEBUDDY_RETRY_WATCHDOG,'0');
  assert.equal(result.persistSession,false);
  assert.deepEqual(result.mcpServers,{});
  assert.deepEqual(result.allowedTools,['Read','Write','Edit','Glob']);
  for (const change of [{resume:'old'},{continue:true},{forkSession:true},{sessionId:'old'},{hooks:null}])
    assert.throws(() => mediumOptions({...input,...change},{tools:[]}));
});

test('原始守卫负责每次业务写入，拒绝外部文件和宿主，任务中止后不放行', async () => {
  const seen = [];
  const input = options(async event => {
    seen.push(event.tool_input.file_path);
    return event.tool_input.file_path === 'src/main.js' ? {decision:'block'} : {};
  });
  const audit = {tools:[]};
  const guard = mediumOptions(input,audit).hooks.PreToolUse[0].hooks[0];
  const write = file_path => guard({tool_name:'Write',tool_input:{file_path},cwd:'/work',
    hook_event_name:'PreToolUse',tool_use_id:'x',transcript_path:'fixture',session_id:'fixture'},'x');
  assert.equal((await write('../bad.js')).decision,'block');
  assert.equal((await write('src/main.js')).decision,'block');
  for (let i = 0; i < 8; i++) assert.deepEqual(await write('src/views/Page'+i+'.vue'),{});
  input.abortController.abort();
  assert.equal((await write('src/views/Next.vue')).decision,'block');
  assert.equal(seen.length,9);
  assert.equal(audit.tools.length,8);
  assert.equal(audit.denied,3);
});
// end
