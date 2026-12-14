// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open, realpath } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import type { ResolvedPoint } from './calc-trace.ts';

type Target = {
  root: string;
  project: string;
  app: string;
  file: string;
  digest: string;
  access: string;
  intervalMs?: number;
  uses: ResolvedPoint[];
};

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const hex = /^[a-f0-9]{64}$/;
const method = /^(?:Asyn)?(?:KIO|KS)(?:Query|Update)Datas$/;

async function tail(file: string) {
  try {
    if (await realpath(file) !== file) return '';
    const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > 524288) return '';
      const bytes = Buffer.alloc(stat.size);
      const {bytesRead} = await handle.read(bytes, 0, bytes.length, 0);
      const text = bytes.toString('utf8', 0, bytesRead);
      return text.slice(0, text.lastIndexOf('\n') + 1);
    } finally { await handle.close(); }
  } catch { return ''; }
}

type Call = {method:string; points:string[]; state:'returned'|'pending'|'unknown'|'threw'; code?:number};
type Run = {id:string; start:number; end:number; state:'returned'|'threw'; calls:Call[]; partial:boolean};

function parse(line: string, target: Target, fileHash: string, now: number): Run | undefined {
  if (!line || line.length > 16384) return;
  let row;
  try { row = JSON.parse(line); } catch { return; }
  if (row?.schema !== 1 || row.project !== target.project || row.app !== target.app ||
      row.file !== fileHash || row.digest !== target.digest || row.access !== target.access ||
      typeof row.id !== 'string' || !/^[0-9a-f]{16}-[1-9][0-9]{0,15}$/.test(row.id) ||
      !Number.isSafeInteger(row.start) || !Number.isSafeInteger(row.end) || row.start < 0 ||
      row.end < row.start || row.end > now || now - row.end > 86400000 ||
      !['returned','threw'].includes(row.state) || typeof row.partial !== 'boolean' ||
      !Array.isArray(row.calls) || row.calls.length > 16) return;
  for (const call of row.calls) {
    if (typeof call?.method !== 'string' || !method.test(call.method) ||
        !Array.isArray(call.points) || call.points.length > 96 ||
        !call.points.every((key: unknown) => typeof key === 'string' && hex.test(key)) ||
        !['returned','threw','pending','unknown'].includes(call.state) ||
        (call.state === 'returned' && !Number.isSafeInteger(call.code))) return;
  }
  return row;
}

// The runtime only provides an aggregate result per adapter call. Never infer a per-point acknowledgement.
function describe(run: Run, target: Target, now: number) {
  const overdue = target.intervalMs && now - run.end > Math.max(5000, target.intervalMs * 2);
  const when = new Date(run.start).toISOString() + ' 至 ' + new Date(run.end).toISOString();
  const parts = ['执行回执 · ' + when + ' · ' + run.id + ' · ' +
    (run.state === 'threw' ? '脚本执行异常' : '脚本正常返回') + (overdue ? '（已超过两个周期，仅供历史核对）' : '')];
  const visible = target.uses.filter(use => method.test(use.method)).map(use => ({
    ...use, key: hash(JSON.stringify([use.alias, use.tag])),
  }));
  const writes = new Map(visible.filter(use => use.direction === 'write')
    .map(use => [use.method + use.key, use.alias + ' / ' + use.tag] as const));
  for (const call of run.calls) {
    const points = visible.filter(use => use.method === call.method && call.points.includes(use.key));
    if (!points.length) continue;
    const labels = [...new Set(points.map(use => use.alias + ' / ' + use.tag))];
    const write = call.method.includes('Update');
    if (write) for (const point of points) writes.delete(point.method + point.key);
    const code = call.state === 'returned' ? '返回码 ' + call.code + (call.code === 0 ? '（接口成功）' : '（接口失败）')
      : call.state === 'threw' ? '调用异常' : '脚本结束时未取得返回码';
    parts.push((write ? '写回' : '读取') + ' · ' + call.method + ' · ' + labels.join('、') + ' · ' + code);
  }
  if (run.partial) parts.push('本轮调用记录不完整。');
  if (writes.size) parts.push('本轮未观察到这些点的写回调用 · ' + [...writes.values()].join('、'));
  return parts;
}

export async function calculationExecutions(target: Target, now = Date.now()) {
  if (process.env.KF_AGENT_CALC_DIAGNOSTICS !== 'true' || !isAbsolute(target.root) ||
      ![target.app,target.project].every(value => /^[a-zA-Z0-9_-]{1,128}$/.test(value)) ||
      !hex.test(target.digest) || !hex.test(target.access)) return [];
  const root = await realpath(target.root).catch(() => '');
  if (!root) return [];
  const file = join(root, 'assistant-calculation', target.project, target.app, 'executions.jsonl');
  const fileHash = hash(target.file);
  const records = new Map<string, Run>();
  for (const path of [file, file + '.1']) {
    for (const line of (await tail(path)).split('\n').reverse()) {
      const record = parse(line, target, fileHash, now);
      if (record && !records.has(record.id)) records.set(record.id, record);
      if (records.size === 3) break;
    }
    if (records.size === 3) break;
  }
  if (!records.size) return [];
  const ordered = [...records.values()].sort((a,b) => b.end - a.end);
  const lines = ordered.flatMap(row => describe(row, target, now));
  if (target.uses.some(use => use.direction === 'write'))
    lines.push('以上为最近完成的脚本调用。写回码覆盖整次请求，逐点是否生效需另查目标点的值、质量与源时间。');
  return lines;
}
// end
