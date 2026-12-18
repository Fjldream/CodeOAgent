// modified by jinlong.feng at 2026-12-17 智能客户端Agent执行架构重构
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {atomicJson,ClientError} from './project-store.mjs';

const digest=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const idValid=value=>typeof value==='string' && /^[0-9a-f]{32}$/.test(value);
const nonNegative=value=>Number.isFinite(value) && value>=0;
const bound=new WeakMap();
const repairs=new WeakMap();

// Called by the trusted tools after a write error or a verified recovery.
// A read, a new plan or a new CLI session never replenishes the allowance.
export function setRepairMode(workspace,active,invalid) {
  repairs.get(workspace)?.(active,invalid);
}

export function releaseRepairs(workspace) {
  repairs.delete(workspace);
}

// A nested tool may borrow the lease for a sub-task. Restore its parent's
// admission controller on exit, and deny late requests outside a generation.
export function controlledGenerator(generate,slot) {
  return Object.assign(async request=>{
    if (!request.callControl) throw new ClientError(409,'任务调用许可缺失，未发送请求。');
    const previous=bound.get(slot);
    bound.set(slot,request.callControl);
    try { return await generate(request); }
    finally {
      if (previous) bound.set(slot,previous);
      else bound.delete(slot);
    }
  },{callRelay:true});
}

export function beginCall(slot,completion) {
  const control=bound.get(slot);
  if (!control) throw new ClientError(409,'任务调用许可已失效，未发送请求。');
  return control.begin(completion);
}

export function initCallLedger(state,settings) {
  const {usage}=state;
  if (!state.callsV2) {
    state.callsV2={entries:[],rejected:0,repair:false,priorPartial:!!usage.workBuddyPartial};
    usage.callLimit=usage.calls+settings.calls;
    usage.repairCalls=0;
    usage.repairLimit=settings.repair;
    if (settings.credits) {
      usage.creditLimit=(usage.workBuddyCredits || 0)+settings.credits;
      state.callsV2.creditStep=settings.credits;
    }
  }
  const ledger=state.callsV2;
  if (!Array.isArray(ledger.entries) || !Number.isSafeInteger(usage.callLimit) ||
      !Number.isSafeInteger(usage.repairLimit) || !Number.isSafeInteger(usage.repairCalls))
    throw new ClientError(503,'任务调用记录不完整，已暂停外发。');
  return ledger;
}

export function extendAllowance(state,settings) {
  const {usage,callsV2}=state;
  if (!callsV2) return;
  if (usage.pause==='budget') {
    if (usage.calls>=usage.callLimit) usage.callLimit+=settings.calls;
    if (usage.creditLimit && (usage.workBuddyCredits || 0)>=usage.creditLimit)
      usage.creditLimit=Number((usage.workBuddyCredits+callsV2.creditStep).toFixed(6));
  }
  if (usage.pause==='stalled') {
    callsV2.rejected=0;
    usage.repairLimit=usage.repairCalls+settings.repair;
  }
}

export function registerRepairs(workspace,state,persist,pause) {
  const {callsV2:ledger,usage}=state;
  const key=digest([workspace.taskId,workspace.runtimeFeedback]);
  let initialized=false;
// modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
  function initialize(diagnostics) {
    if (initialized) return;
    initialized=true;
    // A restored, inspected draft can disprove a stale protocol-only repair flag.
    // An outstanding browser failure still takes precedence over a clean parser.
    const inspected=diagnostics?.status==='passed';
    if (ledger.repairSource===key && !inspected) return;
    ledger.repairSource=key;
    if (!workspace.runtimeFeedback) {
      if (inspected) ledger.repair=false;
      return;
    }
// end
    let report;
    try { report=JSON.parse(workspace.runtimeFeedback); }
    catch { return; }
    // Only confirmed failures require repair. Successful preview hand-offs
    // to a new implementation stage use the ordinary root allowance.
    if (Array.isArray(report?.errors)) ledger.repair=report.errors.length>0;
  }
  repairs.set(workspace,(active,invalid)=>{
    initialize();
// modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
    if (active!=='stalled') ledger.repair=!!active;
// end
    if (invalid) ledger.rejected++;
    else if (!active || invalid===false) ledger.rejected=0;
    if ((active==='stalled' || ledger.rejected>=4) && !usage.pause) pause('stalled');
    else persist();
  });
  return initialize;
}

