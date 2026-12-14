// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import { existsSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
import { HttpError } from './shared.ts';
import { modelLimits, modelStats } from './model-usage.ts';
// end

export function idleSeconds(input = process.env.KF_AGENT_ASK_IDLE_SECONDS) {
  const seconds=Number(input ?? 0);
  if (!Number.isSafeInteger(seconds) || seconds<0 || seconds>86400)
    throw Error('KF_AGENT_ASK_IDLE_SECONDS 需为 0 至 86400 的整数');
  return seconds;
}

export function watchModelProgress(controller:AbortController, latest:()=>number, seconds:number) {
  if (!seconds) return () => {};
  let sequence=latest(), changed=Date.now();
  const timer=setInterval(()=>{
    if (controller.signal.aborted) { clearInterval(timer); return; }
    const current=latest();
    if (current!==sequence) {
      sequence=current;
      changed=Date.now();
    } else if (Date.now()-changed>=seconds*1000) {
      clearInterval(timer);
      controller.abort(new HttpError(504,'连续 '+seconds+' 秒未收到问答进展，已结束本轮。可重试、切换模型或直接打开工程工具核对。'));
    }
  },Math.min(5000,seconds*1000));
  timer.unref();
  return () => clearInterval(timer);
}

export function serviceCapacity(home: string, configured = process.env.KF_AGENT_MAX_CONCURRENT) {
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
  const modelBudget = modelLimits();
  const limit = Number(configured ?? 8);
// end
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 256)
    throw Error('KF_AGENT_MAX_CONCURRENT 需为 1 至 256 的整数');
  const durations: number[] = [];
  let active = 0, completed = 0, failed = 0, rejected = 0;
  const draining = () => existsSync(join(home,'drain'));
  function snapshot() {
    const sorted = durations.slice().sort((a,b)=>a-b);
    const percentile = (value:number) => sorted[Math.ceil(value * sorted.length)-1] ?? null;
    return { at:new Date().toISOString(), uptimeSeconds:Math.floor(process.uptime()), draining:draining(),
      active, limit, completed, failed, rejected, sampleCount:durations.length,
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
      p50Ms:percentile(0.5), p95Ms:percentile(0.95), rssBytes:process.memoryUsage().rss,
      catalogModel: modelStats(), modelBudget };
// end
  }
  function publish() {
    // Aggregate counts only. No tenant, user, prompt, model credential, filename or engineering data.
    const path = join(home,'service-status.json');
    try {
      writeFileSync(path+'.next', JSON.stringify(snapshot())+'\n', {mode:0o600});
      renameSync(path+'.next', path);
    } catch {
      console.error('开发助手运行统计写入失败，请检查数据目录。');
    }
  }
  function acquire() {
    if (draining()) throw new HttpError(503,'助手正在维护，当前任务将继续运行，请稍后再试。');
    if (active >= limit) {
      rejected++;
      publish();
      throw new HttpError(429,'助手并发任务已达上限，请稍后重试。');
    }
    const started = performance.now();
    active++;
    publish();
    let done = false;
    return (ok:boolean) => {
      if (done) return;
      done=true;
      active--;
      if (ok) completed++; else failed++;
      durations.push(Math.round(performance.now()-started));
      if (durations.length>256) durations.shift();
      publish();
    };
  }
  return {acquire,snapshot,publish,draining};
}
// end
