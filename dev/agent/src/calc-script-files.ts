// modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import { constants, realpathSync } from 'node:fs';
// end
import { open, realpath } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { createHash } from 'node:crypto';
import type { ScriptHost } from './calc-trace.ts';
import type { PointUse } from './calc-point-flow.ts';

const key = /^[A-Za-z0-9_-]{1,128}$/;
const fileName = /^[^/\\:\x00-\x1f]{1,240}\.js$/iu;
const maxBytes = 240_000;

// Match the native ScriptStore layout. Directory roots come only from the service configuration.
// No path from a browser, AI response, search snippet or user-selected file is accepted here.
async function readProjectFile(root: string, folders: string[], file: string, common = false) {
  if (!isAbsolute(root) || !folders.every(folder => key.test(folder))) return;
  if (common ? !/^[a-zA-Z]+\.json$/.test(file) : !fileName.test(file)) return;
  try {
    const canonicalRoot = await realpath(root);
    const path = join(canonicalRoot, ...folders, 'project', common ? 'Common' : '', file);
    if (await realpath(path) !== path) return;
    const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > maxBytes) return;
      const bytes = Buffer.alloc(stat.size + 1);
      const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
      if (bytesRead !== stat.size || (await handle.stat()).mtimeMs !== stat.mtimeMs) return;
      const content = bytes.subarray(0, bytesRead);
      return {source:content.toString('utf8'), digest:createHash('sha256').update(content).digest('hex')};
    } finally {
      await handle.close();
    }
  } catch {
    return undefined;
  }
}

export function savedCalculationModule(tenant: string, project: string, file: string) {
  return readProjectFile(process.env.KF_AGENT_CENTER_SDB ?? '', [tenant, 'kingcalculation', project], file);
}

const sections = {periods:'period', APIs:'RESTfulAPI', conditions:'condition', functions:'customFunc',
  systemScripts:'systemScript', dataChanges:'dataChange'} as const;
type Row = Record<string, any>;
type Registration = {host: ScriptHost; row: Row; aliases: Row[]; dictionary: Row[]; uses: PointUse[]};

// modified by jinlong.feng at 2026-12-12 开发助手上线准备
export function calculationRoot(node: string) {
  if (!node || !key.test(node)) return;
  const config = process.env.KF_AGENT_CALC_NODES;
  if (!config) return node === process.env.KF_AGENT_CALC_NODE_ID ? process.env.KF_AGENT_CALC_NODE_SDB : undefined;
  try {
    const roots = JSON.parse(config);
    if (!roots || typeof roots !== 'object' || Array.isArray(roots) || !Object.hasOwn(roots,node)) return;
    const path = roots[node];
    if (typeof path !== 'string' || !isAbsolute(path)) return;
    const canonical = realpathSync(path);
    const unique = Object.entries(roots).every(([other, candidate]) => {
      if (node === other) return true;
      if (typeof candidate !== 'string' || !isAbsolute(candidate) || !key.test(other)) return false;
      try { return realpathSync(candidate) !== canonical; }
      catch { return true; } // An unavailable mount must not disable a different node.
    });
    return unique ? canonical : undefined;
  } catch { return; }
}

type FaultIdentity = {nodeId:string; projectId:string; appId:string; appName:string; file:string; script:string};
export type CalculationFault = {at:string; stage:'加载'|'执行'; writeCode?:string};

