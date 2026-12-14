// modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
import { calculationPointUses, type PointUse } from './calc-point-flow.ts';
// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import { installedCalculationStatus, recentCalculationFault, savedCalculationModule, type CalculationFault } from './calc-script-files.ts';
// end
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
import { HttpError } from './shared.ts';
import { calculationRoot, installedAccessDigest } from './calc-script-files.ts';
import { calculationExecutions } from './calc-executions.ts';
// end

type Row = Record<string, any>;
export const hostNames = { periods: '周期性脚本', APIs: '请求式脚本', dataChanges: '数据变化脚本',
  conditions: '条件事件', functions: '自定义函数', systemScripts: '系统脚本' } as const;
export type ScriptHost = keyof typeof hostNames;
type Instance = { appId: string; nodeId: string; name: string };
export type ResolvedPoint = PointUse & {
  appId: string;
  source: string;
  pageAliases: string[];
  device?: string;
  address?: string;
};
export type CalculationFlow = {
  projectId: string;
  project: string;
  scriptId: string;
  script: string;
  host: string;
  uses: ResolvedPoint[];
  gaps: string[];
  instance?: Instance;
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  installed: 'same' | 'different' | 'unknown';
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
  recentFault?: CalculationFault;
  executions?: string[];
// end
  schedule?: string;
  // end
};
const phaseNames = {in: '进入', exist: '存在', out: '离开'};
const phaseKeys = Object.keys(phaseNames) as (keyof typeof phaseNames)[];
type ScanOptions = {
  projectId: string;
  project: string;
  tenant: string;
  aliases: Row[];
  dictionary: Row[];
  list: (host: ScriptHost) => Promise<Row[] | undefined>;
  instance?: Instance;
  relevant: (uses: PointUse[], host: ScriptHost, id: string) => boolean;
  resolvePoint: (use: PointUse) => Promise<ResolvedPoint | undefined>;
  gap: (message: string) => void;
};

