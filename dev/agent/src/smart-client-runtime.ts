// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
import { isIP } from 'node:net';
import type { Center } from './center.ts';
import { matchApp, permittedInstances, type AppTarget } from './runtime.ts';
import { HttpError, identifier, type Context } from './shared.ts';

// modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import { traceSmartClient, type SmartFilter } from './smart-client-trace.ts';
// end
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
import { calculationHeading, executionLines, pointDescription, type CalculationFlow } from './calc-trace.ts';
// end
type Reader = Pick<Center, 'call' | 'identity' | 'require'> & Partial<Pick<Center,'allowed'>>;
// end
type Row = Record<string, unknown>;
type BrowserTarget = { projectId: string; appId: string; nodeId: string; origin: string };
type RuntimeApp = {
  appId: string;
  nodeId: string;
  name: string;
  nodeName: string;
  nodeLabels: string[];
  registeredReleaseId?: string;
  deployed: string;
  process: string;
  origins: string[];
};
type Reading = {
  alias: string;
  value: string | number | boolean | null;
  quality: string | number | null;
  sourceTime: string | number | null;
  unit?: string;
  error?: string;
};
const variableLimit = 12;
const eventLimit = 8;
const proofLifetimeMs = 45_000;

function record(value: unknown): Row | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;
}

function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.flatMap(item => record(item) ?? []) : [];
}

function readable(value: unknown, limit = 160) {
  return typeof value === 'string' && value.length <= limit && value.trim() && !/[\x00-\x1f\x7f]/u.test(value)
    ? value.trim() : undefined;
}

function revision(value: unknown) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/u.test(value) ? value : undefined;
}

function runtimeOrigins(address: unknown, rawPort: unknown) {
  const port = Number(rawPort);
  if (typeof address !== 'string' || !isIP(address) || !Number.isInteger(port) || port < 1 || port > 65535) return [];
  const host = isIP(address) === 6 ? '[' + address + ']' : address;
  return ['http:', 'https:'].map(protocol => new URL(protocol + '//' + host + ':' + port).origin);
}

function actor(identity: string) {
  const [tenant, id] = JSON.parse(identity);
  return { tenant: String(tenant), accountId: String(id) };
}

async function inventory(reader: Reader, token: string, context: Context, tenant: string): Promise<RuntimeApp[] | null> {
  let payload;
  try { payload = await reader.call(token, '/opscenter/api/v1/opsResourceData'); }
  catch (error) {
    if (error instanceof HttpError && [403, 404, 502].includes(error.status)) return null;
    throw error;
  }
  if (!Array.isArray(payload?.nodeProApp) || !Array.isArray(payload?.nodeResource) || !Array.isArray(payload?.appResource)) return null;
  const appResource: Row[] = rows(payload.appResource).filter(app => app.projectId === context.projectId &&
    String(app.tenantId) === tenant && Number(app.projectType) === 7 && app.canOperate === true &&
    !app.debug && !app.isLoadApp && revision(app.appId)).map(app => ({ ...app, projectType: 7 }));
  const appRows = rows(payload.appResource);
  const nodeProApp = rows(payload.nodeProApp).map(node => ({ ...node, appPros: rows(node.appPros) }));
  const nodeResource = rows(payload.nodeResource);
  return permittedInstances({ appResource, nodeProApp, nodeResource }, context, 7).flatMap(app => {
    const matchingApps = appResource.filter(row => row.appId === app.appId);
    const matchingNodes = nodeResource.filter(node => node.nodeId === app.nodeId);
    if (matchingApps.length !== 1 || matchingNodes.length !== 1 || !revision(app.nodeId)) return [];
    const [row] = matchingApps;
    const [node] = matchingNodes;
    const deployed = Number(row.appDeployStatus) === 1;
    const running = node.nodeStatus === 'running' && row.appStatus === 'running';
    const origins = deployed && running ? runtimeOrigins(node.address, row.port) : [];
    // Logical nodes may share an address. Only a running App using the same address and port creates a collision.
    const nodesAtAddress = new Set(nodeResource.filter(other => revision(other.nodeId) &&
      runtimeOrigins(other.address, row.port).some(origin => origins.includes(origin))).map(other => other.nodeId));
    const appsAtAddress = new Set(nodeProApp.filter(owner => nodesAtAddress.has(owner.nodeId))
      .flatMap(owner => owner.appPros.map(item => item.appId)));
    const exclusive = !appRows.some(other => other.appId !== app.appId && appsAtAddress.has(other.appId) &&
      Number(other.port) === Number(row.port) && Number(other.appDeployStatus) === 1 && other.appStatus === 'running');
    return [{
      appId: app.appId,
      nodeId: app.nodeId,
      name: readable(app.name) ?? app.appId,
      nodeName: readable(node.nodeName) ?? app.nodeId,
      nodeLabels: (app.nodeLabels ?? []).flatMap(label => readable(label) ?? []),
      registeredReleaseId: revision(row.projectVersion),
      deployed: deployed ? '已部署' : [0, '0'].includes(row.appDeployStatus as number | string) ? '未部署' : '部署状态未知',
      process: running ? '运行中' : node.nodeStatus === 'running' && ['stopped', 'stop', 'idle', 0, '0'].includes(row.appStatus as string | number)
        ? '未运行' : '运行状态待核对',
      origins: exclusive ? origins : [],
    }];
  });
}

