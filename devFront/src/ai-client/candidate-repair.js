// modified by jinlong.feng at 2026-12-11 智能客户端改稿同轮自修复
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
import {assetType,validSourcePath} from '../../../dev/ai-client/src/project-assets.mjs';

export function draftCodeChanges(saved, local) {
  const changes = {};
  for (const path of new Set([...Object.keys(saved),...Object.keys(local)])) {
    if (validSourcePath(path) && !assetType(path) && saved[path] !== local[path])
      changes[path] = local[path] ?? null;
  }
  return changes;
}

export function restoreDraftCode(saved, local, changes) {
  const restored = {...local};
  for (const [path,source] of Object.entries(changes)) {
    if (!validSourcePath(path) || assetType(path) || (source !== null && typeof source !== 'string'))
      throw Error('续改记录中的工程源码无效。');
    if (local[path] !== saved[path] && (local[path] ?? null) !== source)
      throw Error('接回任务时发现 '+path+' 已有新的编辑，请核对当前草稿。');
    if (source === null) delete restored[path];
    else restored[path] = source;
  }
  return restored;
}
// end
export function diagnosticText(issue) {
  const location = [issue.file, issue.line && '第 ' + issue.line + ' 行'].filter(Boolean).join(' ');
  return location ? location + '：' + issue.message : issue.message;
}

// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
const attemptsPerProblem = 3;

function problemKey(issue) {
  // modified by jinlong.feng at 2026-12-12 智能客户端导航交互验收
  // modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
  // Layout measurements can change by a few pixels on each unsuccessful attempt.
  // modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
  // modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
  // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
  if (typeof issue.signature === 'string' && /^(navigation|visual|data|operation|duty)\//.test(issue.signature))
    return JSON.stringify([issue.file, issue.signature]);
  // end
  // end
  // end
  // end
  // end
  // Compiler locations and code frames can move as the patch changes.
  const reason = issue.message.trim().split('\n')[0]
    .replace(/\(\d+:\d+\)|(:\d+){1,2}(?=\s|$)/g, '').trim();
  return JSON.stringify([issue.file, reason, issue.signature]);
}

// Match a diagnostic across insertions and deletions without treating every
// identical compiler message in a file as a single failing expression.
function sameLocation(previous, source, line) {
  if (!previous.line || !line || typeof source !== 'string' || typeof previous.source !== 'string') return true;
  if (source === previous.source) return line === previous.line;
  const before = previous.source.split('\n'), after = source.split('\n');
  let prefix = 0, suffix = 0;
  const length = Math.min(before.length, after.length);
  while (prefix < length && before[prefix] === after[prefix]) prefix++;
  while (suffix < length - prefix && before[before.length - suffix - 1] === after[after.length - suffix - 1]) suffix++;
  if (line <= prefix) return previous.line === line;
  if (line > after.length - suffix) return previous.line === line + before.length - after.length;
  return previous.line > prefix && previous.line <= before.length - suffix;
}

export function repairResumeLabel(resume) {
  if (resume?.candidateReview) return '继续修复';
  return resume?.taskId ? '接回任务' : '继续修正';
}

// Keep only the candidate edits. The project revision plus any unsaved originals
// identify the exact sources these edits can replace after a reload.
export function checkpointCandidate(reply, edits, original, saved, bindings, findings) {
  const file = Object.hasOwn(edits,reply.file) ? reply.file : Object.keys(edits)[0];
  const files = {}, updated = {}, originals = {};
  for (const [path, source] of Object.entries(edits)) {
    if (Object.hasOwn(original, path)) {
      if (path !== file) updated[path] = source;
      if (original[path] !== saved[path]) originals[path] = original[path];
    } else files[path] = source;
  }
  const {message, workspaceResult, review, selectedDataEdit, editAnnouncement, dialogueReply} = reply;
  return {originals, bindings, findings, reply:{file, source:edits[file], files, updated, message,
    // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
    workspaceResult, review, selectedDataEdit, editAnnouncement, dialogueReply, ...(reply.bindingPlan && {bindingPlan:reply.bindingPlan})}};
    // end
}

export function restoreCandidate(record, original, saved, bindings) {
  const {reply, originals} = record;
  const existing = new Set([reply.file, ...Object.keys(reply.updated)]);
  for (const path of Object.keys(reply.files)) existing.delete(path);
  if (bindings !== record.bindings || Object.keys(reply.files).some(path => Object.hasOwn(original,path)) ||
      [...existing].some(path => !Object.hasOwn(original,path) ||
        original[path] !== (Object.hasOwn(originals,path) ? originals[path] : saved[path]))) {
    throw Error('候选稿对应的源码或绑定已变化，请核对当前工程。');
  }
  return reply;
}

export async function verifyWithRepairs({inspect, repair, canRepair, checkCurrent, signal, checkpoint, sourceFor}) {
  const attempts = new Map();
  for (let version = 1; ; version++) {
    signal.throwIfAborted();
    checkCurrent();
    const findings = await inspect(version);
    if (!findings.length) return;
    signal.throwIfAborted();
    checkCurrent();
    await checkpoint?.(findings);
    const byFile = new Map();
    let repeated = false;
    for (const issue of findings) {
      if (!canRepair(issue.file)) continue;
      const key = problemKey(issue);
      const source = sourceFor?.(issue.file);
      if (!attempts.has(key)) attempts.set(key, []);
      const sites = attempts.get(key);
      let site = sites.find(entry => sameLocation(entry, source, issue.line));
      if (!site) {
        site = {count:0};
        sites.push(site);
      }
      site.source = source;
      site.line = issue.line;
      if (site.count >= attemptsPerProblem) {
        repeated = true;
        continue;
      }
      if (!byFile.has(issue.file)) byFile.set(issue.file, new Map());
      byFile.get(issue.file).set(site, issue);
    }
    if (!byFile.size) {
      throw Error(findings.map(diagnosticText).join('\n') + (repeated ? '\n同一问题已尝试修复 3 次。' : '\n问题超出了本轮修改范围。'));
    }
    // A patch can resolve findings in its dependants. Inspect again before choosing the next file.
    const [file, issues] = byFile.entries().next().value;
    signal.throwIfAborted();
    checkCurrent();
    for (const site of issues.keys()) site.count++;
    await repair(file, [...issues.values()].map(diagnosticText).join('\n'), version);
    signal.throwIfAborted();
    checkCurrent();
    await checkpoint?.(findings);
  }
}
// end
// end
