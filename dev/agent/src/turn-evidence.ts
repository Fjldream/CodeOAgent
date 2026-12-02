// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
import type { Center } from './center.ts';
import type { Store } from './store.ts';
import type { ConnectionJournal } from './connection-receipts.ts';
import type { Context } from './shared.ts';
import { HttpError } from './shared.ts';
import { visibleProjects } from './solution-start.ts';
import { realtimeSource } from './client-points.ts';
import { calcList, calcConfig, type CalcSection } from './calc-config.ts';
import type { Receipt } from './authoring-intent.ts';

// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
type MonitorStatus = 'missing_target' | 'ambiguous_instance' | 'unavailable_instance' |
  'unverified_target' | 'queried_empty' | 'observed';
type MonitorResult = Result & {status:MonitorStatus; sample?:{
  at:string; appId:string; nodeId:string; fields:import('./collection-facts.ts').CollectionFields;
}};
// end
type Result = { text: string; dependencies: Context[]; receipt?: Receipt };
type Readable = (row: any) => Promise<boolean>;

// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
const intervalUnits = {
  ms:{label:'毫秒',milliseconds:1}, s:{label:'秒',milliseconds:1000},
  min:{label:'分钟',milliseconds:60000}, hour:{label:'小时',milliseconds:3600000},
} as const;

export function intervalAnswer(value:unknown, unit:string, question:string) {
  if ((typeof value!=='number' && typeof value!=='string') || String(value).trim()==='' || !Number.isFinite(Number(value)) || !unit)
    return '已保存配置中未读到完整的间隔值和单位。';
  const source=intervalUnits[unit as keyof typeof intervalUnits];
  if (!source) return String(value)+' '+unit+'。';
  // Only interpret a requested display unit after the model has selected the interval field.
  const mentions=question.match(/毫秒|秒(?:钟)?|分钟|小时|(?<![a-zA-Z0-9_])(?:ms|min|hour|s)(?![a-zA-Z0-9_])/g) ?? [];
  const matches=Object.entries(intervalUnits).filter(([key,entry])=>mentions.some(word=>
    word===key || word.replace('秒钟','秒')===entry.label));
  const target=matches.length===1 ? matches[0][1] : source;
  const converted=Number(value)*source.milliseconds/target.milliseconds;
  return Number(converted.toPrecision(12))+' '+target.label+'。';
}

export async function savedTrigger(
// end
  center: Center,
  token: string,
  ctx: Context,
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
  name?: string,
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
  answerField?:import('./authoring-intent.ts').AnswerField,
  question='',
// end
): Promise<Result> {
// end
  const result: Result = { text: '请提供已保存脚本的名称，或在计算工程中选中该脚本。', dependencies: [ctx] };
  await center.require(token, ctx);
  if (!name && !ctx.object) return result;
  const sections: CalcSection[] = [
    'periods',
    'APIs',
    'dataChanges',
    'conditions',
    'functions',
    'systemScripts',
  ];
  const matches: { section: CalcSection; row: Record<string, any> }[] = [];
  const read = (path: string, params: Record<string, string>) =>
    center.call(token, path, { ...params, projectId: ctx.projectId });
  for (const section of sections) {
    const { items } = await calcList(read, section, '-1');
    for (const row of items) {
      const selected = [row.GUID, row.id].some((id) => id != null && String(id) === ctx.object);
      if (name ? row.name === name : selected) matches.push({ section, row });
    }
  }
  const selected = matches.filter(
    ({ row }) => ctx.object && [row.GUID, row.id].some((id) => id != null && String(id) === ctx.object),
  );
  const candidates = selected.length === 1 ? selected : matches;
  if (candidates.length !== 1)
    return {
      ...result,
      text: candidates.length
        ? '有多个同名脚本，请在目标分组中选中要核对的一条。'
        : '当前工程未查到 ' + (name ?? '选中脚本') + ' 的已保存触发配置。',
    };
  const { section, row } = candidates[0];
  // Render the exact row from the authorized snapshot using the native calendar and trigger formatter.
  const config = await calcConfig(
    async (path, params) =>
      path === '/calculation/projectJsonData' && params.type === section ? [row] : read(path, params),
    ctx,
    { section },
  );
  await center.require(token, ctx);
  result.text = ['已保存的触发配置', ...config.facts.map((f) => f.value), ...config.gaps].join('\n');
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
  if (answerField==='interval') {
    if (section==='periods' && row.periodType==='interval') {
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
      result.text=intervalAnswer(row.interval,row.unit,question);
// end
    } else result.text=section==='periods' && row.periodType==='calendar' ? '该脚本按日历触发，没有固定间隔。'
      : section!=='periods' ? '该脚本不属于周期性脚本，没有固定间隔。' : '该脚本的触发方式待核实。';
  }
  result.receipt = { kind: 'configuration', projectId: ctx.projectId, point: row.name };
// end
  return result;
}

