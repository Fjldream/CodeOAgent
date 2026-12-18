// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
// Browser acceptance against synthetic accounts, one loopback project service,
// temporary storage, real execution core and Center compiler. No provider SDK.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,createHmac} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {listen} from '../src/http.mjs';
import {createDevelopment} from '../src/services.mjs';
import {createStore} from '../src/project-store.mjs';
import {projectConversation} from '../src/project-conversation.mjs';
import {createRunCore} from '../src/run-core.mjs';
import {createRunPreview} from '../src/run-preview.mjs';

const [label,build,params] = process.argv.slice(2);
// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
const continuity = ['p9','p9-vite'].includes(params);
const feedback = continuity || ['p8b','p8b-vite'].includes(params);
const extraRounds = continuity ? 2 : 0;
const editorQuestions = ['只讨论已应用的仓储统计','保存后继续调整仓储统计'];
const editorReplies = ['仓储统计已核对，未调整文件。','已在同一会话补上仓储统计。'];
// end
const activity = feedback || ['p8','p8-vite','p8b-legacy'].includes(params) ?
  (await import('./p8-workbench.mjs')).createActivityChecks({vite:params.endsWith('-vite'),feedback}) : null;
// end
const assets = activity?.publicPath || process.env.KF_STUDIO_RUN_DIST, executablePath = process.env.KF_AI_CHROME;
// end
assert.match(label,/^[a-z0-9][a-z0-9-]{0,48}$/);
assert.ok(['assistant','native'].includes(build),'Specify the static build (assistant or native)');
assert.ok(assets && executablePath,'Set KF_STUDIO_RUN_DIST and KF_AI_CHROME');
const search = params === 'v2' ? '?kfExecutionV2=1' : '';
// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
const root = continuity ? fileURLToPath(new URL('../../../outputs/ai-client-core-p9-20261218/workbench/',import.meta.url)) :
  feedback || params==='p8b-legacy' ? fileURLToPath(new URL('../../../outputs/ai-client-core-p8b-20261218/workbench/',import.meta.url)) :
// end
  activity?.output || fileURLToPath(new URL(params==='p8-limited' ?
  '../../../outputs/ai-client-core-p8-20261218/workbench/' :
  '../../../outputs/ai-client-core-p7-unified-20261218/workbench/',import.meta.url));
// end
// end
const folder = join(root,label);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const sign = data => createHmac('sha256','synthetic-fixture').update(JSON.stringify(data)).digest('hex');
const {chromium,expect} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
const report = {source:'// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话',
  node:process.version,fixture:true,modelCalls:0,ok:false,script:hash(await readFile(new URL(import.meta.url))),
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  build,search,shell:activity?.publicPath ? 'Vite-5176-static-only' : hash(await readFile(join(assets,'index.html'))),
  requests:[],preferences:[],dispatches:[],
  // end
  oldRoutes:[],catalog:[],saves:0,referenceImages:0,checked:[],screenshots:[],violations:[]};
await mkdir(root,{recursive:true,mode:0o700});
await mkdir(folder,{mode:0o700});
const tmp = await mkdtemp(join(tmpdir(),'kf-unified-ui-'));
const started = performance.now();
const tenant='test',userId='fixture',projectId='unified-p7',platformId='unified-platform';
const file = 'src/views/home/HomePage.vue';
const source = '<template><main style="padding:48px"><h1 data-kf-label="仓储总览">仓储总览</h1></main></template>';
const prior = '原会话中的未完成要求',taskId = 'b'.repeat(32);
const priorRun = 'c'.repeat(32),previousReply = '已经在仓储看板中增加合计。';
const clarification = {kind:'choice',mode:'choice',key:'选择范围',fromDialogue:true,
  options:['仅本月','上月','本季度'].map(value=>({label:value,value}))};
const question = '请先选择统计时间范围。',answered = '已经切换到本月统计。';
const protectedMessage = '平台复核完成，当前页面为仓储看板合计及库龄。';
const record = {kind:'round',id:'1765000000000-'+taskId,topicId:'initial',question:prior,
  answer:{role:'assistant',text:'',created:'2026-12-18T00:00:00Z',status:'active',taskId,steps:[],
    resume:{taskId,goal:prior,file,executionVersion:2}}};
const owner = sign(['workbuddy',tenant,userId]);
const personal = ['offline-a','offline-b'].map(modelId => ({modelId,name:'个人测试模型',provider:'workbuddy',
  connection:'WorkBuddy',efforts:[],image:false,id:'wb_'+sign([owner,modelId]).slice(0,24),
  version:sign([owner,modelId,'fixture-version','1','studio'])}));
const platform = {id:'platform-image',version:sign(['api']),name:'平台图文模型',image:true,efforts:[],connection:'测试连接'};
const select = row => ({id:row.id,version:row.version,effort:'',...(row.provider && {provider:row.provider})});
const preferences = new Map([['studio/'+projectId+'/initial',{...select(personal[1]),version:sign(['stale'])}]]);
const first = {requestId:'one',credits:1.25,tokens:15};
const capabilities = {mode:'provider',simulation:false,engines:['workbuddy'],credits:10,stopAtCredits:9,
  modelName:'deepseek-v4.1-flash',modelSelection:true};
// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
const limits = activity ? await activity.configure({report,capabilities,expect}) : {credits:10,creditReserve:1};
// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
if (continuity) report.source = '// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性';
// end
const continuedCredits = activity ? 11.75 : 2.75;
if (params==='p8-limited') {
  report.source = '// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程';
  report.legacyLimits = limits;
}
// end
let browser,server,page,backend,bound = false,expected = personal[1],referenceId;
let platformMode = false;
let releaseReply;
const allowReply = new Promise(resolve=>{ releaseReply = resolve; });
const commands = [];
const actions = () => report.requests.map(item=>item.action);
const stage = name => { report.stage = name; };
const pass = () => {
  assert.deepEqual(report.violations,[]);
  report.checked.push(report.stage);
};
const snap = async name => {
  await page.screenshot({path:join(folder,name+'.png'),animations:'disabled'});
  report.screenshots.push(name);
};
const button = name => page.getByRole('button',{name,exact:true});
const violation = (route,message) => { report.violations.push(message); return route.abort(); };

function catalog(route,req,url) {
  const action = url.pathname.split('/').at(-1);
  report.catalog.push(req.method()+' '+action);
  if (action === 'model-catalog') return route.fulfill({json:{revision:1,defaultId:'',workBuddy:true,models:[platform]}});
  if (action === 'preference') {
    const scope = url.searchParams.get('scope');
    if (!scope?.startsWith('studio/')) return violation(route,'scope');
    if (req.method() === 'POST') {
      const choice = req.postDataJSON().selection;
      const item = [...personal,platform].find(row=>row.id===choice.id);
      if (!item || (item.provider && !bound)) return violation(route,'unknown-model');
      assert.deepEqual(choice,select(item));
      report.preferences.push(item.modelId || item.id);
      preferences.set(scope,choice);
    }
    return route.fulfill({json:{selection:preferences.get(scope) ?? null}});
  }
  if (url.searchParams.get('entry') !== 'studio') return violation(route,'wrong-entry');
  if (action === 'status' && req.method() === 'GET') return route.fulfill({json:{
    installed:true,enabled:true,connected:bound,models:bound ? personal : []}});
  if (action === 'auth' && req.method() === 'POST') {
    // No authorization page or redirect. The existing UI closes its blank window.
    bound = true;
    return route.fulfill({json:{connected:true}});
  }
  return violation(route,'unexpected-account-operation');
}

async function serve(route,origin) {
  const req = route.request(),url = new URL(req.url()),path = url.pathname;
  if (url.origin !== origin) return violation(route,'non-local');
  if (path.endsWith('/oem/oemImg/leftIcon.png')) return route.fulfill({path:join(assets,'favicon.ico')});
  if (!path.startsWith('/api/')) {
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    if (activity?.publicPath) return activity.serveModule(route,url);
    // end
    const local = resolve(assets,path === '/' ? 'index.html' : decodeURIComponent(path.slice(1)));
    if (!local.startsWith(resolve(assets)+sep) || !existsSync(local)) return route.abort();
    return route.fulfill({path:local});
  }
  if (path.startsWith('/api/ai-client/model-catalog')) return catalog(route,req,url);
  if (/\/(chat|edit|completions)(\/|$)/.test(path)) {
    const target = platformMode === 'image' ? platformId : projectId;
    const endpoint = build === 'assistant' ? '/api/assistant/smart-client/'+target+'/edit' :
      '/api/ai-client/projects/'+target+'/chat';
    if (!platformMode || path !== endpoint || req.method() !== 'POST') return violation(route,'wrong-model-route');
    const input = req.postDataJSON();
    assert.deepEqual(input.modelSelection,select(platform));
    if (platformMode === 'image') {
      assert.ok(input.referenceId && input.referenceId === referenceId);
      assert.ok(input.selection && input.range?.end>input.range?.start);
    } else {
      assert.ok(!input.referenceId);
      assert.ok(input.source.includes('仓储看板合计及库龄'));
    }
    assert.equal(input.file,file);
    report.oldRoutes.push({path,signature:true,reference:!!input.referenceId,selection:!!input.selection});
    if (platformMode === 'after-workbuddy' && search) {
      const {taskId,executionVersion,commandId} = input.workspace;
      assert.match(taskId,/^[a-f0-9]{32}$/);
      assert.equal(commandId,taskId);
      assert.equal(executionVersion,2);
      report.oldRoutes.at(-1).protocol = 2;
      return route.fulfill({json:{projectId:target,revision:input.revision,model:platform.name,requestId:'offline',
        modelSelection:select(platform),message:protectedMessage,execution:{protocol:2,phase:'finished',
          seq:1,rootTaskId:taskId,currentTaskId:taskId}}});
    }
    const edited = input.source.replace('仓储总览</h1>','平台标题</h1>').replace('仓储看板合计及库龄','切换平台后修改');
    return route.fulfill({json:{projectId:target,revision:input.revision,model:platform.name,requestId:'offline',
      source:edited,file,message:'已修改标题',modelSelection:select(platform)}});
  }
  if (/\/(task-control|task-status|task-preview)$/.test(path)) return violation(route,'resumed-unrequested');
  if (path.startsWith('/api/ai-client/projects')) {
    let sent;
    if (req.method()==='PUT' && path.endsWith('/'+projectId)) report.saves++;
    if (path.endsWith('/runs') && req.method()==='POST') {
      const body = req.postDataJSON();
      if (platformMode || body.mode !== 'provider' || (body.engine && body.engine !== 'workbuddy') ||
          ['model','modelName','account','credits','stopAtCredits','sessionId'].some(key=>key in body))
        return violation(route,'invalid-dispatch');
      const dispatch = ['start','resume','followup'].includes(body.action);
      if (dispatch) {
        assert.ok(bound);
        assert.deepEqual(body.selection,select(expected));
      }
      commands.push(body);
      report.requests.push({action:body.action,mode:body.mode,fields:Object.keys(body).sort(),
        ...(dispatch && {model:expected.modelId,signature:true}),task:hash(body.runId).slice(0,8)});
      if (dispatch) sent = report.requests.at(-1);
    }
    const response = await route.fetch({maxRedirects:0,timeout:15000});
    if (sent) {
      assert.equal(response.status(),202);
      sent.modelName = (await response.json()).modelName;
      assert.equal(sent.modelName,sent.model);
    }
    if (response.status() >= 400) {
      const message = (await response.json().catch(()=>null))?.error || '';
      report.violations.push([path.split('/').at(-1),req.method(),url.searchParams.get('view')||'',
        response.status(),report.stage,message.slice(0,100)].join('-'));
    }
    if (path.endsWith('/reference-image') && req.method()==='POST') {
      if (!platformMode) return violation(route,'unexpected-reference');
      referenceId = (await response.json()).id;
      report.referenceImages++;
    }
    return route.fulfill({response});
  }
  return route.fulfill({json:{errorCode:0,data:path.endsWith('oemConfig') ? {subItemList:[]} : []}});
}

