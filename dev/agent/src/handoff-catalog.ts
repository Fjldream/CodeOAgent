// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
import type { Center } from './center.ts';
import { alarmTags } from './alarm-rule.ts';
import { realtimeSource } from './client-points.ts';
import { connections, matchesDefinition } from './solution-overview.ts';
import { visibleProjects } from './solution-start.ts';
import { HttpError, identifier, type Context } from './shared.ts';

// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
export const labels = { collection: '数采', datasource: '数据源', calculation: '计算', alarm: '报警', 'smart-client': '智能客户端' };
// end
export type Role = keyof typeof labels;
export const roles = Object.keys(labels) as Role[];
export type Member = { kind: Role; projectId: string; name: string; group?: string };
export type Reader = Pick<Center, 'require' | 'allowed' | 'call' | 'runtimeAccess' | 'evidence'>;
type Row = Record<string, any>;
export const project = (kind: Role, projectId: string): Context => ({
  kind,
  projectId,
  object: '',
  dirty: false,
});
export const locator = (p: Pick<Member, 'kind' | 'projectId'>) => p.kind + ':' + p.projectId;
export function entryProject(entry: Context) {
  const kind = entry.kind === 'period' || entry.kind === 'request' ? 'calculation' : entry.kind;
  return Object.hasOwn(labels, kind) ? { kind: kind as Role, projectId: entry.projectId } : undefined;
}
export async function optionalRead<T>(read: () => Promise<T>) {
  try {
    return await read();
  } catch (e) {
    if (e instanceof HttpError && [403, 404, 409, 502].includes(e.status)) return;
    throw e;
  }
}
function rows(value: unknown): Row[] {
  if (!Array.isArray(value) || value.some((v) => !v || typeof v !== 'object'))
    throw new HttpError(502, 'KF 列表格式待复核');
  return value;
}
export function readRoster(input: unknown) {
  if (input === undefined || input === '') return [];
  if (typeof input !== 'string' || input.length > 2400) throw new HttpError(400, '请提供简短的工程清单');
  const list = input
    .trim()
    .split(/[\n,，、；;]+/u)
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.length > 24) throw new HttpError(400, '一次最多核对 24 项');
  return list;
}
export async function inspectCatalog(
  reader: Reader,
  token: string,
  entry: Context,
  members: Member[],
  discover: boolean,
  roster: string[] = [],
  // modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
  traceConfiguredIO = false,
  // end
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  includeSmartClient = false,
  // end
) {
  await reader.require(token, entry);
  const start = entryProject(entry);
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  if (!start) throw new HttpError(400, '请从数采、数据源、计算、报警或智能客户端工程进入');
  const discoverRoles = roles.filter(kind => kind !== 'smart-client' || includeSmartClient || start.kind === kind ||
    members.some(member => member.kind === kind) || roster.some(term => /^(?:smart-client|智能客户端)[:：]/u.test(term)));
  // end
  const nodes = new Map<string, Member>();
  const gaps: string[] = [];
  const add = (m: Member) => nodes.set(locator(m), { ...nodes.get(locator(m)), ...m });
  for (const m of members) if (await reader.allowed(token, project(m.kind, m.projectId))) add(m);
  if (!nodes.has(locator(start))) add({ ...start, name: start.projectId });
  if (discover) {
    await Promise.all(
      // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
      discoverRoles.map(async (kind) => {
      // end
        const terms = new Set(roster);
        const lists = await Promise.all(
          [undefined, ...(terms.size ? [terms] : [])].map((filter) =>
            optionalRead(() => visibleProjects(reader, token, kind, filter)),
          ),
        );
        if (lists.some((l) => !l)) gaps.push(labels[kind] + '目录待复核');
        for (const p of lists.flatMap((l) => l ?? []))
          add({ kind, projectId: p.context.projectId, name: p.name, group: p.context.group });
      }),
    );
    for (const term of roster) {
      const [role, id, ...rest] = term.split(/[:：]/u);
      const kind = roles.find((k) => role === k || role === labels[k]);
      if (!kind || !id || rest.length) continue;
      const ctx = project(kind, identifier(id.trim()));
      if (!nodes.has(locator({ kind, projectId: ctx.projectId })) && (await reader.allowed(token, ctx)))
        add({ kind, projectId: ctx.projectId, name: ctx.projectId });
    }
  }
  // modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
  const platformDefinitions = await optionalRead(async () => rows(await reader.call(token,'/dataSource/getAllDataSource')));
  const definitions = platformDefinitions ?? [];
  // end
  type Link = Awaited<ReturnType<typeof connections>>[number];
  const links = new Map<string, Link[]>();
  const tags = new Map<string, Row[]>();
  const points = new Map<string, Row[]>();
  const defs = new Map<string, Row>();
  const byKind = (kind: Role) => [...nodes.values()].filter((n) => n.kind === kind);
  await Promise.all(
    // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
    [...byKind('calculation'), ...byKind('alarm'), ...byKind('smart-client')].map(async (m) => {
    // end
      const ctx = project(m.kind, m.projectId);
      const [list, dictionary] = await Promise.all([
        optionalRead(() => connections(reader, token, { context: ctx, name: m.name }, true)),
        m.kind === 'alarm' ? optionalRead(() => alarmTags(reader, token, ctx)) : undefined,
      ]);
      if (list) links.set(locator(m), list);
      if (dictionary) tags.set(m.projectId, dictionary);
    }),
  );
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
  if (traceConfiguredIO) {
    const ids = new Set([...byKind('datasource').map(m=>m.projectId),
      ...[...links.values()].flat().flatMap(link=>[link.guid,link.target].filter((v):v is string=>Boolean(v)))]);
    const readGroup = byKind('collection').length ? undefined : ids;
    const nativeRows: Row[] = [];
    await optionalRead(() => visibleProjects(reader,token,'datasource',readGroup,(_ctx, row) => {
      const data = row.projectData;
      if (!data?.config || !data.type) return;
      const {engineeringId,newWorkDateType,dataType,getVariableListMethod} = data.config;
      nativeRows.push({guid:row.guid,name:row.name,type:data.type,config:{engineeringId,newWorkDateType,dataType,getVariableListMethod}});
    }));
    for (const row of nativeRows) {
      const idx = definitions.findIndex(item=>item.guid===row.guid);
      if (idx<0) definitions.push(row);
      else definitions[idx] = row;
    }
  }
  // end
  // modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
  // A saved KingIO engineeringId identifies the configured collection project. Actual reads require separate evidence.
  function configuredIO(def: Row) {
    const cfg = def.config;
    const adapter = def.type === '工业数据源_网络模式' ? cfg?.newWorkDateType : def.type;
    const saved = traceConfiguredIO && /^KingIOServer/i.test(String(adapter)) && typeof cfg?.engineeringId === 'string';
    return (saved || realtimeSource(def.type,cfg)) ? cfg.engineeringId : '';
  }
  // end
  for (const def of definitions ?? []) {
    if (!def.guid || !def.name) continue;
    const src = { kind: 'datasource' as const, projectId: def.guid, name: def.name };
    // modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
    const upstream = configuredIO(def);
    // end
    const relevant =
      nodes.has(locator(src)) ||
      [...links.values()].some((list) => list.some((l) => matchesDefinition(l, def, definitions!))) ||
      // modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
      ((discover || traceConfiguredIO) && upstream && nodes.has('collection:' + upstream));
      // end
    if (!relevant || !(await reader.allowed(token, project(src.kind, src.projectId)))) continue;
    add(src);
    defs.set(src.projectId, def);
    if (
      upstream &&
      !nodes.has('collection:' + upstream) &&
      (await reader.allowed(token, project('collection', upstream)))
    ) {
      add({ kind: 'collection', projectId: upstream, name: upstream });
    }
  }
  await Promise.all(
    byKind('collection').map(async (m) => {
      const list = await optionalRead(async () =>
        rows(await reader.call(token, '/collect/variables', { projectId: m.projectId, groupId: '-1' })),
      );
      if (list)
        points.set(
          m.projectId,
          list.filter((p) => typeof p.tagName === 'string' && !p.tagName.startsWith('$')),
        );
    }),
  );
  // Only unique aliases resolving to a single visible KF engineering definition prove a consumer edge.
  const resolved = (m: Member) =>
    (links.get(locator(m)) ?? []).flatMap((link) => {
      // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
      if (links.get(locator(m))!.filter(l => l.alias === link.alias && l.sourceApp === link.sourceApp).length !== 1) return [];
      // end
      const matches = (definitions ?? []).filter((d) => matchesDefinition(link, d, definitions!));
      if (matches.length !== 1 || !defs.has(matches[0].guid)) return [];
      const target = nodes.get('datasource:' + matches[0].guid)!;
      const mapped =
        m.kind === 'alarm'
          ? (tags.get(m.projectId) ?? [])
              .filter((t) => t.DataSourceName === link.alias && t.ID && t.Name)
              .map((t) => ({ tag: String(t.Name), name: String(t.Name), id: String(t.ID) }))
          : (link.mappedPoints ?? []);
      return [{ alias: link.alias, target, mapped }];
    });
  const producer = (id: string) => {
    const def = defs.get(id);
    // modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
    const target = def && configuredIO(def);
    return target ? nodes.get('collection:' + target) : undefined;
    // end
  };
  // modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
  if (!platformDefinitions) gaps.push('平台数据源定义待复核');
  // end
  for (const m of nodes.values()) await reader.require(token, project(m.kind, m.projectId));
  return { start, nodes, byKind, resolved, producer, links, defs, definitions, points, tags, gaps };
}
export type Catalog = Awaited<ReturnType<typeof inspectCatalog>>;
function stems(name: string) {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(
      /calculation|collection|datasource|ioserver|alarm|calc|数采|实时源|数据源|报警|计算|工程|[\s_.-]|io|rt/gu,
      '',
    );
}
export function recommend(c: Catalog, roster: string[], confirmed: Member[]) {
  const seed = c.nodes.get(locator(c.start))!;
  const sourceIds = new Set<string>();
  if (seed.kind === 'datasource') sourceIds.add(seed.projectId);
  if (seed.kind === 'collection') {
    for (const s of c.byKind('datasource'))
      if (c.producer(s.projectId)?.projectId === seed.projectId) sourceIds.add(s.projectId);
  }
  for (const link of c.resolved(seed)) sourceIds.add(link.target.projectId);
  const inputTags = new Set(c.resolved(seed).flatMap((l) => l.mapped.map((p) => p.tag)));
  for (const row of c.tags.get(seed.projectId) ?? [])
    if (row.ID && typeof row.Name === 'string') inputTags.add(row.Name);
  // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
  const catalogMembers = [...c.nodes.values()];
  const listed = (m: Member) =>
    [
      ...(catalogMembers.filter((other) => other.name === m.name).length === 1 ? [m.name] : []),
      ...(catalogMembers.filter((other) => other.projectId === m.projectId).length === 1 ? [m.projectId] : []),
      locator(m),
      labels[m.kind] + '：' + m.projectId,
      labels[m.kind] + ':' + m.projectId,
    ].some((s) => roster.includes(s));
  // end
  const choices = roles.map((kind) => {
    const options = c
      .byKind(kind)
      .map((m) => {
        const reasons = [labels[kind] + '工程，已复核读取权限'];
        let rank = 0;
        let prefill = false;
        // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
        let savedReference = false;
        // end
        if (seed.group && seed.group === m.group) {
          reasons.push('同一工程组标识');
          rank += 1;
        }
        const a = stems(seed.name),
          b = stems(m.name);
        if (seed.projectId !== seed.name && a.length >= 2 && (b === a || b.startsWith(a))) {
          reasons.push('工程名称含相同业务标识 ' + a);
          rank += 2;
          prefill = true;
        }
        const shared = c.resolved(m).filter((l) => sourceIds.has(l.target.projectId));
        if (shared.length) {
          reasons.push(...shared.map((l) => '别名 ' + l.alias + ' 指向 ' + l.target.name + '，共用上游'));
          rank += 1;
        }
        if (shared.some((l) => l.mapped.some((p) => inputTags.has(p.tag)))) {
          reasons.push(
            '消费端映射到同一输入点 ' +
              [
                ...new Set(
                  shared.flatMap((l) => l.mapped.map((p) => p.tag)).filter((tag) => inputTags.has(tag)),
                ),
              ]
                .slice(0, 4)
                .join('、'),
          );
          rank += 4;
          prefill = true;
        }
        if (
          kind === 'collection' &&
          (c.points.get(m.projectId) ?? []).some((p) => inputTags.has(p.tagName))
        ) {
          reasons.push(
            '数采变量表含入口消费的点 ' +
              (c.points.get(m.projectId) ?? [])
                .filter((p) => inputTags.has(p.tagName))
                .slice(0, 4)
                .map((p) => p.tagName)
                .join('、'),
          );
          rank += 4;
          prefill = true;
        }
        if (kind === 'datasource' && sourceIds.has(m.projectId)) {
          const aliases = c
            .resolved(seed)
            .filter((link) => link.target.projectId === m.projectId)
            .map((link) => link.alias);
          reasons.push(
            aliases.length
              ? '入口保存的别名 ' + aliases.join('、') + ' 与平台源匹配'
              : '实时源保存了入口工程标识',
          );
          rank += 40;
          prefill = true;
          // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
          savedReference = true;
          // end
        }
        if (kind === 'collection' && [...sourceIds].some((id) => c.producer(id)?.projectId === m.projectId)) {
          reasons.push('实时源保存的 engineeringId 与数采工程一致');
          rank += 40;
          prefill = true;
          // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
          savedReference = true;
          // end
        }
        if (listed(m)) {
          reasons.push('与本次提供的工程清单一致');
          rank += 80;
          prefill = true;
        }
        if (confirmed.some((p) => locator(p) === locator(m))) {
          reasons.push('个人方案已确认');
          rank += 160;
          prefill = true;
        }
        if (locator(m) === locator(seed)) {
          reasons.push('当前接手入口');
          rank += 320;
          prefill = true;
        }
        // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
        return { ...m, rank, prefill, reasons, listed: listed(m), savedReference };
        // end
      })
      .sort(
        (a, b) => b.rank - a.rank || a.name.localeCompare(b.name) || a.projectId.localeCompare(b.projectId),
      );
    const top = options[0];
    // Group proximity or a shared source alone leaves membership undecided.
    const clear = top?.prefill && top.rank !== options[1]?.rank;
    return {
      kind,
      options,
      selected: clear ? top.projectId : '',
      ambiguous: !clear && options.filter((o) => o.rank === top?.rank && o.rank > 0).length > 1,
    };
  });
  const matched = new Set(
    [...c.nodes.values()].flatMap((m) => [
      m.name,
      m.projectId,
      locator(m),
      labels[m.kind] + ':' + m.projectId,
      labels[m.kind] + '：' + m.projectId,
    ]),
  );
  return { choices, unmatched: roster.filter((t) => !matched.has(t)), gaps: c.gaps };
}
// end
