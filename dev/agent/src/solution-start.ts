// modified by jinlong.feng at 2026-11-21 KF方案起步与开发流程指导
import type { Center } from './center.ts';
import { HttpError, type Context } from './shared.ts';
// modified by jinlong.feng at 2026-11-26 方案分支续问复核
import { limitAlarmCriteria } from './next-step.ts';
// end

const inputs = ['unknown', 'device', 'point', 'realtime', 'events', 'history', 'database', 'static'] as const;
const goals = ['monitor', 'screen', 'calculate', 'alarm', 'alarmWindow', 'report', 'scene'] as const;
const directories = {
  collection: { label: '数采管理', type: '2', path: '/collect/project' },
  datasource: { label: '数据源管理', type: '3', path: '/dataSource/project' },
  calculation: { label: '计算管理', type: '0', path: '/calculation/project' },
  alarm: { label: '报警管理', type: '4', path: '/alarm/project' },
  client: { label: '客户端管理', type: '1', path: '/client/projectList' },
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  'smart-client': { label: '智能客户端', type: '7', path: '/ai-client/projects' },
  // end
} as const;
type ProjectKind = keyof typeof directories;
// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
export const frontends = ['smart-client', 'client'] as const;
type Frontend = (typeof frontends)[number];
export function planFrontend(entry: Context, query: StartQuery): Frontend {
  if (query.frontend) return query.frontend;
  if (query.directory === 'client' || query.directory === 'smart-client') return query.directory;
  return ['client', 'page', 'scene', 'report'].includes(entry.kind) ? 'client' : 'smart-client';
}
// end
export type StartQuery = {
  input: (typeof inputs)[number];
  goals: (typeof goals)[number][];
  directory?: ProjectKind;
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  frontend?: Frontend;
  // end
};
export const startSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    input: {
      type: 'string',
      enum: inputs,
      description:
        '已知输入。device 为尚待接入设备；point 为已有采集点；realtime 为已有实时数据源；events 为已有报警事件源；static 为纯静态。未知用 unknown。',
    },
    goals: {
      type: 'array',
      uniqueItems: true,
      maxItems: goals.length,
      items: { type: 'string', enum: goals },
      description:
        '用户明确的交付物。monitor 仅核对数采点，alarm 是产生报警，alarmWindow 是在客户端展示报警。未明确时留空。',
    },
    directory: {
      type: 'string',
      enum: Object.keys(directories),
      description: '仅当要寻找可复用工程时，选择本次核对的一类。候选不证明已绑定或适用。',
    },
    // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
    frontend: {
      type: 'string', enum: frontends,
      description: '用户明确指定智能客户端 Vue 则填 smart-client，明确继续原生客户端、原生二维、旧报表库或旧 HT 场景则填 client。新工程默认智能客户端；短句续问沿用明确选择。',
    },
    // end
  },
};
export function readStartQuery(raw: unknown): StartQuery {
  const invalid = () => new HttpError(400, '方案起步的输入、交付目标或工程类型无效。');
  if (
    !raw ||
    typeof raw !== 'object' ||
    Array.isArray(raw) ||
    Object.keys(raw).some((k) => !Object.hasOwn(startSchema.properties, k))
  )
    throw invalid();
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  const { input = 'unknown', goals: selected = [], directory, frontend } = raw as StartQuery;
  // end
  if (
    !inputs.includes(input) ||
    !Array.isArray(selected) ||
    selected.length > goals.length ||
    new Set(selected).size !== selected.length ||
    selected.some((g) => !goals.includes(g)) ||
    // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
    (directory !== undefined && (typeof directory !== 'string' || !Object.hasOwn(directories, directory))) ||
    (frontend !== undefined && !frontends.includes(frontend))
    // end
  )
    throw invalid();
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  return { input, goals: [...selected], ...(directory && { directory }), ...(frontend && { frontend }) };
  // end
}
// Each item corresponds to a development menu and an observable completion criterion.
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
export const stages = {
// end
  acquire: [
    'collection',
    '数采管理',
    '在有权工程组选择数采工程。需新建时点「新建工程」，填写名称，平台选目标节点的 Windows 或 Linux。在「数采设备」按协议和点表配置设备，再到「数采变量」建点。',
    '重新打开工程，在设备、变量列表核对驱动、点名、设备及地址。',
  ],
  point: [
    'collection',
    '已有采集点',
    '进入该点所属的数采工程，在「数采变量」核对来源设备、点名和地址。',
    '重开该词条，对照目标设备和测量项，确认是本次输入。',
  ],
  monitor: [
    'collection',
    '数采监视',
    '打开目标节点上运行的数采 App，在「监视」输入完整点名。新建或修改的数采工程须先发布或更新，由有权人员在目标节点部署并启动测试 App。',
    '至少间隔一个采样周期，核对两笔值、质量及源时间。',
  ],
  realtime: [
    'datasource',
    '数据源管理',
    '选择已有工业实时数据源。需新增时在有权分组点「新建工程」，选现场支持的工业适配器，按目标数采工程与实例配置。',
    '重开源配置，核对目标工程与实例，再用消费端读点确认。',
  ],
  reuseRealtime: [
    'datasource',
    '已有实时源',
    '在「数据源管理」核对用户指定的实时源及要使用的点；在消费工程中使用对应的工程内连接名称。',
    '确认源与点的对应关系，记录实际值、质量和源时间。',
  ],
  history: [
    'datasource',
    '历史数据源',
    '在「数据源管理」核对目标历史数据源；准备历史点、时间范围与期望样本。',
    '以固定时间窗独立核对可读记录，再配置报表数据集。',
  ],
  database: [
    'datasource',
    '关系数据源',
    '在「数据源管理」核对目标关系库适配器与连接；准备结果字段、筛选条件和一条可核对的记录。',
    '用约定条件核对数据集字段及行数，连接凭据保留在现场。',
  ],
  calculate: [
    'calculation',
    '计算管理',
    '在「计算管理」的有权工程组打开目标工程，或点「新建工程」填写名称。关联实时源，按触发方式选择周期性或请求式脚本。需要写回时先确认结果点可写。',
    '保存后重读输入、输出和连接；用已知输入复算，最终从目标实例读回结果。',
  ],
  alarm: [
    'alarm',
    '报警管理',
    '在「报警管理」的有权工程组打开目标工程，或点「新建工程」填写名称。在工程内的「数据源管理」关联实时源，在「数据词典 → 快速添加」选择点，再在「编辑 → 报警属性」配置业务阈值与恢复条件。',
    // modified by jinlong.feng at 2026-11-26 方案分支续问复核
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
    '重开词条核对启用、限值、死区和延时。网络模式使用 MQTT 时，核对数采点转发、代理地址与端口、主题及报警工程订阅，在关联的事件源验证发生和恢复。' + limitAlarmCriteria,
// end
    // end
  ],
  eventSource: [
    'datasource',
    '报警事件源',
    '在「数据源管理」复用或新建报警工程类型的数据源，指向目标报警实例。',
    '重开源配置核对目标报警实例，记下客户端要使用的事件源。',
  ],
  reuseEvents: [
    'datasource',
    '已有报警事件源',
    '核对已有事件源指向的报警工程和实例，再从客户端关联。',
    '确认目标报警工程、点及事件类型。',
  ],
  client: [
    'client',
    '客户端管理',
    '在有权工程组打开目标客户端工程；需要空工程时点「新建工程」并填写名称。',
    '空工程先到「页面管理 → 新建页面」，填写页面名称；勾选入口页，在「设为首页」选「PC端首页」。确认首页标记和运行账号的页面访问权限，再发布客户端。',
  ],
  mapping: [
    'client',
    '客户端变量映射',
    '在客户端「数据源管理」配置工程内连接，使用「工程变量 → 快速添加」选择目标点。',
    '重新按变量名检查关联数据源名称与映射 Tag 名称。',
  ],
  screen: [
    'client',
    '二维画面',
    '在「页面管理」打开页面的独立编辑标签，选中目标控件；对动态值核对所用工程变量和该控件支持的绑定方式。',
    '保存并重开同一页面，核对选区、引用及单位。',
  ],
  staticReport: [
    'client',
    '静态报表',
    '在客户端「报表库」选择报表及工作表，填写固定单元格并保存。',
    '重开报表，核对单元格坐标和内容。',
  ],
  staticScreen: [
    'client',
    '静态画面',
    '在客户端「页面管理」打开页面，在独立编辑标签设置静态控件内容并保存。',
    '重开同一页面，核对控件名称和内容。',
  ],
  window: [
    'client',
    '客户端报警窗',
    '在客户端工程关联事件源，打开目标页面，给原生实时报警窗选定该事件源。',
    '运行客户端核对同一报警的首发、持续与恢复，保留点名和事件时间。',
  ],
  report: [
    'client',
    '报表库',
    '在客户端「报表库」选择报表分组，打开或创建报表，确定工作表与单元格，核对所用数据集、字段和查询条件。自定义请求数据集才需进一步核对请求式计算脚本。',
    '用约定查询条件核对结果行和目标格显示值。',
  ],
  scene: [
    'client',
    '3D 资源管理',
    '从客户端「3D资源管理」双击场景，在独立标签选择模型，核对文件、对象和所需绑定。',
    '重开场景核对对象，在目标客户端复核运行显示；模型绑定细节需按对象核实。',
  ],
  release: [
    null,
    '发布与联调',
    '在各本次变更的工程列表执行发布或更新，再在运维中心按节点和 App 核对部署、启动。',
    '使用目标账号打开运行 App，以约定输入检查实际交付结果，记录实例、时间和差异。',
  ],
} as const;
type Stage = keyof typeof stages;
// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
const smartStages: Partial<Record<Stage, readonly [ProjectKind | null, string, string, string]>> = {
  client: ['smart-client', '智能客户端',
    '在「智能客户端」的有权工程组中打开工程，或点「新建工程」。用「AI 开发」描述页面目标，或切到「代码编辑」编辑 Vue。',
    '核对当前工程及首页，确认模拟预览可打开。'],
  mapping: ['smart-client', '智能客户端工程变量',
    '打开「工程配置 → 数据源」，加入目标数据源实例，再到「工程变量 → 快速添加」选点。Vue 按工程变量别名读取。',
    '重新读取已保存草稿，核对来源工程、App、原始点名及别名。'],
  screen: ['smart-client', '智能客户端监控画面',
    '在「AI 开发」指定要展示的工程变量及页面交互。需局部改动时构建最新预览，在「选取组件」里点选目标区域。',
    // modified by jinlong.feng at 2026-12-12 开发助手上线准备
    '保存草稿后切到「草稿联调」（真实 KF 数据），核对代表样本的值、单位、质量及源时间。'],
    // end
  staticScreen: ['smart-client', '智能客户端静态画面',
    '在「AI 开发」描述页面或上传设计参考图，也可在「代码编辑」中手写 Vue。',
    '用模拟数据构建预览并核对要展示的内容和交互，再保存草稿。'],
  window: ['smart-client', '智能客户端报警展示',
    '在「工程配置 → 数据源」加入支持实时报警或历史报警的有权实例。在「AI 开发」说明报警来源、展示字段及历史范围。',
    // modified by jinlong.feng at 2026-12-12 开发助手上线准备
    '在「草稿联调」（真实 KF 数据）按同一来源核对点名、事件时间及发生和恢复；正式 App 再用运行账号复核。'],
    // end
  report: ['smart-client', '智能客户端报表',
    '登记有权的数据源，在 Vue 中按确认的字段与时间范围生成表格或报表。需要文件时用智能客户端的表格导出能力。',
    '用固定条件对照来源数据、行数、字段和导出样本。'],
  staticReport: ['smart-client', '智能客户端静态报表',
    '在 Vue 中制作表格或静态报表，明确字段、格式和样例数据。',
    '核对预览和样例文件的列、值与格式。'],
  scene: ['smart-client', '智能客户端三维场景',
    '在「AI 开发」描述场景布局，按需通过工程配置导入 GLB，在预览中点选部件并配置显示与变量引用。',
    '核对正确模型实例和部件，再从当前草稿及目标 App 分别核对数据和交互。'],
  release: [null, '发布与联调',
    '按依赖发布或更新涉及的工程。智能客户端先保存草稿，核对真实预览，再发布并在运维中心部署到目标节点的 App。',
    '对照已保存草稿、发布版本和目标 App 实际加载的版本，再用运行账号核对约定的读数、事件或报表。'],
};