// The task's sole writer commits each reservation and the corresponding
// observed receipt together with the meter totals. The history is append-only
// except for finalizing the one outstanding reservation.
export function createCallControl({state,input,signal,check,pause,persist,account,notify,stage,attempt,late}) {
  const {usage,callsV2:ledger}=state;
  const workspace=input.workspace;
  const workBuddy=input.modelSelection?.provider==='workbuddy';
  const forced=!!(workspace.repairFile || /repair/.test(stage));
  let closed=false;
  let active;
  function begin(payload) {
    if (closed) throw new ClientError(409,'模型步骤已结束，未再次发送请求。');
    signal?.throwIfAborted();
    check();
    if (active || Object.keys(state.active).length) throw new ClientError(409,'当前请求尚未完成，请等待回执。');
    if (usage.calls>=usage.callLimit || (usage.creditLimit && (usage.workBuddyCredits || 0)>=usage.creditLimit))
      throw pause('budget');
    const repair=forced || ledger.repair;
    if (ledger.rejected>=4) throw pause('stalled');
    if (repair && usage.repairCalls>=usage.repairLimit) {
      usage.pauseCause='repair-limit';
      throw pause('stalled');
    }
    const callId=randomUUID().replaceAll('-','');
    const hash=digest(payload);
    const row={callId,attempt,taskId:workspace.taskId,stage,repair,hash,workBuddy,
      authorization:digest([input.modelSelection,input.workBuddyContext===true]),
      at:Date.now(),state:'running'};
    ledger.entries.push(row);
    usage.calls++;
    if (repair) usage.repairCalls++;
    usage.lastCallAt=row.at;
    usage.callState=row.state;
    state.active[callId]={hasReceipt:false};
    persist();
    const invocation={
      permit:{callId,hash,rejected:ledger.rejected},
      finish(part,code) {
        // After shutdown this closure no longer owns the root. A late
        // receipt is written separately, never over a resumed task's state.
        if (closed && row.state==='unknown' && part) {
          late(row,part);
          return false;
        }
        if (row.state!=='running') return false;
        delete state.active[callId];
        active=undefined;
        row.finishedAt=Date.now();
        if (code==='declined' || code==='not_sent') {
          row.state='rejected';
          if (code==='not_sent') {
            row.dispatched=false;
            usage.calls--;
            if (repair) usage.repairCalls--;
          }
        } else if (!part) {
          row.state='unknown';
          usage.missing++;
          if (workBuddy) usage.workBuddyPartial=true;
        } else {
          addReceipt(usage,row,part,account);
        }
        if (code==='invalid') {
// modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
          // Count the real call and the unsuccessful action. Only draft and
          // preview diagnostics can change the type of the next call.
          row.invalid=true;
          ledger.rejected++;
// end
        }
        usage.callState=row.state;
        if (!usage.pause && (code==='lost' || ['unknown','partial'].includes(row.state))) pause('interrupted');
        else if (!usage.pause && ledger.rejected>=4) pause('stalled');
        else persist();
        notify();
        return true;
      },
    };
    active=invocation;
    notify();
    if (signal?.aborted) {
      invocation.finish(undefined,'not_sent');
      signal.throwIfAborted();
    }
    return invocation;
  }
  return {begin,close() {
    closed=true;
    active?.finish();
  }};
}