export async function scanCalculationProject(options: ScanOptions) {
  const {tenant, projectId, project, dictionary, instance} = options;
  const flows: CalculationFlow[] = [];
  const analyzed = new Set<string>();
  const confirm: (() => Promise<void>)[] = [];
  const hosts = Object.keys(hostNames) as ScriptHost[];
  const lists = await Promise.all(hosts.map(options.list));
  let allComplete = lists.every(Boolean);
  let remaining = 64;
  let bytes = 0;
  for (const [index, host] of hosts.entries()) {
    const rows = lists[index];
    if (!rows) { options.gap('部分计算脚本登记不可读。'); continue; }
    for (const row of rows) {
      if (!row || row.enabled === false || row.enable === false || row.whetherenable === '否') continue;
      if (typeof row.GUID !== 'string' || !row.GUID || rows.filter(item => item?.GUID === row.GUID).length !== 1) {
        allComplete = false;
        options.gap('部分计算脚本标识缺失或重名。');
        continue;
      }
      const phases = host === 'conditions' ? phaseKeys : [undefined];
      let complete = true;
      for (const phase of phases) {
        if (remaining <= 0 || bytes >= 1_500_000 || flows.length >= 24) {
          options.gap('计算工程脚本较多，仅核对了部分正文。');
          return {flows, analyzed, confirm, complete: false};
        }
        remaining--;
        const file = phase ? row[phase] : row.file;
        if (typeof file !== 'string' || rows.filter(other => other && (host === 'conditions'
          ? phaseKeys.some(key => other[key] === file) : other.file === file)).length !== 1) {
          complete = false;
          continue;
        }
        const saved = await savedCalculationModule(tenant, projectId, file);
        if (!saved) { complete = false; continue; }
        bytes += Buffer.byteLength(saved.source);
        const {uses, gaps} = calculationPointUses(saved.source, dictionary);
        if (gaps.length) complete = false;
        if (!options.relevant(uses, host, row.GUID)) continue;
        const resolved: ResolvedPoint[] = [];
        const issues = new Set(gaps);
        for (const use of uses) {
          const point = await options.resolvePoint(use);
          if (point) resolved.push(point);
          else issues.add('第 ' + use.line + ' 行的连接、点或实例权限待核对');
        }
        const digest = saved.digest;
        const registration = {host, row, uses, aliases:options.aliases, dictionary};
        const compare = () => instance ? installedCalculationStatus(projectId, instance.appId, instance.nodeId,
          file, digest, registration) : 'unknown' as const;
        const installed = await compare();
        const script = String(row.functionName || row.name || row.GUID) + (phase ? ' / ' + phaseNames[phase] : '');
        // modified by jinlong.feng at 2026-12-12 开发助手上线准备
        const recentFault = instance && installed === 'same' && resolved.length ? await recentCalculationFault({
          nodeId:instance.nodeId, projectId, appId:instance.appId, appName:instance.name,
          file, script:String(row.functionName || row.name || row.GUID),
        }) : undefined;
        const schedule = host === 'periods' && row.periodType === 'interval' && row.interval && row.unit
          ? String(row.interval) + ' ' + row.unit + (row.startTime ? '，起始 ' + row.startTime : '') : undefined;
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
        const root = instance && installed === 'same' && (resolved.length || (!uses.length && !issues.size)) &&
          process.env.KF_AGENT_CALC_DIAGNOSTICS === 'true'
          ? calculationRoot(instance.nodeId) : undefined;
        const access = instance && root ? await installedAccessDigest(root, projectId, instance.appId) : undefined;
        const multiplier = ({s:1000, min:60000, hour:3600000} as Record<string,number>)[row.unit];
        const intervalMs = schedule && multiplier && Number(row.interval) > 0 ? multiplier * Number(row.interval) : undefined;
        const executions = root && instance && access ? await calculationExecutions({
          root, project:projectId, app:instance.appId, file, digest, access, uses:resolved, intervalMs,
        }) : undefined;
        flows.push({projectId, project, scriptId: row.GUID, script, host: hostNames[host],
          uses: resolved, gaps: [...issues], installed, instance, recentFault, schedule, executions});
// end
        // end
        confirm.push(async () => {
          const current = await savedCalculationModule(tenant, projectId, file);
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
          if (current?.digest !== digest || (installed !== 'unknown' && await compare() !== installed) ||
              (access && root && instance && await installedAccessDigest(root, projectId, instance.appId) !== access))
// end
            throw new HttpError(409, '取证期间计算脚本文件已变化，请重新核对。');
        });
      }
      if (complete) analyzed.add(host + ':' + row.GUID);
      else allComplete = false;
    }
  }
  return {flows, analyzed, confirm, complete: allComplete};
}

// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
export function executionLines(flow: CalculationFlow): string[] {
  return flow.executions ?? [];
}

export function calculationHeading(flow: CalculationFlow) {
// end
  const instance = flow.instance;
  const status = {same:'节点脚本、登记和点连接与保存版一致', different:'节点脚本或登记配置与保存版不同', unknown:'节点脚本和连接待核对'};
  return flow.project + ' · ' + flow.host + '「' + flow.script + '」' +
    (instance ? ' · 计算 App ' + instance.name + '（' + instance.appId + '）' : ' · 运行中的计算 App 未唯一核实') +
    // modified by jinlong.feng at 2026-12-12 开发助手上线准备
    ' · ' + status[flow.installed] + (flow.schedule ? ' · 周期 ' + flow.schedule : '');
    // end
}

export function pointDescription(point: ResolvedPoint) {
  const role = {read: '读取', write: '写回', local: '词典内存赋值，外部写回待核对'};
  return role[point.direction] + ' · 第 ' + point.line + ' 行 ' + point.method +
    (point.dictionary ? '「' + point.dictionary + '」' : '') + ' · ' + point.alias + ' → ' + point.source +
    '（App ' + point.appId + '） / ' + point.tag +
    (point.device ? ' · ' + point.device : '') + (point.address != null ? ' 地址 ' + point.address : '');
}
// end
