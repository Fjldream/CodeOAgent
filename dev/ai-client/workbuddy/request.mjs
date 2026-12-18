// modified by jinlong.feng at 2026-12-14 WorkBuddy开发态模型接入
import {query,unstable_v2_authenticate,unstable_v2_logout} from '@tencent-ai/agent-sdk';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
// modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择
import {accountModels,assertModelAvailable,verifyReplyModel,officialLogin,instruction,answer,meter} from './protocol.mjs';
// end

const identity = value => value?.userId ? createHash('sha256').update(String(value.userId)).digest('hex') : '';
const send = message => process.send(message);
// modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择
const options = {environment:'internal', cwd:process.cwd(), tools:[], settingSources:[],
// end
  strictMcpConfig:true, persistSession:false, permissionMode:'dontAsk', maxTurns:1,
  thinking:{type:'disabled'},stderr:()=>{}};

// modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
const stopReasons=new Set(['end_turn','max_tokens','stop_sequence','tool_use','pause_turn','refusal','model_context_window_exceeded']);
const parseIssues=new Set(['tool','tool-name','tool-json','tool-json-tail','tool-json-short','tool-json-fields','tool-args','empty']);

function assistantLength(content) {
  if (typeof content==='string') return content.length;
  if (!Array.isArray(content)) return 0;
  return content.reduce((count,part)=>count+(part?.type==='text' && typeof part.text==='string' ? part.text.length : 0),0);
}

// Classify the envelope only. Never copy source, a file name, a request ID,
// a free-form stop reason or exception text into the diagnostic.
function recordMeter(model,updates,receipt,diagnostics,completed) {
  try {
    const text=typeof completed.result==='string' ? completed.result : '';
    const frame=['sdk-error','model-missing','model-mismatch'].includes(diagnostics.parseIssue) ? 'other' :
      /^\s*<<<KF_SOURCE\b/.test(text) ? 'source' :
      /<\s*[｜|]{1,2}\s*DSML\b/i.test(text) ? 'dsml' :
      /(?:^|\n)\s*\{\s*"kf_action"\s*:/.test(text) ? 'json' : 'other';
    const sample={at:new Date().toISOString(),model:/^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,127}$/.test(model)?model:null,
      updates,credits:receipt.credits,status:receipt.status,
      diagnostics:{...diagnostics,frame,hasNewline:/[\r\n]/.test(text),resultChars:text.length}};
    writeFileSync(join(process.env.HOME,'last-meter.json'),JSON.stringify(sample),{mode:0o600});
  } catch { /* Usage diagnostics must not trigger a second paid request. */ }
}
// end

async function probe() {
  const client=query({prompt:(async function*(){})(),options});
  try {
    await client.connect();
    const account=await client.accountInfo();
    const subject=identity(account);
    if (!subject) return {subject:'',models:[]};
    const rows=await client.supportedModels();
// modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择
    return {subject,models:accountModels(rows)};
// end
  } finally {await client.return().catch(()=>{});}
}

