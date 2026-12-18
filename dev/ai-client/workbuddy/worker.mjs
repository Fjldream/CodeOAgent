// modified by jinlong.feng at 2026-12-14 WorkBuddy开发态模型接入
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {fork} from 'node:child_process';
// modified by jinlong.feng at 2026-12-17 智能客户端登录续接与原任务保护
import {pathToFileURL} from 'node:url';
// end
// modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择
import {assertModelAvailable} from './protocol.mjs';
// end

// modified by jinlong.feng at 2026-12-17 智能客户端登录续接与原任务保护
// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
export function createWorkBuddyHandler(dir,spawnRequest=fork,{inspectStudio,openStudio} = {}) {
// end
// end
  const file=join(dir,'kf-binding.json');
  const cwd=join(dir,'workspace');
  mkdirSync(cwd,{recursive:true,mode:0o700});
  let state;
  try {state=JSON.parse(readFileSync(file,'utf8'));}
  catch(error){if(error.code!=='ENOENT')throw error;}
  function persist(next) {
    writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600});
    renameSync(file+'.tmp',file);
    state=next;
  }

  let active,verified=false,problem=state?.loginRequired?'login':'';
  // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
  // The legacy request may already have sent its final IPC message while
  // the operating system is still closing the process and its pipes.
  const draining = new Set();
  // end
  function requireLogin() {
    // A cached SDK profile can outlive its access token. Only a successful
    // interactive login may clear a confirmed rejection, even after restart.
    verified=false;
    problem='login';
    state={...state,loginRequired:true};
    try {persist(state);}
    catch {
      // Keep this worker locked and return any receipt that was already billed.
    }
  }

  function status() {
    const connected=!!(state?.subject&&verified);
    return {connected,pending:active?.command==='auth',busy:!!active,
      ...(problem&&{problem}),...(connected&&{revision:state.revision,models:state.models})};
  }

  function execute(job,onUrl,signal) {
    if (active) throw Error('busy');
    return new Promise((resolve,reject)=>{
      const child=spawnRequest(new URL('request.mjs',import.meta.url),[],{
        cwd,detached:true,stdio:['ignore','ignore','ignore','ipc'],env:{
          HOME:dir,PATH:process.env.PATH,LANG:'C.UTF-8',
          XDG_CONFIG_HOME:join(dir,'.config'),XDG_CACHE_HOME:join(dir,'.cache'),XDG_DATA_HOME:join(dir,'.local/share')
        }
      });
      function finish(err,value) {
        if (active?.child!==child)return;
        // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
        if (child.pid && child.exitCode == null && child.signalCode == null) {
          draining.add(child);
          child.once('close', () => draining.delete(child));
        }
        // end
        active=null;
        clearTimeout(timer);
        signal?.removeEventListener('abort',cancel);
        if (child.pid) {try {process.kill(-child.pid,'SIGKILL');} catch {}}
        if (err) reject(Error(err));
        else resolve(value);
      }
      const cancel=()=>finish('cancel');
      const timer=setTimeout(()=>finish('timeout'),job.command==='auth'?310000:150000);
      active={child,command:job.command,cancel};
      child.on('message',data=>{
        if (data.url) onUrl?.(data.url);
        else finish(data.error,data.done);
      });
      child.on('error',()=>finish('failed'));
      child.on('exit',()=>finish('failed'));
      if(signal?.aborted)return cancel();
      signal?.addEventListener('abort',cancel,{once:true});
      child.send(job);
    });
  }

  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
  async function handle(job,signal,stream) {
    const {command,owner,revision}=job;
    if (!/^[a-f0-9]{64}$/.test(owner) || (state && state.owner!==owner)) throw Error('owner');
    if (command === 'studio-stop' || command === 'studio-ack') {
      if (active?.command !== 'studio-run' || owner !== active.owner ||
          job.runId !== active.runId || job.attempt !== active.attempt) throw Error('selection');
      if (command === 'studio-stop') {
        if (Object.keys(job).some(key => !['command','owner','runId','attempt'].includes(key)))
          throw Error('input');
        active.stop();
        return {stopping:true};
      }
      if (!active.ack) throw Error('selection');
      active.ack(job);
      return {accepted:true};
    }
    if (command === 'studio-run') {
      if (active || draining.size) throw Error('busy');
      if (!state || state.loginRequired || problem) throw Error('login');
      if (typeof openStudio !== 'function' || typeof stream?.write !== 'function' ||
          ![job.runId,job.attempt].every(id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id)))
        throw Error('input');
      const controller = new AbortController();
      const stop = () => controller.abort('cancel');
      const lease = {command,owner,runId:job.runId,attempt:job.attempt,stop};
      active = lease;
      // modified by jinlong.feng at 2026-12-18 智能客户端取消开发总时限
      // Studio runs have no worker wall-clock deadline. Stop on explicit
      // cancellation or disconnection and retain the lease until cleanup.
      signal?.addEventListener('abort',stop,{once:true});
      try {
        if (signal?.aborted) stop();
        stream.ready?.();
        const {runStudio} = await import('./studio-run.mjs');
        lease.unconfirmed = true;
        const end = await runStudio({job,home:dir,state,problem,openStudio,lease,stream,controller});
        lease.unconfirmed = end.cleanup !== true;
        return end;
      } finally {
        signal?.removeEventListener('abort',stop);
        if (active === lease && !lease.unconfirmed) active = null;
      }
      // end
    }
    // end
    // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
    // Acquire synchronously, before module loading or an account check can yield.
    // Retain the slot through cancellation until the isolated checker closes.
    if (command === 'studio-snapshot' || command === 'studio-check') {
      if (active || draining.size) throw Error('busy');
      if (!state) throw Error('login');
      const lease = {command};
      active = lease;
      const controller = new AbortController();
      const stop = () => controller.abort();
      const timeout = setTimeout(stop, 30000);
      signal?.addEventListener('abort', stop, {once:true});
      try {
        if (signal?.aborted) stop();
        const {inspectStudioSlot} = await import('./studio-slot.mjs');
        return await inspectStudioSlot({job, state, problem, home:dir,
          signal:controller.signal, inspect:inspectStudio});
      } catch (error) {
        if (error?.message === 'cleanup') {
          lease.unconfirmed = true;
          throw Error('failed');
        }
        if (controller.signal.aborted) throw Error(signal?.aborted ? 'cancel' : 'timeout');
        const allowed = ['owner', 'input', 'login', 'model', 'catalog', 'selection'];
        throw Error(allowed.includes(error?.message) ? error.message : 'failed');
      } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', stop);
        if (active === lease && !lease.unconfirmed) active = null;
      }
    }
    // end
    if (!state) {
      if (command!=='auth')return {connected:false};
      persist({owner});
    }
    if(command==='cancel') {
      if(active?.command==='auth')active.cancel();
      return {cancelled:true};
    }
    if(command==='status'||command==='refresh') {
      if (!active && state.subject && !state.loginRequired && (!verified || command==='refresh')) {
        try {
          const info=await execute({command:'inspect'});
          if (info.subject!==state.subject || info.problem==='login') requireLogin();
          else {
            persist({...state,models:info.models});
            verified=true;
            problem='';
          }
        } catch (error) {
          if (error.message!=='login') throw error;
          requireLogin();
        }
      }
      return status();
    }
    if(active) throw Error('busy');
    if(command==='logout') {
      verified=false;
      persist({owner});
      await execute({command});
      problem='';
      return status();
    }
    if(command==='auth') {
      if(verified&&state.subject)return status();
      problem='';
      return new Promise((resolve,reject)=>{
        execute({command},url=>resolve({url,pending:true})).then(info=>{
          if (!info?.subject || info.problem==='login') throw Error('login');
          persist({owner,subject:info.subject,models:info.models,revision:randomUUID()});
          verified=true;
          resolve(status());
        }).catch(error=>{
          verified=false;
          if (error.message==='login' && state.subject && !state.loginRequired) requireLogin();
          else problem=state.loginRequired || error.message!=='cancel' ? 'login' : '';
          reject(error);
        });
      });
    }
  // modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择
    // A lease from before reauthorization says nothing about the new session.
    if (command!=='run' || !state.subject || !state.revision || state.loginRequired) throw Error('login');
    if (revision!==state.revision) throw Error('selection');
    if (!verified) throw Error('login');
    assertModelAvailable(state.models, job.input?.model);
  // end
    try {
      const result=await execute({command,expected:state.subject,input:job.input},null,signal);
      if (result?.problem==='login') requireLogin();
      return result;
    }catch(error){
  // modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择
      if (error.message==='login') requireLogin();
      if(error.message==='model') verified=false;
  // end
      throw error;
    }
  }

  return handle;
}

// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
export function createWorkBuddyServer(handle) {
  return createServer(async(req,res)=>{
    // end
    const controller=new AbortController();
    res.on('close',()=>controller.abort());
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    // A disconnected Center can close the response between a hook and a
    // write callback. Abort that request without taking down the slot.
    res.once('error',()=>controller.abort());
    // end
    try {
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
      const studio = req.url === '/studio-run';
      if(req.method!=='POST'||(!studio && req.url!=='/'))throw Error('input');
      const chunks=[];let length=0;
      for await(const chunk of req){
        if((length+=chunk.length)>(studio ? 32*1024*1024 : 8000000))throw Error('length');
        chunks.push(chunk);
      }
      const job = JSON.parse(Buffer.concat(chunks).toString());
      if (studio !== (job?.command === 'studio-run')) throw Error('input');
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      let activityBytes = 0;
      const stream = studio ? {
        // Optional, bounded and independent of ordered ACKs and model output.
        activity(entry) {
          if (req.headers['x-kf-studio-activity']!=='1' || res.destroyed || res.writableEnded || res.writableNeedDrain) return;
          const line = JSON.stringify({type:'activity',...entry})+'\n';
          activityBytes += Buffer.byteLength(line);
          if (activityBytes<=128*1024) res.write(line);
        },
        // end
        ready() {
          res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'});
          res.flushHeaders();
        },
        write(frame) {
          if (res.destroyed) throw Error('cancel');
          res.write(JSON.stringify(frame)+'\n');
        },
      } : undefined;
      const result=await handle(job,controller.signal,stream);
      if (!res.destroyed) res.end(JSON.stringify(result)+(studio ? '\n' : ''));
    }catch(e){
      if (res.headersSent || res.destroyed) return res.destroy();
      // end
  // modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择
      // modified by jinlong.feng at 2026-12-15 智能客户端按改稿目标验收与WorkBuddy错误反馈
      const safe=['input','length','login','selection','busy','failed','owner','credits','tool','tool-name','tool-json','tool-args','empty','mismatch','image','timeout','cancel','logout','model','catalog'];
      // end
  // end
      res.writeHead(409).end(JSON.stringify({error:safe.includes(e.message)?e.message:'failed'}));
    }
  });
  // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
}

if (import.meta.main ?? (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)) {
  process.umask(0o077);
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
  const openStudio = process.env.KF_WORKBUDDY_STUDIO === '1' ?
    async input => (await import('./studio-sdk.mjs')).openStudioSdk(input) : undefined;
  const handle = createWorkBuddyHandler(process.env.HOME,fork,{openStudio});
  // end
  createWorkBuddyServer(handle).listen({fd:3});
  // end
}
// end
// end
