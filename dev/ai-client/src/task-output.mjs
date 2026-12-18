// modified by jinlong.feng at 2026-12-16 智能客户端任务有效进度与自主恢复
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
import {restoreTasks,updateTasks} from './agent-tasks.mjs';
import {verificationStep} from './task-contract.mjs';
// end

// Only immutable, committed output can back a completion. A batch may deliver
// multiple outcomes at once. Reusing its version, even after a revert, cannot.
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
// Preserve quoted text (including URL literals) when comparing work versions.
export function meaningfulSource(source) {
  return source.replace(/"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60|<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/gu,
    token=>token.startsWith('/') || token.startsWith('<') ? '' : token)
    .replace(/^[ \t]*\r?\n/gmu,'').replace(/[ \t]+$/gmu,'').trim();
}

// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
// Supplements are append-only within a task. Capture each arrival before the
// next edit, even if the model writes first and reports progress much later.
function supplementBaselines(supplements,stored,version) {
  return supplements.map((_,index)=>stored?.supplementBases?.[index] ?? version);
}

export function initialEvidence(version,stored,supplements=[]) {
  const recorded=Array.isArray(stored?.decisions) ? stored.decisions : [];
  const decisions=supplements.length ? supplements.map((_,index)=>
    recorded.find(row=>row?.ordinal===index+1) || {ordinal:index+1,state:'pending'}) : recorded;
// end
// end
  const consumed=Array.isArray(stored?.consumed) ? stored.consumed.filter(v=>typeof v==='string') : [];
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
  return {requirements:Array.isArray(stored?.requirements) ? stored.requirements : [],
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
    decisions,...(supplements.length && {supplementBases:supplementBaselines(supplements,stored,version)}),
// end
    history:Array.isArray(stored?.history) ? stored.history : [],
    planRev:Number.isSafeInteger(stored?.planRev) ? stored.planRev : 0,
// end
    consumed:consumed.length ? consumed : [version],
// end
    unverified:Array.isArray(stored?.unverified) ? stored.unverified : [],
    previewUsed:stored?.previewUsed===true};
}

// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
// A carried-over write has no reliable per-step attribution. For a joint claim
// check independent source locations, including several in one file. Neither
// the quoted source nor paths supplied by the model are written to the ledger.
function supportedBatch(steps,links,files) {
  if (!Array.isArray(links) || links.length!==steps.length || !files) return false;
  const missing=new Set(steps),sources=new Map();
  for (const link of links) {
    const {step,file,excerpt}=link || {};
    if (!missing.delete(step) || typeof file!=='string' || !Object.hasOwn(files,file) ||
        typeof files[file]!=='string' || typeof excerpt!=='string') return false;
    const text=excerpt.trim();
    if (!/[\p{Letter}\p{Number}]/u.test(text) || !files[file].includes(text)) return false;
    if (!sources.has(file)) sources.set(file,{source:meaningfulSource(files[file]),ranges:[]});
    const {source,ranges}=sources.get(file);
    const snippet=meaningfulSource(text);
    if (!snippet) return false;
    const start=source.indexOf(snippet),end=start+snippet.length;
    if (start<0 || source.indexOf(snippet,start+1)>=0 ||
        ranges.some(range=>start<range.end && range.start<end)) return false;
    ranges.push({start,end});
  }
  return missing.size===0;
}

