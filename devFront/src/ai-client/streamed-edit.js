// modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
// Read only displayable string fields. An unfinished document is never an edit receipt.
// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import {taskPauseError} from './studio-task-meter.js';
// end
export function editPreview(raw, file) {
  const blocks = [];
  let message = '';
  const frames = [];
  const tokens = /"(?:[^"\\]|\\[\s\S])*(?:"|\\?$)|[\[\]{}:,]/g;
  function pathFor(frame) {
    return frame ? [...frame.path, frame.array ? frame.index : frame.key] : [];
  }
  for (const token of raw.matchAll(tokens)) {
    const value = token[0], frame = frames.at(-1);
    if (value === '{' || value === '[') {
      frames.push({path:pathFor(frame), array:value === '[', index:0, key:null, readingKey:value === '{'});
    } else if (!frame) continue;
    else if (value === '}' || value === ']') frames.pop();
    else if (value === ',') { frame.index++; frame.readingKey = !frame.array; }
    else if (value === ':') frame.readingKey = false;
    else {
      let decoded;
      try { decoded = JSON.parse(value); }
      catch {
        // Drop an unfinished escape (including a partial Unicode escape) at the chunk boundary.
        let end = value.length;
        while (end > 1 && end >= value.length - 6) {
          try { decoded = JSON.parse(value.slice(0,end) + '"'); break; } catch { end--; }
        }
      }
      if (typeof decoded !== 'string') continue;
      if (frame.readingKey) { frame.key = decoded; continue; }
      const path = pathFor(frame);
      if (path.length === 1 && path[0] === 'message') message = decoded;
      else if (path.length === 1 && path[0] === 'source') blocks.push({file,code:decoded});
      else if (path.length === 2 && path[0] === 'files' && typeof path[1] === 'string' && path[1]) blocks.push({file:path[1],code:decoded});
      else if (path.length === 3 && path[0] === 'changes' && path[2] === 'after') blocks.push({file,code:decoded});
    }
  }
  return {message,blocks};
}

export async function requestStreamedEdit(url, token, data, signal, onDelta) {
  // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
  signal?.throwIfAborted();
  const editId = Array.from(crypto.getRandomValues(new Uint8Array(16)),n => n.toString(16).padStart(2,'0')).join('');
  let cancellation;
  function stop() {
    // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
    if (data.workspace?.taskId && signal.reason?.name === 'TaskDetached') return;
    // end
    cancellation = fetch(url,{method:'POST',credentials:'same-origin',cache:'no-store',
      headers:{Authorization:'Bearer ' + token,'Content-Type':'application/json'},
      body:JSON.stringify({stopEdit:editId}),signal:AbortSignal.timeout(8000)})
// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
      .then(async response => {
        if (signal.reason?.name !== 'EditSuperseded') { await response.body?.cancel(); return true; }
        return response.ok && (await response.json()).stopped === true;
      }).catch(() => false);
// end
  }
  signal?.addEventListener('abort',stop,{once:true});
  try {
    return await readEditStream(url,token,{...data,editId},signal,onDelta);
  } finally {
    signal?.removeEventListener('abort',stop);
// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
    const stopped = await cancellation;
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    // The durable task serializes replacements even when the stop receipt is lost.
    if (stopped === false && signal.reason?.name === 'EditSuperseded' && !data.workspace?.taskId)
    // end
      throw Object.assign(Error('未能确认旧请求已停止，本次补充尚未执行。'),{name:'CancellationUnconfirmed'});
// end
    signal?.throwIfAborted();
  }
}

