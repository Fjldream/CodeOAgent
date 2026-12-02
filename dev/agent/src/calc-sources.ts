// modified by jinlong.feng at 2026-11-23 KF计算工程数据源选择
import type { Center } from './center.ts';
import { calcList } from './calc-config.ts';
import { HttpError, type Context, type Fact } from './shared.ts';

// modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
type Source = { guid: string; name: string; type: string; config?:{newWorkDateType?:string; newWorkDataType?:string} };
export function connectionFamily(provider: string) {
  if (/KingIOServer/i.test(provider)) return 'kio';
  if (/KingHistorian|KHFDBServer/i.test(provider)) return 'kh';
  if (/KingSCADA/i.test(provider)) return 'ks';
  if (/mongo/i.test(provider)) return 'mongo';
  if (/redis/i.test(provider)) return 'redis';
  if (/postgres|mysql|sqlserver|oracle|达梦|关系型|TimeScaleDB|^DM$/i.test(provider)) return 'sql';
}
// end
type Reader = Pick<Center, 'require' | 'call'>;

async function permitted(reader: Reader, token: string, ids: string[]) {
  const allowed = new Set<string>();
  for (let offset = 0; offset < ids.length; offset += 50) {
    const chunk = ids.slice(offset, offset + 50);
    const result = await reader.call(token, '/project/permissions', {}, {
      projects: chunk.map(projectId => ({projectId, projectType:3})),
    });
    if (!Array.isArray(result?.items)) throw new HttpError(502, '无法核对数据源工程权限');
    for (const row of result.items) {
      if (Number(row?.projectType) === 3 && row.hasProjectPermission === true && chunk.includes(row.projectId))
        allowed.add(row.projectId);
    }
  }
  return allowed;
}

// modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
function sourceProvider(source: Source) {
  if (connectionFamily(source.type) && !/关系型/.test(source.type)) return source.type;
  return source.config?.newWorkDateType || source.config?.newWorkDataType || source.type;
}

export async function calcSourceChoices(reader: Reader, token: string, context: Context, exactName?: string,
  forExample?: {family: string; provider?: string}) {
// end
  const aliases = (await calcList((path, params) => reader.call(token, path, {...params, projectId:context.projectId}), 'dataAccess', '-1')).items;
  const data = await reader.call(token, '/dataSource/getAllDataSource');
  if (!Array.isArray(data)) throw new HttpError(502, '平台数据源目录格式待核对');
  const directory: Source[] = data.filter(row => row && typeof row.name === 'string' && row.name);
  const aliasTargets = new Set(aliases.filter(a => a.name === exactName).map(a => a.connectName));
  // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
  const linkedTargets = forExample && new Set(aliases.map(alias => alias.connectName));
  const relevant = directory.filter(row => {
    if (exactName && row.name !== exactName && !aliasTargets.has(row.name)) return false;
    if (!forExample) return true;
    const provider = sourceProvider(row);
    return linkedTargets!.has(row.name) && (connectionFamily(provider) ?? connectionFamily(row.type)) === forExample.family &&
      (!forExample.provider || provider.toLowerCase() === forExample.provider.toLowerCase());
  });
  // end
  const visibleIds = await permitted(reader, token, [...new Set(relevant.map(row => row.guid).filter(id => typeof id === 'string' && id))]);
  const visible = relevant.filter(row => visibleIds.has(row.guid));
  const facts: Fact[] = [];
  const counts = {available:0, linked:0, uncertain:0};
  // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
  const linkedConnections: {id:string; name:string; source:string}[] = [];
  // end
  const ids = new Set<string>();
  for (const row of visible.slice(0,24)) {
    ids.add(row.guid);
    const links = aliases.filter(a => a.connectName === row.name);
    const alias = links[0];
    const ambiguous = directory.filter(other => other.name === row.name).length !== 1 ||
      !row.type || typeof row.type !== 'string' || links.length > 1 ||
      (alias && (alias.type !== row.type || aliases.filter(a => a.name === alias.name).length !== 1));
    if (ambiguous) {
      counts.uncertain++;
      facts.push({label:'需核对',value:row.name+' · 无法唯一匹配名称、类型和工程别名，请先核对平台目录与已保存连接。'});
    } else if (alias) {
      counts.linked++;
      // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
      linkedConnections.push({id:row.guid, name:alias.name, source:row.name});
      // end
      facts.push({label:'已关联',value:row.name+' · '+row.type+' · 工程内名称 '+alias.name+' · 已保存'});
    } else {
      counts.available++;
      facts.push({label:'可选',value:row.name+' · '+row.type+' · 可在「新建」中选择'});
    }
  }
  const gaps: string[] = [];
  if (!facts.length) gaps.push('在本次权限范围内未找到可核对的目标，请检查平台数据源名称或当前账号权限。');
  if (visible.length > 24) gaps.push('仅显示前 24 项，请输入完整平台源名或工程别名缩小范围。');
  const guidance = '在「数据源管理 → 新建」中选择标为可选的平台源，核对自动带出的类型并填写工程内名称。已有连接使用其工程别名。保存后重开列表，在该行执行「测试连接」；成功后还需在目标计算 App 核对一次实际读数。';
  const rechecked = await permitted(reader,token,[...ids]);
  if (rechecked.size !== ids.size) throw new HttpError(403,'数据源权限已变更，请重新查询');
  await reader.require(token,context);
  return {
    // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
    linkedConnections,
    // end
    title:'计算工程 · 可选与已关联数据源', source:'calculation/projectJsonData · dataSource/getAllDataSource · project/permissions',
    facts, gaps, guidance,
    dependencies:[...ids].map(projectId=>({kind:'datasource' as const,projectId,object:'',dirty:false})),
    summary:{section:'dataAccess' as const, scopedGroup:false, total:visible.length, shown:facts.length, resolved:counts.linked,
      unresolved:counts.uncertain, sourceChoices:counts, guidance, runtimeVerified:false as const},
  };
}
// modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
import type { ExampleOptions } from './calc-runtime.ts';
import type { TurnDecision } from './authoring-intent.ts';

export async function connectionForExample(reader: Reader, token: string, context: Context, family: string,
  hint?: TurnDecision['connection'], provider?: string): Promise<ExampleOptions & {dependency?: Context}> {
  const options: ExampleOptions = {provider};
  if (hint?.role === 'alias') return {...options, connection:{name:hint.name, origin:'user'}};
  if (!context.projectId || !['calculation','period','request'].includes(context.kind)) return options;
  await reader.require(token, context);
  const selected = context.calcMenu === 'calculate-data-source-management' ? context.object : undefined;
  const choices = await calcSourceChoices(reader, token, context, hint?.name || selected, {family, provider});
  const matches = choices.linkedConnections.filter(link =>
    (!hint || link.source === hint.name) && (hint || !selected || link.name === selected));
  if (matches.length !== 1 || choices.summary.shown < choices.summary.total || choices.summary.unresolved) return options;
  const [link] = matches;
  return {provider, connection:{name:link.name, origin:'saved'},
    dependency:{kind:'datasource',projectId:link.id,object:'',dirty:false}};
}
// end
// end
