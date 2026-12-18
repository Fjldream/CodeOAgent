// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
import {lstat,mkdir,mkdtemp,realpath,rm,writeFile} from 'node:fs/promises';
// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
import {join,relative,resolve,sep} from 'node:path';
import {validSourcePath} from '../src/project-assets.mjs';
// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
import {createCompileFeedback,createNativeProgress} from '../src/run-feedback.mjs';
// end
// end
import {cancellable,recordUsage,totalUsage} from '../src/run-engine.mjs';
import {digest,hash,ordered} from '../src/run-store.mjs';
import {createWorkBuddyEngine} from '../src/run-workbuddy.mjs';
import {createRunWorkspace,validateRunFiles} from '../src/run-workspace.mjs';
import {inspectStudioSlot} from './studio-slot.mjs';
import {workBuddySessionHooks} from './session.mjs';
import {accountModels,assertModelAvailable} from './protocol.mjs';

const tools = ['Read','Write','Edit','Glob'];
const preview = 'mcp__kf__inspect_preview';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[47][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const failures = new Set(['login','selection','busy','credits','session','model','timeout',
  'limit','cancel','failed','tool','usage','cleanup']);
const check = (valid,reason = 'failed') => { if (!valid) throw Error(reason); };
const version = files => digest(ordered(files));
const paths = files => Object.keys(files);
const issue = value => typeof value === 'string' ? value.slice(0,480) : '';

// Acknowledgments are private Center replies. Never pass arbitrary reply
// fields to a tool, or accept a diagnostic for a different source revision.
// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
function validToolReply(name,value) {
  const fields = (row,keys) => row && typeof row === 'object' && !Array.isArray(row) &&
    paths(row).every(key => keys.includes(key));
  const flat = (row,keys) => fields(row,keys) &&
    Object.values(row).every(item => ['string','number','boolean'].includes(typeof item));
  const rows = (data,check) => Array.isArray(data) && data.every(check);
  const string = item => typeof item === 'string';
  if (fields(value,['error']) && string(value.error)) return true;
  if (fields(value,['status','message']) && value.status === 'waiting' && string(value.message)) return true;
  if (name === 'read_project') {
    if (fields(value,['module','exports'])) return string(value.module) && rows(value.exports,string);
    if (fields(value,['modules','capabilities'])) return rows(value.modules,string) &&
      rows(value.capabilities,row => flat(row,['id','name','status']));
    return fields(value,['id','status','usage','example']) && string(value.id) && string(value.status) &&
      (value.usage === undefined || string(value.usage)) &&
      (value.example === undefined || flat(value.example,['script','template']));
  }
  if (name === 'find_points') return typeof value?.more === 'boolean' && (
    (fields(value,['more','sources']) && rows(value.sources,row => flat(row,['name','projectName','realtime','history']))) ||
    (fields(value,['more','points']) && rows(value.points,row => flat(row,['source','tag','group','label','type','unit','ambiguous']))));
  return name === 'edit_draft' && flat(value,['status','alias','type','unit','readHistory']) &&
    value.status === 'proposed' && string(value.alias);
}

// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
function readAck(job,seq,revision,frame,feedback) {
  // end
  if (frame.type === 'tool') {
    const {tool,...receipt} = job;
    check(tool?.name === frame.name && typeof tool.text === 'string' && Buffer.byteLength(tool.text) <= 65536 &&
      paths(tool).every(key => key === 'name' || key === 'text'),'selection');
    // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
    readAck(receipt,seq,revision,{type:'inspect'},feedback);
    // end
    const result = JSON.parse(tool.text);
    check(validToolReply(frame.name,result),'selection');
    return result;
  }
  // end
  const {build,runtime,verification} = job.diagnostics ?? {};
  check(job.seq === seq && job.revision === revision &&
    paths(job).every(key => ['command','owner','runId','attempt','seq','revision','diagnostics'].includes(key)) &&
    [build,runtime,verification].every(row => row?.revision === revision) &&
    ['idle','pending','compiled','failed'].includes(build.status) &&
    ['unchecked','passed','failed'].includes(runtime.status),'selection');
  // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
  const result = {
    // end
    build:{revision,status:build.status,issues:(Array.isArray(build.issues) ? build.issues : []).slice(0,12)
      .map(row => ({file:issue(row?.file),line:Number.isSafeInteger(row?.line) ? row.line : 0,
        message:issue(row?.message)}))},
    runtime:{revision,status:runtime.status,errors:(Array.isArray(runtime.errors) ? runtime.errors : [])
      .slice(0,12).map(issue)},
  };
  // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
  feedback.observe(result.build);
  return result;
  // end
}

// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
function streamFrames(lease,stream,controller,feedback) {
  // end
  const {signal} = controller;
  let seq = 0, tail = Promise.resolve();
  function enqueue(task) {
    const promise = tail.then(async () => {
      signal.throwIfAborted();
      return task();
    });
    tail = promise.catch(() => {});
    return promise;
  }
  async function send(frame,revision) {
    signal.throwIfAborted();
    const current = ++seq;
    const ack = new Promise(resolve => {
      lease.ack = job => {
        // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
        // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
        const receipt = readAck(job,current,revision,frame,feedback);
        // end
        // end
        delete lease.ack;
        resolve(receipt);
      };
    });
    const timeout = setTimeout(() => controller.abort('timeout'),35000);
    try {
      stream.write({seq:current,...frame});
      return await cancellable(() => ack,signal);
    } finally {
      clearTimeout(timeout);
      delete lease.ack;
    }
  }
  return {send,enqueue,drain:() => tail,end:(error,cleanup) =>
    ({seq:seq+1,type:'end',ok:!error,cleanup,...(error && {error})})};
}

async function privateFolder(path) {
  const info = await lstat(path);
  check(info.isDirectory() && info.uid === process.getuid() && (info.mode & 0o7777) === 0o700 &&
    await realpath(path) === path,'selection');
}

async function prepare(job,home,state,problem,signal) {
  // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
  const {attempt,prompt,files,kf,...checkJob} = job;
  if (kf !== undefined) check(kf && typeof kf.points === 'boolean' && typeof kf.discussion === 'boolean' &&
    (paths(kf).length === 2 || (paths(kf).length === 3 && kf.login === true && kf.discussion && !kf.points)),'selection');
  // end
  check(typeof prompt === 'string' && prompt.trim() && Buffer.byteLength(prompt) <= 64000 &&
    files && typeof files === 'object','selection');
  const checked = await inspectStudioSlot({job:{...checkJob,command:'studio-check'},home,state,problem,signal});
  check(!job.sessionId || checked.session === 'present','session');
  validateRunFiles(files);
  await privateFolder(home);
  const parent = join(home,'kf-studio');
  await mkdir(parent,{recursive:true,mode:0o700});
  await privateFolder(parent);
  signal.throwIfAborted();
  // A fixed logical path lets the CLI find its own transcript on resume.
  // Never reuse bytes from a former process. An orphaned directory blocks
  // that task until its ownership has been established outside this request.
  const key = digest([job.fingerprint,job.runId]);
  const path = join(parent,'work-'+key);
  try {
    await writeFile(join(parent,'sent-'+digest([job.runId,attempt])),'',{flag:'wx',mode:0o600});
  } catch (error) {
    if (error.code === 'EEXIST') throw Error('selection');
    throw error;
  }
  return createRunWorkspace(path,files);
}

// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
function reportOperation(stream,cwd,event) {
  try {
    if (!stream.activity) return;
    if (event.tool_name==='Glob') return stream.activity({kind:'search'});
    if (!tools.includes(event.tool_name)) return;
    const file = relative(cwd,resolve(cwd,event.tool_input.file_path)).split(sep).join('/');
    if (file.length<=180 && validSourcePath(file))
      stream.activity({kind:event.tool_name.toLowerCase(),file});
  } catch { /* Reporting must not change the authorization result. */ }
}

// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
function nativeOptions(options,checkpoint,barrier,studioTools,stream,cwd,progress,hint) {
  // end
  // end
  const canUse = name => !['Write','Edit'].includes(name) || studioTools.canWrite();
  const native = tools.filter(canUse);
  const allowed = [...native,preview,...studioTools.definitions.map(tool => 'mcp__kf__'+tool.name)];
  // end
  const authorize = options.hooks.PreToolUse[0].hooks[0];
  const pre = async (event,id) => {
    await barrier();
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    if (allowed.includes(event?.tool_name) && canUse(event?.tool_name)) {
      const result = await authorize(event,id);
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      if (result && !result.decision && !result.hookSpecificOutput) {
        progress.flush();
        reportOperation(stream,cwd,event);
      }
      // end
      return result;
    }
    // end
    // end
    return {decision:'block',hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'deny'}};
  };
  // Tool control frames can bypass the SDK message iterator. Keep the
  // next tool behind the Center's durable checkpoint, including on edits
  // that have not yet produced their regular user/result event.
  // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
  const post = async event => {
    const revision = await checkpoint();
    if (!studioTools.canWrite() || event?.tool_name===preview) return {};
    try {
      const additionalContext = hint(revision);
      if (additionalContext) return {hookSpecificOutput:{hookEventName:'PostToolUse',additionalContext}};
    } catch { /* The write already succeeded. Keep tool results unchanged. */ }
    return {};
  };
  // end
  // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
  return {...options,tools:native,allowedTools:allowed,
    // end
    hooks:{PreToolUse:[{hooks:[pre]}],PostToolUse:[{hooks:[post]}]},
    env:{CODEBUDDY_MAX_RETRIES:'0',CODEBUDDY_MODEL_401_MAX_RETRIES:'0',CODEBUDDY_RETRY_WATCHDOG:'0',
      CODEBUDDY_DISABLE_AUTO_MEMORY:'1',CODEBUDDY_CODE_DISABLE_BACKGROUND_TASKS:'1',DISABLE_AUTOUPDATER:'1'}};
}

// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
// Export only final user-facing text. Never serialize SDK envelopes, tool
// requests, transcripts, or thinking blocks as chat messages.
function collectReply() {
  let last = '',result = '',userId;
  return {
    account(id) { userId = id == null ? '' : String(id); },
    read(row) {
      if (row.isReplay) return;
      if (row.type === 'user') last = '';
      if (row.type === 'assistant') {
        const content = row.message?.content;
        last = typeof content === 'string' ? content : '';
        if (Array.isArray(content) && !content.some(part => /tool|function/.test(part?.type)))
          last = content.filter(part => part?.type === 'text' && typeof part.text === 'string')
            .map(part => part.text).join('\n');
      }
      if (row.type === 'result' && row.subtype === 'success' && !row.is_error)
        result = typeof row.result === 'string' && row.result.trim() ? row.result : last;
    },
    text(privateValues,value = result) {
      const input = value.slice(0,32768).replace(/\r\n?/g,'\n')
        .replace(/[\x00-\x08\x0b-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'')
        .replace(/<(think|thinking|analysis|reasoning)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,'');
      if (/-----BEGIN [A-Z ]*PRIVATE KEY|<\/?(?:think|thinking|analysis|reasoning|tool[_-]?(?:calls?|use|result|input))\b|"(?:tool_(?:use|input|result|calls?)|function_call|kf_action)"\s*[:,}]|<<<KF_SOURCE|<[^>\n]*DSML/i.test(input))
        return '';
      const hidden = [...privateValues,userId && !/^\d{1,5}$/.test(userId) && userId].filter(Boolean);
      const credential = /\b(?:bearer|basic)\s+\S+|(?:authorization|cookie|password|passwd|api[-_ ]?key|access[-_ ]?key|token|secret|凭据|令牌|密钥|密码)["'\s]*[:=：]|(?:sk-|gh[pousr]_|github_pat_|AKIA|eyJ)[\w.-]{10,}|:\/\/[^/\s]+:[^/\s]+@/i;
      const hostPath = /file:\/\/|(?:^|[^\w.])(?:\/(?:home|root|tmp|private|run|var|Users|etc|opt|proc|usr|mnt|srv|dev)\/|[a-z]:[\\/]|~\/)|\.codebuddy|\.workbuddy|kf-studio\/|\$HOME\b/i;
      const text = input.split('\n').filter(line => !credential.test(line) && !hostPath.test(line) &&
        !hidden.some(value => line.includes(value)))
        .join('\n').trim();
      return text.length <= 8192 ? text : text.slice(0,8191).replace(/[\ud800-\udbff]$/,'')+'…';
    },
  };
}
// end

// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
function createStudioTools(kf,z,send,clean) {
  const definitions = [];
  if (!kf) return {definitions,canWrite:() => true};
  let waiting = false;
  const canWrite = () => !kf.discussion && !waiting;
  const response = value => ({content:[{type:'text',text:JSON.stringify(value)}],...(value.error && {isError:true})});
  function register(name,description,schema) {
    definitions.push({name,description,schema,async invoke(args) {
      if (waiting) return response({status:'waiting',message:'请结束本轮，等待用户答复。'});
      if (name === 'ask_user' && [args.question,...(args.choices ?? [])].some(value =>
        typeof value !== 'string' || clean(value) !== value.trim()))
        return response({error:'请使用纯文本提问，移除本机路径和敏感信息。'});
      const result = await send(name,args);
      if (name === 'ask_user' && result.status === 'waiting') waiting = true;
      return response(result);
    }});
  }
  const optional = (size = 300) => z.string().max(size).optional();
  register('read_project','按 capability 查询 KF 客户端公开能力。list 列出清单，传能力 id 取示例，传模块名取导出。',
    {capability:optional(128)});
  register('ask_user','仅需用户决策时提问。问题提交后结束本轮，等待用户下一轮回答。',{
    kind:z.enum(['choice','confirm','permission']),question:z.string().min(1).max(2000),
    choices:z.array(z.string().min(1).max(240)).max(6).optional(),operation:z.literal('edit_draft').optional(),
  });
  if (kf.points) {
    register('find_points','只查授权点表元数据，空 query 查可用来源。历史查询请指明 history。',{
      query:optional(120),source:optional(),history:z.boolean().optional(),
    });
    if (!kf.discussion) register('edit_draft','仅为用户指定的真实 KF 点位提议工程绑定。按返回的 alias 编写页面，待工作台复核。',{
      bind:z.object({name:z.string().min(1).max(300),source:optional(),type:optional(),unit:optional(),
        history:z.boolean().optional()}).strict(),
    });
  }
  // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
  const guide = '\n用 read_project 查公开接口和示例。按用户需求工作，模拟数据任务不查真实点位。遇到必须确认的歧义才用 ask_user，提问后结束本轮。' +
    (kf.discussion ? '' : '\n可根据工具结果中的编译反馈自主修复。遇到有价值的进展或问题时可以简短告诉用户，无需停下等待。') +
    // end
    (kf.login ? '\n本轮只给出登录页静态模板答复，不直接写入工程。' :
      kf.discussion ? '\n本轮只讨论，不修改工程，不申请绑定。' : kf.points ?
      '\n真实绑点先用 find_points 查目录和 edit_draft 的 bind 提案，保留零值与坏质量提示，不编造点位和读数。' : '');
  return {definitions,canWrite,guide};
}
// end

// CLI 2.191.1 uses a system event with cumulative credits in total
// and token counts in total.usage. Only the requested fields are lifted.
// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
function channel(client,subject,model,abort,reply,progress) {
  // end
  // end
  return {
    connect:() => client.connect?.(),
    async accountInfo() {
      const account = await client.accountInfo();
      if (!account?.userId || hash(String(account.userId)) !== subject) abort('login');
      // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
      reply.account(account?.userId);
      // end
      return account;
    },
    async supportedModels() {
      const rows = await client.supportedModels();
      try { assertModelAvailable(accountModels(rows),model); }
      catch { abort('model'); }
      return rows;
    },
    interrupt:() => client.interrupt?.(),return:() => client.return?.(),
    async *[Symbol.asyncIterator]() {
      const key = 'codebuddy.ai/turnUsage';
      for await (const row of client) {
        // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
        reply.read(row);
        // end
        const sample = row._meta?.[key];
        // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
        if (!sample?.total?.usage || row.isReplay) yield row;
        else {
          const {input_tokens,output_tokens,cache_read_input_tokens,cache_creation_input_tokens} = sample.total.usage;
          const total = {input_tokens,output_tokens,cache_read_input_tokens,cache_creation_input_tokens,...sample.total};
          yield {...row,_meta:{...row._meta,[key]:{...sample,total}}};
        }
        // The consumer has now checked the session and model for this item.
        progress.read(row);
        // end
      }
    },
  };
}

async function confirmed(children) {
  let timeout;
  try {
    const result = await Promise.race([Promise.all(children),
      new Promise(resolve => { timeout = setTimeout(() => resolve(null),5200); })]);
    return !!result && result.every(value => value === 'closed');
  } finally { clearTimeout(timeout); }
}

export async function runStudio({job,home,state,problem,openStudio,lease,stream,controller}) {
  const {runId,attempt,sessionId,model,prompt,fingerprint} = job;
  const {signal} = controller;
  // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  const feedback = createCompileFeedback({initialPrompt:prompt,initialFiles:job.files});
  // end
  const frames = streamFrames(lease,stream,controller,feedback);
  // end
  // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
  const reply = collectReply();
  // end
  const children = [];
  let workspace,temp,opened = false,closed = false,error;
  let files = job.files, session = sessionId, ledger = {};
  // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
  let studioTools;
  const clean = text => reply.text([home,process.env.HOME,session,runId,attempt,job.owner,job.bindingTag,
    fingerprint,state.subject],text);
  // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
  const progress = createNativeProgress({model,getSession:()=>session,clean,emit:entry=>{
    if (!closed && !signal.aborted && session) stream.activity?.(entry);
  }});
  // end
  // end
  const sessionHooks = () => workBuddySessionHooks({home,runId,preflight:{fingerprint,executable:false}});
  const checkpoint = () => frames.enqueue(async () => {
    let next;
    try { next = await workspace.read(); }
    catch { controller.abort('tool'); throw Error('tool'); }
    const changes = {};
    for (const path of new Set([...paths(files),...paths(next)]))
      if (files[path] !== next[path]) changes[path] = next[path] ?? null;
    const revision = version(next);
    if (paths(changes).length) {
      // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
      check(studioTools.canWrite(),'tool');
      // end
      check(session,'session');
      await frames.send({type:'changes',changes},revision);
      files = next;
    }
    return revision;
  });
  const inspect = () => frames.enqueue(() => frames.send({type:'inspect'},version(files)));
  const sendSession = id => frames.enqueue(async () => {
    check(typeof id === 'string' && uuid.test(id) && (!session || session === id),'session');
    await frames.send({type:'session',sessionId:id},version(files));
    session = id;
  });
  try {
    home = await realpath(home);
    workspace = await prepare(job,home,state,problem,signal);
    signal.throwIfAborted();
    const {cwd} = workspace;
    temp = await mkdtemp(join(home,'kf-studio','tmp-'));
    const sdk = await openStudio({cwd,home,temp});
    check(['query','tool','createSdkMcpServer'].every(key => typeof sdk?.[key] === 'function'));
    signal.throwIfAborted();
    const hooks = sessionHooks();
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    studioTools = createStudioTools(job.kf,sdk.z,async (name,args) => {
      await checkpoint();
      return frames.enqueue(() => {
        check(session,'session');
        const revision = version(files);
        return frames.send({type:'tool',name,args,revision},revision);
      });
    },clean);
    // end
    const transport = {...hooks,tool:sdk.tool,createSdkMcpServer:sdk.createSdkMcpServer,
      query(input) {
        signal.throwIfAborted();
        check(!opened);
        opened = true;
        const abort = reason => controller.abort(reason);
        // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
        // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
        // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
        const client = sdk.query({...input,abort,options:nativeOptions(input.options,checkpoint,frames.drain,
          studioTools,stream,cwd,progress,revision=>feedback.take(revision,files))});
        // end
        // end
        // end
        check(children.length > 0,'cleanup');
        // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
        // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
        return channel(client,state.subject,model,abort,reply,progress);
        // end
        // end
      }};
    const engine = createWorkBuddyEngine({transport,model,expectedAccountDigest:state.subject});
    if (sessionId) await sendSession(sessionId);
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    const context = {signal,cwd,prompt,runId,attempt,sessionId,checkpoint,inspect,inspectLatest:inspect,studioTools,
      // end
      session:sendSession,maxOutputBytes:4194304,
      lifecycle:{track(promise) {
        check(!closed && !signal.aborted);
        children.push(Promise.resolve(promise).catch(() => 'cleanup'));
      }},
      usage:usage => frames.enqueue(async () => {
        ledger = recordUsage(ledger,usage);
        await frames.send({type:'usage',usage:{requestId:usage.requestId,
          ...ledger['request-'+usage.requestId]}},version(files));
      }),
    };
    await cancellable(() => sessionId ? engine.resume(context) : engine.start(context),signal);
  } catch (failure) {
    error = failures.has(failure?.message) ? failure.message : 'failed';
  } finally {
    closed = true;
  }
  const cleanup = (!opened || children.length > 0) && await confirmed(children);
  if (!cleanup) return frames.end('cleanup',false);
  await frames.drain();
  try {
    if (!signal.aborted && workspace && opened) await checkpoint();
    if (!signal.aborted && !error) {
      check(session && await sessionHooks().hasSession(session,signal) === true,'session');
      const usage = totalUsage(ledger);
      check(usage.requests && usage.credits != null && !usage.pending,'usage');
    }
  } catch (failure) {
    error = failures.has(failure?.message) ? failure.message : 'failed';
  }
  if (workspace) {
    try {
      await rm(workspace.cwd,{recursive:true,force:true,maxRetries:2});
      if (temp) await rm(temp,{recursive:true,force:true,maxRetries:2});
    }
    catch { return frames.end('cleanup',false); }
  }
  if (signal.aborted) error = failures.has(signal.reason) ? signal.reason : 'cancel';
  // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
  const terminal = frames.end(error,true);
  if (terminal.ok) {
    const text = clean();
    if (text) terminal.reply = text;
  }
  return terminal;
  // end
}
// end