export function assessTasks(prior,change,evidence,version,previewPassed,supplements=[],scope={}) {
// end
// end
// modified by jinlong.feng at 2026-12-16 智能客户端任务去重与进度保护
  const reject=(hint,omitted)=>({conflict:{hint,...(omitted?.length && {omitted})}});
  const known=new Set([...(prior?.done || []),...(prior?.remaining || [])]);
  const normalize=title=>typeof title==='string' ? title.trim().replace(/\s+/gu,' ') : '';
  if (change.reopenTasks!==undefined && (change.tasks!==undefined || change.completedTasks!==undefined ||
      change.taskMoves!==undefined || change.addedTasks!==undefined || !Array.isArray(change.reopenTasks) || !change.reopenTasks.length ||
      change.reopenTasks.some(title=>!prior?.done.includes(normalize(title)))))
    return reject('仅在确需返工时单独传 reopenTasks 数组，填写当前已完成项的原标题。');
  if (change.completedTasks!==undefined && (!Array.isArray(change.completedTasks) ||
      change.completedTasks.some(title=>!known.has(normalize(title)))))
    return reject('任务标题与原计划不一致，进度未更新。请从 progress.taskPlan.remaining 复制已实现项的完整标题，只传 completedTasks 数组。');
// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
  // The receipt stores one decision per ordinal. Do not admit several new
  // titles on the strength of a mapping that would only retain the first.
  const supplementSteps=new Map();
  for (const link of Array.isArray(change.supplementSteps) ? change.supplementSteps : []) {
    const ordinal=link?.ordinal,step=normalize(link?.step);
    if (!Number.isInteger(ordinal) || ordinal<1 || ordinal>supplements.length || !step)
      return reject('请用 supplementSteps 关联本次补充的编号和实际任务标题，编号从 1 开始。');
    if (supplementSteps.has(ordinal) && supplementSteps.get(ordinal)!==step)
      return reject('同一补充编号请关联一个对应任务，其他新增成果用 addedTasks 逐一声明。');
    supplementSteps.set(ordinal,step);
  }
// end
  const proposed=updateTasks(prior,change);
// end
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
  if (!proposed) return;
  // A replacement list is a proposed order. Missing rows still belong to the user.
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
  const cancelled=new Set();
  for (const title of prior?.remaining || []) {
    const decision=supplements.findLast(text=>[title,'「'+title+'」'].some(label=>
      ['取消','不做','恢复','重新打开'].some(action=>text.trim()===action+label)));
    if (!decision || !/^(取消|不做)/u.test(decision)) continue;
    cancelled.add(title);
    proposed.remaining=proposed.remaining.filter(step=>step!==title);
    proposed.done=proposed.done.filter(step=>step!==title);
  }
  if (!proposed.remaining.length && !proposed.done.length) return;
  const moves=new Map();
// end
  const ordered=new Set(proposed.remaining);
  const outstanding=new Set(prior?.remaining);
  for (const move of Array.isArray(change.taskMoves) ? change.taskMoves : []) {
    if (!outstanding.has(move?.from) || !ordered.has(move?.to) ||
        ordered.has(move.from) || evidence.unverified.includes(move.from)) continue;
    moves.set(move.from,moves.has(move.from) ? null : move.to);
  }
// modified by jinlong.feng at 2026-12-16 智能客户端任务去重与进度保护
  if (prior && Array.isArray(change.tasks)) {
    // Compare against the last acknowledged plan before accepting any completion or
    // consuming its output version. A stale alias must never start a second task.
    const inserted=proposed.remaining.filter(title=>!known.has(title));
    const aliases=new Set();
    for (const row of evidence.requirements || []) {
      if (row.title!==row.step) aliases.add(row.title);
      if (row.cancelled) {
        const decision=supplements.findLast(text=>['取消','不做','恢复','重新打开'].some(action=>
          [action+row.step,action+'「'+row.step+'」'].includes(text.trim())));
        if (!/^(恢复|重新打开)/u.test(decision || '')) aliases.add(row.step);
      }
    }
    for (const entry of evidence.history || []) if (entry.from!==entry.to) aliases.add(entry.from);
    const targets=new Set([...moves.values()].filter(Boolean));
    const stale=inserted.filter(title=>aliases.has(title) && !targets.has(title));
    if (stale.length) return reject('计划中包含已改名、合并或取消的旧标题。请沿用当前 progress.taskPlan 的标题，不要重新添加。',stale);
    const omitted=prior.remaining.filter(title=>!cancelled.has(title) && !ordered.has(title) &&
      !proposed.done.includes(title) && !moves.get(title));
// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
    const linkedSteps=new Set(supplementSteps.values());
    const added=inserted.filter(title=>!linkedSteps.has(title));
// end
    if (omitted.length && added.length)
      return reject('本次计划未更新。新增标题时遗漏了原任务。请先单独传 completedTasks 登记已实现的原标题。重排保留 omitted 中的标题，改名或合并须逐一给 taskMoves 的 from 和 to。',omitted);
    // When the caller keeps every old title, additional labels can still be
    // accidental copies. Require explicit additions unless splitting a mapped step.
    const declared=new Set(Array.isArray(change.addedTasks) ? change.addedTasks.map(normalize) : []);
// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
    // A complete replacement may split the mapped work into extra steps.
    // A partial rename only accounts for its own targets, not unrelated titles.
    const fullMigration=targets.size>0 && prior.remaining.every(title=>
      cancelled.has(title) || proposed.done.includes(title) || moves.get(title));
    if (!fullMigration && added.some(title=>!targets.has(title) && !declared.has(title)))
// end
      return reject('已有计划，请按原标题继续，不要把同一成果另列一项。确需新增独立成果时，在 tasks 中保留原待办，并用 addedTasks 数组逐一声明新增标题。');
  }
  for (const title of outstanding) {
// end
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
    if (!cancelled.has(title) && !ordered.has(title) && !proposed.done.includes(title) && !moves.get(title) &&
        (!evidence.unverified.includes(title) || verificationStep(title)))
// end
// end
      proposed.remaining.push(title);
  }
// end
  const claimed=proposed.done.filter(title=>prior?.remaining.includes(title));
  const fresh=!evidence.consumed.includes(version);
  // A successful browser receipt may close a final verification step once.
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
  // A final repair can be unclaimed. Only a trusted receipt bound to that
  // exact version can close it and consume the repair's evidence.
  const matchesPreview=scope.previewVersion===undefined ? !fresh : scope.previewVersion===version;
  const verified=matchesPreview && previewPassed && !evidence.previewUsed &&
// end
    prior?.remaining.length===1 && claimed.length===1 && !proposed.remaining.length &&
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
    verificationStep(claimed[0]);
// end
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
  const implementation=claimed.filter(title=>!verificationStep(title));
  const pendingVerification=verified ? [] : claimed.filter(title=>verificationStep(title));
  // A single subsequent repair must not silently revalidate the disputed batch.
  const recoveredBatch=fresh && implementation.length>1 &&
    // modified by jinlong.feng at 2026-12-17 智能客户端Agent执行架构重构
    (scope.executionVersion===2 || version===scope.restoredVersion || implementation.some(title=>evidence.unverified.includes(title)));
    // end
  if ((recoveredBatch || change.completionEvidence!==undefined) &&
      !supportedBatch(implementation,change.completionEvidence,scope.files))
    return reject('进度未更新。一次补报多个待核实成果，请同时给出 completionEvidence 数组。各项用 step 关联原标题，file 指向候选文件，excerpt 提供可唯一定位、互不重叠的原文。只完成一项就只报该项，验收请交给 inspect_preview。');
  const unsupported=fresh ? [] : implementation;
// end
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
// modified by jinlong.feng at 2026-12-16 智能客户端任务去重与进度保护
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
  const pending=evidence.unverified.filter(title=>!proposed.done.includes(title) &&
    !cancelled.has(title) && !verificationStep(title));
// end
// end
// end
  const unverified=[...new Set([...pending,...unsupported])];
// modified by jinlong.feng at 2026-12-16 智能客户端任务去重与进度保护
  // An unsupported claim is not a reordering instruction. Keep the cursor stable
  // on a replay, including when the echoed list contains the disputed title.
  const remaining=[...proposed.remaining];
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
  const deferred=new Set([...unverified,...pendingVerification]);
  for (const title of prior?.remaining || []) if (deferred.has(title) && !remaining.includes(title)) {
// end
    const index=prior?.remaining.indexOf(title) ?? -1;
    remaining.splice(Math.max(0,index),0,title);
  }
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
  const plan=restoreTasks({done:proposed.done.filter(title=>!deferred.has(title)),remaining});
// end
// end
  // Delayed planning cannot turn earlier writes into a new delivery.
// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
  let used=(!prior || implementation.length>0 || verified) && fresh;
// end
// end
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务与会话预览联动
  const requirements=(evidence.requirements || []).map(row=>({...row}));
  function retain(titles) {
    const linked=new Set(requirements.map(row=>row.step));
    for (const title of titles) if (!linked.has(title)) {
      // modified by jinlong.feng at 2026-12-17 智能客户端Agent执行架构重构
      requirements.push({id:'r'+(requirements.length+1),title,step:title,
        ...(scope.executionVersion===2 && {kind:verificationStep(title)?'verification':'implementation'})});
      // end
      linked.add(title);
    }
  }
  if (prior) retain([...prior.done,...prior.remaining]);
  for (const row of requirements) if (moves.get(row.step)) row.step=moves.get(row.step);
  retain([...plan.done,...plan.remaining]);
  const planRev=(evidence.planRev || 0)+Number(JSON.stringify(prior)!==JSON.stringify(plan));
// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
  const history=[...(evidence.history || [])];
  if (planRev!==evidence.planRev) {
    for (const row of requirements) {
      const previous=evidence.requirements?.find(entry=>entry.id===row.id);
      // modified by jinlong.feng at 2026-12-17 智能客户端Agent执行架构重构
      if (scope.executionVersion===2) {
        row.kind ||= verificationStep(row.title)?'verification':'implementation';
        if (plan.done.includes(row.step) && !prior?.done.includes(row.step)) {
          row.evidenceVersion=version;
          row.evidenceType=verified?'preview':'source';
          const link=change.completionEvidence?.find(item=>item.step===row.step);
          if (link) row.file=link.file;
        } else if (!plan.done.includes(row.step)) {
          delete row.evidenceVersion;
          delete row.evidenceType;
          delete row.file;
        }
      }
      // end
      if (cancelled.has(row.step)) row.cancelled=true;
      else if (plan.remaining.includes(row.step) || plan.done.includes(row.step)) delete row.cancelled;
      const state=row.cancelled ? 'cancelled' : plan.done.includes(row.step) ? 'done' : 'pending';
      const was=previous?.cancelled ? 'cancelled' : previous && prior?.done.includes(previous.step) ? 'done' : 'pending';
      if (!previous || previous.step!==row.step || was!==state)
        history.push({id:row.id,rev:planRev,from:previous?.step,to:row.step,state});
    }
  }
// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
  const supplementBases=supplementBaselines(supplements,evidence,version);
  const reported=new Set((change.completedTasks || []).map(normalize));
  const decisions=supplements.map((text,index)=>{
    const ordinal=index+1;
    const previous=evidence.decisions?.find(row=>row?.ordinal===ordinal);
    const mapped=supplementSteps.get(ordinal) || previous?.step;
    const cancelledStep=requirements.find(row=>row.cancelled && (previous?.step===row.step ||
      ['取消','不做'].some(action=>[action+row.step,action+'「'+row.step+'」'].includes(text.trim()))));
    if (cancelledStep) return {ordinal,state:'cancelled',step:cancelledStep.step};
    // Matching prose can suggest pending work, never proof for an old delivery.
    const step=mapped ? moves.get(mapped) || mapped :
      [...plan.remaining,...claimed].find(title=>title.length>1 && text.includes(title));
    if (!step || (!plan.remaining.includes(step) && !plan.done.includes(step))) return {ordinal,state:'pending'};
    if (plan.remaining.includes(step)) return {ordinal,step,state:'planned'};
    if (previous?.state==='implemented' && previous.step===step) return {ordinal,step,state:'implemented'};
    if (!fresh || version===supplementBases[index] || !reported.has(step)) return {ordinal,step,state:'pending'};
    used=true;
    return {ordinal,step,state:'implemented'};
  });
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
  return {plan,unsupported,...(pendingVerification.length && {pendingVerification}),
    evidence:{requirements,planRev,history,decisions,
// end
    ...(supplements.length && {supplementBases}),consumed:used ? [...evidence.consumed,version] : evidence.consumed,
// end
// end
// end
    unverified,previewUsed:evidence.previewUsed || verified}};
}

// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
// Before separated verification, a single unclaimed write could close the
// whole tail, including its own browser check. Only reconsider that terminal
// transaction when the matching parent failed preview. Never edit the parent.
export function recoverUnverifiedBatch(plan,parentEvidence,report) {
  const current=restoreTasks(plan);
  if (!current || current.remaining.length || report?.verified || report?.amendment ||
      !Array.isArray(report?.errors) || !report.errors.some(row=>typeof row?.message==='string' && row.message.trim()) ||
      parentEvidence?.previewUsed!==false || !Number.isSafeInteger(parentEvidence.planRev) ||
      !Array.isArray(parentEvidence.history) || !Array.isArray(parentEvidence.requirements)) return;
  const latest=parentEvidence.history.filter(row=>row?.rev===parentEvidence.planRev && row.state==='done');
  if (!latest.length || latest.some(row=>!row.from || row.from!==row.to ||
      !parentEvidence.requirements.some(item=>item?.id===row.id && item.step===row.to && !item.cancelled))) return;
  const batch=new Set(latest.map(row=>row.to));
  const tail=current.done.slice(-batch.size);
  if (tail.length!==batch.size || tail.some(title=>!batch.has(title)) || !tail.some(verificationStep)) return;
  const unverified=tail.filter(title=>!verificationStep(title));
  if (!unverified.length) return;
  return {plan:{done:current.done.slice(0,-batch.size),remaining:tail},unverified};
}
// end

