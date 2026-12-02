// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
import { stamp } from './connection-receipts.ts';
import { labels, locator, project, type Catalog, type Member, type Role } from './handoff-catalog.ts';
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
import type { Context } from './shared.ts';
import {ruleSnapshot} from './alarm-rule.ts';
// end

export type Focus = {
  point?: string;
  output?: string;
  app?: { kind: Role; projectId: string; appId: string; nodeId: string };
};
export type Step = {
  key: string;
  title: string;
  state: '已回读' | '待配置' | '待复核' | '待确认';
  detail: string;
  next: string;
  dependencies: Context[];
  signature: string;
  // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
  roles: Role[];
  scopeId: string;
  // end
};
// modified by jinlong.feng at 2026-11-24 KF方案多工程清单
export function observationScope(kinds: Role[], projects: Pick<Context, 'kind' | 'projectId'>[]) {
  return stamp(kinds.map((kind) => [kind, projects.find((m) => m.kind === kind)?.projectId || '']));
}
// end
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
export function progress(c: Catalog, members: Member[], focus: Focus, alarmOnly=false) {
// end
  const current = (kind: Role) => {
    const m = members.find((p) => p.kind === kind);
    return m && c.nodes.get(locator(m));
  };
  const steps: Step[] = [];
  // modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  let inferredPoint='';
  // end
  function record(
    key: string,
    title: string,
    scope: Role[],
    state: Step['state'],
    detail: string,
    next: string,
    fingerprint: unknown,
    related: Member[] = [],
  ) {
    const missing = scope.find((role) => !current(role));
    const locked = members.some((m) => m.kind === missing);
    if (missing) {
      state = locked ? '待复核' : '待确认';
      // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
      detail = locked ? labels[missing] + '工程当前不可读' : '还没有为本方案选择' + labels[missing] + '工程';
      next = locked
        ? '复核' + labels[missing] + '工程的当前权限。'
        : '点「调整工程清单」，勾选本方案用到的' + labels[missing] + '工程并保存。';
      // end
    }
    // modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
    const subject=key==='writeback' ? focus.output : ['point','alarmPoint','alarmRule'].includes(key) ? focus.point || inferredPoint : '';
    const baseScope=observationScope(scope,members);
    // end
    const deps = [...scope.map(current).filter((m): m is Member => !!m), ...related];
    steps.push({
      key,
      title,
      state,
      detail,
      next,
      dependencies: deps.map((m) => project(m.kind, m.projectId)),
      signature: stamp([state, detail, deps.map(locator), missing ? null : fingerprint]),
      // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
      roles: scope,
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
      scopeId: subject ? stamp([baseScope,subject]) : baseScope,
// end
      // end
    });
  }
  const io = current('collection'),
    source = current('datasource'),
    alarm = current('alarm'),
    calc = current('calculation');
  const def = source && c.defs.get(source.projectId);
  const actual = source && c.producer(source.projectId);
  const configured = !!def?.config?.engineeringId;
  const ioMatches = !!actual && actual.projectId === io?.projectId;
  const name = (m?: Member) => (m ? m.name + '（' + m.projectId + '）' : '待确认工程');
  record(
    'upstream',
    '实时源 → 数采',
    ['datasource', 'collection'],
    ioMatches ? '已回读' : !def || configured ? '待复核' : '待配置',
    actual
      ? name(source) + ' → ' + name(actual) + '，依据 config.engineeringId'
      : configured
        ? '源的采集类型或目标工程权限待复核'
        : def
          ? '源配置缺少数采工程标识'
          : '未能回读平台实时源定义',
    '到数据源 ' + name(source) + ' 的原生配置选择数采 ' + name(io) + '，保存后重新核对。',
    def && [def.type, stamp(def.config)],
    actual ? [actual] : [],
  );
  const linksFor = (m?: Member) =>
    m && source ? c.resolved(m).filter((l) => l.target.projectId === source.projectId) : [];
  const alarmLinks = linksFor(alarm),
    calcLinks = linksFor(calc);
  for (const [kind, m, links] of [
    ['calculation', calc, calcLinks],
    ['alarm', alarm, alarmLinks],
  ] as const) {
    const known = !!m && c.links.has(locator(m)) && !!def;
    const others = m ? c.resolved(m).filter((l) => l.target.projectId !== source?.projectId) : [];
    const unresolved = m && (c.links.get(locator(m))?.length ?? 0) > links.length + others.length;
    const describe = (l: (typeof links)[number]) => {
      const mapped = kind === 'calculation' ? l.mapped : [];
      return (
        l.alias +
        ' → ' +
        name(l.target) +
        (mapped.length
          ? '，词典映射 ' +
            mapped
              .map((p) => p.tag + ' → ' + p.name)
              .sort()
              .slice(0, 8)
              .join('、')
          : '')
      );
    };
    record(
      kind,
      labels[kind] + ' → 数据源',
      [kind, 'datasource'],
      links.length ? '已回读' : !known || unresolved ? '待复核' : '待配置',
      links.length
        ? links.map(describe).sort().join('、')
        : ['尚未核实指向方案源的别名', ...others.map(describe)].join(' · '),
      '到' +
        labels[kind] +
        ' ' +
        name(m) +
        ' 的「数据源管理」核对连接目标 ' +
        name(source) +
        '，保存后重新核对。',
      links.map((l) => l.alias).sort(),
      links.length ? [] : others.map((l) => l.target),
    );
  }
  const pointList = io && c.points.get(io.projectId);
  const points = (pointList ?? []).map((p) => ({
    name: String(p.tagName),
    device: String(p.deviceName ?? ''),
    address: String(p.regAddress ?? ''),
    definition: stamp([p.tagId, p.deviceId, p.regName, p.regAddress, p.tagDataType, p.regDataType]),
    read: ['0', '2'].includes(String(p.accessType)),
    write: ['1', '2'].includes(String(p.accessType)),
  }));
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const mapped = (alarmOnly ? alarmLinks : [...alarmLinks, ...calcLinks]).flatMap(l=>l.mapped);
// end
  const mappedTags = [...new Set(mapped.map((p) => p.tag))];
  const point = focus.point || (mappedTags.length === 1 ? mappedTags[0] : '');
  // modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  inferredPoint=point;
  // end
  const matches = points.filter((p) => p.name === point);
  const exact = matches.length === 1 && matches[0].read && ioMatches;
  record(
    'point',
    '实时源 → 实际输入点',
    ['datasource', 'collection'],
    exact ? '已回读' : !pointList || (configured && !ioMatches) || matches.length > 1 ? '待复核' : '待配置',
    exact
      ? [name(io), matches[0].device, point, '地址 ' + (matches[0].address || '待复核')].join(' / ')
      : (point || '待选输入点') + '，尚未核实实时源指向的唯一可读数采点',
    '到 ' + name(io) + ' 的「数采变量」核对点名、读写方式及设备地址，再选择方案输入点。',
    [c.producer(source?.projectId ?? '')?.projectId, point, matches],
    actual ? [actual] : [],
  );
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const writeIdentities=new Map((pointList??[]).map(row=>[row.tagName,stamp([io?.projectId,row.tagId,row.tagName,
    row.deviceId,row.deviceName,row.regName,row.regAddress,row.tagDataType,row.regDataType,row.accessType])]));
  if (focus.output) {
// end
    const targets=(pointList ?? []).filter(row=>row.tagName===focus.output);
    const row=targets.length===1 ? targets[0] : undefined;
    const writable=!!row && ['1','2'].includes(String(row.accessType));
    const address=row?.regAddress;
    const identifiable=!!(row?.deviceId || row?.deviceName) && (address!=null && String(address)!=='' || !!row?.regName);
    const identity=row && writeIdentities.get(row.tagName);
    record('writeback','实时源 → 实际写回点',['datasource','collection'],
      ioMatches && writable && identifiable ? '已回读' : '待复核',
      [name(io),focus.output,row?.deviceName,row?.deviceId && '设备标识 '+row.deviceId,
       row?.tagId && '点标识 '+row.tagId,row?.regName,address!=null && '地址 '+address,
       row?.tagDataType!=null && '点类型 '+row.tagDataType,row?.regDataType!=null && '寄存器类型 '+row.regDataType,
       writable ? '可写' : '写权限或点身份待复核'].filter(Boolean).join(' / '),
      '到 '+name(io)+' 核对 '+focus.output+' 的设备、寄存器、数据类型和写权限，重新确认写回目标。',
      [actual?.projectId,identity,targets.length]);
  }
  const alarmMaps = alarmLinks.flatMap((l) =>
// end
    l.mapped.filter((p) => p.tag === point).map((p) => [l.alias, p.id, p.tag]),
  );
  record(
    'alarmPoint',
    '报警词典 → 输入点',
    ['alarm', 'datasource', 'collection'],
    alarmMaps.length === 1 && exact
      ? '已回读'
      : !alarm || !c.tags.has(alarm.projectId) || alarmMaps.length > 1
        ? '待复核'
        : '待配置',
    alarmMaps.length
      ? alarmMaps.map(([alias, id, tag]) => alias + ' / ' + tag + '（词条 ' + id + '）').join('、')
      : '报警词典尚未定位 ' + (point || '目标点'),
    '到 ' +
      name(alarm) +
      ' 的「数据词典」核对 DataSourceName 和词条 Name，再复核 ' +
      (point || '输入点') +
      '。',
    [alarmMaps, exact, matches],
  );
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  let rule:ReturnType<typeof ruleSnapshot>|undefined;
  if (alarmOnly) {
    const terms=alarm && alarmMaps.length===1 ? (c.tags.get(alarm.projectId)??[]).filter(r=>
      r.ID===alarmMaps[0][1] && r.Name===point && r.DataSourceName===alarmMaps[0][0]) : [];
    if (alarm && terms.length===1) rule=ruleSnapshot(alarm.projectId,terms[0]);
    const settings=rule?.levels.filter(level=>level.enabled && level.limit!==null) ?? [];
    const enabled=rule?.master===true && (rule.limitEnabled===true && settings.length>0 || rule.discrete?.enabled===true);
    const detail=enabled ? [name(alarm),point,...settings.map(l=>l.label+' '+l.limit),rule?.discrete?.enabled && '离散报警已启用'].filter(Boolean).join(' / ')
      : '尚未回读 '+(point || '目标点')+' 生效的报警规则';
    record('alarmRule','报警规则',['alarm','datasource','collection'],enabled && exact ? '已回读' : '待配置',detail,
      '到 '+name(alarm)+' 的「数据词典」核对 '+(point || '目标点')+' 的报警属性并保存。',rule);
  }
  return { steps, points:points.map(p=>({...p,definition:writeIdentities.get(p.name)})), point, calcLinks, alarmLinks, exact, io, source, calc, alarm, rule };
// end
}
// end
