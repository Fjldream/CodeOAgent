// modified by jinlong.feng at 2026-11-30 工程对象续问与验证
import type { Context } from './shared.ts';
import { supportedTool } from './query-tools.ts';

export const datasets = {
  variables: { tool: 'read_client_variables', fields: ['name','group','description','mapped','defaultValue','type'] },
  controls: { tool: 'inspect_control_binding', fields: ['name', 'description', 'type'] },
  points: { tool: 'inspect_collection_setup', fields: ['name', 'description', 'device', 'address', 'unit'] },
  alarms: { tool: 'inspect_alarm_rule', fields: ['name', 'description', 'group','source','limits','messages','updated'] },
} as const;
export type Dataset = keyof typeof datasets;
export type ObjectRow = { key: string; name: string; [field: string]: string };
// modified by jinlong.feng at 2026-11-30 工程清单范围续用
export type Workset = { dataset: Dataset; rows: ObjectRow[]; kept: number[]; at: string;
  // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
  // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
  calculation?:import('./engineering-calculation.ts').CalculationReceipt;
  // end
  pending?: {stage:"read"|"filtered"; hasFocus:boolean; questions:string[]};
  // end
  origin?: 'saved' | 'selected' | 'legacy'; searchTerms?: string[]; added?: number[]; deliveryTemplates?: string[] };
// end
const titles: Record<string,string> = {name:'名称',description:'说明',mapped:'已配置映射',defaultValue:'默认值',
  type:'类型',group:'所属组',device:'设备',address:'地址',unit:'单位',source:'数据源',limits:'启用的限值',messages:'启用档位的报警文本',updated:'保存更新时间'};
const synonyms: Record<string,string[]> = {
  name:['变量名','变量名称','工程名','工程变量名','报警名','点名','对象名','控件名'],
  description:['备注','用途','描述','业务说明'],type:['数据类型','变量类型'],defaultValue:['初始值','配置初值','配置的初始值'],
  group:['分组','工位','所属分组'],source:['连接名','数据源名称'],limits:['设定值','报警档位','阈值','已启用档位'],
  messages:['提示原话','报警提示','报警原文','提示文字'],updated:['更新时间','保存时间'],
};
export const columnCatalog = (dataset:Dataset) => Object.fromEntries(datasets[dataset].fields.map(field=>
  [field,{meaning:titles[field],...(field==='type' && dataset==='variables' && {values:['布尔','数值','字符串']}),
    ...(field==='mapped' && {values:['是','否','未知']})}]));

// modified by jinlong.feng at 2026-11-30 工程清单范围续用
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
const targetInstruction='工程运行查询有指定 App（名称或标识）时，返回 targetApp:{app:"逐字原名",node:"本轮点名的节点标识，可省略"}。只查全工程实例时省略 targetApp。清单计算和核对实例同时存在时优先返回清单的 dataset 和 action:list，并填写 targetApp 或全工程 alsoRuntime:true。';
// end
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
export const routeInstruction = '你负责 KF 工程助手的只读请求分流。用户这一轮是否需要知道工程里实际上有什么、当前怎样或上次查出的对象怎样？只要答案需要这些事实，先 read，包括用户同时要下一步、要交接话术、对比或计算。信息源包括 datasets 的对象清单和 runtime（本工程发布、节点、实例部署和进程）。工程进度和现场核验优先选 runtime，即使没有上轮唯一对象也能查。只有纯教程、写操作、其他专门接口、纯概念且本轮不需上述事实时返回 other。返回 {"mode":"read","dataset":"目录键或runtime","from":"saved|previous|selected","action":"list|locate|binding|verify","keywords":["描述里能区分对象的词和业务同义词"],"brief":false,"editorStatus":false,"compute":false} 或 {"mode":"other"}。list 是对对象集合的查询、筛选、改条件、计算和交付。locate 是定位一个对象和处理歧义。binding 仅用于页面控件上游。verify 对应发布、部署、进程与现场核对。只在用户明确核对单个对象的状态时同时指定对象集，否则用 runtime。用户要计数、比较数值大小、排序、求差等本机计算时填 compute:true；按用户已给的值找对象并排版可直接查行。用户问编辑器是否有未保存改动时填 editorStatus:true，同时要一句话时填 brief:true。同一清单接着问或改条件用 previous，后续可使用上轮结果或原清单。首次查询、明确要求重读、从选区改查全工程用 saved。对象名称换用简称、并称或业务说法时，keywords 分别填写各个可能的完整检索词、用途和同义词供本机检索。'+targetInstruction;
// end

