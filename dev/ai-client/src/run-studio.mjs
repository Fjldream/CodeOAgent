// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
import {request} from 'node:http';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {inspectStudioAccess} from '../workbuddy/studio-access.mjs';
import {ClientError} from './project-store.mjs';
import {editTransferLimit} from './project-assets.mjs';
import {createRunCore} from './run-core.mjs';
import {EngineProcessError} from './run-process.mjs';
import {workerCall} from './workbuddy-provider.mjs';
import {creditThreshold} from './run-engine.mjs';
// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
import {createStudioTools} from './run-studio-tools.mjs';
// end

const model = 'deepseek-v4.1-flash';
const policy = Object.freeze({
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  // modified by jinlong.feng at 2026-12-18 智能客户端取消开发总时限
  requireCreditReceipt:true,concurrency:4,idleMs:120000,
  // end
  // end
  previewMs:30000,maxOutputBytes:4194304,
});
const sessionPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const failureTypes = new Set(['login','selection','busy','credits','session','model','timeout',
  'limit','cancel','failed','tool','usage','cleanup']);

function check(value) {
  if (!value) throw new EngineProcessError('protocol');
}

function unavailable(error) {
  if (error instanceof ClientError) return error;
  const issues = {
    policy:'管理员尚未开放智能客户端的 WorkBuddy 个人账号权限。',
    slot:'请先在工作台连接个人 WorkBuddy 账号，再提交开发任务。',
    binding:'WorkBuddy 绑定已失效，请重新连接个人账号。',
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    selection:'所选模型不可用或已失效，请刷新 WorkBuddy 模型列表后重新选择。',
    // end
    changed:'账号、授权或模型发生变化，无法使用原会话续改。',
    session:'找不到原 WorkBuddy 会话，已保留工作稿，没有重新发送需求。',
    project:'当前账号没有此工程的开发权限。',
  };
  return new ClientError(error?.code === 'project' || error?.code === 'policy' ? 403 : 409,
    Object.hasOwn(issues,error?.code) ? issues[error.code] : '无法核对 WorkBuddy 账号，请检查个人绑定和授权。');
}

// The browser cannot choose a worker or a socket. A transport receives only
// the current task's file map, never access to a Center path or KF token.
export function connectStudio(slot,payload,socketPath = '/run/kf-workbuddy-'+slot+'.sock') {
  return new Promise((resolve,reject) => {
    const req = request({socketPath,method:'POST',
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      path:'/studio-run',agent:false,headers:{'Content-Type':'application/json','X-KF-Studio-Activity':'1'}},resolve);
      // end
    req.once('error',reject);
    req.setTimeout(policy.idleMs+5000,() => req.destroy(new Error('timeout')));
    req.end(payload);
  });
}

async function* frames(response) {
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let buffer = '',bytes = 0,seq = 0;
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  let activityBytes = 0,wireBytes = 0;
  const activityLimit = 128*1024;
  // end
  for await (const chunk of response) {
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    wireBytes += chunk.length;
    if (wireBytes > policy.maxOutputBytes+activityLimit) throw new EngineProcessError('output-limit');
    // end
    const parts = (buffer+decoder.decode(chunk,{stream:true})).split('\n');
    buffer = parts.pop();
    for (const part of parts) {
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      const size = Buffer.byteLength(part)+1;
      const frame = JSON.parse(part);
      if (frame?.type==='activity') {
        activityBytes += size;
        if (activityBytes>activityLimit) throw new EngineProcessError('output-limit');
        if (!Object.hasOwn(frame,'seq')) yield frame;
        continue;
      }
      bytes += size;
      if (bytes>policy.maxOutputBytes) throw new EngineProcessError('output-limit');
      // end
      check(frame?.seq === ++seq && typeof frame.type === 'string');
      yield frame;
    }
  }
  check(!buffer && !decoder.decode() && response.complete !== false);
}

// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
async function runSlot(context,access,files,control,open,tools) {
  // end
  const {signal,runId,attempt,sessionId,prompt} = context;
  const {owner,bindingTag,preflight:{slot,model,revision,fingerprint}} = access;
  const key = {owner,runId,attempt};
  const input = JSON.stringify({...key,command:'studio-run',bindingTag,revision,model,
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    fingerprint,sessionId:sessionId ?? null,prompt,files,kf:tools.policy});
    // end
  let release;
  const cleaned = new Promise(resolve => { release = resolve; });
  context.lifecycle.track(cleaned);
  let response,terminal,stopTimeout,stopping = false,confirmed = false;
  let sessionSeen = false,usageSeen = false;
  function stop() {
    if (stopping || terminal) return;
    stopping = true;
    void control(slot,{...key,command:'studio-stop'},AbortSignal.timeout(4500)).catch(() => {});
    stopTimeout = setTimeout(() => response?.destroy(),5500);
    stopTimeout.unref();
  }
  signal.addEventListener('abort',stop,{once:true});
  try {
    if (signal.aborted) {
      confirmed = true;
      signal.throwIfAborted();
    }
    response = await open(slot,input);
    if (response.statusCode !== 200) {
      // Rejection before the worker acquired its exclusive lease.
      confirmed = response.statusCode === 409;
      response.resume();
      throw new EngineProcessError(confirmed ? 'busy' : 'engine');
    }
    // An abort can race with the initial socket write. The slot has taken
    // its lease when it flushes the successful response headers.
    if (signal.aborted && stopping) {
      clearTimeout(stopTimeout);
      stopping = false;
      stop();
    }
    for await (const frame of frames(response)) {
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      if (frame.type==='activity') {
        // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
        if (sessionSeen && !signal.aborted && !terminal && frame.kind==='progress')
          context.activity({kind:'progress',text:frame.text});
        // end
        if (!signal.aborted && !terminal && ['read','write','edit','search'].includes(frame.kind))
          context.activity({kind:frame.kind,file:frame.file});
        continue;
      }
      // end
      check(!terminal);
      if (frame.type === 'end') {
        check(typeof frame.ok === 'boolean' && typeof frame.cleanup === 'boolean');
        terminal = frame;
        continue;
      }
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      // A cumulative usage frame may already be in the socket when stop
      // arrives. Keep that lower bound. No edits or ACKs after cancellation.
      if (signal.aborted && frame.type !== 'usage') continue;
      // end
      try {
        // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
        let tool;
        // end
        if (frame.type === 'session') {
          check(!sessionSeen && typeof frame.sessionId === 'string' && sessionPattern.test(frame.sessionId) &&
            (!sessionId || sessionId === frame.sessionId));
          await context.session(frame.sessionId);
          sessionSeen = true;
        } else if (frame.type === 'usage') {
          check(typeof frame.usage?.requestId === 'string' && /^[0-9a-f]{64}$/.test(frame.usage.requestId));
          await context.usage(frame.usage);
          usageSeen = true;
        } else if (frame.type === 'changes') {
          // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
          check(sessionSeen && tools.canWrite() && frame.changes && typeof frame.changes === 'object' &&
            !Array.isArray(frame.changes));
          await context.apply(frame.changes);
        } else if (frame.type === 'tool') {
          check(sessionSeen && typeof frame.name === 'string' && frame.args && typeof frame.args === 'object' &&
            !Array.isArray(frame.args) && Buffer.byteLength(JSON.stringify(frame.args)) <= 24576 &&
            frame.revision === (await context.inspectLatest()).build.revision);
          // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
          context.activity({kind:'tool',tool:frame.name});
          const result = await tools.invoke(frame.name,frame.args);
          if (result?.error) context.activity({kind:'tool-error',tool:frame.name});
          // end
          const text = JSON.stringify(result);
          tool = {name:frame.name,text:Buffer.byteLength(text) <= 65536 ? text :
            JSON.stringify({error:'目录过大，请缩小查询范围。'})};
          // end
        // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
        } else {
          check(frame.type === 'inspect' && sessionSeen);
          context.activity({kind:'tool',tool:'inspect_preview'});
        }
        // end
        if (signal.aborted) continue;
        // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
        // Piggyback on the normal receipt. A slow compile may still be
        // pending, in which case the next receipt can carry the result.
        const graceMs = frame.type==='changes' ? 120 : frame.type==='inspect' ? 1200 : 0;
        const diagnostics = await context.inspectLatest(graceMs);
        // end
        const ack = await control(slot,{...key,command:'studio-ack',seq:frame.seq,
          // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
          revision:diagnostics.build.revision,diagnostics,...(tool && {tool})},signal);
          // end
        check(ack?.accepted === true);
      } catch (error) {
        // Drain the cleanup receipt even when cancellation raced a write or
        // an acknowledgement. Never acknowledge an uncommitted change.
        if (!signal.aborted) throw error;
      }
    }
    confirmed = terminal?.cleanup === true;
    check(terminal);
    signal.throwIfAborted();
    if (!confirmed || !terminal.ok)
      throw new EngineProcessError(failureTypes.has(terminal.error) ? terminal.error : 'engine');
    check(sessionSeen && usageSeen);
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    if (terminal.reply !== undefined)
      check(typeof terminal.reply === 'string' && terminal.reply.length <= 8192);
    await context.reply(terminal.reply ?? '',tools.receipt());
    // end
  } finally {
    signal.removeEventListener('abort',stop);
    if (!confirmed && response && !terminal) stop();
    clearTimeout(stopTimeout);
    response?.destroy();
    release(confirmed ? 'closed' : 'cleanup');
  }
}