async function perform({command,input,expected}) {
  if (command==='logout') {
    await unstable_v2_logout({environment:'internal'});
    if ((await probe()).subject) throw Error('logout');
    return {disconnected:true};
  }
  if (command==='auth') {
    const auth=await unstable_v2_authenticate({
      environment:'internal',timeout:300000,
      onAuthUrl:async({authUrl})=>send({url:officialLogin(authUrl)})
    });
    const status=await probe();
    if (!status.subject || identity(auth.userinfo)!==status.subject) throw Error('login');
    return status;
  }
  if (command==='inspect') return probe();
  if (command!=='run'||!expected) throw Error('input');
  const {systemPrompt,prompt}=instruction(input);
// modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择
  const model=input.model;
  const client=query({prompt,options:{...options,systemPrompt,model}});
// end
  const usage=meter();
  try {
    await client.connect();
    if (identity(await client.accountInfo())!==expected) throw Error('login');
// modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择
    // connect() initializes the SDK. The prompt is sent when iteration starts.
    assertModelAvailable(accountModels(await client.supportedModels()),model);
    const models=new Set();
// end
    // modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
    const diagnostics={assistantChars:0,stopReason:null,parseIssue:null};
    let completed,updates=0,modelIssue;
    // end
    for await(const item of client) {
      usage.observe(item);
      if(item.type==='usage_update'||item.subtype==='usage_update')updates++;
      if (item.type==='assistant' && item.message?.model) models.add(item.message.model);
      // modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
      if (item.type==='assistant') diagnostics.assistantChars+=assistantLength(item.message?.content);
      const reason=item.type==='assistant' ? item.message?.stop_reason :
        item.type==='result' ? item.stop_reason : undefined;
      if (stopReasons.has(reason)) diagnostics.stopReason=reason;
      // end
      if (item.type==='result') {
        // modified by jinlong.feng at 2026-12-15 智能客户端连续对话与工具请求恢复
        if (item.subtype!=='success'||item.is_error) {
          // Drain the remaining SDK usage events before reporting the error.
          completed=item;
          continue;
        }
        // end
// modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择
        // modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
        // Quarantine the whole turn, including any subsequent result.
        // Do not exit the iterator before its final usage event.
        try { verifyReplyModel(models,model); }
        catch { modelIssue=models.size ? 'model-mismatch' : 'model-missing'; }
        // end
// end
        completed=item;
      }
    }
    // The SDK can emit the final turn usage after the text result.
    if(!completed) throw Error('empty');
    const receipt=usage.finish();
    // modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
    const record=()=>recordMeter(model,updates,receipt,diagnostics,completed);
    // end
// modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择
    // modified by jinlong.feng at 2026-12-15 智能客户端连续对话与工具请求恢复
    // Parse after collecting the SDK receipt. Even rejected tool frames can be billed.
    const measured={model,...receipt,tokens:{
      input:completed.usage?.input_tokens || 0,output:completed.usage?.output_tokens || 0,
      cached:completed.usage?.cache_read_input_tokens || 0,
      cacheWrite:completed.usage?.cache_creation_input_tokens || 0}};
    // modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
    if (modelIssue || models.size && (models.size!==1 || !models.has(model))) {
      diagnostics.parseIssue=modelIssue || 'model-mismatch';
      record();
      return {...measured,problem:'mismatch'};
    }
    // end
    if (completed.subtype!=='success'||completed.is_error) {
      // modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
      diagnostics.parseIssue='sdk-error';
      record();
      // end
      const message=String(completed.result||completed.error||'failed');
      const problem=/积分不足|余额不足|insufficient|quota|credit.*(limit|exhaust)|402\b/i.test(message)?'credits':
        /登录|unauthorized|login|unauthenticated|401\b/i.test(message)?'login':
        /too many requests|429\b|限流/i.test(message)?'busy':'failed';
      if (!measured.credits && !completed.usage) throw Error(message);
      return {...measured,problem};
    }
    try { return {...measured,...answer(input,completed.result)}; }
    catch (error) {
      // modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
      diagnostics.parseIssue=parseIssues.has(error.message) ? error.message : 'unknown';
      if (diagnostics.parseIssue==='unknown') throw error;
      // end
      // modified by jinlong.feng at 2026-12-15 智能客户端WorkBuddy源码直传与断点恢复
      return {...measured,problem:error.message,...(error.retryFile && {retryFile:error.retryFile})};
      // end
    } finally {
      // modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
      record();
      // end
    }
    // end
  } finally { await client.return().catch(()=>{}); }
}

process.once('message',async job=>{
  try {send({done:await perform(job)});}
  catch(error) {
    const message=String(error.message);
    const reason=/积分不足|余额不足|insufficient|quota|credit.*(limit|exhaust)|402\b/i.test(message)?'credits':
      /登录|unauthorized|login|unauthenticated|401\b/i.test(message)?'login':
      /too many requests|429\b|限流/i.test(message)?'busy':
// modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择
      // modified by jinlong.feng at 2026-12-15 智能客户端按改稿目标验收与WorkBuddy错误反馈
      ['tool','tool-name','tool-json','tool-args','length','empty','mismatch','image','logout','model','catalog'].includes(message)?message:'failed';
      // end
// end
    send({error:reason});
  }
});
// end