// end

// Only return substrings of the user's own utterance, never a previously unseen object value.
export function matchingWords(previous: Workset, question: string) {
  const fields = datasets[previous.dataset].fields;
  const candidates = previous.kept.slice(0,64).map(i=>previous.rows[i]);
  const words = new Set<string>();
  for (const token of question.match(/[\p{L}\p{N}_$%-]+/gu) ?? []) {
    for (let start = 0; start < token.length; start++) {
      for (let length = 2; length <= Math.min(16,token.length-start); length++)
        words.add(token.slice(start,start+length));
    }
  }
  const ordered = [...words].sort((a,b)=>b.length-a.length);
  const hits: {word:string;field:string}[] = [];
  // Hints are optional. The query still runs against the entire authorized scope.
  for (const word of ordered) {
    if (hits.some(hit=>hit.word.includes(word))) continue;
    for (const field of fields) {
      if (candidates.some(row=>row[field]?.includes(word))) hits.push({word,field});
    }
    if (hits.length >= 12) break;
  }
  return hits;
}

export function sameWorkScope(left: Context, right: Context) {
  return !left.dirty && !right.dirty && left.kind === right.kind && left.projectId === right.projectId &&
    left.object === right.object && left.control === right.control && left.buttonName === right.buttonName &&
    left.group === right.group && JSON.stringify(left.cell) === JSON.stringify(right.cell);
}

export function availableDatasets(context: Context) {
  if (context.dirty || !context.projectId) return [];
  return (Object.keys(datasets) as Dataset[]).filter(key =>
    supportedTool(datasets[key].tool, context.kind) &&
    (key !== 'alarms' || context.kind === 'alarm') &&
    (key !== 'controls' || Boolean(context.object)));
}

// modified by jinlong.feng at 2026-11-30 工程清单范围续用
// modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
export const pendingReadInstruction =
  ' pending 表示上轮已经读到工程清单，但没有交付成表。stage=read 时，保留 pending.questions 中未被本轮改掉的条件，在原清单重算；之前有已确认范围时 previousOrder 才有值。' +
  'stage=filtered 时，上一轮已在本机完成筛选，可在这些行上继续。用户说上张表时，按已知问题恢复，不虚构曾展示过的排序或标题。' +
  '同一工程清单的续问选择该 dataset 和 from=previous；只有确实查询发布、部署、进程时才选 runtime。';
export const tablePlanInstruction =
  '你为 KF 本机选择工程行、列和顺序。按问题直接返回 JSON，例如 {"mode":"work","scope":"inventory","views":[{"ids":[2,4],"sort":"desc","sortBy":"defaultValue","columns":["name","defaultValue"]}]}。' +
  'ids 从 matchingRows 找出符合业务条件的真实行号，只在 completePreview 时使用。数值由本机比对和排序，区间两端用 all 中的 {field,op:"gte"或"lte",value:"原话数字"}。' +
  'scope=previous 缩小已确定结果，inventory 扩大或换条件；保留问题历史中仍适用的条件。列对应实际字段，多列的每行描述可用 description。普通表格省略 template 即自动排表。' +
  '每个 view 还可用 all、any、none 指定条件，op 支持 contains/equals/starts/ends/gt/gte/lt/lte。列要用 columns 内的实际字段名，不要单独创建顶层 table。' +
  '只要数量用 template=“共 {{1.count}} 项”；多组用 {{1.table}}、{{2.table}} 或 {{1.names}}。差值用 view.delta={field,base:用户给的数} 并在 columns 放 difference。可按用户要求给 view.headers、format=csv。';
// end

