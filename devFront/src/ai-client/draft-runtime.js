// modified by jinlong.feng at 2026-12-15 智能客户端模型自主改稿与运行反馈
import {newApplicationFile,draftCapacityIssue} from '../../../dev/ai-client/src/project-assets.mjs';
import {pointNamesInFile} from './variable-usage.js';
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
import {diagnosticText} from './candidate-repair.js';
import {checkOutcome,verificationStep} from '../../../dev/ai-client/src/task-contract.mjs';
// end
// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
import {meaningfulSource} from '../../../dev/ai-client/src/task-output.mjs';

// Check the effective point mappings, not the number or order of suggestions.
function bindingVersion(bindings) {
  const variables=(bindings.variables || []).map(row=>JSON.stringify([
    row.ref,row.alias,row.sourceId,row.tag,row.type,row.unit,!!row.readHistory,row.checkOnSave
  ])).sort();
  const sources=(bindings.dataSources || []).map(row=>JSON.stringify([
    row.projectId,row.appId,row.point?.ref,row.history?.ref
  ])).sort();
  return JSON.stringify([variables,sources]);
}

// A preview stage can span many model calls. Bound child creation independently
// of the provider's per-dialogue retry counter. No source goes into the guard.
const maxPendingStages=12;
async function stageVersion(edits,original,bindings) {
  const files=[];
  for (const file of Object.keys(edits).sort()) {
    if (edits[file]===original[file]) continue;
    const source=meaningfulSource(edits[file]);
    if (source!==meaningfulSource(original[file] ?? '')) files.push([file,source]);
  }
  const text=JSON.stringify([files,bindings]);
  if (crypto.subtle) {
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest,0,16),byte=>byte.toString(16).padStart(2,'0')).join('');
  }
  // HTTP workbenches lack Web Crypto. This local hint never authorizes a write.
  let hash=2166136261;
  for (let i=0;i<text.length;i++) hash=Math.imul(hash^text.charCodeAt(i),16777619);
  return text.length.toString(16)+'-'+(hash>>>0).toString(16);
}
// end

const clean=text=>String(text || '运行异常')
  .replace(/(bearer\s+|(?:password|access_token|refresh_token|api[_-]?key)\s*[=:]\s*)[^\s&]+/gi,'$1[已隐藏]')
  .replace(/data:[^\s]+;base64,[\w+/=]+/g,'[资源]').slice(0,750);
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
// Same parent handoff in two tabs must join the same authorized task.
export async function childId(parent) {
  const bytes=/^[a-f0-9]{32}$/.test(parent) && crypto.subtle
    ? new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('kf-preview:'+parent)),0,16)
    : crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
}
// end

// Nothing in a model reply can select another project, a host file or an
// authentication surface. Preview repairs have the same scope as the first edit.
// modified by jinlong.feng at 2026-12-17 智能客户端Agent执行架构重构
export function changes(reply,files) {
// end
  if (!reply.autonomous || !reply.workspaceResult || !reply.file || typeof reply.source!=='string')
    throw Error('工作台收到不匹配的源码回执。');
  const result={};
  for (const [group,existing] of [[reply.updated,true],[reply.files,false]]) {
    for (const [file,source] of Object.entries(group || {})) {
      if (!newApplicationFile(file) || typeof source!=='string' || Object.hasOwn(files,file)!==existing)
        throw Error('回执中的源码路径或版本无效。');
      result[file]=source;
    }
  }
  if (!newApplicationFile(reply.file)) throw Error('目标源码路径无效。');
  if (!Object.hasOwn(result,reply.file) && Object.hasOwn(files,reply.file)) result[reply.file]=reply.source;
  if (result[reply.file]!==reply.source)
    throw Error('候选稿包含未核对的目标文件。');
  const issue=draftCapacityIssue({...files,...result});
  if (issue) throw Error(issue);
  return result;
}