export async function monitoredValue(
  center: Center,
  store: Store,
  token: string,
  plan: string,
  ctx: Context,
  point: string | undefined,
  question: string,
  permitted: Readable,
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
  instance?: string,
): Promise<MonitorResult> {
  const result: MonitorResult = { status:'missing_target', text: '请提供数采点的完整点名。', dependencies: [ctx] };
// end

  await center.require(token, ctx);
  if (!point) return result;
  const visible = await center.runtimeAccess(token, ctx);
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
  const named = instance ? visible.filter(app => app.name === instance || app.appId === instance)
    : visible.filter(app => question.includes(app.name));
  if (instance && !named.length) return {...result,status:'unavailable_instance',text:'指定实例在当前可见范围内未匹配，未查询点值。'};
// end

  const saved = store.db.prepare('SELECT focus FROM plan_handoffs WHERE plan=?').get(plan);
  const focus = saved && JSON.parse(String(saved.focus)).app;
  const choices = named.length
    ? named
    : visible.length <= 1
      ? visible
      : visible.filter((app) => focus?.projectId === ctx.projectId && focus.appId === app.appId);
  if (choices.length !== 1)
    return {
      ...result,
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
      status:visible.length ? 'ambiguous_instance' : 'unavailable_instance',
// end
      text: visible.length
        ? point + ' 有多个可见数采 App，请指定实例：' + visible.map((app) => app.name).join('、')
        : point + ' 缺少有权读取的数采 App，尚未取得点值。',
    };
  const app = choices[0];
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
  let target: Awaited<ReturnType<Center['monitorPoint']>>;
  try { target = await center.monitorPoint(token, ctx, app.appId, point); }
  catch (error) {
    if (!(error instanceof HttpError) || ![404,409].includes(error.status)) throw error;
    return {...result,status:'unverified_target',text:error.message+'，未查询点值。'};
  }
// end

  const dep = { ...ctx, runtimeApp: app.appId, runtimeNode: target.nodeId };
  result.dependencies.push(dep);
  const rows = store.db
    .prepare(
      "SELECT * FROM handoff_observations WHERE plan=? AND step='monitor' AND json_extract(receipt,'$.project')=? AND json_extract(receipt,'$.point')=? ORDER BY id DESC",
    )
    .all(plan, ctx.projectId, point);
  for (const row of rows) {
    const deps = JSON.parse(String(row.dependencies));
    if (
      !deps.some((d: any) => d.runtimeApp === app.appId && d.runtimeNode === target.nodeId) ||
      !(await permitted(row))
    )
      continue;
    result.text =
      '最近一次监视样本（' +
      row.at +
      '） · ' +
      JSON.parse(String(row.receipt)).detail +
      '。若要确认此刻的值，请在该 App 再读取一次。';
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
    result.status = 'observed';
    const sample = JSON.parse(String(row.receipt)).sample;
    if (sample && ['number','string','boolean'].includes(typeof sample.value) &&
        ['number','string'].includes(typeof sample.quality) && typeof sample.sourceTime === 'string') {
      result.sample = {at:String(row.at),appId:app.appId,nodeId:target.nodeId,
        fields:{sampleValue:String(sample.value),quality:String(sample.quality),sourceTime:sample.sourceTime}};
    }
// end
    result.receipt = { kind: 'observation', projectId: ctx.projectId, point, app: app.name };
    return result;
  }
  return {
    ...result,
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
    status:'queried_empty',
// end
    text: app.name + ' 的 ' + point + ' 尚无可核对的点值、质量和源时间。请在该数采 App 的点监视中读取一次。',
  };
}