export const rowInstruction =
  '你拿到了一份完整的本机行号索引。根据 question 和 history，直接排出本轮要交付的最终文字，所有工程字段以行号占位；原名和真实值由本机填入。' +
  '只输出 {"mode":"work","scope":"inventory","template":"最终文字"}。扩大、恢复或换一部分条件用 inventory（原授权清单）；只从刚才交付的结果中挑用 previous。保留用户没有改的条件。' +
  'matchingRows.id 是实际行号。hits 列出各字段命中的用户字词或检索词；核对每一行是否同时符合仍然适用的条件，以及它在本轮承担的用途。previousOrder 是上次交付的顺序，addedLastTurn 是上轮新加入的行号。' +
  '直接在 template 中按用户的行列顺序填 {{r行号.目录字段}}。比如 {{r3.name}} 是第3行的名称；{{r7.description}} 是第7行的说明。多对象并排时，逐格写各对象自己的行号。' +
  '照用以前的标题或措辞时，从 previousTemplates 拿实际文字；字段引用按本轮行号重填。只输出用户指定的列和文字。若问到当前资料取不到的事实，交代缺少哪一项。' +
  '若确实没有一行匹配，可返回 {"mode":"work","scope":"inventory","views":[{"ids":[]}],"template":"查到 {{1.count}} 项。"}。若必须按未给出的数值计算，请返回 {"mode":"compute"}。';

export const workInstruction =
  '你在同一次工程查询的第二步。本机已按权限取得资料。只返回 {"mode":"work","scope":"inventory|previous","views":[{}],"template":"..."}。' +
  '先读本轮原话。扩大、恢复或替换条件时 scope=inventory，在原清单重算。只从上次结果选或改排版用 previous。只改用户这轮指定的条件。' +
  'matchingRows 显示每行的 id 和各字段实际命中的查询词。previousOrder 是上次交付顺序，addedLastTurn 是上轮新纳入的行号。previousTemplates 是上次实际交付的排版、标题和话术，其中的字段引用尚未展开。沿用原题名、措辞和列时照抄相应文字。' +
  '若 completePreview=true 且能从命中表辨认各行，最简单的答法是只给 mode、scope、template，不写 views。按要求排好实际答案，用 {{r行号.name}}、{{r行号.description}} 或 {{r行号.目录字段}} 填入对应单元格。系统会保留本轮实际引用的行。不同对象并排时逐格用行引用，例如“用户的行标题｜{{r3.name}}｜{{r7.name}}”；table 只能把同一个对象的字段放在一行。' +
  '对筛选计算或大表使用 views。单个 view 为一个结果组，可按 ids 选行，或用 all（交集）、any（并集）、none（排除）。条件格式 {"field":"目录字段或any","op":"contains|equals|starts|ends","value":"用户字词"}。不同对象分别符合的条件用并集或分组选取。' +
  '数值比较用 gt/gte/lt/lte，sort=asc/desc 配 sortBy；差值用 delta={field:"字段名",base:用户给的数} 和 difference 列。不可猜测未给出的数。' +
  '在 template 里用 {{1.names}}、{{1.count}}、{{1.字段名}} 或 {{1.table}} 输出第一组，table 设 columns、format=lines|csv 和可选 headers。keep 仅在排除部分组时填写，内容为从1起的组序号。' +
  '用引用填入工程数据；用户要求的字段如果没有读回，逐项说清。用户要求只要结果时直接交付所需格式。' +
  '按上轮结果顺序选第几个用 position，从 1 开始。locate、binding、verify 只用一个 view 定位。';
// end