export function solutionStage(stage: Stage, query: StartQuery) {
  const hasFrontend = query.goals.some(goal => ['screen', 'alarmWindow', 'report', 'scene'].includes(goal));
  if (hasFrontend && query.frontend !== 'client' && smartStages[stage]) return smartStages[stage];
  return stages[stage];
}
// end
export function solutionRoute(query: StartQuery) {
  const { input, goals } = query;
  const route = new Set<Stage>(),
    missing: string[] = [];
  const has = (g: StartQuery['goals'][number]) => goals.includes(g);
  if (!goals.length)
    missing.push('本次要交付哪种结果，例如只监视采集点、显示实时值、派生计算、报警、报表或 3D？');
  if (input === 'unknown')
    missing.push('输入来自新设备、已建采集点、已有实时或事件源、历史库、关系库，还是纯静态内容？');
  if (missing.length) return { route: [...route], missing };
  const live = ['device', 'point', 'realtime'].includes(input);
  if (has('monitor') && !['device', 'point'].includes(input))
    missing.push('数采监视需要定位目标数采 App 中的点。已知输入是否关联到某个采集点？');
  if (!live && (has('calculate') || has('alarm')))
    missing.push(
      '请确认这项计算或报警读取哪个工程的输入，以及由周期、请求还是数据变化触发，以核对对应接口。',
    );
  if (!live && input !== 'events' && has('alarmWindow'))
    missing.push('报警窗使用哪个已有事件源，或应依据哪个实时点产生报警？');
  if (
    (['database', 'history'].includes(input) && (has('screen') || has('scene'))) ||
    (input === 'events' && (has('scene') || (has('screen') && !has('alarmWindow')))) ||
    (input === 'events' && has('report'))
  )
    missing.push('请确认显示对象如何取得这类数据：报表数据集、实时变量、报警窗或其他已核实的接口。');
  if (missing.length) return { route: [...route], missing };
  if (input === 'device') route.add('acquire');
  if (input === 'point') route.add('point');
  if (has('monitor') || input === 'device') route.add('monitor');
  if (live && goals.some((goal) => goal !== 'monitor'))
    route.add(input === 'realtime' ? 'reuseRealtime' : 'realtime');
  if (input === 'history' || input === 'database') route.add(input);
  if (has('calculate')) route.add('calculate');
  if (has('alarm') || (has('alarmWindow') && input !== 'events')) route.add('alarm');
  if (has('alarmWindow')) route.add(input === 'events' ? 'reuseEvents' : 'eventSource');
  if (has('screen') || has('scene') || has('report') || has('alarmWindow')) route.add('client');
  if (live && (has('screen') || has('scene'))) route.add('mapping');
  if (has('screen') && input !== 'events') route.add(input === 'static' ? 'staticScreen' : 'screen');
  if (has('alarmWindow')) route.add('window');
  if (has('report')) route.add(input === 'static' ? 'staticReport' : 'report');
  if (has('scene')) route.add('scene');
  if (goals.some((goal) => goal !== 'monitor')) route.add('release');
  return { route: [...route], missing };
}