// Read the model catalogue's existing policy and key. Never create bindings,
// change the shared edit provider, or trust account choices from the browser.
function readStudioSettings(directory,env,call) {
  const count = Number(env.KF_WORKBUDDY_SLOTS);
  if (!Number.isInteger(count) || count < 1 || count > 64)
    throw Error('未配置 WorkBuddy 个人账号服务。');
  const key = readFileSync(join(directory,'receipts.key'));
  const sign = data => createHmac('sha256',key).update(JSON.stringify(data)).digest('hex');
  function policy(actor) {
    const file = join(directory,'workbuddy-'+sign(['policy',actor.tenant])+'.json');
    let saved;
    try { saved = JSON.parse(readFileSync(file,'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const enabled = env.KF_WORKBUDDY_ENABLED === 'true';
      saved = {studio:enabled,accountModels:enabled,revision:'1'};
    }
    return {installed:true,studio:saved.studio === true,revision:saved.revision,
      accountModels:(saved.accountModels ?? saved.flash) === true};
  }
  return {directory,count,policy,sign,call};
}

// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
// modified by jinlong.feng at 2026-12-18 智能客户端取消开发总时限
// Retire the old Studio wall clock independently of the P7 credit policy.
// Keep explicit credit budgets, other timeouts and non-Studio records intact.
function studioSavedLimits({engine,engineBinding:binding,limits}) {
  if (engine !== 'workbuddy' || binding?.executable !== false || !Number.isInteger(binding.slot) ||
      binding.slot < 1 || binding.slot > 64 || typeof binding.fingerprint !== 'string' ||
      !/^[a-f0-9]{64}$/.test(binding.fingerprint) || typeof binding.revision !== 'string' ||
      !binding.revision || typeof binding.model !== 'string' || !binding.model ||
      !(binding.modelSelected === true || binding.model === model) || !limits ||
      typeof limits !== 'object' || Array.isArray(limits))
    return limits;
  const saved = {...limits};
  if (saved.durationMs === 600000) delete saved.durationMs;
  if (saved.credits === 10 && saved.creditReserve === 1 && !Object.hasOwn(saved,'requireCreditReceipt')) {
    delete saved.credits;
    delete saved.creditReserve;
  }
  return saved;
}
// end

export function createStudioRuns({directory,env,preview,control = workerCall,open = connectStudio,onError,creditBudget}) {
  const limits = creditBudget === undefined ? policy : {...policy,credits:creditBudget?.credits,
    ...(creditBudget?.creditReserve !== undefined && {creditReserve:creditBudget.creditReserve})};
  // end
  const settings = readStudioSettings(directory,env,control);
  const workbuddy = {
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    savedLimits:studioSavedLimits,
    // end
    supportsSessions:true,
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    async forRun({scope,runId,previous,files,prompt,selection,draftRevision}) {
      if (selection === undefined && previous?.engineBinding?.modelSelected)
        throw new ClientError(409,'请使用原 WorkBuddy 模型继续本次开发。');
      // end
      if (typeof prompt !== 'string' || !prompt.trim() || Buffer.byteLength(prompt)>64000)
        throw new ClientError(400,'请输入不超过 64 KB 的开发需求。');
      if (Buffer.byteLength(JSON.stringify({files,prompt}))+4096>editTransferLimit)
        throw new ClientError(413,'工程和需求合计超过工作进程传输上限。');
      if (previous && (!previous.engineBinding || (!previous.sessionId && previous.engineAttempts)))
        throw new ClientError(409,'无法确认原账号和会话，已保留工作稿。');
      const controller = new AbortController();
      const deadline = setTimeout(() => controller.abort(),30000);
      let access;
      try {
        // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
        // Old tabs never sent a model and only accepted the original fixed
        // one. Never substitute that choice for a rejected catalogue entry.
        access = await inspectStudioAccess(settings,{
          selection,
          runId,readScope:scope.readStudioScope,signal:controller.signal,
          previous:previous?.engineBinding,sessionId:previous?.sessionId ?? null,
        },{legacyModel:model});
        // end
      } catch (error) { throw unavailable(error); }
      finally { clearTimeout(deadline); }
      let checkedAt = Date.now(),refresh;
      const guard = async () => {
        await scope.guard();
        if (Date.now()-checkedAt >= 15000) {
          refresh ??= access.recheck().then(() => { checkedAt = Date.now(); })
            .finally(() => { refresh = undefined; });
          await refresh;
        }
      };
      // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
      const dispatch = context => runSlot(context,access,files,control,open,
        createStudioTools({scope,draftRevision,previous,prompt,access,signal:context.signal}));
      const binding = selection === undefined ? access.preflight : {...access.preflight,modelSelected:true};
      return {binding,guard,engine:{
        // end
        start:dispatch,resume:dispatch,
        hasSession:id => id === previous?.sessionId && sessionPattern.test(id),
      }};
    },
  };
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  const core = createRunCore({engines:{workbuddy},preview,limits,onError});
  // end
  return {
    project:scope => core.project({...scope,runMode:'provider'}),
    capabilities:Object.freeze({engines:Object.freeze(['workbuddy']),simulation:false,mode:'provider',
      // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      credits:limits.credits ?? null,stopAtCredits:creditThreshold(limits),modelName:model,modelSelection:true}),
      // end
      // end
  };
}
// end