// modified by jinlong.feng at 2026-11-30 工程清单范围续用
export function selectViews(request: any, rows: ObjectRow[], dataset: Dataset, userWords: string, probes:string[] = [],
  scope = rows.map((_,i)=>i), completePreview = rows.length <= 64) {
// end
  const fields: readonly string[] = datasets[dataset].fields;
  const views = request.views ?? [{}];
  if (!Array.isArray(views) || !views.length || views.length > 12) throw Error('结果分组格式无效');
  const selected: number[][] = views.map(view => {
    if (!view || Object.keys(view).some(k => !['all','any','none','sort','sortBy','position','columns','format','headers','ids','delta'].includes(k))) throw Error('未知的分组条件');
    const ids = view.ids;
    // modified by jinlong.feng at 2026-11-30 工程清单范围续用
    if (ids !== undefined && (!completePreview || !Array.isArray(ids) ||
      ids.some(id=>!Number.isSafeInteger(id) || id < 1 || id > rows.length))) throw Error('所选行不在完整预览内');
    // end
    const tests = (clause: unknown) => {
      if (clause == null) return [];
      if (!Array.isArray(clause) || clause.length > 12) throw Error('条件格式无效');
      return clause.map(c => {
        if (c && ['gt','gte','lt','lte'].includes(c.op) && fields.includes(c.field)) {
          const limit = numericLiteral(c.value,userWords);
          return (row:ObjectRow) => {
            const n = asNumber(row[c.field]);
            return Number.isFinite(n) && (c.op === 'gt' ? n>limit : c.op === 'gte' ? n>=limit : c.op==='lt' ? n<limit : n<=limit);
          };
        }
        if (!c || !(fields.includes(c.field) || c.field === 'any') ||
          !['equals','contains','starts','ends'].includes(c.op) || typeof c.value !== 'string' ||
          !c.value.trim() || c.value.length > 160 ||
          !(userWords.includes(c.value) || (c.op==='contains' && probes.includes(c.value)) ||
            (c.field === 'mapped' && ['是','否','未知'].includes(c.value)) ||
            (dataset === 'variables' && c.field === 'type' && ['布尔','数值','字符串'].includes(c.value))))
          throw Error('筛选值须取自用户原话，字段须属于所查对象');
        const match = (s: string) => {
          if (c.op === 'equals') return s === c.value;
          if (c.op === 'starts') return s.startsWith(c.value);
          if (c.op === 'ends') return s.endsWith(c.value);
          return s.includes(c.value);
        };
        return (row: ObjectRow) => (c.field === 'any' ? fields : [c.field]).some(k => match(row[k] ?? ''));
      });
    };
    const all = tests(view.all), any = tests(view.any), none = tests(view.none);
    // modified by jinlong.feng at 2026-11-30 工程清单范围续用
    if (ids?.some((id:number)=>!scope.includes(id-1))) throw Error('行号超出上次结果。扩大或替换条件请选择 scope=inventory 并重算仍适用的条件');
    const matches = scope.filter(i =>
    // end
      (!ids || ids.includes(i+1)) && all.every(test => test(rows[i])) && (!any.length || any.some(test => test(rows[i]))) &&
      !none.some(test => test(rows[i])));
    if (view.sort !== undefined) {
      if (!['asc','desc'].includes(view.sort)) throw Error('排序格式无效');
      const field = view.sortBy ?? 'name';
      if (!fields.includes(field)) throw Error('排序字段不在目录');
      const numeric = matches.every(i=>Number.isFinite(asNumber(rows[i][field])));
      matches.sort((a,b) => (numeric ? asNumber(rows[a][field])-asNumber(rows[b][field]) :
        (rows[a][field] || '').localeCompare(rows[b][field] || '', 'zh-CN')) * (view.sort === 'asc' ? 1 : -1));
    }
    if (view.position === undefined) return matches;
    if (!Number.isSafeInteger(view.position) || view.position < 1) throw Error('候选序号无效');
    return matches.slice(view.position-1,view.position);
  });
  const keep = request.keep ?? selected.map((_, i) => i + 1);
  if (!Array.isArray(keep) || !keep.length || keep.some(i => !Number.isInteger(i) || !selected[i-1])) throw Error('未找到续用的结果组');
  return { selected, kept: [...new Set<number>(keep.flatMap(i => selected[i-1]))] };
}

function asNumber(raw: unknown) {
  return /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(raw).trim()) ? Number(raw) : NaN;
}
function numericLiteral(raw: unknown, words: string) {
  const n = asNumber(raw);
  if (!Number.isFinite(n) || !Array.from(words.matchAll(/[-+]?(?:\d+(?:\.\d*)?|\.\d+)/g),m=>Number(m[0])).includes(n))
    throw Error('比较或差值须使用用户给定的数值');
  return n;
}

export function describeRow(row: ObjectRow, dataset: Dataset) {
  return datasets[dataset].fields.filter(field => row[field]).map(field => field === 'name' ? row[field] :
    titles[field] + ' ' + row[field]).join(' · ');
}