type Reader = Pick<Center, 'call' | 'allowed' | 'require'>;
// modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
function systemRoadmap(query: StartQuery, route: Stage[]) {
  const inputOptions: Record<Exclude<StartQuery['input'], 'unknown'>, string> = {
    device: '新接设备：按协议和点表在数采工程配置设备、变量，在目标数采 App 核对读数，再关联实时数据源。',
    point: '已有采集点：核对所属设备、点名、质量和时间，在消费工程关联对应的实时数据源。',
    realtime: '已有实时源：复用工程内的数据源连接，选代表点试读，核对数值、单位和源时间。',
    history: '已有历史库：选定测点与固定时间窗，对照原始记录验证历史数据源。',
    database: '已有业务库：配置对应的关系数据源，用已知记录核对字段、筛选条件和行数。',
    events: '已有事件源：核对指向的实例、事件类型和时间，再按业务需要展示事件。',
    static: '仅做静态原型：先制作示例画面或报表，标明示例数据，待接入现场数据后再做端到端验收。',
  };
  const inputLines = query.input === 'unknown'
    ? [inputOptions.device, inputOptions.point, inputOptions.realtime, inputOptions.history, inputOptions.database]
    : [inputOptions[query.input]];
  const stagesForGoal: Record<StartQuery['goals'][number], Stage> = {
    monitor:'monitor', screen:'screen', calculate:'calculate', alarm:'alarm', alarmWindow:'window', report:'report', scene:'scene',
  };
  const applicableGoals = query.goals.filter(goal => goal !== 'monitor' || ['device','point','unknown'].includes(query.input));
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  const includesFrontend = applicableGoals.some(goal => ['screen','report','alarmWindow','scene'].includes(goal));
  const frontendDirection = query.frontend === 'client' ? '原生客户端工程' : '智能客户端 Vue 工作台';
  // end
  const implementation = Array.from(new Set(applicableGoals.map(goal => stagesForGoal[goal])))
    // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
    .map(stage => {
      const [, name, , check] = solutionStage(stage, query);
      return '按需使用' + name + '。' + check;
    });
    // end
  const guidance = [
    '**确定交付范围**　选一个代表性业务对象，列出使用者要看的结果或要处理的事件，约定单位、统计周期、异常处理和核对样本。',
    '**接入数据**\n' + inputLines.map(line => '- ' + line).join('\n'),
    // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
    '**配置业务与展示**　先打通一条从输入到业务结果的链路，再扩展到其余对象。按实际需求选择计算规则、监控画面、报警或报表。需要开发界面时，可从「' + frontendDirection + '」着手。',
    // end
    ...implementation,
    '**发布与验收**　发布或更新涉及的工程，在运维中心核对目标实例。按相同时间和对象，用源记录或人工复算得到预期值，与运行画面、事件或报表逐项核对；记录差异并用异常样本复验。',
  ];
  const details = route.concat(applicableGoals.map(goal => stagesForGoal[goal]));
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  if (includesFrontend) details.push('client','release');
  // end
  if (query.input === 'database' || query.input === 'history') details.push(query.input);
  const stageReferences = Array.from(new Set(details)).map(key => {
    // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
    const [, name, action, check] = solutionStage(key, query);
    // end
    return { name, action, check };
  });
  return { guidance, stageReferences };
}
// end
// modified by jinlong.feng at 2026-11-23 KF方案级业务总览
// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
export async function visibleProjects(reader: Reader, token: string, kind: ProjectKind, exact?: ReadonlySet<string>,
  onVisible?: (ctx: Context, row: Record<string,any>) => void) {
// end
// end
  const directory = directories[kind];
  const candidates: { context: Context; name: string }[] = [];
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  if (kind === 'smart-client') {
    const projects = await reader.call(token, directory.path);
    if (!Array.isArray(projects)) throw new HttpError(502, '智能客户端工程列表格式待核实。');
    const seen = new Set<string>();
    for (const row of projects.filter(row => row?.hasProjectPermission === true &&
      (!exact || exact.has(row.projectId) || exact.has(row.name))).slice(0, 32)) {
      if (typeof row.projectId !== 'string' || !row.projectId || typeof row.name !== 'string' || !row.name)
        throw new HttpError(502, '智能客户端工程目录字段待核实。');
      if (seen.has(row.projectId)) continue;
      seen.add(row.projectId);
      const context: Context = {
        kind, projectId: row.projectId, object: '', dirty: false,
        ...(typeof row.groupId === 'string' && row.groupId && {group: row.groupId}),
      };
      if (!await reader.allowed(token, context)) continue;
      candidates.push({context, name: row.name});
      onVisible?.(context, row);
      if (candidates.length === 8) break;
    }
    return candidates;
  }
  // end
  const groups = await reader.call(token, '/projectGroup', { projectType: directory.type });
  if (!Array.isArray(groups)) throw new HttpError(502, '工程组目录格式待核实。');
  const seen = new Set<string>();
  let inspected = 0;
  const listings: { groupId: string; projects: any[] }[] = [];
  for (const group of groups.slice(0, 8)) {
    const groupId = group?.guid ?? group?.GUID ?? group?.id;
    if (typeof groupId !== 'string' || !groupId) throw new HttpError(502, '工程组标识待核实。');
    let projects;
    try {
      projects = await reader.call(token, directory.path, { projectGroupId: groupId });
    } catch (error) {
      if (error instanceof HttpError && error.status === 403) continue;
      throw error;
    }
    if (!Array.isArray(projects)) throw new HttpError(502, '工程列表格式待核实。');
    // An inaccessible default group can have more rows than the whole permission-check budget.
    // Keep every visible group in the search and recheck even positively marked rows with Center.
    listings.push({
      groupId,
      // modified by jinlong.feng at 2026-11-24 KF半成品方案接手
      projects: projects.filter(p => p?.hasProjectPermission !== false && (!exact || exact.has(p?.guid) || exact.has(p?.name))).slice(0, 32),
// end
    });
  }
  for (let index = 0; index < 32; index++) {
    for (const { groupId, projects } of listings) {
      if (inspected >= 32 || candidates.length >= 8) return candidates;
      if (index >= projects.length) continue;
      const project = projects[index];
      if (
        !project ||
        typeof project.guid !== 'string' ||
        !project.guid ||
        typeof project.name !== 'string' ||
        !project.name
      )
        throw new HttpError(502, '工程目录字段待核实。');
      if (seen.has(project.guid)) continue;
      seen.add(project.guid);
      inspected++;
      const context: Context = { kind, projectId: project.guid, group: groupId, object: '', dirty: false };
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
      if (await reader.allowed(token, context)) {
        candidates.push({ context, name: project.name });
        onVisible?.(context,project);
      }
      // end
    }
  }
  return candidates;
}
// end