// Read a bounded tail of the node's native scriptGuard output. Never expose the raw message, path or stack.
export async function recentCalculationFault(target: FaultIdentity, now = Date.now()): Promise<CalculationFault | undefined> {
  if (process.env.KF_AGENT_CALC_DIAGNOSTICS !== 'true') return;
  const {nodeId,projectId,appId,appName,file,script} = target;
  const root = calculationRoot(nodeId);
  if (!root || !isAbsolute(root) || ![projectId,appId].every(id=>key.test(id)) || !fileName.test(file) ||
      !/^[\p{L}\p{N}_ -]{1,128}$/u.test(appName)) return;
  const clock = new Date(now);
  const date = [clock.getFullYear(),String(clock.getMonth()+1).padStart(2,'0'),String(clock.getDate()).padStart(2,'0')].join('-');
  try {
    const path = join(await realpath(root),'logs',appName,'log','system.'+date+'.log');
    if (await realpath(path) !== path) return;
    const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.nlink !== 1) return;
      const bytes = Buffer.alloc(Math.min(stat.size,262144));
      const {bytesRead} = await handle.read(bytes,0,bytes.length,stat.size-bytes.length);
      const location = '/kingcalculation/'+projectId+'/'+appId+'/project/'+file+':';
      for (const line of bytes.subarray(0,bytesRead).toString('utf8').split(/\r?\n/).reverse()) {
        if (line.length > 16000) continue;
        const parts = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{3} error (.+?) (\{.*\})$/.exec(line.trimEnd());
        if (!parts) continue;
        let event;
        try {event=JSON.parse(parts[2]);} catch {continue;}
        const load = '加载失败(语法错误或模块异常)';
        const stage = parts[1].endsWith('执行异常') ? '执行' : parts[1].endsWith(load) ? '加载' : undefined;
        if (!stage || event?.scriptName !== script || typeof event.scriptType !== 'string' ||
            parts[1] !== event.scriptType + '['+script+'] '+(stage === '执行' ? '执行异常' : load) ||
            typeof event.errorStack !== 'string' || !event.errorStack.replaceAll('\\','/').includes(location)) continue;
        const stamp = Date.parse(event.occurTime);
        if (!Number.isFinite(stamp) || stamp>now || now-stamp>86400000) continue;
        const code = typeof event.errorMessage === 'string' && /\bwrite code\s+(-?\d{1,9})$/i.exec(event.errorMessage);
        return {at:new Date(stamp).toISOString(),stage,...(code && {writeCode:code[1]})};
      }
    } finally {await handle.close();}
  } catch {return;}
}

// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
export async function installedAccessDigest(root: string, project: string, app: string) {
  return (await readProjectFile(root, ['kingcalculation', project, app], 'dataAccess.json', true))?.digest;
}

export async function installedCalculationStatus(project: string, app: string, node: string, file: string, digest: string,
// end
// end
  expected: Registration) {
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  const root = calculationRoot(node);
  if (!root) return 'unknown';
  // end
  const directory = ['kingcalculation', project, app];
  const installed = await readProjectFile(root, directory, file);
  if (!installed) return 'unknown';
  if (installed.digest !== digest) return 'different';
  async function list(name: string, section: string): Promise<Row[] | undefined> {
    const config = await readProjectFile(root, directory, name + '.json', true);
    if (!config) return;
    try {
      const rows = JSON.parse(config.source.replace(/^\uFEFF/, ''))?.[section];
      if (Array.isArray(rows) && rows.every(row => row && typeof row === 'object')) return rows;
    } catch { return; }
  }
  const {host, row, uses, aliases, dictionary} = expected;
  const [scripts, connections, variables] = await Promise.all([
    list(sections[host], host), list('dataAccess', 'dataAccess'),
    uses.some(use => use.dictionary) ? list('globalVar', 'globalVars') : [],
  ]);
  if (!scripts || !connections || !variables) return 'unknown';
  const matches = scripts.filter(entry => entry.GUID === row.GUID);
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  const fields = ['file','in','exist','out','name','functionName','whetherenable','enable','enabled','expression',
    'periodType','interval','unit','times','startTime','endTime'];
  // end
  if (matches.length !== 1 || fields.some(key => matches[0][key] !== row[key])) return 'different';
  function sameMapping(name: string, saved: Row[], actual: Row[], fields: string[]) {
    const original = saved.filter(item => item.name === name);
    const installed = actual.filter(item => item.name === name);
    return original.length === 1 && installed.length === 1 && fields.every(key => original[0][key] === installed[0][key]);
  }
  for (const use of uses) {
    if (!sameMapping(use.alias, aliases, connections, ['type','serverName','connectName'])) return 'different';
    if (use.dictionary && !sameMapping(use.dictionary, dictionary, variables,
      ['type','TagName','dataSourceType','dataSourceName'])) return 'different';
  }
  return 'same';
}
// end