export function addReceipt(usage,row,part,account) {
  const known=!row.workBuddy || (part.creditStatus==='known' && nonNegative(part.credits));
  row.state=known ? 'known' : 'partial';
  const before=usage.total, cost=usage.cost || 0,unpriced=usage.unpriced;
  account(part);
  row.tokens=usage.total-before;
  if (usage.unpriced===unpriced) row.cost=Number((usage.cost-cost).toFixed(10));
  if (row.workBuddy && nonNegative(part.credits)) {
    row.credits=part.credits;
    usage.workBuddyCredits=Number(((usage.workBuddyCredits || 0)+part.credits).toFixed(6));
  }
  if (!known) usage.workBuddyPartial=true;
}

// The assistant obtains the grant from the authenticated Center. The proof
// travels only on that hop and is never included in the vendor's prompt.
export function validatePermit(permit,completion) {
  if (!idValid(permit?.callId) || permit.hash!==digest(completion) ||
      !Number.isInteger(permit.rejected) || permit.rejected<0 || permit.rejected>=4)
    throw new ClientError(409,'模型调用许可无效，未发送请求。');
}

// Store no messages, file paths, model output or credentials. A consumed ID
// is never reusable, even after grant renewal or service restart.
export function receiptStore(directory) {
  const folder=join(directory,'workbuddy-receipts');
  function path(owner,id) {
    if (!idValid(id)) throw new ClientError(400,'模型调用编号无效。');
    return join(folder,digest([owner,id])+'.json');
  }
  return {
    consume(owner,permit) {
      const target=path(owner,permit.callId);
      mkdirSync(folder,{recursive:true,mode:0o700});
      const info={callId:permit.callId,at:Date.now(),hash:permit.hash};
      try { writeFileSync(target,JSON.stringify(info),{flag:'wx',mode:0o600}); }
      catch (error) {
        if (error.code==='EEXIST') throw new ClientError(409,'模型调用许可已使用，未重复发送。');
        throw error;
      }
      return (receipt,invalid=false)=>atomicJson(target,{...info,receipt,invalid});
    },
    read(owner,id) {
      try { return JSON.parse(readFileSync(path(owner,id),'utf8')); }
      catch (error) {
        if (error.code==='ENOENT') throw new ClientError(404,'未找到本账号的调用回执。');
        throw error;
      }
    },
  };
}

export function workBuddyPart(row) {
  if (!row) return;
  const tokens=row.tokens || {};
  return {workBuddy:true,credits:row.credits,creditStatus:row.status,
    tokens:{input:tokens.input,output:tokens.output,cache:{read:tokens.cached,write:tokens.cacheWrite}}};
}

// Capture the final usage frame while streaming ordinary OpenAI-compatible
// responses. Missing frames remain unknown. Never persist the buffered body.
export function completionUsage(stream) {
  let buffer='',last;
  function inspect(text) {
    try {
      const usage=JSON.parse(text)?.usage;
      if (!usage || !Number.isSafeInteger(usage.prompt_tokens) || !Number.isSafeInteger(usage.completion_tokens) ||
          usage.prompt_tokens<0 || usage.completion_tokens<0) return;
      const cached=usage.prompt_tokens_details?.cached_tokens;
      const read=Number.isSafeInteger(cached) && cached>=0 && cached<=usage.prompt_tokens ? cached : 0;
      last={tokens:{input:usage.prompt_tokens-read,output:usage.completion_tokens,cache:{read}}};
    } catch { /* Non-usage frames are not receipts. */ }
  }
  return {
    write(chunk) {
      buffer+=Buffer.from(chunk).toString('latin1');
      if (stream) {
        const frames=buffer.split(/\r?\n/);
        buffer=frames.pop();
        for (const frame of frames) if (frame.startsWith('data:')) inspect(frame.slice(5));
      }
      if (buffer.length>8_000_000) buffer='';
    },
    finish() {
      if (!stream) inspect(buffer);
      else if (buffer.startsWith('data:')) inspect(buffer.slice(5));
      return last;
    },
  };
}
// end