export async function sourceStatus(
  center: Center,
  store: Store,
  journal: ConnectionJournal,
  token: string,
  owner: string,
  plan: string,
  ctx: Context,
  subscription: boolean,
  permitted: Readable,
): Promise<Result> {
  await center.require(token, ctx);
  const result: Result = { text: '未取得当前数据源的已保存配置。', dependencies: [ctx] };
  let definition: any;
  await visibleProjects(center, token, 'datasource', new Set([ctx.projectId]), (_, row) => {
    if (row.guid === ctx.projectId && row.projectData?.config)
      definition = { ...row.projectData, name: row.name };
  });
  if (!definition) {
    const rows = await center.call(token, '/dataSource/getAllDataSource');
    const matches = Array.isArray(rows) ? rows.filter((row) => row.guid === ctx.projectId) : [];
    if (matches.length === 1) definition = matches[0];
  }
  if (!definition) return result;
  const cfg = definition.config;
  const kind = definition.type === '工业数据源_网络模式' ? cfg?.newWorkDateType : definition.type;
  if (!/^KingIOServer/i.test(String(kind)) || !cfg?.engineeringId)
    return { ...result, text: '当前源没有已保存的数采工程标识。请在数据源配置中核对适配器与目标工程。' };
  const dep: Context = { kind: 'collection', projectId: cfg.engineeringId, object: '', dirty: false };
  if (!(await center.allowed(token, dep)))
    return { ...result, text: '数据源已填写数采目标，但当前账号缺少该工程的读取权限。' };
  result.dependencies.push(dep);
  const [upstream] = await visibleProjects(center, token, 'collection', new Set([dep.projectId]));
  const lines = [definition.name + ' 已保存的数采目标为 ' + (upstream?.name ?? dep.projectId) + '。'];
  result.receipt = { kind: 'binding', projectId: ctx.projectId };
  if (subscription) {
    lines.push(
      realtimeSource(definition.type, cfg) ? '已配置实时数据。' : '已保存配置中未核实实时数据已启用。',
    );
    const rows = store.db
      .prepare(
        "SELECT r.* FROM connection_receipts r JOIN chats c ON c.id=r.chat WHERE c.plan=? AND EXISTS (SELECT 1 FROM json_each(r.dependencies) d WHERE json_extract(d.value,'$.kind')='datasource' AND json_extract(d.value,'$.projectId')=?) ORDER BY r.rowid DESC",
      )
      .all(plan, ctx.projectId);
    const checked = new Set<string>();
    let observed = false;
    for (const row of rows) {
      const key = JSON.stringify([row.chat, row.project, row.alias]);
      if (checked.has(key) || !(await permitted(row))) continue;
      checked.add(key);
      let report;
      try {
        report = await journal.report(
          owner,
          token,
          String(row.chat),
          JSON.parse(String(row.context)),
          row.alias,
          permitted,
        );
      } catch (error) {
        if (error instanceof HttpError && [403, 404, 409].includes(error.status)) continue;
        throw error;
      }
      if (report.dependencies[0]?.projectId !== ctx.projectId) continue;
      const read = report.summary.observations.find((r) => r.mode === 'runtime' && r.ok && r.rowCount > 0);
      if (!read) continue;
      result.dependencies.push(...report.dependencies);
      lines.push(
        '已回读目标 App 的取数回执，' + new Date(read.at).toISOString() + ' 返回 ' + read.rowCount + ' 行。',
      );
      observed = true;
      break;
    }
    if (!observed) lines.push('当前连接尚无可核对的 App 成功读值回执。');
    lines.push('实时订阅待验证。需要目标 App 建立订阅后实际收到该源点值更新的回执。');
  }
  return { ...result, text: lines.join('\n') };
}
// end
