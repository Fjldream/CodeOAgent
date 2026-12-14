// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,readdirSync,statSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {ModelDocumentError} from './chat.mjs';
import {atomicJson,ClientError} from './project-store.mjs';

const tasks = new Map();
const idPattern = /^[0-9a-f]{32}$/;
const validId = value=>typeof value==='string' && idPattern.test(value);
const digest = data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const nonce = ()=>randomUUID().replaceAll('-','');
const keys = ['input','output','reasoning','cacheRead','cacheWrite'];
const count = value=>Number.isSafeInteger(value) && value>=0 ? value : 0;
const amount = value=>Number.isFinite(value) && value>=0;
const roundMoney = value=>Math.round(value*1e10)/1e10;
const day = 86400000;
const cacheLifetime = 7*day;

function setting(value,fallback,integer=true) {
  if (value===undefined || value==='') return fallback;
  const n = Number(value);
  if (!(n>0 && Number.isFinite(n)) || (integer && !Number.isSafeInteger(n)))
    throw new ClientError(503,'任务并发或预算配置无效，请联系管理员。');
  return n;
}

// Rates are per million tokens. A provider cost of zero may simply mean the custom provider has no price list.
function policy(env,model) {
  const currency = env.KF_AI_TASK_CURRENCY || 'USD';
  let rates;
  try {
    const table = JSON.parse(env.KF_AI_TASK_PRICES || '{}');
    if (!['CNY','USD'].includes(currency) || !table || typeof table!=='object' || Array.isArray(table)) throw Error();
    if (Object.hasOwn(table,model)) {
      rates = table[model];
      if (!rates || !amount(rates.input) || !amount(rates.output) ||
          keys.some(key=>rates[key]!==undefined && !amount(rates[key]))) throw Error();
    }
  } catch { throw new ClientError(503,'任务计价配置无效，请核对模型费率。'); }
  return {currency,rates,limit:setting(env.KF_AI_TASK_CONCURRENCY,4),
    tokenStep:setting(env.KF_AI_TASK_TOKEN_BUDGET,250000),
    costStep:setting(env.KF_AI_TASK_COST_BUDGET,undefined,false)};
}

function account(state,part,rates) {
  const tokens = part.tokens || {};
  const usage = state.usage;
  const delta = {input:count(tokens.input),output:count(tokens.output),reasoning:count(tokens.reasoning),
    cacheRead:count(tokens.cache?.read),cacheWrite:count(tokens.cache?.write)};
  const total = Object.values(delta).reduce((sum,value)=>sum+value,0);
  const known = total>0;
  for (const key of keys) usage[key] += delta[key];
  usage.total += known ? total : count(tokens.total);
  if (!known) {
    usage.missing++;
    if (!count(tokens.total)) state.unknownTokens = true;
  }
  let cost;
  if (amount(part.cost) && part.cost>0 && usage.currency==='USD') cost=part.cost;
  else if (known && rates) {
    const prices = {reasoning:rates.output,cacheRead:rates.input,cacheWrite:rates.input,...rates};
    cost = keys.reduce((n,key)=>n+delta[key]*prices[key],0)/1e6;
    usage.estimated = true;
  }
  if (!amount(cost)) usage.unpriced++;
  else usage.cost = roundMoney((usage.cost || 0)+cost);
}

function atLimit({usage,unknownApproved,unknownTokens}) {
  return unknownTokens || usage.total>=usage.tokenBudget || (usage.costBudget &&
    (usage.cost>=usage.costBudget || usage.unpriced+usage.missing>unknownApproved));
}

function read(path) {
  try { return JSON.parse(readFileSync(path,'utf8')); }
  catch (error) {
    if (error.code!=='ENOENT') throw new ClientError(503,'任务用量记录无法读取，请先核对原任务。');
  }
}

// Only discard the short-lived response cache. A permanent fingerprint prevents silent recharging on expiry.
function prune(folder) {
  const oldest = Date.now()-cacheLifetime;
  const sweep = join(folder,'.last-sweep');
  try {
    if (read(sweep)?.time>Date.now()-day) return;
    for (const file of readdirSync(folder)) {
      if (!/^[a-f0-9]{32}-[a-f0-9]{64}\.reply$/.test(file)) continue;
      const path = join(folder,file);
      if (statSync(path).mtimeMs<oldest) unlinkSync(path);
    }
    atomicJson(sweep,{time:Date.now()});
  } catch { /* A later task can retry cache cleanup. */ }
}

