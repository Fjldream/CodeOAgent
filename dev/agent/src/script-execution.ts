// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
import { projectContext } from './alarm-rule.ts';
import { calcList } from './calc-config.ts';
import { connectionFamily } from './calc-sources.ts';
import { calculationHeading, executionLines, pointDescription, scanCalculationProject } from './calc-trace.ts';
import type { Center } from './center.ts';
import { appTarget, matchApp, permittedInstances } from './runtime.ts';
import { HttpError, type Context } from './shared.ts';

type Reader = Pick<Center, 'identity' | 'call' | 'allowed' | 'require'>;
type Dependency = Context & {runtimeApp?: string; runtimeNode?: string};
type Row = Record<string, any>;

export function wantsScriptExecution(question: string, context: Context) {
  if (!['period', 'request'].includes(context.kind) || !context.object || !context.projectId) return false;
  const text = question.replace(/\s+/g, '');
  if (text.length > 200 || /怎么|如何|怎样|为什么|解释|示例|生成|改写|改成|修改|帮我写|写个|新建|添加|删除|修复|触发一次|执行一[次遍]|运行一[次遍]|另外|顺便|同时|所有脚本|其他脚本|另一个脚本/.test(text))
    return false;
  if (/哪些脚本|哪个脚本|所有工程|全部工程|切换工程|脚本[「“"]|脚本(?:名(?:叫|为)?)?[a-zA-Z_]/.test(text)) return false;
  return /(?:执行|运行|读写|写回|调用)(?:的)?(?:回执|记录)|(?:读取|读写|写回|写入|调用)(?:的)?返回码/.test(text) &&
    /查|核对|核实|看看|看下|查看|最近|本轮|上次|上轮|最新|当前|选中|这个脚本|这段脚本|刚才/.test(text);
}

function unique(rows: unknown, accepts: (row: Row) => boolean): Row | undefined {
  const matches = Array.isArray(rows) ? rows.filter(row => row && accepts(row)) : [];
  return matches.length === 1 ? matches[0] : undefined;
}

async function collectionTags(center: Reader, token: string, projectId: string) {
  const points = await center.call(token, '/collect/variables', {projectId, groupId:'-1'});
  const allowed = new Set<string>(), duplicates = new Set<string>();
  if (!Array.isArray(points)) return allowed;
  for (const row of points) {
    if (typeof row?.tagName !== 'string') continue;
    if (allowed.has(row.tagName)) duplicates.add(row.tagName);
    else allowed.add(row.tagName);
  }
  for (const duplicate of duplicates) allowed.delete(duplicate);
  return allowed;
}

// The editor endpoint /calculation/scriptData claims a write lock. Use only the
// registration of the selected script and the saved and installed files instead.
export async function scriptExecution(center: Reader, token: string, context: Context, question: string)
  : Promise<{lines: string[]; dependencies: Dependency[]}> {
  if (!['period', 'request'].includes(context.kind) || !context.object || !context.projectId)
    throw new HttpError(400, '请先在计算工程打开周期性或请求式脚本。');
  await center.require(token, context);
  const identity = await center.identity(token);
  const [tenant] = JSON.parse(identity);
  const {projectId, object} = context;
  const host = context.kind === 'period' ? 'periods' : 'APIs';
  const project = projectContext('calculation', projectId);
  const read = (path: string, params: Record<string,string>) => center.call(token, path, {projectId, ...params});
  const target = appTarget(question);
  const node = question.match(/节点\s*[：:]?\s*[「“"]([^」”"\n]+)[」”"]/u)?.[1] ??
    question.match(/节点\s*[：:]?\s*([\w.-]+)/u)?.[1];

  async function snapshot() {
    const [scripts, aliases, variables, definitions, inventory] = await Promise.all([
      calcList(read, host, '-1'), calcList(read, 'dataAccess', '-1'), calcList(read, 'globalVars', '-1'),
      center.call(token, '/dataSource/getAllDataSource').catch(error => {
        if (error instanceof HttpError && error.status === 403) return [];
        throw error;
      }),
      center.call(token, '/opscenter/api/v1/opsResourceData'),
    ]);
    const script = unique(scripts.items, row => row.GUID === object);
    if (!script?.file || !unique(scripts.items, row => row.file === script.file) ||
        script.enabled === false || script.enable === false || ['否', false].includes(script.whetherenable))
      throw new HttpError(409, '当前脚本未能唯一匹配为已启用的保存版，请刷新脚本登记后重查。');

    const appResource = Array.isArray(inventory?.appResource) ? inventory.appResource.map((row: Row) =>
      ({...row, projectType: row.projectType == null || row.projectType === '' ? -1 : Number(row.projectType)})) : [];
    const running = (entry: Context, type: number) => permittedInstances({...inventory, appResource}, entry, type)
      .filter(app => {
        const row = unique(appResource, item => item.appId === app.appId);
        const owner = unique(inventory.nodeResource, item => item.nodeId === app.nodeId);
        return app.appId && app.name && app.nodeId && row && String(row.tenantId) === tenant &&
          row.appStatus === 'running' && Number(row.appDeployStatus) === 1 && !row.debug && !row.isLoadApp &&
          owner?.nodeStatus === 'running';
      });
    const candidates = running(project, 0).filter(app => !node || app.nodeId === node || app.nodeLabels?.includes(node));
    const instance = target ? matchApp(target, candidates).selected : candidates.length === 1 ? candidates[0] : undefined;
    if (!instance) throw new HttpError(409, '无法唯一确认有权且运行中的计算 App，请核对部署、节点和实例标识。');

    function resolve(alias: string) {
      const link = unique(aliases.items, item => item.name === alias);
      if (!link?.connectName || !link.serverName) return;
      const source = unique(definitions, item => item.name === link.connectName);
      if (!source?.guid || source.type !== link.type || !unique(definitions, item => item.guid === source.guid)) return;
      const entry = projectContext('datasource', source.guid);
      const match = unique(appResource, item => item.appName === link.serverName &&
        item.projectType === 3 && String(item.tenantId) === tenant);
      if (!match?.appId || match.projectId !== source.guid) return;
      const app = running(entry, 3).find(item => item.appId === match.appId);
      if (!app) return;
      const family = connectionFamily(source.config?.newWorkDateType || source.config?.newWorkDataType || source.type);
      return {app, entry, family, collection:source.config?.engineeringId, type:source.type};
    }
    return {registration:{script, aliases:aliases.items, dictionary:variables.items, instance}, resolve};
  }

  const saved = await snapshot();
  const {instance, script, aliases, dictionary} = saved.registration;
  const dependencies: Dependency[] = [{...project, runtimeApp:instance.appId, runtimeNode:instance.nodeId}];
  const checked = new Map<string, ReturnType<typeof saved.resolve>>();
  const tags = new Map<string, {available:Set<string>; used:Set<string>}>();
  async function sourceFor(alias: string) {
    if (checked.has(alias)) return checked.get(alias);
    checked.set(alias, undefined);
    const source = saved.resolve(alias);
    if (!source || !(await center.allowed(token, source.entry))) return;
    const {app, entry, family, collection} = source;
    if (family === 'kio') {
      if (typeof collection !== 'string' || !collection) return;
      if (!tags.has(collection)) {
        const upstream = projectContext('collection', collection);
        if (!(await center.allowed(token, upstream))) return;
        tags.set(collection, {available:await collectionTags(center, token, collection), used:new Set()});
        dependencies.push(upstream);
      }
    }
    checked.set(alias, source);
    dependencies.push({...entry, runtimeApp:app.appId, runtimeNode:app.nodeId});
    return source;
  }

  const result = await scanCalculationProject({
    projectId, tenant, project:'已保存计算工程', instance, aliases, dictionary,
    list: async section => section === host ? [script] : [],
    relevant: (_, section, id) => section === host && id === object,
    gap() {},
    async resolvePoint(use) {
      const source = await sourceFor(use.alias);
      if (!source || !['kio','ks'].includes(source.family ?? '')) return;
      if (use.dictionary) {
        if (!unique(dictionary, row => row.name === use.dictionary && row.dataSourceType === source.type)) return;
      } else if (source.family !== (use.method.includes('KIO') ? 'kio' : 'ks')) return;
      if (source.family === 'kio') {
        const points = tags.get(source.collection);
        if (!points?.available.has(use.tag)) return;
        points.used.add(use.tag);
      }
      return {...use, appId:source.app.appId, source:source.app.name, pageAliases:[]};
    },
  });
  const [flow] = result.flows;
  if (!flow) throw new HttpError(409, '未能读取当前脚本的保存版，请核对脚本文件与服务目录。');
  const current = await snapshot();
  if (JSON.stringify(saved.registration) !== JSON.stringify(current.registration) ||
      [...checked].some(([alias, source]) => source && JSON.stringify(source) !== JSON.stringify(current.resolve(alias))))
    throw new HttpError(409, '核对期间脚本、连接或目标实例发生变化，请刷新后重查。');
  for (const [project, {used}] of tags) {
    if (!used.size) continue;
    const currentTags = await collectionTags(center, token, project);
    if ([...used].some(tag => !currentTags.has(tag))) throw new HttpError(409, '核对期间目标点表发生变化，请刷新后重查。');
  }
  await Promise.all(result.confirm.map(confirm => confirm()));
  await Promise.all(dependencies.map(dependency => center.require(token, dependency)));
  if (await center.identity(token) !== identity) throw new HttpError(403, '核对期间账号已变化，请重新登录。');
  const receipts = executionLines(flow);
  const lines = [
    calculationHeading(flow) + ' · 节点 ' + instance.nodeId,
    ...(context.dirty ? ['编辑器有未保存修改。以下只核对保存版和节点实装。'] : []),
    ...flow.uses.map(pointDescription),
    ...flow.gaps.map(gap => '待核对 · ' + gap),
    ...receipts,
  ];
  if (!receipts.length) lines.push('未取得与当前保存版、目标实例和连接相符的执行回执。请核对节点记录、读取权限和触发时间，不能据此判定执行或写回成功。');
  return {lines, dependencies};
}
// end