// An older interrupted answer may have advanced its cursor with no change
// since the corresponding question. Never replay the parent over child files.
export function reconcileLegacyPlan(record,parent,plan) {
  if (!record?.failure?.repairExhausted || record.taskEvidence || !plan || !parent?.autonomous) return;
  const before=restoreTasks(parent.taskPlan);
  if (!before || !before.done.every(t=>plan.done.includes(t))) return;
  const prior=parent.completed || {},current=record.completed || {};
  if (Object.keys(prior).length!==Object.keys(current).length ||
      Object.keys(prior).some(file=>prior[file]!==current[file]) ||
      JSON.stringify(parent.bindingPlan || [])!==JSON.stringify(record.bindingPlan || [])) return;
  const unverified=plan.done.filter(t=>before.remaining.includes(t));
  if (unverified.length) return {unverified,
    plan:restoreTasks({done:plan.done,remaining:[...unverified,...plan.remaining]})};
}

// modified by jinlong.feng at 2026-12-17 智能客户端源码读取与空转判定修复
// Only count validated slices visible in this turn. Revisiting a version,
// splitting an old interval or changing the order of a batch adds no coverage.
function extendCoverage(ranges,row,prior=false) {
  if (typeof row?.file!=='string' || !row.file || !/^[a-f0-9]{24}$/.test(row.version) ||
      row.alreadyRead || row.found===false || typeof row.source!=='string' || !row.source.length ||
      !Number.isSafeInteger(row.offset) || row.offset<0) return false;
  const start=row.offset,end=start+row.source.length;
  if (!Number.isSafeInteger(end) || (!prior && (row.end!==end ||
      !Number.isSafeInteger(row.length) || row.length<end))) return false;
  const key=JSON.stringify([row.file,row.version,!!row.pending]);
  const previous=ranges.get(key) || [];
  if (previous.some(([from,to])=>from<=start && to>=end)) return false;
  const merged=[];
  for (const [from,to] of [...previous,[start,end]].sort((a,b)=>a[0]-b[0])) {
    const last=merged.at(-1);
    if (last && last[1]>=from) last[1]=Math.max(last[1],to);
    else merged.push([from,to]);
  }
  ranges.set(key,merged);
  return true;
}