function pauseError(usage,message) {
  const {pause} = usage;
  const status = pause==='budget' ? 402 : pause==='interrupted' ? 503 : 429;
  return Object.assign(new ClientError(status,message),{taskPause:pause,usage:{...usage}});
}

export function taskIdentity(input) {
  const meter = input.taskMeter;
  if (meter!==undefined && (!validId(meter?.id) ||
      (meter.continueFrom!==undefined && !validId(meter.continueFrom))))
    throw new ClientError(400,'任务用量编号无效。');
  return meter?.id || input.workspace?.taskId;
}

function empty(id,settings) {
  const {currency,tokenStep,costStep} = settings;
  return {id,stage:'prepare',calls:0,missing:0,unpriced:0,input:0,output:0,reasoning:0,cacheRead:0,cacheWrite:0,
    total:0,cost:null,currency,tokenStep,tokenBudget:tokenStep,...(costStep && {costStep,costBudget:costStep})};
}

function meterFor(folder,id,settings) {
  const path = join(folder,id+'.json');
  mkdirSync(folder,{recursive:true,mode:0o700});
  const state = read(path) || {usage:empty(id,settings),active:{},completed:{},receipts:{},unknownApproved:0};
  const {usage} = state;
  if (!usage || usage.id!==id || usage.currency!==settings.currency || !state.active || !state.completed || !state.receipts)
    throw new ClientError(409,'任务用量记录或计价币种已变化，请先核对原任务。');
  const persist = ()=>atomicJson(path,state);
  const messages = {
    budget:'本任务已到预算上限或缺少完整用量，已保留进度。请核对后决定是否追加预算。',
    'rate-limit':'模型服务暂时限制请求，已保留进度，请稍后继续。',
    interrupted:'上次请求未收到完整结果，进度已保留。请核对费用后决定是否重试。',
  };
  function pause(reason,seconds) {
    usage.pause = reason;
    usage.pauseId = nonce();
    if (reason==='rate-limit') usage.retryAt=Date.now()+1000*Math.max(1,Math.ceil(seconds || 30));
    persist();
    return pauseError(usage,messages[reason]);
  }
  // There is no live owner when a ledger is opened. Never assume an unfinished upstream request was free.
  if (Object.keys(state.active).length) {
    for (const pending of Object.values(state.active)) if (!pending.hasReceipt) usage.missing++;
    state.active = {};
    if (!usage.pause) pause('interrupted');
    else persist();
  }
  prune(folder);

  function check(continueFrom) {
    if (usage.pause) {
      const ready = usage.pause==='rate-limit' ? Date.now()>=usage.retryAt : continueFrom===usage.pauseId;
      if (!ready) throw pauseError(usage,messages[usage.pause]);
      if (usage.pause==='budget') {
        usage.tokenBudget = usage.total+usage.tokenStep;
        if (usage.costStep) usage.costBudget = roundMoney((usage.cost || 0)+usage.costStep);
        state.unknownTokens = false;
        state.unknownApproved = usage.unpriced+usage.missing;
      }
      delete usage.pause;
      delete usage.pauseId;
      delete usage.retryAt;
      persist();
    }
    // Stop at a model boundary so that the previous file can be verified and checkpointed first.
    if (atLimit(state)) throw pause('budget');
  }

  function wrap(model,input,onDelta) {
    const notify = ()=>onDelta?.('',{activity:'task-usage',usage:{...usage}});
    const requestId = digest([input.revision,input.modelSelection,input.file,input.referenceId,input.selection,
      input.message,input.workspace?.taskId,input.workspace?.supplements,input.conversation?.topic,input.conversation?.response,
      input.projectMemory,input.decisions,input.range]);
    const occurrences = new Map();
    return async args=>{
      if (usage.pause && usage.pause!=='rate-limit' && input.taskMeter?.continueFrom===usage.pauseId)
        check(input.taskMeter.continueFrom);
      const stage = args.stage || 'patch';
      const dialogue = args.dialogue;
      const hash = digest([requestId,dialogue ? [stage,dialogue.input.conversation,dialogue.files,args.projectMemory] : args]);
      const index = occurrences.get(hash) || 0;
      occurrences.set(hash,index+1);
      const key = digest([hash,index]);
      const file = join(folder,id+'-'+key+'.reply');
      if (state.completed[key]) {
        const stamp = state.completed[key];
        const cached = read(file);
        if (!cached || statSync(file).mtimeMs<Date.now()-cacheLifetime || digest(cached)!==(stamp.invalid || stamp))
          throw new ClientError(410,'已计量的步骤回执已过期或损坏，未重新请求模型。请从保留的草稿继续。');
        notify();
        if (stamp.invalid)
          throw Object.assign(new ModelDocumentError(cached.message),{modelReceipt:cached.modelReceipt});
        return cached;
      }
      usage.stage = stage;
      usage.file = args.file || input.file;
      check(input.taskMeter?.continueFrom);
      const call = nonce();
      const pending = {hasReceipt:false};
      state.active[call] = pending;
      usage.calls++;
      persist();
      notify();
      function onUsage(part) {
        if (!part || !state.active[call]) return;
        const receipt = part.id || part.messageID ? digest([part.messageID,part.id]) : undefined;
        if (receipt && state.receipts[receipt]) {
          pending.hasReceipt=true;
          return;
        }
        if (receipt) state.receipts[receipt]=true;
        pending.hasReceipt=true;
        account(state,part,settings.rates);
        // OpenCode can start another tool round without returning to the outer generator.
        if (dialogue && ['tool-calls','tool_calls'].includes(part.reason) &&
            !usage.pause && atLimit(state)) throw pause('budget');
        persist();
        notify();
      }
      let failed;
      try {
        const result = await model({...args,onUsage});
        // Keep only model output, never prompts, model credentials, photos or browser session state.
        if (result && !result.clarification && !result.workspaceResult && !result.bindingPlan) {
          atomicJson(file,result);
          state.completed[key]=digest(result);
        }
        return result;
      } catch (error) {
        failed = error;
        if (usage.pause) throw error;
        // A malformed response was already paid for. Recreate the parser failure to resume
        // the same repair attempt, without transmitting the original prompt again.
        if (!dialogue && error instanceof ModelDocumentError) {
          const failure = {message:error.message,modelReceipt:error.modelReceipt};
          atomicJson(file,failure);
          state.completed[key]={invalid:digest(failure)};
        }
        if (error.status===429 || error.taskPause==='rate-limit')
          throw pause('rate-limit',error.retryAfterSeconds);
        throw error;
      } finally {
        if (!pending.hasReceipt && !failed?.taskPause && failed?.status!==429) usage.missing++;
        delete state.active[call];
        persist();
        notify();
      }
    };
  }
  return {usage,wrap};
}

