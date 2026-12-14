// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
import { randomUUID } from 'node:crypto';
import { pageInputs, type Center } from './center.ts';
import { alarmTags, projectContext, ruleSnapshot, savedLines } from './alarm-rule.ts';
import { clientVariableRows } from './client-variables.ts';
import { inspectControlBinding } from './control-binding.ts';
import { controlKind, pageWrites, selectedControls } from './page-trace.ts';
import { calculationLines, tracePageSources, type NativeLink } from './smart-client-trace.ts';
import { HttpError, type Context, type Evidence } from './shared.ts';

type Row = Record<string, any>;
type Reader = Pick<Center, 'call' | 'require' | 'allowed' | 'identity'>;
type Dependency = Context & {runtimeApp?: string; runtimeNode?: string};
type Graph = Awaited<ReturnType<typeof tracePageSources>>;

export const nativeUpgradeSteps = [
  '1. 留存副本和当前发布版本。沿用「客户端管理 → 页面管理」的原生二维工程，记录首页、导航、控件事件、刷新间隔和访问策略。先在测试副本验证，保留原点和原控件。',
  '2. 在「数采管理 → 数采变量」按设备点表增加输入点和独立结果点，核对地址、数据类型、单位与读写权限。复查工业实时数据源所指的工程及 App，在测试实例监视两次采样的值、质量和源时间。',
  '3. 在「计算管理」确认数据源连接别名、脚本及触发周期。按新点调整读取、公式和结果写回，校验脚本。缺样、坏质量或读取失败时不要用旧值冒充新结果。用变动输入逐周期复算，核对本轮执行回执、写回返回码和下一次回读。',
  '4. 在「报警管理 → 数据词典 → 快速添加」选定业务要求的输入点或结果点。到「编辑 → 报警属性」核对使能、限值、死区和延时。网络模式另查 MQTT 转发主题与订阅。让实时报警窗连接相应事件源，按同一事件 ID 验证发生和恢复。',
  '5. 在原客户端「工程变量 → 快速添加」按实际数据源映射新点并订阅，按工程变量名绑定新控件。动态文字检查页面「连接 → 基本 → 存在时」和控件自身事件。保存重开后逐项比对原功能及新增读数。',
  '6. 由有权人员按依赖顺序发布并更新测试节点上的各 App。逐项对照工程、节点、App 标识、发布与部署版本。重新登录原运行入口，核对实装页面、显示单位、同一时刻的值和报警记录。异常时按留存版本及配置回退。',
];

export function nativeUpgradeIntent(q: string, context: Context) {
  if (!['general','client','page'].includes(context.kind) || q.length > 300 ||
      /智能客户端|迁移到|转成|改写|生成|写一?个|写出|帮我写|代码|示例|模板|具体脚本|写脚本|脚本怎么写|删除|批量|导出|跨工程|别的工程|其他工程|三维|报表|直接修改|替我|帮我改|帮我加|代我|自动发布|马上部署|当前值|实际读数|画面截图|截屏/.test(q)) return false;
  const old = /原生|原有|原来|既有|现有|已有|原工程|原画面|原页面|老工程|旧工程|旧画面|老画面|接手/.test(q);
  const page = context.kind === 'page' && !!context.object;
  if (page && /页面|画面|首页/.test(q) && /无权限|没有权限|访问权限|打不开/.test(q) &&
      /替换|导入|更新|改造|登录|角色/.test(q) && !/授权给|分配|帮我开通/.test(q)) return true;
  if (!page && !old) return false;
  if (context.kind === 'general' && !/原生|二维|客户端|画面|页面|控件/.test(q)) return false;
  const calculation = /计算|写回|脚本|回执|读写点/.test(q);
  const alarm = /报警|告警/.test(q);
  const point = /数采|采集|增点|加点|测点|点位|新点|新增.{0,6}点/.test(q);
  const plan = /如何|怎么|怎样|步骤|流程|计划|指导|方案|怎么做|验收/.test(q) &&
    /改造|增加|新增|加点|增点|加一?个|加一?路|接手|调整|改动|修改/.test(q);
  if (plan && calculation && (point || alarm) && (old || context.kind !== 'general')) return true;
  // An explicit cross-module check on this saved page needs no model or write action.
  return page && calculation && /核对|追溯|追踪|查一下|检查|复核|验收|哪个脚本|哪个计算|哪段脚本/.test(q) &&
    /选中|选区|控件|标签|原生|当前页|这个页面|这个画面|当前画面|改造后/.test(q) &&
    (alarm || /执行回执|写回|读写点/.test(q)) && !/如何|怎么|怎样|为什么|帮我修改|设置/.test(q);
}

