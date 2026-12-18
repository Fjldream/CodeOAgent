// modified by jinlong.feng at 2026-12-16 智能客户端复杂任务闭环与验收
import {link,mkdir,readFile,unlink,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {ClientError} from './project-store.mjs';

export async function optionalRecord(path) {
  try { return JSON.parse(await readFile(path,'utf8')); }
  catch (error) { if (error.code!=='ENOENT') throw error; }
}

// A hard link publishes an already written owner record atomically. Only the
// process that claimed this exact dead owner can remove it. No timeout can
// steal a slow live worker. The checkpoint path is local to one service host.
export async function ownRoot(folder,root,taskId) {
  await mkdir(folder,{recursive:true,mode:0o700});
  const token=randomUUID(), owner=join(folder,'owner-'+root), temp=join(folder,token);
  const conflict=()=>new ClientError(409,'原任务正在另一个窗口执行，请先查询进度。');
  await writeFile(temp,JSON.stringify({pid:process.pid,token,taskId}),{flag:'wx',mode:0o600});
  let interrupted;
  try {
    for (let attempt=0;attempt<3;attempt++) {
      try {
        await link(temp,owner);
        return {interrupted,async release(){
          if ((await optionalRecord(owner))?.token===token) await unlink(owner);
        }};
      } catch (error) { if (error.code!=='EEXIST') throw error; }
      const old=await optionalRecord(owner);
      if (!old) continue;
      if (!Number.isSafeInteger(old.pid) || old.pid<=0 || !/^[a-f0-9-]{36}$/.test(old.token)) throw conflict();
      try { process.kill(old.pid,0); throw conflict(); }
      catch (error) { if (error.code!=='ESRCH') throw conflict(); }
      const reclaim=join(folder,'reclaim-'+old.token);
      try { await link(temp,reclaim); }
      catch (error) { if (error.code==='EEXIST') throw conflict(); throw error; }
      try {
        if ((await optionalRecord(owner))?.token===old.token) {
          interrupted=old.taskId;
          await unlink(owner);
        }
      } finally { await unlink(reclaim); }
    }
    throw conflict();
  } finally { await unlink(temp); }
}

export function recordTransition(previous,id,state,seq,count) {
  const events=previous?.events || [];
  const latest=events.at(-1);
  if (latest?.id===id && latest.state===state && latest.count===count) return previous;
  return {current:id,events:[...events,{id,state,seq,count,at:Date.now()}].slice(-256)};
}
// end