export async function startSolution(
  reader: Reader,
  token: string,
  entry: Context,
  query: StartQuery,
  onDependency?: (ctx: Context) => void,
  // modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
  // modified by jinlong.feng at 2026-11-26 方案分支续问复核
  scope: boolean | 'continuation' = false,
  // end
  // end
) {
  await reader.require(token, entry);
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  query = {...query, frontend: planFrontend(entry, query)};
  // end
  const { route, missing } = solutionRoute(query);
  // modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
  // modified by jinlong.feng at 2026-11-26 方案分支续问复核
  const roadmap = scope === true ? systemRoadmap(query, route) : undefined;
  // end
  const guidance = roadmap?.guidance ?? route.map((key, index) => {
  // end
    // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
    const [, name, action, check] = solutionStage(key, query);
    // end
    return index + 1 + '. ' + name + '。' + action + ' 验证：' + check;
  });
  const entryRole =
    entry.kind === 'page' || entry.kind === 'scene' || entry.kind === 'report'
      ? 'client'
      : entry.kind === 'period' || entry.kind === 'request'
        ? 'calculation'
        : entry.kind;
  const entryHint =
    entryRole === 'general'
      ? ''
      : '当前入口属于「' + directories[entryRole].label + '」。可沿用当前工程，先核对它在方案中的用途。';
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  const roles = [...new Set(route.flatMap(key => {
    const [kind] = solutionStage(key, query);
    return kind ? [directories[kind].label] : [];
  }))];
  // end
  const lines = [
    // modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
    // modified by jinlong.feng at 2026-11-26 方案分支续问复核
    ...(entryHint && !scope ? [entryHint] : []),
    // end
    ...(roadmap ? [] : missing),
    // end
    ...(roles.length ? ['涉及的工程入口：' + roles.join('、') + '。优先核对能否复用已有工程。'] : []),
    ...guidance,
  ];
  let candidateCount: number | undefined;
  if (query.directory) {
    const kind = query.directory;
    const directory = directories[kind];
    let candidates: Awaited<ReturnType<typeof visibleProjects>> = [];
    let readable = true;
    try {
      candidates = await visibleProjects(reader, token, kind);
    } catch (error) {
      if (!(error instanceof HttpError) || ![403, 502].includes(error.status)) throw error;
      readable = false;
    }
    for (const { context } of candidates) {
      await reader.require(token, context);
      onDependency?.(context);
    }
    if (readable) candidateCount = candidates.length;
    const at = new Date().toISOString();
    // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
    const scopeText = kind === 'smart-client' ? '最多核查 32 项、显示 8 项' : '最多查看 8 组、核查 32 项、显示 8 项';
    lines.push(directory.label + ' · 当前账号可见分组中的候选（' + at + '；' + scopeText + '）。');
    // end
    lines.push(...candidates.map(({ name, context }) => name + ' · ' + context.projectId));
    lines.push(
      !readable
        ? '工程目录暂时无法核实。可在该类型管理菜单核对可见分组与访问权限，方案步骤仍可使用。'
        : candidates.length
          ? '请按工程标识打开候选，核对数据源、用途和点，再决定复用。'
          : '本次目录范围未检出有权候选；如有直接共享工程，请从已知入口核对，确认没有可复用工程后，可在有权分组点「新建工程」。看不到目标组时请负责人核对该组权限。',
    );
  }
  await reader.require(token, entry);
  return {
    lines,
    projection: {
      layer: 'KF 3.6 操作指引',
      input: query.input,
      goals: query.goals,
      // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
      frontend: query.frontend,
      // end
      // modified by jinlong.feng at 2026-11-26 方案分支续问复核
      ...(!scope && {entryRole}),
      // end
      roles,
      guidance,
      // modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
      missing: roadmap ? [] : missing,
      ...(roadmap && { stageReferences: roadmap.stageReferences }),
      // end
      ...(query.directory && {
        directory: query.directory,
        directoryStatus: candidateCount === undefined ? 'unverified' : 'checked',
        visibleCandidates: candidateCount,
        candidateScope: '当前账号的有限分组目录；候选仅说明有权读工程，展开本地引用可见名称。',
      }),
    },
  };
}
// end

// modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
import { traceReferences } from './trace.ts';

// Only trace the saved object that anchors the question. Visiting a common data source
// does not establish that its other consumers belong to the developer's solution.
export async function planFromEntry(
  center: Center,
  token: string,
  entry: Context,
  query: StartQuery,
  onDependency?: (ctx: Context) => void,
) {
  const result = await startSolution(center, token, entry, query, onDependency);
  if (!query.goals.includes('calculate') || !['period', 'request', 'page', 'report'].includes(entry.kind))
    return result;
  if ((entry.kind === 'page' && !entry.control) || (entry.kind === 'report' && !entry.cell)) return result;
  let traced: Awaited<ReturnType<typeof traceReferences>>;
  try {
    traced = await traceReferences(center, token, entry, () => [], false, undefined, onDependency);
  } catch (error) {
    if (!(error instanceof HttpError) || ![404, 502].includes(error.status)) throw error;
    await center.require(token, entry);
    const gap = '当前选区的已保存引用尚无法回读。请核对选区和保存状态，已知的业务目标仍可继续整理。';
    return {
      lines: [gap, ...result.lines],
      projection: { ...result.projection, calculationScope: { layer: 'unknown', guidance: gap } },
    };
  }
  const directions = [...new Set(traced.trails.map((edge) => edge.status))];
  const limit = 16;
  const scope = {
    layer: traced.layer,
    observedAt: traced.at,
    evidenceId: traced.id,
    relations: traced.trails.length,
    displayed: Math.min(traced.trails.length, limit),
    directions,
    gaps: traced.gaps.length,
    membershipConfirmed: false,
    runtimeVerified: false,
    guidance:
      '先依据当前对象的已保存关系定位输入和输出。开发人员确认业务用途、单位、触发时机及异常处理后，再选计算宿主与验算样本。',
  };
  const lines = [
    '当前对象的已保存引用 · ' + traced.at + ' · ' + traced.id,
    ...traced.trails.slice(0, limit).map((edge) => edge.status + ' · ' + edge.path),
    ...(traced.trails.length > limit ? ['当前仅展开前 16 条关系。'] : []),
    ...traced.gaps,
    '关联工程可作为方案候选或外部依赖，归属由开发人员确认。',
    ...result.lines,
  ];
  return { lines, projection: { ...result.projection, calculationScope: scope } };
}
// end