function unique<T>(rows: T[]) {
  return rows.length === 1 ? rows[0] : undefined;
}

function rows(value: unknown): Row[] {
  if (!Array.isArray(value) || value.some(row => !row || typeof row !== 'object' || Array.isArray(row)))
    throw new HttpError(502, '原生页面或工程映射格式待核实。');
  return value;
}

async function savedPage(center: Reader, token: string, context: Context) {
  await center.require(token, context);
  const projectId = context.projectId;
  const [index, files, variables, sources] = await Promise.all([
    center.call(token, '/client/getPages', {projectId}),
    center.call(token, '/client/batchGetPageFile', {projectId, pageArr: JSON.stringify([context.object])}),
    center.call(token, '/client/getVariableList', {projectId}),
    center.call(token, '/client/getDataSourceList', {projectId}),
  ]);
  const page = unique(rows(files.success));
  if (!unique(rows(index.message?.Pages).filter(item => item.name === context.object)) ||
      !page || page.pageProperty?.name !== context.object)
    throw new HttpError(409, '请核对页面名称并重新打开已保存的原生页面。');
  const objects = rows(page.objects);
  const selected = context.control ? unique(selectedControls(objects, context)) : undefined;
  if (context.control && !selected) throw new HttpError(409, '选中的控件在保存页中不存在或不唯一。');
  return {guid:page.guid, objects, selected, events: rows(page.linkMng?.linkList ?? []),
    variables: clientVariableRows(variables), sources: rows(sources.message)};
}

type SavedPage = Awaited<ReturnType<typeof savedPage>>;

// A replace-import may keep the page name and issue a new resource ID.
// Return only the page-level check, never role names, user IDs or a promise of access.
async function pageAccess(center: Reader, token: string, context: Context, guid: string) {
  const unknown = '页面访问 · 暂未核实当前页面的访问资源与角色，请在原工程核对首页、单页访问权限和运行账号。';
  if (!guid) return unknown;
  const projectId = context.projectId;
  try {
    const resources = await center.call(token, '/client/getResource', {projectId});
    const pages = rows(resources.message).flatMap(group => group.children ?? []);
    const page = unique(pages.filter(item => item.name === context.object));
    const access = page && unique(rows(page.children).filter(item => item.name === '访问权限'));
    if (!access || access.id !== guid + 'v') return unknown;
    const roles = await center.call(token, '/client/getRoleList', {projectId});
    const assignments = rows(roles.message?.roleResourceList);
    if (assignments.some(role => role.status === true && Array.isArray(role.resourceAuthInfo) &&
        role.resourceAuthInfo.includes(access.id)))
      return '页面访问 · 已有启用的角色关联当前页面资源。仍需用目标账号重新登录核对，尤其要检查账号或用户组是否关联此角色。';
    return '页面访问 · 未发现启用的角色关联当前页面资源。导入替换可能改变页面标识，请在原角色重新勾选同一页面的访问权限，保留原账号和授权范围。更新后核对目标 App 并重新登录。';
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) throw error;
    return unknown;
  }
}