async function reauthorize(reader: Reader, token: string, context: Context, identity: string) {
  if (await reader.identity(token) !== identity) throw new HttpError(403, 'KF 工程账号已变化');
  await reader.require(token, context);
}

function checkProject(context: Context) {
  if (context.kind !== 'smart-client') throw new HttpError(400, '请先打开智能客户端工程');
  return identifier(context.projectId);
}

async function authorisedApps(reader: Reader, token: string, context: Context) {
  checkProject(context);
  await reader.require(token, context);
  const identity = await reader.identity(token);
  const apps = await inventory(reader, token, context, actor(identity).tenant);
  await reauthorize(reader, token, context, identity);
  return apps ?? [];
}

export async function smartClientRuntimeAccess(reader: Reader, token: string, context: Context) {
  return (await authorisedApps(reader, token, context)).map(({ appId, nodeId, name, nodeLabels }) => ({ appId, nodeId, name, nodeLabels }));
}

export async function smartClientRuntimeTargets(reader: Reader, token: string, context: Context): Promise<BrowserTarget[]> {
  const apps = await authorisedApps(reader, token, context);
  return apps.slice(0, 32).flatMap(app => app.origins.map(origin => ({ projectId: context.projectId, appId: app.appId, nodeId: app.nodeId, origin })));
}

// modified by jinlong.feng at 2026-12-12 开发助手上线准备
// Project only approved aliases and tags, never conversation text or operator credentials.
export async function smartObservationPlan(reader: Center, token: string, context: Context,
  filter: SmartFilter, target?: AppTarget) {
  const apps = await authorisedApps(reader, token, context);
  const chosen = target && matchApp(target,apps).selected;
  const targets = apps.filter(app => !target || (app.appId===chosen?.appId && app.nodeId===chosen?.nodeId))
    .slice(0,32).flatMap(({appId,nodeId,origins}) => origins.map(origin=>({projectId:context.projectId,appId,nodeId,origin})));
  const aliases = new Set<string>(), points = new Set<string>();
  if (targets.length && !context.dirty) {
    const trace = await traceSmartClient(reader, token, context, {...filter,page:1});
    for (const binding of trace.bindings) {
      if (binding.reference.alias) aliases.add(binding.reference.alias);
      if (binding.point) points.add(binding.point);
    }
    for (const flow of trace.flows) for (const use of flow.uses) {
      for (const name of use.pageAliases) aliases.add(name);
      if (use.pageAliases.length) points.add(use.tag);
    }
  }
  return {targets,selection:{term:filter.term, page:filter.page ?? 1,
    aliases:[...aliases].slice(0,512), points:[...points].slice(0,512)}};
}

function pagination(input: unknown) {
  const item = record(input);
  if (!item || ![item.page,item.variables,item.alarms].every(value =>
      typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 10000000) || !item.page) return;
  return {page:Number(item.page), variables:Number(item.variables), alarms:Number(item.alarms)};
}

function reading(value: unknown): Reading | undefined {
// end
  const row = record(value);
  const alias = readable(row?.alias);
  if (!row || !alias) return;
  const quantity = (item: unknown) => typeof item === 'number' && Number.isFinite(item) ? item : readable(item) ?? null;
  return {
    alias,
    value: typeof row.value === 'boolean' ? row.value : quantity(row.value),
    quality: quantity(row.quality),
    sourceTime: quantity(row.sourceTime),
    unit: readable(row.unit, 32),
    error: readable(row.error, 200),
  };
}

