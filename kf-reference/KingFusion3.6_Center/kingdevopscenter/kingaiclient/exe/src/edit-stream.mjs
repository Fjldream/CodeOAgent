// modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
// JSON clients keep their existing response. Only the terminal result authorizes an edit.
// modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
import {ClientError} from './project-store.mjs';
// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
import {workspaceTaskId} from './edit-checkpoints.mjs';
// end

const activeEdits = new Map();
const earlyStops = new Map();
const stopped = () => new ClientError(409,'本轮改稿已停止，原稿已保留。');

// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
// A continuation can carry the browser's repaired candidate in addition to the original request.
export const editRequestByteLimit = 1024 * 1024;
// end

export async function serveEdit(req, res, input, scope, json, generate) {
  const id = input?.stopEdit ?? input?.editId;
  if (id !== undefined && (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id))) return json(res,{message:'改稿请求标识无效。'},400);
  const key = JSON.stringify([...scope,id]);
  if (input?.stopEdit !== undefined) {
    const edit = activeEdits.get(key);
    if (edit) {
      edit.controller.abort(stopped());
      await edit.done;
    } else {
      // The stop request can arrive before the original request finishes authentication.
      if (!earlyStops.has(key)) {
        if (earlyStops.size >= 1024) return json(res,{message:'停止请求过多，请稍后重试。'},429);
        const timer = setTimeout(() => earlyStops.delete(key), 60_000);
        timer.unref();
        earlyStops.set(key,timer);
      }
    }
    return json(res,{stopped:true});
  }
  if (id && earlyStops.has(key)) {
    clearTimeout(earlyStops.get(key));
    earlyStops.delete(key);
    return json(res,{message:stopped().message},409);
  }
  if (id && activeEdits.has(key)) return json(res,{message:'本轮改稿已在进行。'},409);
  const controller = new AbortController();
  let finish;
  const done = new Promise(resolve => { finish = resolve; });
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  const background = workspaceTaskId(input);
  const close = () => { if (!background) controller.abort(stopped()); };
  if (background) res.setHeader('X-KF-Edit-Task',background);
  // end
  if (res.destroyed) return;
  if (id) activeEdits.set(key,{controller,done});
  res.once('close',close);
  try {
    // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
    if (req.headers.accept === 'application/x-ndjson') {
      const includeActivity = input?.activityEvents === true;
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
      // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
      const acceptedTaskId = input.taskLinkEvents === true ? background : undefined;
      return await sendEditStream(res, delta => generate(delta, controller.signal), includeActivity,
        input?.planEvents === true, input?.planPreviewEvents === true, acceptedTaskId);
      // end
      // end
      // end
    }
    // end
    // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
    try { return json(res,await generate(undefined,controller.signal)); }
    catch (error) {
      if (!error.taskPause) throw error;
      return json(res,{message:error.message,taskPause:error.taskPause,usage:error.usage,
        checkpoint:error.checkpoint,attempts:error.attempts},error.status || 503);
    }
    // end
  } finally {
    res.off('close',close);
    if (id) activeEdits.delete(key);
    finish();
  }
}
// end
// modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
// modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
// modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
export async function sendEditStream(res, generate, includeActivity = false, includePlan = false, includePlanPreview = false, acceptedTaskId) {
// end
  let draft = '';
// end
// end
// end
  function send(record) {
    if (res.destroyed || res.writableEnded) return;
    res.write(JSON.stringify(record) + '\n');
  }
  res.writeHead(200, {'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no'});
  res.flushHeaders();
  // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
  if (acceptedTaskId) send({type:'task-link',taskId:acceptedTaskId});
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
  // Blank NDJSON lines keep proxies connected without indicating any model progress.
  const keepAlive = setInterval(() => {
    if (!res.destroyed && !res.writableEnded) res.write('\n');
  },15000);
  // end
  try {
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
    // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
    const result = await generate((delta, stage) => {
      // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
      if (stage?.activity==='task-usage') {
        send({type:'activity',state:stage.activity,usage:stage.usage});
        return;
      }
      // end
      // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
      if (stage?.activity === 'thinking' || stage?.activity === 'validate') {
        if (includeActivity) send({type:'activity', state:stage.activity, operation:stage.operation,
          ...(stage.activity === 'validate' && {file:stage.file, version:stage.version})});
        return;
      }
// end
      if (stage?.activity === 'files-completed') {
        if (includeActivity) send({type:'activity',state:stage.activity,count:stage.count,total:stage.total});
        return;
      }
      // end
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
      if (stage?.activity === 'edit-announcement') {
        if (includePlan) send({type:'plan',origin:'dialogue',message:stage.message});
        return;
      }
      if (stage?.activity === 'plan-preview') {
      // end
        if (includePlan && includePlanPreview && draft !== stage.message) {
          draft = stage.message;
          send({type:'plan-preview', message:draft});
        }
        return;
      }
      // end
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
      if (stage?.activity === 'plan') {
        if (includePlan) send({type:'plan', message:stage.message});
        return;
      }
      if (includePlan && stage?.file && ['create','patch'].includes(stage.operation)) {
        send({type:'stage', file:stage.file, operation:stage.operation, progress:stage.progress});
        return;
      }
      // end
// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
      if (stage?.activity === 'repair') {
        // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
        if (includeActivity) send({type:'activity',state:'repair',attempt:stage.attempt,reason:stage.reason,compact:stage.compact,previous:stage.previous});
        // end
        return;
      }
      if (stage?.activity === 'processing') {
// end
        if (includeActivity) {
          // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
          const operation = ['plan','answer','create','patch','dialogue','read','preview'].includes(stage.operation) ? stage.operation : undefined;
          // end
// modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
          send({type:'activity', state:'processing', operation,
            ...(operation === 'read' && stage.readKind && {readKind:stage.readKind, file:stage.file})});
// end
        }
        return;
      }
      send(stage ? {type:'stage', file:stage.file} : {type:'delta', delta});
    });
    // end
// end
    send({type:'result', result});
  } catch (error) {
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
    // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
    send({type:'error', status:error.status, ...(error.repairExhausted && {repairExhausted:true}),
      // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
      ...(error.usage && {usage:error.usage}),...(error.taskPause && {taskPause:error.taskPause}),
      // end
      checkpoint:error.checkpoint,attempts:error.attempts,message:error.message || '模型回复中断。'});
    // end
// end
  } finally { clearInterval(keepAlive); res.end(); }
  // end
}
// end
