// modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
// JSON clients keep their existing response. Only the terminal result authorizes an edit.
// modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
import {ClientError} from './project-store.mjs';

const activeEdits = new Map();
const earlyStops = new Map();
const stopped = () => new ClientError(409,'本轮改稿已停止，原稿已保留。');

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
  const close = () => controller.abort(stopped());
  if (res.destroyed) return;
  if (id) activeEdits.set(key,{controller,done});
  res.once('close',close);
  try {
    // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
    if (req.headers.accept === 'application/x-ndjson') {
      const includeActivity = input?.activityEvents === true;
      return await sendEditStream(res, delta => generate(delta, controller.signal), includeActivity);
    }
    // end
    return json(res,await generate(undefined,controller.signal));
  } finally {
    res.off('close',close);
    if (id) activeEdits.delete(key);
    finish();
  }
}
// end
// modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
export async function sendEditStream(res, generate, includeActivity = false) {
// end
  function send(record) {
    if (res.destroyed || res.writableEnded) return;
    res.write(JSON.stringify(record) + '\n');
  }
  res.writeHead(200, {'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no'});
  res.flushHeaders();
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
      if (stage?.activity === 'processing') {
        if (includeActivity) {
          const operation = ['plan','answer','create','patch'].includes(stage.operation) ? stage.operation : undefined;
          send({type:'activity', state:'processing', operation});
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
    send({type:'error', status:error.status, message:error.message || '模型回复中断。'});
  } finally { clearInterval(keepAlive); res.end(); }
  // end
}
// end