function observation(value: unknown, apps: RuntimeApp[], projectId: string, accountId: string, now: number) {
  const sample = record(value);
  if (!sample || sample.projectId !== projectId || sample.accountId !== accountId ||
      typeof sample.at !== 'number' || !Number.isSafeInteger(sample.at) || sample.at > now + 5000 || now - sample.at > proofLifetimeMs) return;
  const app = apps.find(app => app.appId === sample.appId && app.nodeId === sample.nodeId &&
    typeof sample.origin === 'string' && app.origins.includes(sample.origin));
  const releaseId = revision(sample.releaseId);
  if (!app || !releaseId) return;
  const snapshot = record(sample.snapshot);
  const business = snapshot?.mode === 'kf' && snapshot.releaseId === releaseId &&
    snapshot.projectId === projectId && snapshot.appId === app.appId ? {
      // modified by jinlong.feng at 2026-12-12 开发助手上线准备
      pagination: pagination(snapshot.pagination),
      readings: rows(snapshot.variables).slice(0, variableLimit).flatMap(item => reading(item) ?? []),
      // end
      events: rows(snapshot.events).slice(0, eventLimit).flatMap(item => {
        const point = readable(item.point), onset = readable(item.onset);
        return point && onset ? [{ point, onset, recovery: readable(item.recovery), source: readable(item.source) }] : [];
      }),
      pointError: readable(snapshot.pointError, 200),
      alarmError: readable(snapshot.alarmError, 200),
    } : undefined;
  return { appId: app.appId, nodeId: app.nodeId, releaseId, at: new Date(sample.at).toISOString(), business };
}

// modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
export function calculationReadback(flow: CalculationFlow, readings: Reading[], observedAt: number) {
  const lines = ['计算核对 · ' + calculationHeading(flow)];
  if (flow.installed === 'different') {
    lines.push('保存版与节点版本有差异，请先核对计算 App 部署。当前点值不能对应到该保存脚本。');
    return lines;
  }
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  if (flow.recentFault) {
    const {stage,at,writeCode} = flow.recentFault;
    lines.push('计算异常记录 · ' + at + ' ' + stage + '异常' +
      (writeCode ? '，写回返回码 ' + writeCode : '') + '。请核对该时段的输入质量、来源连接和输出更新时间。' +
      '历史异常不代表本轮仍失败，结果点质量正常也可能保留旧值。');
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
  }
  if (executionLines(flow).length) lines.push(...executionLines(flow));
  else if (!flow.recentFault) lines.push('本次未取得该脚本的执行回执，需按触发时刻核查结果更新。');
// end
  const observed = new Set<string>();
  // end
  let complete = !flow.gaps.length;
  for (const use of flow.uses) {
    if (use.direction === 'local') continue;
    const samples = readings.filter(reading => use.pageAliases.includes(reading.alias));
    const label = pointDescription(use);
    if (samples.length !== 1) {
      lines.push(label + (samples.length ? ' · 运行别名不唯一' : ' · 运行快照缺少此点'));
      complete = false;
      continue;
    }
    const [sample] = samples;
    const source = sample.sourceTime;
    const stamp = typeof source === 'number' ? source :
      typeof source === 'string' && /(?:Z|[+-]\d\d:\d\d)$/i.test(source) ? Date.parse(source) : NaN;
    const age = observedAt - stamp;
    const issue = sample.error || (sample.value == null ? '缺值' :
      Number(sample.quality) !== 192 ? '质量待核对' :
      !Number.isFinite(age) || age < -2000 || age > proofLifetimeMs ? '源时间待核对' : '');
    lines.push(label + ' · 页面变量 ' + sample.alias + '，值 ' + (sample.value ?? '缺值') +
      '，质量 ' + (sample.quality ?? '未知') + '，源时间 ' + (source ?? '未知') + (issue ? '，' + issue : ''));
    if (issue) complete = false;
    else observed.add(use.direction);
  }
  if (complete && flow.installed === 'same' && observed.has('read') && observed.has('write'))
    lines.push('同一运行快照已取得该脚本输入点和写回点的有效读数。单次快照无法确认某次脚本执行或公式结果。');
  else lines.push('计算读写核对尚缺完整的脚本、连接或有效点值证据。');
  lines.push(...flow.gaps.map(gap => '计算待核对 · ' + gap));
  return lines;
}
// end