try {
  const store = createStore(join(tmp,'projects'));
  for (const id of [platformId,projectId]) {
    store.create(tenant,id,'仓储看板',{schema:2,pressure:null,alarm:null,variables:[],dataSources:[]},
      'default',userId,2);
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    store.save(tenant,id,store.read(tenant,id).revision,{files:{[file]:source,...activity?.files}},userId);
    // end
  }
  const initial = store.read(tenant,projectId);
  const history = projectConversation(store.open(tenant,projectId).directory,userId);
  record.answer.resume.revision = initial.revision;
  await history.put(record);
  const compiler = join(tmp,'compiler.cjs');
  execFileSync(process.execPath,[fileURLToPath(new URL('../center/prepare-compiler.mjs',import.meta.url)),compiler]);
  const preview = createRunPreview({compilerVersion:'fixture',
    buildPreviewDocument:createRequire(import.meta.url)(compiler).buildPreviewDocument});
  const fake = {
      hasSession:id => id === 'fixture',
      async start(ctx) {
        report.dispatches.push('start');
        await ctx.session('fixture');
        // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
        if (activity) await activity.emit(ctx,report.dispatches.length);
        // end
        if (report.dispatches.length>1) {
          await ctx.apply({[file]:'<template><main>另一个话题</main></template>'});
          await ctx.usage({requestId:'four',credits:0.25,tokens:5});
          return ctx.reply('新话题已创建仓库概况。');
        }
        await ctx.apply({[file]:'<template><main>第一版仓储看板</main></template>'});
        await ctx.usage(first);
        if (!ctx.signal.aborted) await new Promise(resolve => ctx.signal.addEventListener('abort',resolve,{once:true}));
      },
      async resume(ctx) {
        report.dispatches.push('resume');
        assert.equal(ctx.sessionId,'fixture');
        // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
        if (continuity && [4,5].includes(report.dispatches.length)) {
          const index = report.dispatches.length-4;
          assert.ok(ctx.prompt.includes(editorQuestions[index]));
          if (index) await ctx.apply({[file]:'<template><main>保存后新增仓储统计</main></template>'});
          await ctx.usage({requestId:'editor-'+index,credits:0.25,tokens:10});
          return ctx.reply(editorReplies[index]);
        }
        // end
        // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
        if (activity) await activity.emit(ctx,report.dispatches.length);
        // end
        if (report.dispatches.length >= 5) {
          // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
          const step = report.dispatches.length-extraRounds;
          // end
          await ctx.usage({requestId:'choice-'+step,credits:0.25,tokens:10});
          return step === 6 ? ctx.reply(answered) : ctx.reply(question,{clarification});
        }
        const end = report.dispatches.length === 3;
        await ctx.apply({[file]:'<template><main>仓储看板合计'+(end ? '及库龄' : '')+'</main></template>'});
        // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
        await ctx.usage({requestId:end ? 'three' : 'two',credits:end ? 6.25 : continuedCredits-first.credits,tokens:20});
        // end
        if (!end) {
          await allowReply;
          // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
          if (feedback) ctx.activity({kind:'progress',text:previousReply});
          // end
          await ctx.reply(previousReply);
        }
      },
  };
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  const core = createRunCore({preview,limits:{...limits,durationMs:70000},engines:{
  // end
    workbuddy:{
      supportsSessions:true,
      async forRun({runId,previous,selection}) {
        if (runId === priorRun) {
          assert.equal(previous,undefined);
          return {binding:{model:capabilities.modelName},engine:{async start(ctx) {
            await ctx.apply({[file]:'<template><main>旧版工作稿仅供查看</main></template>'});
            await ctx.usage({requestId:'old',credits:0.75,tokens:4});
          }}};
        }
        assert.deepEqual(selection,select(expected));
        if (previous) assert.equal(previous.engineBinding.model,expected.modelId);
        return {engine:fake,binding:{model:expected.modelId,modelSelected:true}};
      },
    },
  }});
  // Simulate a P7 run saved by the earlier standalone workbench with no
  // conversation entry or model selector metadata. Use real immutable artifacts.
  const older = core.project({tenant,userId,projectId,runMode:'provider',directory:store.open(tenant,projectId).directory,
    readProject:()=>store.read(tenant,projectId)});
  await older.start({runId:priorRun,engine:'workbuddy',revision:initial.revision,prompt:'旧工作稿'});
  await expect.poll(async () => (await older.status(priorRun)).state).toBe('completed');
  const oldIndex = {selected:'',history:[{id:priorRun,engine:'workbuddy',time:(await older.status(priorRun)).createdAt}]};
  const developmentRuns = {capabilities,project(scope) {
    const api = core.project({...scope,runMode:'provider'});
    if (scope.projectId === projectId) backend = api;
    return api;
  }};
  server = createDevelopment({store,node:{read:()=>null},authorize:async () => ({tenant,userId}),developmentRuns,
    center:{serveShell:()=>false,bindingCatalog:{resolve:async (_actor,bindings) => ({bindings})}},
    generateEdit() { report.violations.push('unexpected-generator'); throw Error('forbidden'); },
  });
  const origin = await listen(server,0);
  browser = await chromium.launch({executablePath,headless:true,chromiumSandbox:true,
    env:{HOME:tmp,TMPDIR:tmp,LANG:'C',PATH:'/usr/bin:/bin'},args:[
      '--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--no-proxy-server','--disable-extensions',
    ]});
  report.chromium = browser.version();
  async function open(id) {
    if (page) await page.context().close();
    platformMode = id === platformId ? 'image' : false;
    const context = await browser.newContext({viewport:{width:1440,height:940},acceptDownloads:false,
      reducedMotion:'reduce',locale:'zh-CN'});
    page = await context.newPage();
    page.setDefaultTimeout(9000);
    context.on('serviceworker',()=>report.violations.push('service-worker'));
    await context.routeWebSocket(/.*/,socket => socket.close());
    page.on('pageerror',error => report.violations.push('page-'+error.name+'-'+error.message.slice(0,100)));
    await context.addInitScript(() => {
      if (window === window.top) sessionStorage.setItem('userStore',JSON.stringify({
        loginInfo:{userId:'fixture',access_token:'fixture'},userInfo:{tenantId:'test',userType:'03'}}));
    });
    if (id === projectId) await context.addInitScript(({key,oldIndex}) => {
      if (window === window.top && localStorage.getItem(key) === null)
        localStorage.setItem(key,JSON.stringify(oldIndex));
    },{key:'kf-studio-runs:'+JSON.stringify([tenant,userId,id,false])+':workbuddy',oldIndex});
    await context.route('**/*',async route => {
      try { return await serve(route,origin); }
      catch (error) {
        report.violations.push(error.name+'-'+(error.stack?.match(/p7-unified-workbench\.mjs:\d+/)?.[0]||'request'));
        await route.abort().catch(()=>{});
      }
    });
    await page.goto(origin+'/'+search+'#/main/client-ai-workbench?group=default&project='+id);
    await page.getByText('AI 开发',{exact:true}).first().click({timeout:18000});
    await expect(input()).toBeVisible({timeout:18000});
    await expect(page.locator('.studio .composer:visible textarea')).toHaveCount(1);
    await expect(button('选择对话模型')).toBeVisible();
    await expect(button('原对话与模型设置')).toHaveCount(0);
    await expect(button('返回 WorkBuddy 开发')).toHaveCount(0);
    await expect(page.getByLabel('开发引擎')).toHaveCount(0);
    // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
    // The isolated Vite server has to fetch the preview compiler modules
    // on first mount. Use the same readiness window as the workbench.
    await expect(draft().getByText('仓储总览')).toBeVisible(feedback && activity.publicPath ? {timeout:18000} : {});
    // end
  }
  const input = () => page.getByRole('textbox',{name:'页面修改要求'});
  const draft = () => page.frameLocator('iframe[title="Vue 工程模拟预览"]:not(.staged)');
  const previewFrame = () => page.frameLocator('iframe[title="开发任务预览"]');
  const panel = () => page.locator('.studio-chat:visible');
  const menu = () => page.locator('.model-menu:visible');
  const confirm = () => page.locator('.el-message-box').filter({hasText:'确认使用 WorkBuddy'});
  async function choose(item) {
    if (!await menu().isVisible()) await button('选择对话模型').click();
    await menu().getByRole('button',{name:item.provider ? 'WorkBuddy' : '平台 API',exact:true}).click();
    const target = menu().locator('.opt').filter({hasText:item.provider ? item.modelId : item.name});
    await target.click();
    await expect(button('选择对话模型')).toContainText(item.name);
    await expect(menu()).toBeHidden();
    if (item.provider) expected = item;
    assert.equal(report.preferences.at(-1),item.modelId || item.id);
  }
  async function pick() {
    await button('选取组件').click();
    await draft().getByText('仓储总览').click();
    await expect(page.getByRole('group',{name:'当前选中的预览组件'})).toContainText('仓储总览');
  }
  async function sendPersonal(needsConsent) {
    const count = commands.length;
    await button('发送').click();
    await acceptNext(count,needsConsent);
  }
  async function acceptNext(count,needsConsent) {
    await expect.poll(async () => commands.length>count || await confirm().isVisible()).toBe(true);
    if (needsConsent || await confirm().isVisible()) {
      await expect(confirm()).toContainText('腾讯');
      await expect(confirm()).toContainText('积分');
      assert.equal(commands.length,count);
      await confirm().getByRole('button',{name:'确认并发送'}).click();
    }
    await expect.poll(() => commands.length).toBe(count+1);
  }
  async function verifyHeader() {
    const handle = page.getByRole('separator',{name:'调整对话和预览宽度'});
    const size = Number(await handle.getAttribute('aria-valuenow'));
    const heading = panel().locator('h3:has(.run-recent)');
    report.headers = [];
    for (const width of [size,260,356,404,'phone']) {
      if (width === 'phone') {
        await page.setViewportSize({width:390,height:844});
        await button('对话').click();
        await expect(heading).toBeVisible();
      } else if (width !== size) {
        await handle.press('Home');
        for (let step=260;step<width;step+=48) await handle.press('Shift+ArrowRight');
      }
      if (width !== 'phone') await expect(handle).toHaveAttribute('aria-valuenow',String(width));
      await snap('width-'+width);
      const geometry = await heading.evaluate(node=>{
        const elements = [...node.querySelectorAll('.pane-title,.run-recent,.new-topic')];
        const bounds = node.getBoundingClientRect();
        return {width:bounds.width,overflow:node.scrollWidth-node.clientWidth,entries:elements.map(item=>{
          const rect = item.getBoundingClientRect();
          const lines = new Set();
          for (const child of item.childNodes) {
            if (child.nodeType !== 3 || !child.textContent.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(child);
            for (const row of range.getClientRects()) if (row.width>0) lines.add(Math.round(row.top));
          }
          const icon = item.querySelector('svg')?.getBoundingClientRect();
          return {lines:lines.size,icon:!!icon?.width,offset:Math.round(rect.top+rect.height/2-bounds.top),
            inside:rect.left>=bounds.left && rect.right<=bounds.right && item.scrollWidth<=item.clientWidth+1};
        })};
      });
      report.headers.push({target:width,...geometry});
    }
    await page.setViewportSize({width:1440,height:940});
  }
  function checkHeaders() {
    for (const geometry of report.headers) {
      assert.equal(geometry.entries.length,4);
      assert.ok(geometry.overflow<=1,'header-overflow-'+geometry.target);
      assert.ok(geometry.entries.every(row=>row.inside && row.lines<=1 && (row.lines || row.icon)),
        'header-lines-'+geometry.target);
      const offsets = geometry.entries.map(row=>row.offset);
      assert.ok(Math.max(...offsets)-Math.min(...offsets)<=2);
    }
  }

  stage('platform-model-image-and-tools');
  await open(platformId);
  await input().fill('参考这张图，只把选中的标题改为平台标题');
  await expect(button('发送')).toBeDisabled();
  await input().press('Enter');
  await expect(button('发送')).toBeDisabled();
  assert.deepEqual(report.oldRoutes,[]);
  assert.deepEqual(actions(),[]);
  await choose(platform);
  if (!await button('工程配置').isVisible()) await button('更多工程操作').click();
  await button('工程配置').click();
  await expect(page.getByText('工程变量',{exact:true}).first()).toBeVisible();
  await expect(page.getByText('数据源',{exact:true}).first()).toBeVisible();
  await button('关闭工程配置').click();
  await pick();
  const picture = await draft().locator('main').screenshot();
  await expect(button('添加图片或三维模型')).toBeVisible();
  await page.locator('.studio .composer input[type=file]').setInputFiles({
    name:'sample.png',mimeType:'image/png',buffer:picture,
  });
  await expect(button('移除参考图')).toBeVisible();
  await snap('platform-image');
  await button('发送').click();
  await expect.poll(() => report.oldRoutes.length).toBe(1);
  await expect(draft().getByText('平台标题')).toBeVisible();
  assert.equal(report.referenceImages,1);
  assert.deepEqual(actions(),[]);
  await snap('platform-edit');
  pass();

  stage('history-and-unbound');
  await open(projectId);
  await expect(panel()).toContainText(prior);
  await expect(button('接回任务')).toBeVisible();
  const recent = () => page.getByLabel('最近任务',{exact:true});
  await recent().selectOption(priorRun);
  await expect(panel()).toContainText('累计 0.75 积分');
  await button('查看预览').click();
  await expect(previewFrame().getByText('旧版工作稿仅供查看')).toBeVisible();
  await snap('prior-preview');
  await recent().selectOption('');
  await expect(draft().getByText('仓储总览')).toBeVisible();
  assert.deepEqual(actions(),[]);
  assert.deepEqual(report.dispatches,[]);
  report.checked.push('older-workbench-index');
  const title = '请将选中区域的文字调整为第一版仓储看板';
  await input().fill(title);
  await expect(button('发送')).toBeDisabled();
  await input().press('Enter');
  await expect(button('选择对话模型')).toContainText('需重新选择');
  assert.deepEqual(actions(),[]);
  assert.equal(report.oldRoutes.length,1);
  await button('选择对话模型').click();
  await menu().getByRole('button',{name:'WorkBuddy',exact:true}).click();
  await expect(menu()).toContainText('连接个人 WorkBuddy');
  await snap('account');
  await menu().getByRole('button',{name:'前往腾讯授权'}).click();
  await expect(menu().locator('.opt')).toHaveCount(2);
  await menu().getByRole('button',{name:'管理账号'}).click();
  await expect(menu()).toContainText('个人账号已连接');
  await menu().getByRole('button',{name:'返回模型列表'}).click();
  await expect(button('发送')).toBeDisabled();
  assert.equal((await input().inputValue()).trim(),title);
  assert.equal(report.catalog.filter(entry=>entry==='POST auth').length,1);
  assert.deepEqual(actions(),[]);
  pass();

  stage('selected-context-and-consent');
  await choose(personal[1]);
  await expect(button('发送')).toBeEnabled();
  await pick();
  await snap('selected');
  await input().press('Enter');
  await expect(confirm()).toContainText('腾讯');
  await expect(confirm()).toContainText('积分');
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  if (activity) await activity.verifyPricing(panel(),confirm());
  // end
  await snap('consent');
  await confirm().getByRole('button',{name:/取\s*消/}).click();
  await expect(confirm()).toBeHidden();
  assert.equal((await input().inputValue()).trim(),title);
  assert.deepEqual(actions(),[]);
  assert.deepEqual(report.dispatches,[]);
  await sendPersonal(true);
  assert.deepEqual(actions(),['start']);
  const start = commands[0];
  assert.equal(start.engine,'workbuddy');
  assert.ok(start.prompt.startsWith(title));
  assert.ok(start.prompt.includes('HomePage.vue') && start.prompt.includes('仓储总览'),'selection-context');
  report.requests[0].pointContext = true;
  pass();

  stage('reload-while-running');
  const runId = start.runId;
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
  const processView = {panel:panel(),snap,status:()=>backend.status(runId),previousReply,history};
  // end
  if (activity) await activity.beforeWrite(processView);
  // end
  await expect(panel()).toContainText('1.25');
  await expect(button('选择对话模型')).toBeDisabled();
  await expect(button('停止')).toBeVisible();
  await snap('running');
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  if (activity) await activity.running(processView,'first-write');
  // end
  await expect.poll(async () => (await history.page(null)).records
    .filter(row=>row.answer?.developmentRun?.id===runId).length).toBe(1);
  const running = await backend.status(runId);
  await page.reload();
  await expect(button('停止')).toBeVisible({timeout:18000});
  await expect(panel()).toContainText(title);
  await expect(panel()).toContainText('累计 1.25 积分');
  await expect(button('选择对话模型')).toBeDisabled();
  const reloaded = await backend.status(runId);
  assert.equal(reloaded.attempt,running.attempt);
  assert.deepEqual(reloaded.usage,running.usage);
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  if (activity) await activity.running(processView,'restored-write');
  // end
  assert.equal(reloaded.usage.requests,1);
  assert.equal(reloaded.usage.credits,first.credits);
  assert.deepEqual(report.dispatches,['start']);
  assert.deepEqual(actions(),['start']);
  await snap('reload-running');
  pass();
  stage('cancel-running-supplement');
  await input().fill('保留这条尚未发送的补充');
  await button('发送补充').click();
  await expect(button('取消补充')).toBeVisible();
  await snap('supplement');
  await button('取消补充').click();
  await expect(button('取消补充')).toHaveCount(0);
  await expect(input()).toHaveValue('保留这条尚未发送的补充');
  await expect(button('发送补充')).toBeVisible();
  assert.deepEqual(actions(),['start']);
  assert.deepEqual(report.dispatches,['start']);
  pass();
  stage('execution-stop');
  await button('停止').click();
  await expect(panel()).toContainText('待核实');
  await expect(panel()).toContainText('已停止');
  await expect(input()).toHaveValue('保留这条尚未发送的补充');
  await input().fill('增加合计');
  await input().press('Enter');
  await expect(button('发送')).toBeDisabled();
  assert.deepEqual(actions(),['start','stop']);
  await snap('stopped');
  const stopped = await backend.status(runId);
  assert.equal(stopped.modelName,expected.modelId);
  assert.equal(stopped.billing.status,'pending');
  assert.equal(stopped.state,'stopped');
  await backend.reconcile({runId,attempt:stopped.attempt,receipts:[first]});
  pass();

  stage('resume');
  await button('刷新状态').click();
  await expect(button('发送')).toBeEnabled();
  await sendPersonal(false);
  assert.deepEqual(actions(),['start','stop','followup']);
  assert.ok(commands[2].prompt.startsWith('增加合计'));
  assert.equal(commands[2].sourceRevision,stopped.revision);
  assert.equal(commands[2].attempt,stopped.attempt);
  await expect(button('停止')).toBeVisible();
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  if (activity) await activity.continuing(processView);
  // end
  await input().fill('排队后取消的补充');
  await input().press('Enter');
  await expect(button('取消补充')).toBeVisible();
  releaseReply();
  await expect(confirm()).toContainText('排队后取消的补充');
  await snap('queued-consent');
  await confirm().getByRole('button',{name:/取\s*消/}).click();
  await expect(confirm()).toBeHidden();
  await expect(input()).toHaveValue('排队后取消的补充');
  await expect(button('取消补充')).toHaveCount(0);
  assert.deepEqual(actions(),['start','stop','followup']);
  report.checked.push('cancel-finished-supplement');
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  await expect(panel()).toContainText(String(continuedCredits));
  // end
  await expect(panel()).toContainText('已核实');
  await expect(panel()).toContainText(previousReply);
  assert.equal((await backend.status(runId)).modelName,expected.modelId);
  await button('查看预览').click();
  await expect(previewFrame().getByText('仓储看板合计')).toBeVisible();
  assert.deepEqual(report.dispatches,['start','resume']);
  await snap('continued');
  pass();

  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  stage(activity ? 'reload-over-ten-credits' : 'reload-and-threshold');
  // end
  await page.reload();
  await expect(input()).toBeVisible({timeout:18000});
  await expect(panel()).toContainText(prior);
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  await expect(panel()).toContainText(String(continuedCredits));
  if (activity) await activity.restoredHistory(processView);
  // end
  await expect(panel()).toContainText(previousReply);
  await expect(page.getByLabel('最近任务')).toBeVisible();
  await expect(button('选择对话模型')).toContainText(personal[1].name);
  assert.deepEqual(report.dispatches,['start','resume']);
  await input().fill('增加库龄');
  await button('发送').click();
  await expect(confirm()).toBeVisible();
  await confirm().getByRole('button',{name:/取\s*消/}).click();
  await expect(confirm()).toBeHidden();
  await expect(input()).toHaveValue('增加库龄');
  await expect(panel()).toContainText(previousReply);
  assert.deepEqual(actions(),['start','stop','followup']);
  await sendPersonal(true);
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  if (activity) await activity.completed(processView,commands[3]);
  else await expect(panel()).toContainText('已到积分预停线');
  // end
  await expect(panel()).toContainText(previousReply);
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  await expect.poll(async () => (await backend.status(runId)).state).toBe(activity ? 'completed' : 'paused');
  // end
  assert.equal((await backend.status(runId)).modelName,expected.modelId);
  await button('查看预览').click();
  await expect(previewFrame().getByText('仓储看板合计及库龄')).toBeVisible();
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  if (activity) {
    await input().fill('仍可继续');
    await expect(button('发送')).toBeEnabled();
  } else {
    await input().fill('禁止超支');
    await input().press('Enter');
    await expect(button('发送')).toBeDisabled();
  }
  // end
  await input().fill('');
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  await snap(activity ? 'above-ten' : 'threshold');
  // end
  assert.deepEqual(actions(),['start','stop','followup','followup']);
  assert.equal(new Set(commands.map(row=>row.runId)).size,1);
  pass();

  stage('review-and-apply');
  await button('查看最新改动').click();
  await button('对比预览').click();
  const comparison = page.getByRole('dialog',{name:'改稿前后对比'});
  await expect(comparison).toBeVisible();
  await expect(comparison.frameLocator('iframe').last().getByText('仓储看板合计及库龄')).toBeVisible();
  await snap('comparison');
  await button('关闭对比').click();
  await button('应用到编辑区').click();
  await expect(button('保存草稿')).toBeVisible();
  assert.deepEqual(store.read(tenant,projectId),initial);
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  if (continuity) {
    await expect(recent()).toHaveValue(runId);
    await expect(panel()).toContainText('已应用到编辑区，继续发送将沿用原会话');
    await expect(button('查看最新改动')).toHaveCount(0);
    await expect(page.locator('iframe[title="开发任务预览"]')).toHaveCount(0);
    await expect(draft().getByText('仓储看板合计及库龄')).toBeVisible();
    pass();
    stage('same-session-unsaved-editor');
    const before = await backend.status(runId);
    await input().fill(editorQuestions[0]);
    await sendPersonal(false);
    await expect(panel()).toContainText(editorReplies[0]);
    const command = commands.at(-1);
    assert.equal(command.action,'followup');
    assert.equal(command.runId,runId);
    assert.equal(command.attempt,before.attempt);
    assert.equal(command.revision,initial.revision);
    assert.equal(command.sourceRevision,before.revision);
    assert.equal(command.editor.digest,before.revision);
    assert.match(command.editor.edits[file],/仓储看板合计及库龄/);
    await expect(button('查看最新改动')).toHaveCount(0);
    await expect(draft().getByText('仓储看板合计及库龄')).toBeVisible();
    assert.deepEqual(store.read(tenant,projectId),initial);
    await snap('editor-unsaved');
  }
  // end
  await button('保存草稿').click();
  await expect(button('保存草稿')).toHaveCount(0);
  assert.match(store.read(tenant,projectId).files[file],/仓储看板合计及库龄/);
  assert.equal(report.saves,1);
  assert.equal(actions().filter(action=>action==='review').length,3);
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  if (continuity) {
    pass();
    stage('same-session-saved-editor-reload');
    const before = await backend.status(runId),count = commands.length;
    await page.reload();
    await expect(input()).toBeVisible({timeout:18000});
    await expect(recent()).toHaveValue(runId);
    await expect(panel()).toContainText(editorReplies[0]);
    await expect(draft().getByText('仓储看板合计及库龄')).toBeVisible();
    await expect(button('查看最新改动')).toHaveCount(0);
    assert.equal(commands.length,count);
    await input().fill(editorQuestions[1]);
    await sendPersonal(true);
    await expect(panel()).toContainText(editorReplies[1]);
    const command = commands.at(-1);
    assert.equal(command.action,'followup');
    assert.equal(command.runId,runId);
    assert.equal(command.attempt,before.attempt);
    assert.equal(command.revision,store.read(tenant,projectId).revision);
    assert.notEqual(command.revision,initial.revision);
    assert.equal(command.sourceRevision,before.revision);
    assert.deepEqual(command.editor,{digest:before.revision,edits:{}});
    await expect(button('查看最新改动')).toHaveCount(1);
    await expect(previewFrame().getByText('保存后新增仓储统计')).toBeVisible();
    assert.equal(report.saves,1);
    await snap('editor-saved');
  }
  const firstTask = ['start','resume','resume',...Array(extraRounds).fill('resume')];
  assert.deepEqual(report.dispatches,firstTask);
  // end
  pass();

  stage('new-topic-new-run');
  await button('开始新话题').click();
  await choose(personal[0]);
  await input().fill('创建独立的仓库概况');
  await sendPersonal(true);
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  await expect.poll(() => report.dispatches.length).toBe(4+extraRounds);
  // end
  await expect(panel()).toContainText('0.25');
  assert.equal(commands.at(-1).action,'start');
  assert.notEqual(commands.at(-1).runId,runId);
  assert.equal((await backend.status(commands.at(-1).runId)).modelName,expected.modelId);
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  assert.deepEqual(report.dispatches,[...firstTask,'start']);
  assert.equal(commands.at(-1).editor,undefined);
  for (const previous of editorQuestions) assert.ok(!commands.at(-1).prompt.includes(previous));
  // end
  assert.equal(report.oldRoutes.length,1);
  const retained = (await history.page(null)).records;
  assert.ok(retained.some(row => row.id === record.id && row.answer.resume?.taskId === taskId));
  await snap('new-topic');
  pass();

  stage('compact-header-screenshots');
  await verifyHeader();

  stage('choice-and-same-task-followup');
  const newRun = commands.at(-1).runId;
  const questionPanel = () => page.getByRole('region',{name:'待回答的问题'});
  await input().fill('选择统计范围后再调整');
  await sendPersonal(false);
  await expect(questionPanel()).toBeVisible();
  await expect(questionPanel()).toContainText('本季度');
  await expect(button('提交回答')).toBeDisabled();
  await expect(input()).toHaveCount(0);
  await snap('question');
  const awaiting = await backend.status(newRun);
  assert.deepEqual(awaiting.clarification,clarification);
  assert.equal(awaiting.reply,question);
  assert.equal(awaiting.usage.requests,2);
  await questionPanel().getByRole('radio',{name:/仅本月/}).check();
  const beforeAnswer = commands.length;
  await button('提交回答').click();
  await acceptNext(beforeAnswer,false);
  await expect(questionPanel()).toBeHidden();
  await expect(panel()).toContainText(answered);
  await expect(panel()).toContainText('累计 0.75 积分');
  const followup = commands.at(-1);
  assert.equal(followup.action,'followup');
  assert.ok(followup.prompt.includes('仅本月'));
  assert.equal(followup.runId,newRun);
  assert.equal(followup.attempt,awaiting.attempt);
  assert.equal(followup.sourceRevision,awaiting.revision);
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  assert.equal(report.dispatches.length,6+extraRounds);
  // end
  await snap('answered');
  pass();

  stage('stop-question-without-resend');
  await input().fill('重新选择统计时间');
  await sendPersonal(false);
  await expect(questionPanel()).toBeVisible();
  const beforeStop = actions();
  await questionPanel().getByRole('button',{name:'停止'}).click();
  await expect(questionPanel()).toBeHidden();
  await expect(input()).toBeVisible();
  await expect(panel()).toContainText(answered);
  await page.reload();
  await expect(input()).toBeVisible({timeout:18000});
  await expect(panel()).toContainText(answered);
  await expect(questionPanel()).toHaveCount(0);
  assert.deepEqual(actions(),beforeStop);
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  assert.equal(report.dispatches.length,7+extraRounds);
  // end
  const final = await backend.status(newRun);
  assert.equal(final.modelName,personal[0].modelId);
  assert.equal(final.usage.requests,4);
  assert.equal(final.usage.credits,1);
  const earlier = await backend.status(runId);
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  assert.equal(earlier.usage.requests,3+extraRounds);
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  assert.equal(earlier.usage.credits,activity ? 18+extraRounds*0.25 : 9);
  // end
  // end
  report.verifiedUsage = [earlier.usage,final.usage];
  await snap('question-stopped');
  pass();

  stage('switch-back-to-platform');
  await choose(platform);
  platformMode = 'after-workbuddy';
  await expect(draft().getByText('仓储看板合计及库龄')).toBeVisible();
  await input().fill(search ? '请说明当前标题，不修改代码' : '请直接把当前页面的标题改成切换平台后修改');
  await button('发送').click();
  await expect.poll(()=>report.oldRoutes.length).toBe(2);
  if (search) {
    await expect(panel()).toContainText(protectedMessage);
    await expect(draft().getByText('仓储看板合计及库龄')).toBeVisible();
  } else await expect(draft().getByText('切换平台后修改')).toBeVisible();
  await expect(panel()).toContainText(answered);
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  assert.equal(report.dispatches.length,7+extraRounds);
  assert.deepEqual(actions(),beforeStop);
  assert.deepEqual(actions(),['start','stop','followup','followup','review','review','review',
    ...Array(extraRounds).fill('followup'),'start','followup','followup','followup']);
  // end
  await snap('switched');
  pass();
  stage('compact-header');
  checkHeaders();
  pass();
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  if (activity) {
    await page.waitForLoadState('networkidle');
    // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
    activity.verifyReport(commands);
    // end
  }
  // end
  report.ok = true;
} catch (error) {
  // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
  report.failure = {name:error.name,code:error.code,at:error.stack?.match(/(?:p7-unified-workbench|p8-workbench)\.mjs:\d+:\d+/)?.[0],
  // end
    message:String(error.message).split('\n')[0].slice(0,150)};
  if (page && !page.isClosed()) await snap('failure').catch(()=>{});
  console.error(JSON.stringify({stage:report.stage,failure:report.failure,violations:report.violations}));
  process.exitCode = 1;
} finally {
  // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
  if (feedback && backend && !report.ok && commands[0]) {
    const {runId} = commands[0];
    const current = await backend.status(runId).catch(()=>null);
    if (current?.state==='running') await backend.stop({runId,attempt:current.attempt}).catch(()=>{});
  }
  // end
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  activity?.release();
  // end
  releaseReply();
  await browser?.close();
  if (server?.listening) await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  await rm(tmp,{recursive:true,force:true,maxRetries:3});
  report.elapsedMs = Math.round(performance.now()-started);
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  if (activity && report.violations.length) {
    report.ok = false;
    process.exitCode = 1;
  }
  // end
  report.end = '// end';
  await writeFile(join(folder,'receipt.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({ok:report.ok,checked:report.checked,elapsedMs:report.elapsedMs}));
}
// end
