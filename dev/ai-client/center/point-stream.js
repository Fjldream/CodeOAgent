// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
async function receivePointStream(url, token, body, signal, receive) {
  const connection = new AbortController();
  const abort = () => connection.abort();
  signal.throwIfAborted();
  signal.addEventListener('abort',abort,{once:true});
  let idle, reader;
  const armTimeout = () => {
    clearTimeout(idle);
    idle = setTimeout(abort,30000);
  };
  try {
    armTimeout();
    const response = await fetch(url,{method:'POST',cache:'no-store',signal:connection.signal,
      headers:{Authorization:'Bearer '+token,Accept:'application/x-ndjson','Content-Type':'application/json'},
      body:JSON.stringify(body)});
    if (!response.ok) {
      const message = (await response.json().catch(()=>null))?.error;
      throw Object.assign(Error(message || '实时连接失败（HTTP '+response.status+'）。'),{status:response.status});
    }
    if (!response.headers.get('content-type')?.includes('application/x-ndjson'))
      throw Object.assign(Error('当前服务尚未提供实时点位订阅，请核对宿主版本。'),{status:415});
    reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    for (;;) {
      armTimeout();
      const chunk = await reader.read();
      if (chunk.done) throw Error('实时连接中断。');
      pending += decoder.decode(chunk.value,{stream:true});
      let end;
      while ((end = pending.indexOf('\n')) >= 0) {
        const line = pending.slice(0,end);
        pending = pending.slice(end+1);
        if (!line.trim()) continue;
        const snapshot = JSON.parse(line);
        if (snapshot.streamError) throw Object.assign(Error(snapshot.streamError),{status:snapshot.status});
        receive(snapshot);
      }
    }
  } finally {
    clearTimeout(idle);
    signal.removeEventListener('abort',abort);
    connection.abort();
    reader?.releaseLock();
  }
}
// The caller owns the signal across reconnects and can invalidate the current project immediately.
export async function followPointStream(url,token,body,signal,receive,onDisconnect) {
  let delay = 1000;
  while (!signal.aborted) {
    try {
      await receivePointStream(url,token,body,signal,data=>{
        signal.throwIfAborted();
        receive(data);
        delay = 1000;
      });
    } catch (error) {
      if (signal.aborted) return;
      if (error.status && error.status < 500 && error.status !== 429) throw error;
      onDisconnect();
      await new Promise(resolve=>{
        const finish = () => {
          clearTimeout(timer);
          signal.removeEventListener('abort',finish);
          resolve();
        };
        const timer = setTimeout(finish,delay);
        signal.addEventListener('abort',finish,{once:true});
      });
      delay = Math.min(10000,delay*2);
    }
  }
}
// end