function table(indices: number[], rows: ObjectRow[], dataset: Dataset, view: any, userWords: string) {
  const fields: readonly string[] = datasets[dataset].fields;
  const columns: string[] = view?.columns ?? [...fields];
  if (!Array.isArray(columns) || !columns.length || columns.some(c=>!fields.includes(c) && !(view?.delta && c==='difference')))
    throw Error('逐行输出需要指定有效的列');
  const headers = view?.headers ?? columns.map(c=>c==='difference' ? '差值' : titles[c]);
  if (!Array.isArray(headers) || headers.length !== columns.length ||
    headers.some(h=>typeof h !== 'string' || !h.trim() || h.length > 80)) throw Error('表头和列数不符');
  const knownColumn = (h:string) => Object.keys(titles).find(k=>[titles[k],k,...(synonyms[k]??[])].includes(h));
  if (headers.some((h,i)=>knownColumn(h) ? knownColumn(h)!==columns[i] : h!=='差值' && !userWords.includes(h)))
    throw Error('列标题与字段含义未核对，请使用目录默认标题或与用户原文等义的列');
  const delta = view?.delta;
  if (delta && !fields.includes(delta.field)) throw Error('差值字段不在目录');
  const base = delta && numericLiteral(delta.base,userWords);
  const values = indices.map(i=>columns.map(c=>{
    if (c !== 'difference') return rows[i][c] ?? '';
    const n = asNumber(rows[i][delta.field]);
    if (!Number.isFinite(n)) throw Error('工程字段不是可用于求差的数值');
    const result = Number((n-base).toPrecision(14));
    return result>0 ? '+'+result : String(result);
  }));
  if (view?.format === 'csv') {
    const quote = (cell:string) => /[,"\r\n]/.test(cell) ? '"' + cell.replaceAll('"','""') + '"' : cell;
    return [headers,...values].map(cells=>cells.map(quote).join(',')).join('\n');
  }
  if (view?.format !== 'lines' && view?.format !== undefined) throw Error('未知的逐行交付格式');
  return values.map(cells=>cells.map((v,i)=>headers[i]+' '+(v || '未填写')).join(' · ')).join('\n') || '无';
}

// modified by jinlong.feng at 2026-11-30 工程清单范围续用
export function renderViews(template: unknown, selected: number[][], rows: ObjectRow[], dataset: Dataset, views?: any[], userWords='',
  displayed?: Set<number>) {
  // end
  // modified by jinlong.feng at 2026-11-30 工程清单范围续用
  const pattern = /\{\{(r?\d+)\.(\w+)\}\}/g;
  // end
  if (typeof template !== 'string' || template.length > 4000 || !template.match(pattern) ||
      /[{}]/.test(template.replace(pattern, ''))) throw Error('请用结果引用填写交付内容');
  const seen = new Set<number>();
  // modified by jinlong.feng at 2026-11-30 工程清单范围续用
  const usedRows = new Set<number>();
  // end
  const answer = template.replace(pattern, (_, group, field) => {
    // modified by jinlong.feng at 2026-11-30 工程清单范围续用
    if (group.startsWith('r')) {
      const index = Number(group.slice(1))-1;
      if (rows.length > 64 || !selected.some(indices=>indices.includes(index)) ||
          !(datasets[dataset].fields as readonly string[]).includes(field)) throw Error('逐行引用必须是本轮已选中的预览行和目录字段');
      usedRows.add(index);
      displayed?.add(index);
      return rows[index][field] || '未填写';
    }
    // end
    const indices = selected[Number(group)-1];
    if (!indices) throw Error('结果引用不存在');
    seen.add(Number(group));
    // modified by jinlong.feng at 2026-11-30 工程清单范围续用
    if (displayed) for (const index of indices) displayed.add(index);
    // end
    if (field === 'count') return String(indices.length);
    if (field === 'table') return table(indices,rows,dataset,views?.[Number(group)-1],userWords);
    if (field !== 'names' && field !== 'rows' && !(datasets[dataset].fields as readonly string[]).includes(field))
      throw Error('引用的工程字段不存在');
    return indices.map(i => field === 'rows' ? describeRow(rows[i], dataset) :
      rows[i][field === 'names' ? 'name' : field] || '未填写').join('、') || '无';
  });
  // modified by jinlong.feng at 2026-11-30 工程清单范围续用
  if (selected.some((indices,i)=>!seen.has(i+1) && (!indices.length || !indices.every(index=>usedRows.has(index)))))
    throw Error('交付遗漏了结果分组或其中的行');
  // end
  return answer;
}
// end
