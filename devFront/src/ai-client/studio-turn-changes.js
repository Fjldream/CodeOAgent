// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
// Keep the comparison local. Neither history snapshots nor the next prompt carry deleted source.
export const turnChanges = Symbol.for('kingfusion.studioTurnChanges');

function sourceLines(value) {
  // Preserve line endings for comparison, including a final newline change.
  return value.match(/[^\r\n]*(?:\r\n|\n|\r)|[^\r\n]+$/g) || [];
}

export function compareSource(before, after) {
  if (typeof before !== 'string' || typeof after !== 'string') return;
  const original = sourceLines(before), updated = sourceLines(after);
  let start = 0, end = original.length, nextEnd = updated.length;
  while (start < end && start < nextEnd && original[start] === updated[start]) start++;
  while (start < end && start < nextEnd && original[end - 1] === updated[nextEnd - 1]) {
    end--;
    nextEnd--;
  }
  // Longest common subsequence on just the edited region. For unusually large rewrites,
  // fall back to normal code review instead of blocking a stream or guessing counts.
  const width = nextEnd - start + 1;
  const cells = (end - start + 1) * width;
  if (cells > 2_000_000) return;
  const shared = new Uint16Array(cells);
  for (let i = end - 1; i >= start; i--) {
    for (let j = nextEnd - 1; j >= start; j--) {
      const k = (i - start) * width + j - start;
      shared[k] = original[i] === updated[j] ? shared[k + width + 1] + 1 :
        Math.max(shared[k + width], shared[k + 1]);
    }
  }
  const lines = [];
  function collect(source,index,kind) {
    lines.push({kind,number:index + 1,text:source[index].replace(/[\r\n]+$/, '')});
  }
  for (let i = start, j = start; i < end || j < nextEnd;) {
    const k = (i - start) * width + j - start;
    if (i < end && j < nextEnd && original[i] === updated[j]) { i++; j++; }
    else if (j === nextEnd || (i < end && shared[k + width] >= shared[k + 1])) collect(original,i++,'removed');
    else collect(updated,j++,'added');
  }
  const added = nextEnd - start - shared[0], removed = end - start - shared[0];
  return Object.freeze({added,removed,lines});
}

export function recordTurnEdit(turn, before, after, bindings, loginPage) {
  const changes = Object.create(null);
  for (const file of turn.changedFiles) {
    changes[file] = compareSource(before[file] ?? '', after[file]);
  }
  turn[turnChanges] = {changes:Object.freeze(changes),loginPage};
  return {roundId:turn.roundId, before, after:{...after}, bindings, loginPage};
}

export function matchesTurnEdit(edit, files, bindings) {
  return !!edit && JSON.stringify(bindings) === edit.bindings &&
    Object.keys(files).length === Object.keys(edit.after).length &&
    Object.keys(edit.after).every(path => Object.hasOwn(files,path) && files[path] === edit.after[path]);
}

// modified by jinlong.feng at 2026-12-14 智能客户端改稿进度连续显示
export function generationSteps(turn) {
  if (turn.status !== 'active') return [];
  const {count = 0,total} = turn.fileProgress || {};
  let checked = false;
  let writing = total > 0 || turn.preview?.blocks?.some(block => block.code);
  let preview;
  let repairing = false;
  // Processing, reading and validation update the reply header, not the file phase.
  for (const step of turn.steps || []) {
    if (step.label === '核对工程草稿' && step.state === 'done') checked = true;
    if (step.category === 'write') {
      writing = true;
      preview = undefined;
    } else if (step.category === 'preview') {
      // A repair reopens the file phase even if all files were counted in the previous pass.
      repairing = step.label.startsWith('自动修正');
      if (repairing) writing = true;
      preview = repairing ? undefined : step;
    }
  }
  if (!writing && !preview) return [];
  const progress = [];
  if (checked) progress.push({label:'已核对工程草稿',state:'done'});
  if (writing) {
    const done = !!preview || (!repairing && total > 0 && count === total);
    const position = total > 1 && !repairing ? (done ? total : count + 1) + ' / ' + total : '';
    const label = done ? '已生成文件' : repairing ? '正在修正文件' : '正在生成文件';
    progress.push({label,position,state:done ? 'done' : 'running'});
  }
  progress.push(preview ? {label:preview.label,state:preview.state} : {label:'构建预览',state:'waiting'});
  return progress;
}
// end
// end
