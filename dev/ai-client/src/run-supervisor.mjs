// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
import {spawn} from 'node:child_process';
import {mkdtemp,realpath,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sandboxCommand} from './run-sandbox.mjs';

// One watchdog per invocation. Only the service owns the IPC channel. Neither
// the worker nor a task file can choose the process group we signal.
let worker,stopping,started = false;
function stop(reason) {
  stopping ||= reason;
  worker?.stdout.resume();
  worker?.stderr.resume();
  if (worker?.pid && worker.exitCode === null && worker.signalCode === null) {
    // The sandbox forbids child creation. Linux bwrap also tears down its
    // private PID namespace on launcher death. The service owns the group.
    worker.kill('SIGKILL');
  }
}
function send(message) {
  if (process.connected) process.send(message,error => {
    if (error) stop('disconnected');
  });
}

async function supervise({cwd,entry,input,maxOutputBytes}) {
  let home,reason;
  try {
    home = await mkdtemp(join(await realpath(tmpdir()),'kf-engine-'));
    send({type:'scratch',home});
    const {file,args,env} = await sandboxCommand({cwd,home,entry});
    if (stopping || !process.connected) return;
    worker = spawn(file,args,{cwd,env,detached:false,shell:false,stdio:['pipe','pipe','pipe']});
    const closed = new Promise(resolve => {
      worker.once('error',() => stop('isolation'));
      worker.once('close',code => resolve(code));
    });
    let bytes = 0;
    function count(chunk) {
      bytes += chunk.length;
      if (bytes > maxOutputBytes) stop('output-limit');
      return !stopping;
    }
    // Discard stderr (including provider diagnostics). Count it against the
    // same limit. Never forward raw worker data over the control channel.
    worker.stderr.on('data',count);
    worker.stderr.on('error',() => stop('engine-exit'));
    worker.stdout.on('error',() => stop('engine-exit'));
    worker.stdout.on('data',chunk => {
      if (count(chunk) && !process.stdout.write(chunk)) {
        worker.stdout.pause();
        process.stdout.once('drain',() => worker.stdout.resume());
      }
    });
    worker.stdin.on('error',() => {});
    worker.once('spawn',() => {
      send({type:'spawn',pid:worker.pid});
      worker.stdin.write(JSON.stringify(input)+'\n');
    });
    const code = await closed;
    if (code !== 0) reason = 'engine-exit';
  } catch {
    stop('isolation');
  } finally {
    if (home) {
      try { await rm(home,{recursive:true,force:true,maxRetries:2}); }
      catch { reason = 'cleanup'; }
    }
    send({type:'closed',reason:reason === 'cleanup' ? reason : stopping || reason || null});
    if (process.connected) process.disconnect();
  }
}
process.stdout.on('error',() => stop('disconnected'));
process.on('disconnect',() => stop('disconnected'));
process.on('SIGTERM',() => stop('stopped'));
process.on('message',message => {
  if (!started && message.type === 'start') {
    started = true;
    void supervise(message);
  } else if (message.type === 'stop') stop('stopped');
  // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
  // Each accepted file batch releases exactly one waiting step. Keep stdin
  // open for subsequent steps. The worker owns normal completion.
  else if (message.type === 'next' && !stopping && worker?.stdin.writable)
    worker.stdin.write('next\n');
  // end
});
// end