function mappedLinks(page: SavedPage, names: Set<string>, gaps: Set<string>) {
  const mapped: NativeLink[] = [];
  const aliases = (name: string) => unique(page.sources.filter(link => link.name === name));
  if (names.size > 32) gaps.add('当前页静态引用较多，仅核对前 32 个，请单选目标控件缩小范围。');
  for (const name of [...names].slice(0, 32)) {
    const variable = unique(page.variables.filter(row => row.name === name));
    const item = variable?.dataSourceItem;
    const source = variable?.projectDataSourceId && unique(page.sources.filter(row => row.id === variable.projectDataSourceId));
    if (variable?.isMap !== true || variable.isSub !== true || !source?.name || source !== aliases(source.name) ||
        !source.appName || item?.appName !== source.appName ||
        typeof item?.tagName !== 'string' || !item.tagName) {
      gaps.add(name + ' 的订阅映射、变量或连接不唯一，未推断上游。');
      continue;
    }
    mapped.push({subject:name, definition:source.dataSourceName || source.appName, alias:source.name, appName:source.appName, tag:item.tagName});
  }
  if (page.selected && page.selected.prototypeName !== 'AlarmWindow' && !mapped.length) return mapped;
  const windows = page.objects.filter(row => row.prototypeName === 'AlarmWindow' &&
    (page.selected?.prototypeName !== 'AlarmWindow' || page.selected === row));
  if (!windows.length) gaps.add('当前保存页未定位到实时报警窗，请单独核对事件源与报警词条。');
  if (windows.length > 3) gaps.add('本轮仅核对前 3 个报警窗。');
  for (const window of windows.slice(0, 3)) {
    const source = window.dateSource && aliases(window.dateSource);
    if (source?.type === 'AlarmEngineering' && source.appName) {
      mapped.push({subject:window.name, alias:source.name, definition:source.dataSourceName || source.appName, appName:source.appName});
    } else gaps.add('报警窗事件源未唯一核实。');
  }
  return mapped;
}

// Follow the saved alarm window and its dictionary's exact source GUID. Names alone
// may refer to a different acquisition project, even on the very same page.
async function alarmImpact(center: Reader, token: string, graph: Graph, gaps: Set<string>) {
  const result: string[] = [];
  const points = graph.bindings.filter(item => item.point && item.collection?.device);
  const visited = new Set<string>();
  for (const {alarm} of graph.bindings) {
    if (!alarm || visited.has(alarm.projectId)) continue;
    visited.add(alarm.projectId);
    if (!points.length) { gaps.add('缺少可与报警词典对应的数采点。'); continue; }
    const context = projectContext('alarm', alarm.projectId);
    const tags = await alarmTags(center, token, context);
    const aliases = rows(Object.values(await center.call(token, '/alarm/dataSource', {guid:alarm.projectId}) ?? {}));
    let count = 0;
    for (const point of points) {
      const names = new Set([point.point]);
      for (const flow of graph.flows) {
        if (flow.uses.some(use => use.appId === point.source.appId && use.tag === point.point))
          for (const use of flow.uses) if (use.appId === point.source.appId && use.device) names.add(use.tag);
      }
      for (const tag of names) {
        const row = unique(tags.filter(row => row.Name === tag));
        if (!row?.DataSourceName) continue;
        const alias = unique(aliases.filter(link => link.name === row.DataSourceName));
        if (alias?.dm_guid !== point.source.projectId || alias.dm_name !== point.reference.native?.definition) continue;
        const key = JSON.stringify([alarm.projectId,row.ID]);
        if (visited.has(key)) continue;
        if (++count > 8) { gaps.add('关联报警词条较多，仅列出前 8 个。'); break; }
        visited.add(key);
        result.push('报警工程 ' + alarm.project + ' · 同一数据源的保存词条', ...savedLines(ruleSnapshot(alarm.projectId,row)));
      }
    }
    if (!count) gaps.add('未核实同一来源和点名的唯一报警词条，请在对应报警词典内确认。');
    await center.require(token, context);
  }
  return result;
}