export async function inspectSmartClientRuntime(reader: Reader, token: string, context: Context,
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  target?: AppTarget, browserObservation?: unknown, filter: SmartFilter = {}) {
  // end
  const projectId = checkProject(context);
  await reader.require(token, context);
  const identity = await reader.identity(token);
  const { tenant, accountId } = actor(identity);
  const [state, initialApps] = await Promise.all([
    reader.call(token, '/ai-client/projects/' + projectId + '/version-status'),
    inventory(reader, token, context, tenant),
  ]);
  const savedRevision = revision(state?.revision);
  if (state?.projectId !== projectId || !savedRevision) throw new HttpError(502, '智能客户端草稿版本回执不匹配');
  const publishedId = revision(state.release?.releaseId), publishedRevision = revision(state.release?.revision);
  const published = publishedId && publishedRevision ? { releaseId: publishedId, revision: publishedRevision } : undefined;
  const initialTarget = target && matchApp(target, initialApps ?? []).selected;
  const sampled = initialApps?.length ? await inventory(reader, token, context, tenant) : initialApps;
  const resolved = target && matchApp(target, sampled ?? []);
  const selected = resolved?.selected;
  const authorised = (sampled ?? []).filter(app => {
    if (!target) return initialApps?.some(previous => previous.appId === app.appId && previous.nodeId === app.nodeId);
    return selected && initialTarget?.appId === selected.appId && initialTarget.nodeId === selected.nodeId &&
      app.appId === selected.appId && app.nodeId === selected.nodeId;
  }).slice(0, 32);
  await reauthorize(reader, token, context, identity);
  const observed = observation(browserObservation, authorised, projectId, accountId, Date.now());
  const apps = authorised.map(({ origins: _origins, nodeLabels: _labels, ...app }) => app);
  const lines = [
    '已保存草稿 · ' + savedRevision,
    published ? '最近发布 · ' + published.releaseId + '，对应草稿 ' + published.revision +
      (published.revision === savedRevision ? '，与当前保存草稿一致' : '，当前保存草稿尚未进入最近发布') :
      state.release === null ? '最近发布 · 暂无发布记录' : '最近发布 · 版本信息待核实',
  ];
  if (context.smartClient?.revision && context.smartClient.revision !== savedRevision)
    lines.push('工作台草稿版本与服务端回执不一致，请刷新后核对。');
  if (context.dirty) lines.push('工作台有未保存修改。下列发布及实例回执对应已保存版本。');
  if (!apps.length) lines.push(sampled === null ? '运维中心 · 暂未取得节点登记。' :
    resolved?.message && !resolved.selected ? resolved.message : '运维中心 · 当前未取得可核实的目标实例登记。');
  for (const app of apps) lines.push('运维登记 · ' + app.name + '（' + app.appId + '，节点 ' + app.nodeName + ' / ' + app.nodeId + '）' +
    '，登记版本 ' + (app.registeredReleaseId ?? '未知') + '，' + app.deployed + '，' + app.process);
  if (!observed) {
    lines.push('现场运行 · 未取得同一 KF 账号、目标节点和 App 的运行标签页观察。请打开目标 App 并登录，在 Chrome 中关联 KF 运行画面核对后重试。');
  } else {
    const registered = apps.find(app => app.appId === observed.appId && app.nodeId === observed.nodeId)?.registeredReleaseId;
    lines.push('运行页观察 · App ' + observed.appId + '，宿主实际加载 ' + observed.releaseId + '，观察时间 ' + observed.at);
    if (published) lines.push(observed.releaseId === published.releaseId ? '宿主实际加载版本与最近发布一致。' : '宿主实际加载版本与最近发布不同。');
    if (registered && registered !== observed.releaseId) lines.push('运维登记版本与宿主实际加载版本不同，请核对目标 App 的部署回执。');
    if (!observed.business) lines.push('运行数据 · 未取得与本次宿主版本匹配的业务快照。');
    else {
      for (const point of observed.business.readings) lines.push('运行数据 · ' + point.alias + '，值 ' + (point.value ?? '缺值') +
        (point.unit ? ' ' + point.unit : '') + '，质量 ' + (point.quality ?? '未知') + '，源时间 ' + (point.sourceTime ?? '未知') +
        (point.error ? '，读取提示 ' + point.error : ''));
      for (const event of observed.business.events) lines.push('运行报警 · ' + event.point + (event.source ? '，来源 ' + event.source : '') +
        '，发生 ' + event.onset + '，' + (event.recovery ? '恢复 ' + event.recovery : '快照暂无恢复记录'));
      if (observed.business.pointError) lines.push('点值读取 · ' + observed.business.pointError);
      if (observed.business.alarmError) lines.push('报警读取 · ' + observed.business.alarmError);
      // modified by jinlong.feng at 2026-12-12 开发助手上线准备
      const info = observed.business.pagination;
      if (!info && (filter.term || (filter.page ?? 1)>1))
        throw new HttpError(409,'当前扩展不支持按点或翻页，请更新扩展再核对。');
      if (info && info.page !== (filter.page ?? 1)) throw new HttpError(409,'运行回执页码不符，请重新查询。');
      if (info) {
        const pages = Math.max(1, Math.ceil(info.variables / variableLimit), Math.ceil(info.alarms / eventLimit));
        lines.push('本次快照' + (filter.term ? ' · 查询「' + filter.term + '」及关联读写点' : '') +
          ' · 变量 ' + info.variables + ' 项，报警 ' + info.alarms + ' 条 · 第 ' + info.page + ' 页，共 ' + pages + ' 页。' +
          (pages > info.page ? '调整页码可重新取样，现场数据可能变化。' : ''));
      } else if (observed.business.readings.length === variableLimit || observed.business.events.length === eventLimit)
        lines.push('本次最多列出 12 个运行变量和 8 条报警事件。');
      if (!observed.business.readings.length && !observed.business.events.length && !observed.business.pointError && !observed.business.alarmError)
        lines.push('运行数据 · 当前页未取得匹配的点值或报警事件。');
      // end
      lines.push('快照来自运行宿主。具体页面元素的渲染结果需在运行页核对。');
    }
  }
  // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
  const calculationDependencies: Awaited<ReturnType<typeof traceSmartClient>>['dependencies'] = [];
  if (observed?.business && reader.allowed && process.env.KF_AGENT_CENTER_SDB) {
    if (!published || observed.releaseId !== published.releaseId || savedRevision !== published.revision ||
        context.dirty || (context.smartClient?.revision && context.smartClient.revision !== savedRevision)) {
      lines.push('计算核对 · 页面版本未对齐，请先核对当前草稿、最近发布和目标 App 的加载版本。');
    } else {
      // modified by jinlong.feng at 2026-12-12 开发助手上线准备
      const trace = await traceSmartClient(reader as Center, token, context, {...filter,page:1});
      // end
      if (trace.revision !== savedRevision) throw new HttpError(409, '计算核对期间页面已变化，请重试。');
      if (trace.flows.length) {
        const current = await reader.call(token, '/ai-client/projects/' + projectId + '/version-status');
        const currentApps = await inventory(reader, token, context, tenant);
        await reauthorize(reader, token, context, identity);
        if (current?.projectId !== projectId || current?.revision !== savedRevision ||
            current.release?.releaseId !== published.releaseId || current.release?.revision !== savedRevision ||
            !currentApps?.some(app => app.appId === observed.appId && app.nodeId === observed.nodeId &&
              app.origins.includes((browserObservation as Row).origin as string)) ||
            Date.now() - Date.parse(observed.at) > proofLifetimeMs)
          throw new HttpError(409, '计算核对期间版本或目标实例发生变化，或运行快照已过期，请重新取样。');
        // modified by jinlong.feng at 2026-12-12 开发助手上线准备
        calculationDependencies.push(...trace.dependencies);
        lines.push(...trace.upstreamWarnings);
        // end
        for (const flow of trace.flows) lines.push(...calculationReadback(flow, observed.business.readings, Date.parse(observed.at)));
      } else if (trace.references.some(ref => ref.kind === 'point' || ref.kind === 'calculation')) {
        lines.push('计算核对 · 当前范围未核实可匹配的计算读写，请在「追踪页面绑定」查看连接与脚本权限。');
      }
    }
  }
  return { lines, savedRevision, published, apps, observed, calculationDependencies,
    dependencies: apps.map(({ appId, nodeId }) => ({ appId, nodeId })) };
  // end
}
// end
