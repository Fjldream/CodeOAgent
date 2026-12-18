// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
import {spawn} from 'node:child_process';
import {rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {ClientError} from './project-store.mjs';

const watchdog = fileURLToPath(new URL('./run-supervisor.mjs',import.meta.url));
export class EngineProcessError extends ClientError {
  constructor(reason) {
    super(502,'开发进程未正常完成，已保留最近一次检查点。');
    this.reason = reason;
  }
}

// Entry is service-owned code, never a browser-supplied command. The watchdog
// receives neither the service environment nor any of its inherited stdio.
export async function* isolatedEvents({entry,cwd,input,signal,lifecycle,maxOutputBytes = 4194304,onSpawn}) {
  signal.throwIfAborted();
  const child = spawn(process.execPath,[watchdog],{
    env:{},stdio:['ignore','pipe','ignore','ipc'],shell:false,detached:true,
  });
  let closed = false,receipt,deadline,home,requested = false;
  function killGroup() {
    if (child.pid) {
      try { process.kill(-child.pid,'SIGKILL'); }
      catch { /* A missing group has already exited. Still require a cleanup receipt. */ }
    }
  }
  const send = message => {
    if (child.connected) child.send(message,error => { if (error && !closed) stop(); });
  };
  const stop = () => {
    if (closed || requested) return;
    requested = true;
    send({type:'stop'});
    child.stdout.destroy();
    // If even the trusted watchdog is stuck, do not silently reopen this task.
    deadline = setTimeout(() => { if (!closed) killGroup(); },5000);
    deadline.unref();
  };
  const finished = new Promise(resolve => {
    child.on('message',message => {
      if (message.type === 'scratch') home = message.home;
      if (message.type === 'spawn') onSpawn?.(message.pid,child.pid);
      if (message.type === 'closed') receipt = message;
    });
    child.once('error',() => { if (!child.pid) receipt = {reason:'isolation'}; });
    child.once('exit',code => {
      // A dead watchdog cannot acknowledge a stop. Its PID is the group ID
      // we created, never an ID from engine output or a persisted task.
      if (code !== 0) killGroup();
    });
    child.once('close',async code => {
      closed = true;
      clearTimeout(deadline);
      signal.removeEventListener('abort',stop);
      if (!receipt || (code !== 0 && child.pid)) {
        if (code === 0) killGroup();
        if (home) await rm(home,{recursive:true,force:true,maxRetries:2}).catch(() => {});
        resolve('cleanup');
      } else resolve(receipt.reason);
    });
  });
  signal.addEventListener('abort',stop,{once:true});
  try {
    lifecycle?.track(finished);
    send({type:'start',cwd,entry,input,maxOutputBytes});
    const decoder = new TextDecoder('utf8',{fatal:true});
    let pending = '';
    for await (const chunk of child.stdout) {
      signal.throwIfAborted();
      const lines = (pending + decoder.decode(chunk,{stream:true})).split('\n');
      pending = lines.pop();
      for (const line of lines) {
        signal.throwIfAborted();
        let event;
        try { event = JSON.parse(line); }
        catch { throw new EngineProcessError('protocol'); }
        if (!event || typeof event.type !== 'string') throw new EngineProcessError('protocol');
        yield event;
        // Release the simulated turn only after the adapter has durably
        // checkpointed the actual write. A stop can win while it is waiting.
        // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
        if (event.type === 'tool_use' || event.type === 'user') {
          signal.throwIfAborted();
          if (!requested && !closed) send({type:'next'});
        }
        // end
      }
    }
    const reason = await finished;
    signal.throwIfAborted();
    if (reason) throw new EngineProcessError(reason);
    if (pending || decoder.decode()) throw new EngineProcessError('protocol');
  } finally {
    stop();
    await finished;
  }
}
// end