// modified by jinlong.feng at 2026-12-17 智能客户端Agent执行架构重构
export function pointIssues(files,original,bindings,paths) {
// end
  const aliases=new Set((bindings.variables || []).map(p=>p.alias));
  const issues=[];
  for (const file of paths) {
    if (!/\.(vue|js)$/.test(file)) continue;
    const before=Object.hasOwn(original,file) ? pointNamesInFile(original,file) : [];
    for (const alias of pointNamesInFile(files,file)) {
      if (!aliases.has(alias) && !before.includes(alias))
        issues.push({file,message:'未登记的 KF 工程变量「'+alias+'」，请核对可访问点位和绑定。'});
    }
  }
  return issues;
}

// The only automatic probe is a real sandbox boot and the KF point boundary.
// The model can also ask to load the other pages. It receives observations,
// never an instruction to modify a specific file or to reproduce a plan.
// modified by jinlong.feng at 2026-12-16 智能客户端验收收尾与候选稿保护
export async function runDraftPreview({reply,original,edits,candidate,bindings,launch,scan,request,
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
    snapshot,signal,check,step,resuming,pendingSupplement=false,onStage,inspect,recordCheck=()=>{},rootTaskId}) {
// end
  changes(reply,original);
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
  const repeated=new Map();
  async function pauseReview(reason) {
    signal.throwIfAborted();
    check();
    recordCheck('unconfirmed',reason);
    await snapshot([],undefined,reason);
    signal.throwIfAborted();
    throw Object.assign(Error(reason),{name:'PreviewUnconfirmed'});
  }
// end
  // Old clients checkpointed even a successful scan as an outstanding model request.
  // Run the candidate again locally before delivery, never replay that child task.
  // modified by jinlong.feng at 2026-12-16 通用Agent任务规划与分步执行
  let previous=(resuming?.findings?.length || resuming?.amendment || resuming?.taskPlan?.remaining?.length)
    ? resuming : undefined;
// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
  // Only preceding stages are stored. Reattaching an in-flight child reuses
  // its id without consuming another step. A new amendment changes the goal.
  const seen=new Set(!pendingSupplement && Array.isArray(previous?.priorVersions)
    ? previous.priorVersions.slice(-maxPendingStages).filter(item=>typeof item==='string' && item.length<=32) : []);
  let fewestPending=reply.taskPlan?.remaining?.length ?? Infinity;
  if (!pendingSupplement && Number.isSafeInteger(previous?.fewestPending) && previous.fewestPending>0)
    fewestPending=Math.min(fewestPending,previous.fewestPending);
// end
  // end
  let summary='',scanRequested=reply.previewRequested==='pages';
  let handoff=!!reply.previewRequested;
  // end
  for (;;) {
    signal.throwIfAborted();
    check();
    let findings=[];
    if (!previous || !previous.findings.length) {
      step('运行候选稿','','running','preview');
      try {
        await launch({...candidate});
        summary='已在模拟预览中启动。';
        step('预览已启动','','done','preview');
      } catch (error) {
        if (!error.findings?.length) throw error;
        findings=error.findings;
        summary='预览未能启动。';
      }
      if (!findings.length) findings=pointIssues(candidate,original,bindings(),Object.keys(edits));
      if (!findings.length && scanRequested) {
        step('按模型请求试载页面','','running','preview');
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
        let scanned=await scan({...candidate});
        if (checkOutcome(scanned)==='unconfirmed') {
          signal.throwIfAborted();
          check();
          step('部分页面未确认，重新试载一次','','running','preview');
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
          scanned=await scan({...candidate},scanned);
        }
// end
        findings=scanned.findings;
        summary+='试载 '+scanned.total+' 个页面，确认挂载 '+scanned.checked+' 个。'+scanned.notes.join('；');
        const outcome=checkOutcome(scanned);
        if (outcome==='unconfirmed') return pauseReview('页面挂载待复验。'+summary);
        step('页面试载结果',summary,findings.length?'failed':'done','preview');
// end
      }
    }
    // modified by jinlong.feng at 2026-12-16 智能客户端验收收尾与候选稿保护
    signal.throwIfAborted();
    check();
    if (previous?.findings.length) findings=previous.findings;
    else if (findings.length) previous=undefined;
    // modified by jinlong.feng at 2026-12-16 通用Agent任务规划与分步执行
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
    const nextTask=reply.taskPlan?.remaining?.[0];
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
    const verifyOnly=reply.taskPlan?.remaining?.length===1 && verificationStep(nextTask);
    let finalCheck=false;
// end
    if (!findings.length && !pendingSupplement && !previous?.amendment && (!nextTask || verifyOnly) && inspect) {
      const changed=Object.keys(edits).filter(path=>original[path]!==candidate[path]);
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
      const result=await inspect({...candidate},changed,bindings(),reply.taskPlan);
// end
      signal.throwIfAborted();
      check();
      if (result.unconfirmed) return pauseReview(result.unconfirmed);
      findings=result.findings;
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
      if (result.notes?.length) summary+='\n'+result.notes.join('\n');
      finalCheck=verifyOnly && !findings.length && !/待手动|手动核对|待核对|未确认|未验证|未实测/u.test(summary);
// end
    }
    if (findings.length) recordCheck('failed',diagnosticText(findings[0]));
    else if (!pendingSupplement && !previous?.amendment) recordCheck(nextTask && !verifyOnly ? 'stage' :
      /待手动|手动核对|待核对|未确认|未验证|未实测/u.test(summary) ? 'manual' : 'checked',summary);
// end
    if (!findings.length && !pendingSupplement && !previous?.amendment && !nextTask) {
    // end
      // The caller still checks the current project revision and bindings before applying.
      // Checkpoint the exact files here, so a later transport failure cannot lose them.
      if (handoff) reply.message='';
      await snapshot([],undefined,summary);
      signal.throwIfAborted();
      check();
      return summary;
    }
    // end
    const issues=findings.slice(0,12).map(item=>({
      ...(Object.hasOwn(candidate,item.file) && {file:item.file}),
      ...(Number.isInteger(item.line) && {line:item.line}),message:clean(item.message)
    }));
    // modified by jinlong.feng at 2026-12-16 智能客户端验收收尾与候选稿保护
    // modified by jinlong.feng at 2026-12-16 通用Agent任务规划与分步执行
    const amendment=!issues.length && (pendingSupplement || previous?.amendment || !nextTask);
// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
    const currentBindings=bindingVersion(bindings());
    const version=await stageVersion(edits,original,currentBindings);
    signal.throwIfAborted();
    check();
    if (seen.has(version))
      return pauseReview('源码和点位绑定回到了已检查的版本，计划未推进。已保留候选稿，暂停自动续接。');
    if (seen.size>=maxPendingStages)
      return pauseReview('连续 '+maxPendingStages+' 次阶段交接未确认新的完成项。已保留候选稿，暂停自动续接。');
// end
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
    const report=previous ? {...previous} : {id:await childId(reply.stageTaskId || rootTaskId),findings:issues,...(amendment && {amendment:true}),
// end
// end
      ...(reply.taskPlan && {taskPlan:reply.taskPlan})};
    // end
    if (!previous) {
      // Retain whole paths even for a large project, within the service's feedback limit.
      const changed=Object.keys(edits).filter(path=>original[path]!==candidate[path]);
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
      const detail={status:summary.slice(0,1000),errors:issues.slice(0,8),alsoReported:Math.max(0,findings.length-8),
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
        ...(reply.taskPlan && rootTaskId && {parentTaskId:reply.stageTaskId || rootTaskId}),
        ...(finalCheck && !amendment && {verified:true}),
// end
// end
        ...(amendment && {amendment:true}),changed};
      while (changed.length && JSON.stringify(detail).length>12000) {
        changed.length=Math.floor(changed.length*0.8);
        detail.moreChanges=true;
      }
      report.feedback=JSON.stringify(detail);
      if (report.feedback.length>12000)
        report.feedback=JSON.stringify({status:summary.slice(0,300),errors:issues.slice(0,2),alsoReported:Math.max(0,findings.length-2)});
    }
// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
    report.priorVersions=[...seen];
    if (Number.isFinite(fewestPending)) report.fewestPending=fewestPending;
    seen.add(version);
    previous=undefined;
// end
    // modified by jinlong.feng at 2026-12-16 通用Agent任务规划与分步执行
    const reason=issues.length ? diagnosticText(issues[0]) : amendment ? '按用户补充继续修改' : nextTask;
    const key=issues.length ? issues[0].file+'|'+issues[0].message : amendment?'amendment':'task:'+nextTask;
    // end
    const attempts=(repeated.get(key)||0)+1;
    repeated.set(key,attempts);
    // modified by jinlong.feng at 2026-12-16 通用Agent任务规划与分步执行
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
    if (issues.length && (attempts>3 || [...repeated.values()].reduce((sum,n)=>sum+n,0)>Math.max(12,(reply.taskPlan?.done.length || 0)+8))) {
// end
    // end
      await snapshot(issues);
      throw Error('同一运行错误仍存在，已保留候选稿。'+reason);
    }
    // modified by jinlong.feng at 2026-12-16 通用Agent任务规划与分步执行
    // Retain the exact verified stage and the next request id together, including on disconnect.
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
    await snapshot(issues,report,issues.length ? undefined : summary);
    signal.throwIfAborted();
    check();
    if (!issues.length && !amendment && nextTask) await onStage?.(summary);
// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
    signal.throwIfAborted();
    check();
// end
// end
    step(issues.length?'反馈实际运行错误':amendment?'处理补充要求':'阶段预览通过，继续开发',reason,'running','preview');
    // end
    // end
    // modified by jinlong.feng at 2026-12-16 智能客户端验收收尾与候选稿保护
    const result=await request(report,{...candidate});
    pendingSupplement=false;
    // end
    signal.throwIfAborted();
    check();
    const update=result.file ? changes(result,candidate) : {};
    const hasPatch=Object.keys(update).some(file=>candidate[file]!==update[file]);
    if (result.message) reply.message=result.message;
    // modified by jinlong.feng at 2026-12-16 通用Agent任务规划与分步执行
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
    const priorPlan=reply.taskPlan;
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
    reply.stageTaskId=report.id;
    if (result.taskPlan) reply.taskPlan=result.taskPlan;
// end
// end
// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
    const changedBindings=bindingVersion(bindings())!==currentBindings;
    // A confirmed late claim may advance the plan without changing source.
    // Reordering, dropping items or merely resending a binding cannot reset it.
    const {remaining,done}=reply.taskPlan || {};
    const advanced=priorPlan && remaining && remaining.length<priorPlan.remaining.length &&
      remaining.every(title=>priorPlan.remaining.includes(title)) &&
      priorPlan.done.every(title=>done.includes(title)) &&
      priorPlan.remaining.every(title=>remaining.includes(title) || done.includes(title));
    // Reopening and checking off the same item cannot buy another round.
    if (advanced && remaining.length<fewestPending) {
      seen.clear();
      fewestPending=remaining.length;
    }
    if (!issues.length && remaining?.length && !hasPatch && !changedBindings) {
      await snapshot([],undefined,summary);
      if (advanced && !amendment) continue;
      throw Error('已保留阶段预览，计划项尚未确认完成。');
    }
    if (!hasPatch && !changedBindings) {
// end
    // end
      // modified by jinlong.feng at 2026-12-16 智能客户端验收收尾与候选稿保护
      // modified by jinlong.feng at 2026-12-16 通用Agent任务规划与分步执行
      if (amendment || (!issues.length && nextTask && !reply.taskPlan?.remaining.length)) {
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
        if (inspect && !verifyOnly && !reply.taskPlan?.remaining?.length && (amendment || nextTask)) {
          scanRequested ||= result.previewRequested==='pages';
          handoff=false;
          await snapshot([]);
          continue;
        }
        if (result.previewRequested==='pages' && (!scanRequested || (nextTask && !verifyOnly))) {
// end
// end
          reply.previewRequested='pages';
          scanRequested=true;
          await snapshot([]);
          continue;
        }
      // end
        await snapshot([],undefined,summary);
        return summary;
      }
      // end
      await snapshot(issues);
      throw Error('模型未提交新的修正，已保留候选稿。'+reason);
    }
    Object.assign(candidate,update);
    Object.assign(edits,update);
    if (result.file) reply.file=result.file;
    // modified by jinlong.feng at 2026-12-16 智能客户端验收收尾与候选稿保护
    handoff=!!result.previewRequested;
    scanRequested ||= result.previewRequested==='pages';
    reply.previewRequested=scanRequested ? 'pages' : result.previewRequested;
    // end
    await snapshot([]);
  }
}
// end