// Shared by the native and assistant adapters. One slot per logical task, not per observer or nested edit tool.
export async function runMeteredEdit({directory,scope,input,model,modelName,onDelta,env=process.env},run) {
  const id = taskIdentity(input) ?? nonce();
  if (!validId(id)) throw new ClientError(400,'任务编号无效。');
  const owner = digest(scope.slice(0,-1));
  const folder = join(directory,'task-meters',digest(scope));
  const key = join(folder,id);
  const settings = policy(env,modelName || input.modelSelection?.id || env.KF_MODEL_ID);
  const linked = input.workspace?.taskId;
  let task = tasks.get(key);
  if (task ? !linked || task.linked!==linked : tasks.size>=settings.limit || [...tasks.values()].some(row=>row.owner===owner)) {
    const saved = task?.meter.usage || read(join(folder,id+'.json'))?.usage;
    throw pauseError({...saved || empty(id,settings),pause:'busy'},'当前账号或服务的并发任务已满，请稍后继续。');
  }
  if (!task) {
    task = {meter:meterFor(folder,id,settings),owner,linked,observers:new Set()};
    tasks.set(key,task);
  }
  const observer = {onDelta};
  task.observers.add(observer);
  const broadcast = (delta,stage)=>{
    for (const listener of task.observers) listener.onDelta?.(delta,stage);
  };
  const meter = task.meter;
  try {
    onDelta?.('',{activity:'task-usage',usage:{...meter.usage}});
    const result = await run(meter.wrap(model,input,broadcast));
    return {...result,usage:{...meter.usage}};
  } catch (error) {
    if (error instanceof Error) {
      error.usage={...meter.usage};
      if (meter.usage.pause) error.taskPause=meter.usage.pause;
    }
    throw error;
  } finally {
    task.observers.delete(observer);
    if (!task.observers.size) tasks.delete(key);
  }
}
// end