// New evidence ends a run of retries, but never counts as stored output.
// Even uninterrupted exploration must refocus after 15 calls and stop at 20.
export function idleSteps(messages,start,initialVersion,workspace={}) {
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
  let idle=0,sinceWrite=0;
  // Reading another slice is useful for diagnosis but cannot reset failed
  // writes against the very same file version in a preview repair.
  const repairFailures=new Map();
// end
  const seen=new Set([initialVersion]),ranges=new Map();
// modified by jinlong.feng at 2026-12-17 智能客户端修复上下文与断点续修
  const v2=workspace.executionVersion===2;
  const transfers=new Set();
  function newTransfer(receipt) {
    if (!receipt || typeof receipt.file!=='string' || !receipt.file ||
        !Number.isSafeInteger(receipt.nextPart) || receipt.nextPart<2 ||
        !/^[a-f0-9]{24}$/.test(receipt.pendingVersion)) return false;
    const key=JSON.stringify([receipt.file,receipt.pendingVersion]);
    if (transfers.has(key)) return false;
    transfers.add(key);
    return true;
  }
  if (v2 && Array.isArray(workspace.pending)) workspace.pending.forEach(newTransfer);
// end
  const plan=workspace.progress?.taskPlan;
  const completed=new Set(Array.isArray(plan?.done) ? plan.done : []);
  let remaining=new Set(Array.isArray(plan?.remaining) ? plan.remaining : []);
  if (Array.isArray(workspace.priorReads)) {
    for (const slice of workspace.priorReads) extendCoverage(ranges,slice,true);
  }
  for (let i=start+1;i+1<messages.length;i++) {
    const row=messages[i],receipt=messages[i+1];
    if (row?.role!=='assistant' || row.tool_calls?.length!==1 || receipt?.role!=='tool') continue;
    const call=row.tool_calls[0];
    if (!call?.id || call.id!==receipt.tool_call_id) continue;
    const name=call.function?.name;
    if (name!=='studio_read_project' && name!=='studio_edit_draft') continue;
    idle++;
    sinceWrite++;
    let result;
    try { result=JSON.parse(receipt.content); } catch { continue; }
    if (name==='studio_read_project') {
      for (const slice of Array.isArray(result?.files) ? result.files : [result]) {
        if (extendCoverage(ranges,slice)) idle=0;
      }
      continue;
    }
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
    if (workspace.previewRepair?.reported>0 && result?.status==='rejected' &&
        ['syntax','module'].includes(result.code) && typeof result.file==='string' &&
        /^[a-f0-9]{24}$/.test(result.baseVersion)) {
      const key=JSON.stringify([result.file,result.baseVersion]);
      repairFailures.set(key,(repairFailures.get(key) || 0)+1);
    }
    const version=result?.progress?.outputVersion;
// end
// modified by jinlong.feng at 2026-12-17 智能客户端修复上下文与断点续修
    // A new transfer is activity, not a committed working copy. Leave the
    // same-version repair guard and the no-write limit in place.
    if (v2 && result?.status==='incomplete' && !result.duplicate && newTransfer(result)) idle=0;
    const stored=v2
      ? result?.status==='applied' && typeof version==='string' && version &&
        result.workingCopy?.version===version
      : result?.status==='partial' || (result?.status==='staged' && (result.bound || result.files?.length));
// end
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
    if (stored && !result.duplicate && (!version || !seen.has(version))) {
      idle=sinceWrite=0;
      repairFailures.clear();
    }
// end
    if (version) seen.add(version);
    const next=result?.progress?.taskPlan;
    if (result?.status==='planned' && !result.duplicate &&
        Array.isArray(next?.done) && Array.isArray(next.remaining)) {
      let submitted;
      try { submitted=JSON.parse(call.function.arguments)?.completedTasks; } catch { /* Not a completion. */ }
      for (const title of next.done) {
        if (remaining.has(title) && !completed.has(title) && Array.isArray(submitted) &&
            submitted.includes(title) && !next.remaining.includes(title)) idle=0;
        completed.add(title);
      }
      remaining=new Set(next.remaining);
    }
  }
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
  // Reuse the existing refocus and stop thresholds (5/10). Count only
  // acknowledged rejections, never model text or a pending network reply.
  const rejected=Math.max(0,...repairFailures.values());
  return Math.max(idle,sinceWrite-10,rejected>=5 ? 10 : rejected>=3 ? 5 : 0);
// end
}
// end
// end