async function readEditStream(url, token, data, signal, onDelta) {
  // end
  // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
  const taskId = data.workspace?.taskId;
  // end
  const response = await fetch(url, {method:'POST', credentials:'same-origin', cache:'no-store', signal,
    headers:{Authorization:'Bearer ' + token, 'Content-Type':'application/json', Accept:'application/x-ndjson'},
    // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    body:JSON.stringify({...data, activityEvents:true, planEvents:true, planPreviewEvents:true, ...(taskId && {taskLinkEvents:true})})});
    // end
    // end
    // end
    // end
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/x-ndjson')) {
    const result = await response.json().catch(() => null);
    if (!response.ok || !result || (result.errorCode !== undefined && result.errorCode !== 0)) {
      // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
      // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
      const error = Error(result?.message || result?.error || '改稿请求失败（HTTP ' + response.status + '）。');
      error.disconnected = [502,503,504].includes(response.status);
      throw taskPauseError(error,result,response.status);
      // end
      // end
    }
    return result.errorCode === 0 ? result.data : result;
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
  const headerTaskId = response.headers.get('X-KF-Edit-Task');
  let awaitingTaskLink = Boolean(taskId && headerTaskId === null);
  if (taskId && headerTaskId !== null) onDelta?.({activity:'task-link',supported:headerTaskId === taskId});
  // end
  // end
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
  let pending = '', raw = '', timer, result, previewFile = data.file;
// end
  // modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
  function flushPreview() {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    onDelta?.(editPreview(raw, previewFile));
  }
  // end
  function receive(line) {
    const event = JSON.parse(line);
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    if (awaitingTaskLink) {
      awaitingTaskLink = false;
      onDelta?.({activity:'task-link',supported:event.type === 'task-link' && event.taskId === taskId});
    }
    if (taskId && event.type === 'task-link' && !result) return;
    // end
    // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
    if (event.type === 'activity' && event.state === 'files-completed') {
      if (Number.isInteger(event.count) && Number.isInteger(event.total) && event.count >= 0 && event.count <= event.total && event.total <= 48)
        onDelta?.({activity:event.state,count:event.count,total:event.total});
      return;
    }
    // end
    if (result) throw Error('改稿回执后收到额外数据。');
    // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
    if (event.type==='activity' && event.state==='task-usage') {
      if (event.usage?.id && event.usage.id===data.taskMeter?.id)
        onDelta?.({activity:'task-usage',usage:event.usage});
      return;
    }
    // end
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
    if (event.type === 'plan-preview') {
      if (typeof event.message === 'string' && event.message.length <= 4000)
        onDelta?.({activity:'plan-preview', message:event.message});
      return;
    }
    // end
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
    if (event.type === 'plan') {
      if (typeof event.message !== 'string' || !event.message.trim() || event.message.length > 4000)
        throw Error('改稿计划缺少有效说明。');
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
      onDelta?.({activity:event.origin === 'dialogue' ? 'edit-announcement' : 'plan', message:event.message});
      // end
      return;
    }
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
    if (event.type === 'error') {
      const error = Error(event.message || '模型请求失败。');
      // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
      taskPauseError(error,event,event.status);
      // end
// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
      if (event.repairExhausted === true) error.name = 'RepairExhausted';
      if (event.status === 504) error.name = 'TimeoutError';
      // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
      if (event.checkpoint && /^[a-f0-9]{64}$/.test(event.checkpoint.id) && typeof event.checkpoint.next === 'string' &&
          // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
          Array.isArray(event.checkpoint.files) && event.checkpoint.files.every(file => typeof file === 'string'))
          // end
        error.checkpoint = event.checkpoint;
      if (Array.isArray(event.attempts)) error.attempts = event.attempts;
      // end
// end
      throw error;
    }
    // end
    // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
    if (event.type === 'activity' && event.state === 'thinking') {
      onDelta?.({activity:'thinking', operation:event.operation});
      return;
    }
    if (event.type === 'activity' && event.state === 'validate') {
      flushPreview();
      if (Number.isSafeInteger(event.version) && event.version > 0)
        onDelta?.({activity:'validate', version:event.version, operation:event.operation, file:event.file});
      return;
    }
// end
    if (event.type === 'activity' && event.state === 'repair') {
      flushPreview();
      // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
      onDelta?.({activity:'repair', reason:event.reason, attempt:event.attempt, compact:event.compact, ...(event.previous && {previous:event.previous})});
      // end
      return;
    }
    if (event.type === 'activity' && event.state === 'processing') {
// end
// modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
      onDelta?.({activity:'processing', ...(event.operation && {operation:event.operation}),
        ...(event.operation === 'read' && ['directory','source','cached','search'].includes(event.readKind) && {
          readKind:event.readKind, file:typeof event.file === 'string' ? event.file : undefined
        })});
// end
      return;
    }
    // end
    if (event.type === 'result') {
      if (typeof event.result?.message !== 'string') throw Error('改稿回执缺少回复正文。');
      // modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
      flushPreview();
      // end
      result = event.result;
      return;
    }
    if (event.type === 'stage' && typeof event.file === 'string') {
      // modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
      flushPreview();
      raw = ''; previewFile = event.file;
      // end
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
      const operation = ['create','patch'].includes(event.operation) ? event.operation : undefined;
      onDelta?.({message:'',blocks:[],file:previewFile,...(operation && {operation,
        progress:typeof event.progress === 'string' ? event.progress.slice(0,100) : ''})});
      // end
      return;
    }
    if (event.type !== 'delta' || typeof event.delta !== 'string') throw Error('模型增量格式无效。');
    raw += event.delta;
    if (raw.length > 260000) throw Error('模型回复超出大小限制。');
    // modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
    if (timer === undefined) timer = setTimeout(flushPreview, 60);
    // end
  }
  try {
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      const lines = (pending + value).split('\n');
      pending = lines.pop();
      if (pending.length > 3000000) throw Error('改稿回执过大。');
      for (const line of lines) if (line.trim()) receive(line);
    }
    if (pending.trim()) receive(pending);
    // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
    if (!result || typeof result.message !== 'string') throw Object.assign(Error('模型回复中断，未收到完整改稿。'),{disconnected:true});
    // end
    return result;
  } finally {
    clearTimeout(timer);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
// end