export async function nativeUpgrade(center: Reader, token: string, context: Context,
  record: (dependency: Dependency) => void, question = '') {
  if (context.kind !== 'page' || !context.object) throw new HttpError(400, '请打开原生二维页面。');
  const identity = await center.identity(token);
  const page = await savedPage(center, token, context);
  const selected = page.selected;
  const gaps = new Set<string>();
  const names = new Set<string>();
  const tools = ['trace_refs'];
  const title = context.object + (selected ? ' / ' + selected.name : '');
  const lines = ['**原生页面 · ' + title + '**', '本次只读核对已保存配置，未修改、发布或启停工程。'];
  if (context.dirty) lines.push('当前编辑器有未保存改动，不包含在此次核对中。');
  const access = await pageAccess(center, token, context, page.guid);
  lines.push(access);
  const accessOnly = /无权限|没有权限|访问权限|打不开/.test(question) && !/计算|报警|增点|脚本/.test(question);
  if (accessOnly) {
    const current = await savedPage(center, token, context);
    if (current.guid !== page.guid || await pageAccess(center, token, context, current.guid) !== access ||
        await center.identity(token) !== identity)
      throw new HttpError(409, '核对期间账号、页面或访问配置已变化，请重查。');
    const evidence: Evidence = {id:randomUUID(), at:new Date().toISOString(), layer:'saved', title,
      source:'原生页面访问配置', references:[], facts:[], gaps:[]};
    return {lines, tools, evidence};
  }
  if (selected && selected.prototypeName !== 'AlarmWindow') {
    const cycle = unique(page.events.filter(event => event.linkId === 2));
    const sink = controlKind(selected) === 'button' ? 'Caption' : 'setText';
    const variable = cycle?.enable === true && typeof cycle.script === 'string'
      ? unique(pageWrites(cycle.script, selected.name, sink).tags) : undefined;
    if (variable && controlKind(selected) !== 'unknown') {
      const binding = await inspectControlBinding(center, token, context, {variable}, record);
      tools.unshift('inspect_control_binding');
      if (binding.projection.state === 'bound') {
        lines.push(...binding.lines.filter(line => /^已保存绑定|^已保存映射/.test(line)));
        names.add(variable);
      }
    }
    if (!names.size) gaps.add('选中控件没有唯一可追溯的保存绑定。请检查页面和控件的连接事件。');
  } else {
    for (const event of page.events) {
      if (event.enable === false || typeof event.script !== 'string') continue;
      const reads = pageInputs(event.script);
      if (reads.partial) gaps.add('存在动态脚本或超出范围的引用，请在页面事件内核对。');
      for (const name of reads.tags) names.add(name);
    }
  }
  const links = mappedLinks(page, names, gaps);
  const [tenant] = JSON.parse(identity);
  const graph = await tracePageSources(center, token, context, links, tenant);
  for (const dep of graph.dependencies) record(dep);
  for (const binding of graph.bindings) {
    const {source, collection, point, alarm, reference} = binding;
    const origin = reference.native!;
    lines.push(origin.subject + ' → ' + origin.alias + ' → ' + source.appName + '（App ' + source.appId +
      '，节点 ' + (source.nodeName || source.nodeId) + '）' + (point ? ' / ' + point : '') +
      (collection ? ' → 数采 ' + collection.projectId + ' / ' + (collection.device || '设备待核对') +
        ' / 地址 ' + (collection.address ?? '待核对') : '') +
      (alarm ? ' → 报警工程 ' + alarm.project : ''));
  }
  lines.push(...graph.flows.flatMap(calculationLines), ...graph.upstreamWarnings);
  if (!graph.flows.length) gaps.add('未能从当前绑定核实计算脚本读写和执行回执，请确认计算工程权限、连接与实装版本。');
  for (const gap of graph.gaps) gaps.add(gap);
  const alarmLines = await alarmImpact(center, token, graph, gaps);
  if (alarmLines.length) {
    tools.push('inspect_alarm_rule');
    lines.push(...alarmLines);
  }
  if (JSON.stringify(await savedPage(center, token, context)) !== JSON.stringify(page) ||
      await pageAccess(center, token, context, page.guid) !== access)
    throw new HttpError(409, '取证期间原生页面、变量或数据源已改变，请重查。');
  for (const dep of graph.dependencies) await center.require(token, dep);
  if (identity !== await center.identity(token)) throw new HttpError(403, '核对期间账号已变化。');
  const at = new Date().toISOString();
  const evidence: Evidence = {id:randomUUID(), at, layer:'saved', title, source:'原生页面及变量映射',
    references:[], gaps:[...gaps], facts:graph.bindings.map(binding => ({
      label:binding.reference.native!.subject, value:binding.reference.native!.alias + ' → ' +
        binding.source.appName + (binding.point ? ' / ' + binding.point : ''),
    }))};
  lines.push(...[...gaps].map(gap => '待核对 · ' + gap));
  lines.push('保存配置和脚本回执不能证明客户端实装及报警发生。请用目标运行账号核对页面、实时点值和报警事件。');
  if (/改造|接手|新增|增加|调整|修改|步骤|流程|如何|怎么|怎样|指导/.test(question))
    lines.push('**原工程改造和验收步骤**', ...nativeUpgradeSteps);
  return {lines, tools, evidence};
}
// end
