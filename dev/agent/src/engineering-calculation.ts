// modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
import { quantityLiterals } from './dialogue-answer.ts';
import { columnCatalog, datasets, selectViews, type Dataset, type ObjectRow } from './engineering-view.ts';

const outputs = ['filter','rows','group','max','min','count','eligibleCount','selectedCount','quantity','quantityTotal','subtotal','groupTotal','total','change','sort','other'] as const;
type Output = typeof outputs[number];
export type Requirement = {quote:string;kind:Output;columns?:string[];bound?:string;value?:number;group?:string};
export type CalculationReceipt = {field:string; total?:number; plan:Record<string,unknown>; eligible?:number[]};

export function requirements(raw:unknown, question:string):Requirement[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(item=>typeof item?.quote==='string' && item.quote.trim() && question.includes(item.quote) &&
    outputs.includes(item.kind)).slice(0,24);
}

export const requirementInstruction =
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  '将条件记为 filter（有数值界限时填写 bound:min|max|gt|lt 和 value），明细记 rows 并填写 columns 数组对应所问字段，不得将多项合成整句 other。每组取最短、最长等须分别记录 group 和 min/max。'+
// end
  ' 对工程清单，把本轮用户要交付的每一项独立记在 checks:[{quote:"用户原话短语",kind:"rows|group|max|min|count|eligibleCount|selectedCount|quantity|quantityTotal|subtotal|groupTotal|total|change|sort|other"}]；一个短语可对应几项。' +
  '按组整理、按组取极值、数量乘单值、小计、合计、与上次结果相比等均设 aggregate:true、action:list，dataset 只能选择 engineering.datasets 中的键。runtime 仅用于核对部署及运行状态。后续调整数量或条件即使没重复工程名称也如此。'+
  '仅要求按组列明细是 group；只有要求加总每组数值才是 groupTotal。阈值上限是条件，max/min 专指挑选实际极值。eligibleCount=符合条件的候选数，selectedCount=择优后的对象数，count=对象数，quantity=各对象份数，quantityTotal=总份数，subtotal=每项乘积，groupTotal=每组合计，total=总体合计，change=与前次合计的差。';

export const calculationInstruction =
  '把本轮工程问题翻译为一份本机计算参数，返回一个扁平 JSON 对象。不要自己挑行、填工程数值或写答案。' +
  '例 {"scope":"inventory","groupBy":"group","field":"defaultValue","pick":"max","quantity":2,"show":["rows","subtotal","total"],"columns":["name","description"]}。' +
  'scope 用 inventory 在授权原表选，previous 仅对上次实际选中行计算，eligible 仅对上次筛选合格行计算。要再次更改门槛或报告所有组应从 inventory 重算。groupBy 用真实列名，不分组可省略。field 是要算的数值列。pick=max|min|all，每个组独立执行。sort=asc|desc。' +
  'show 选用户所需的 rows、eligibleCount、selectedCount、count、quantity、quantityTotal、subtotal、groupTotal、total、change。columns 填展示的实际对象字段；用户看业务名称时用 description，可同时列 name。' +
  '全体或每组可设置 quantity（每个入选对象的份数）、min/max（含边界）、gt/lt（不含边界）；限定特定组时填 rules:[{group:"用户提到的组名或唯一片段",max:数值,quantity:份数}]。' +
  '若用户给了分组总份数和多少关系而没有直接分配，可用 allocation:{total:总份数, comparisons:[{left:"组名片段",op:"gt",right:"另一组片段"}]}，仅在分配唯一时可核算。' +
  '只看部分对象时 where 用 {all:[{field,op:"contains|equals|starts|ends",value:"用户词"}],any:[],none:[]}；要查全组最大值不可猜行号。' +
  '数值单位用 unit，份数单位用 quantityUnit，取自用户文字。缺省 quantity=1。多个并列极值会列出；用户明确全纳入时 ties="all"。' +
  '保留 previousPlan 中仍适用的条件，改选后仍需在原清单查其他候选。change 由本机比较最近一次已交付的同口径合计。';

function numeric(raw:unknown) {
  const value=typeof raw==='number' ? raw : typeof raw==='string' && /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(raw.trim()) ? Number(raw) : NaN;
  if (!Number.isFinite(value) || Math.abs(value)>Number.MAX_SAFE_INTEGER) throw Error('计算字段或结果超出可核对的数值范围');
  return value;
}
function rounded(value:number) { return numeric(Number.isInteger(value) ? value : Number(value.toPrecision(15))); }
function supportedKeys(object:any,keys:string[]) {
  if (!object || typeof object!=='object' || Array.isArray(object) || Object.keys(object).some(k=>!keys.includes(k)))
    throw Error('计算参数不在目录中，请使用约定的字段重新表达');
}
const bounds=['min','max','gt','lt'];
function numberFromQuestion(value:unknown,words:string) {
  const n=numeric(value);
  if (n!==1 && !quantityLiterals(words).map(Number).includes(Math.abs(n)))
    throw Error('数值条件和份数要能在用户原话中找到');
  if (n<0 && !words.includes(String(n)) && !words.includes('负'+String(-n))) throw Error('负数的符号没有依据');
  return n;
}
function cell(v:unknown) {return String(v ?? '').replace(/\|/g,'\\|').replace(/[\r\n]+/g,' ');}

function allocateQuantities(names:string[],total:number,fixed:Map<string,number>,relations:{left:string;right:string;op:string}[]) {
  if (names.length>32 || !names.length || [...fixed.values()].some(n=>!Number.isSafeInteger(n) || n<=0))
    throw Error('分配需要有效的分组和正整数份数');
  const pending=names.filter(name=>!fixed.has(name)), selected=new Map(fixed);
  const solutions:Map<string,number>[]=[];
  let visits=0;
  function search(i:number,remaining:number) {
    if (++visits>20000) throw Error('份数分配范围过大，需要再给一个数量条件');
    if (relations.some(({left,right,op})=>{
      const a=selected.get(left), b=selected.get(right);
      return a!==undefined && b!==undefined && !(op==='gt'?a>b:op==='lt'?a<b:op==='eq'?a===b:op==='gte'?a>=b:a<=b);
    })) return;
    if (i===pending.length) {if (remaining===0) solutions.push(new Map(selected));return;}
    const max=remaining-(pending.length-i-1), min=i===pending.length-1 ? remaining : 1;
    for (let n=Math.max(1,min);n<=max && solutions.length<2;n++) {
      selected.set(pending[i],n);
      search(i+1,remaining-n);
    }
    selected.delete(pending[i]);
  }
  search(0,total-[...fixed.values()].reduce((a,b)=>a+b,0));
  if (solutions.length!==1) throw Error('现有总份数和组间条件无法确定唯一分配');
  return solutions[0];
}

export function calculateEngineering(raw:any, rows:ObjectRow[], dataset:Dataset, scope:number[], words:string, probes:string[],
  checks:Requirement[], previous?:CalculationReceipt) {
  supportedKeys(raw,['mode','scope','groupBy','field','pick','sort','quantity','show','columns','rules','where','unit','quantityUnit',
    'ties','allocation',...bounds]);
  const fields:readonly string[]=datasets[dataset].fields, titles=columnCatalog(dataset);
  const valueField=raw.field ?? (dataset==='variables'?'defaultValue':undefined), groupBy=raw.groupBy || undefined;
  const pick=raw.pick ?? 'all', sort=raw.sort;
  if (valueField && !fields.includes(valueField) || groupBy && !fields.includes(groupBy) || !['all','min','max'].includes(pick) ||
      sort && !['asc','desc'].includes(sort) || raw.ties!==undefined && raw.ties!=='all') throw Error('分组、排序或极值字段无效');
  const show = new Set<Output>(raw.show ?? ['rows']);
  if (raw.show!==undefined && (!Array.isArray(raw.show) || raw.show.some((v:any)=>!outputs.includes(v)))) throw Error('交付项无效');
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  for (const check of checks) if (check.kind!=='other' && check.kind!=='filter') show.add(check.kind);
// end

  if ((show.has('group') || show.has('groupTotal')) && !groupBy) throw Error('用户要求逐组交付，请指定分组字段');
  if ((show.has('max') && pick!=='max') || (show.has('min') && pick!=='min') || (show.has('sort') && !sort && pick==='all'))
    throw Error('计算操作未覆盖用户所问的极值或排序');
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  const columns:string[]=[...new Set([...(raw.columns??['name','description']),...checks.flatMap(c=>c.kind==='rows' && Array.isArray(c.columns)?c.columns:[])])];
// end

  if (!Array.isArray(columns) || columns.some(col=>!fields.includes(col))) throw Error('请指定工程中存在的展示字段');
  const unit=raw.unit ?? '', quantityUnit=raw.quantityUnit ?? '';
  for (const label of [unit,quantityUnit]) if (typeof label!=='string' || label.length>20 || !words.includes(label))
    throw Error('单位要使用用户提到的字词');
  const where=raw.where ?? {};
  supportedKeys(where,['all','any','none']);
  // Normalize number words for the same numeric predicate evaluator used by ordinary list queries.
  const filterWords=words+' '+quantityLiterals(words).join(' ');
  const filtered=selectViews({views:[where]},rows,dataset,filterWords,probes,scope).kept;
  const groups=new Map<string,number[]>();
  const counting=show.has('count') || show.has('eligibleCount') || show.has('selectedCount') || pick!=='all' && show.has('quantityTotal');
  if (groupBy && (counting || pick!=='all')) {
    // A row predicate can empty a group. Filters that explicitly select groups define the group domain.
    const groupOnly=(list:any[])=>list?.filter(c=>c.field===groupBy);
    const domain={all:groupOnly(where.all),none:groupOnly(where.none),
      any:where.any?.every((c:any)=>c.field===groupBy) ? where.any : undefined};
    for (const i of selectViews({views:[domain]},rows,dataset,filterWords,probes,scope).kept) groups.set(rows[i][groupBy],[]);
  }
  for (const i of filtered) {
    const group=groupBy ? rows[i][groupBy] : '';
    if (!groups.has(group)) groups.set(group,[]);
    groups.get(group)!.push(i);
  }
  function resolveGroup(fragment:unknown) {
    if (typeof fragment!=='string' || !fragment.trim() || !words.includes(fragment)) throw Error('分组限定需要用户给出的组名');
    if (groups.has(fragment)) return fragment;
    const matches=[...groups.keys()].filter(g=>g.includes(fragment));
    if (matches.length!==1) throw Error('分组限定不能唯一定位一组');
    return matches[0];
  }
  const overrides=new Map<string,any>();
  if (raw.rules!==undefined && !Array.isArray(raw.rules)) throw Error('各组条件需要列表');
  for (const rule of raw.rules ?? []) {
    supportedKeys(rule,['group','quantity',...bounds]);
    const key=resolveGroup(rule.group);
    if (overrides.has(key)) throw Error('同一组有多条相互独立的规则');
    overrides.set(key,rule);
  }
  if (raw.allocation) {
    supportedKeys(raw.allocation,['total','comparisons']);
    const total=numberFromQuestion(raw.allocation.total,words);
    if (!Number.isSafeInteger(total) || total<0 || raw.quantity!==undefined || !Array.isArray(raw.allocation.comparisons))
      throw Error('总份数和分组数量约束无效');
    const names=[...groups.keys()];
    const relations=raw.allocation.comparisons.map((r:any)=>{
      supportedKeys(r,['left','right','op']);
      if (!['gt','lt','eq','gte','lte'].includes(r.op)) throw Error('组间数量关系无效');
      return {left:resolveGroup(r.left),right:resolveGroup(r.right),op:r.op};
    });
    const fixed=new Map<string,number>();
    for (const [key,rule] of overrides) if (rule.quantity!==undefined) fixed.set(key,numberFromQuestion(rule.quantity,words));
    const quantities=allocateQuantities(names,total,fixed,relations);
    for (const [key,quantity] of quantities) overrides.set(key,{...overrides.get(key),quantity});
  }
  const needsAmounts=Boolean(valueField) && (pick!=='all' || sort || bounds.some(k=>raw[k]!==undefined) ||
    overrides.size || ['subtotal','groupTotal','total','change'].some(k=>show.has(k as Output)));
  const hasAmounts=['subtotal','groupTotal','total','change'].some(k=>show.has(k as Output));
  if (!valueField && (hasAmounts || pick!=='all' || sort || bounds.some(k=>raw[k]!==undefined) || [...overrides.values()].some(rule=>bounds.some(k=>rule[k]!==undefined)))) throw Error('所需运算缺少数值字段');
  const eligible:number[]=[], counts:{eligible:number;selected:number}[]=[];
  const kept:number[]=[], rendered:string[][]=[], notes:string[]=[], groupTotals:string[]=[];
  let total=0, quantityTotal=0, ambiguous=false;
  const display=[...new Set([...(groupBy?[groupBy]:[]),...columns.filter(col=>col!==valueField),...(valueField?[valueField]:[])])];
  const weighted=raw.quantity!==undefined || raw.allocation!==undefined || [...overrides.values()].some(rule=>rule.quantity!==undefined);
  const withUnits=show.has('quantity') || show.has('quantityTotal') || weighted;
  const withSubtotal=show.has('subtotal') || hasAmounts && weighted;
  const showRows=['rows','group','max','min','sort','quantity','subtotal'].some(k=>show.has(k as Output));
  if (withSubtotal && showRows) show.add('subtotal');
  const heading=display.map(col=>titles[col].meaning+(col===valueField && unit?'（'+unit+'）':''));
  if (withUnits) heading.push('数量'+(quantityUnit?'（'+quantityUnit+'）':''));
  if (withSubtotal) heading.push('小计'+(unit?'（'+unit+'）':''));
  for (const [group,indices] of groups) {
    const rule={...raw,...overrides.get(group)};
    const factor=raw.allocation ? rule.quantity : numberFromQuestion(rule.quantity ?? 1,words);
    if (!Number.isSafeInteger(factor) || factor<0) throw Error('份数必须是有依据的非负整数');
    const limits=Object.fromEntries(bounds.filter(k=>rule[k]!==undefined).map(k=>[k,numberFromQuestion(rule[k],words)]));
    const values=indices.map(i=>({i,n:needsAmounts ? numeric(rows[i][valueField]) : 0})).filter(({n})=>
      !(n<limits.min || n>limits.max || n<=limits.gt || n>=limits.lt));
    for (const item of values) eligible.push(item.i);
    if (!values.length) {
      counts.push({eligible:0,selected:0});
      if (counting && groupBy) groupTotals.push(group+' · 合格 0 项，选中 0 项');
      notes.push((group||'该范围')+'没有满足条件的对象。');
      if (raw.allocation) ambiguous=true;
      continue;
    }
    if (sort || pick!=='all') {
      const ascending=pick==='all' ? sort==='asc' : pick==='min';
      values.sort((a,b)=>(ascending?1:-1)*(a.n-b.n));
    }
    const chosen=pick==='all'?values:values.filter(item=>item.n===values[0].n);
    const tied=pick!=='all' && chosen.length>1;
    if (tied) notes.push((group||'当前范围')+'有 '+chosen.length+' 个并列'+(pick==='max'?'最大':'最小')+'值。');
    if (tied && raw.ties!=='all') ambiguous=true;
    let sum=0;
    for (const {i,n} of chosen) {
      const subtotal=rounded(n*factor);
      sum=rounded(sum+subtotal);
      quantityTotal=numeric(quantityTotal+factor);
      kept.push(i);
      const line=display.map(col=>rows[i][col] || '未填写');
      if (withUnits) line.push(String(factor));
      if (withSubtotal) line.push(String(subtotal));
      rendered.push(line);
    }
    counts.push({eligible:values.length,selected:chosen.length});
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    if(counting && groupBy)groupTotals.push(group+' · 合格 '+values.length+' 项，'+
      (tied && raw.ties!=='all'?'有并列候选，待选择':'选中 '+chosen.length+' 项'));
// end

    if (show.has('groupTotal') && !(tied && raw.ties!=='all')) groupTotals.push((group||'本组')+'合计 '+sum+unit);
    total=rounded(total+sum);
  }
  const lines=showRows ? ['| '+heading.map(cell).join(' | ')+' |','| '+heading.map(()=>'---').join(' | ')+' |',
    ...rendered.map(line=>'| '+line.map(cell).join(' | ')+' |')] : [];
  lines.push(...notes,...groupTotals);
  if (show.has('quantityTotal') && !ambiguous) lines.push('总数量 '+quantityTotal+quantityUnit+'。');
  if (!kept.length) lines.push('当前条件下没有匹配的对象。');
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  if(counting)lines.push('共合格 '+eligible.length+' 项，'+(ambiguous?'最终选中数待确认。':'实际选中 '+kept.length+' 项。'));
// end

  if ((hasAmounts || show.has('quantityTotal')) && ambiguous) lines.push('当前选择或份数分配无法唯一确定合计。');
  else if (show.has('total') || show.has('change')) lines.push('合计 '+total+unit+'。');
  if (show.has('change') && !ambiguous) {
    if (previous?.field===valueField && previous?.total!==undefined && (previous.plan.unit ?? '')===unit) {
      const change=rounded(total-previous.total);
      lines.push('上次合计 '+previous.total+unit+'，本次'+(change<0?'减少 ':change>0?'增加 ':'相差 ')+Math.abs(change)+unit+'。');
    } else lines.push('尚无可比较的同口径上次合计。');
  }
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  const hasBound=bounds.some(k=>raw[k]!==undefined) || [...overrides.values()].some(r=>bounds.some(k=>r[k]!==undefined));
  const comparable=previous?.field===valueField && previous?.total!==undefined && (previous.plan.unit??'')===unit;
  const delivered=new Set<string>();
  if(hasBound || ['all','any','none'].some(k=>where[k]?.length))delivered.add('filter');
  if(groupBy && (showRows||groupTotals.length||notes.length))delivered.add('group');
  if(pick!=='all' && !ambiguous)delivered.add(pick);
  if(sort)delivered.add('sort');
  if(showRows)delivered.add('rows');
  if(counting){delivered.add('eligibleCount');if(!ambiguous){delivered.add('count');delivered.add('selectedCount');}}
  if(withUnits && showRows)delivered.add('quantity');
  if(show.has('quantityTotal') && !ambiguous)delivered.add('quantityTotal');
  if(withSubtotal && showRows)delivered.add('subtotal');
  if(show.has('groupTotal') && groupTotals.length && !ambiguous)delivered.add('groupTotal');
  if((show.has('total')||show.has('change')) && !ambiguous)delivered.add('total');
  if(show.has('change') && comparable && !ambiguous)delivered.add('change');
// end
  const receipt:CalculationReceipt={field:valueField,plan:{...raw},eligible,...(hasAmounts && !ambiguous && {total})};
  return {answer:lines.join('\n'),kept,receipt,outline:{delivered:[...delivered],pick,groupBy,field:valueField,sort,columns:display,
    outputs:[...show],showRows,countStages:counting ? counts : undefined,subtotalDisplayed:withSubtotal && showRows,groups:groups.size,selected:kept.length,ambiguous,hasComparableTotal:previous?.total!==undefined && previous.field===valueField && (previous.plan.unit ?? '')===unit,
    rules:raw.rules,where,quantity:raw.quantity ?? 1,allocation:raw.allocation,scope:raw.scope,unit,quantityUnit,
    ...Object.fromEntries(bounds.filter(k=>raw[k]!==undefined).map(k=>[k,raw[k]]))}};
}
// end

// modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
export function localDeliveryChecks(checks:Requirement[],outline:any){
  const actual=new Set<string>(outline?.delivered??[]);
  for(const item of checks){
    let present=actual.has(item.kind);
    if(present && item.kind==='rows' && Array.isArray(item.columns))present=item.columns.every(col=>outline.columns?.includes(col));
    if(present && item.kind==='filter' && item.bound){
      const op=({min:'gte',max:'lte',gt:'gt',lt:'lt'} as Record<string,string>)[item.bound];
      const same=(v:unknown)=>v!==undefined && (item.value===undefined || Number(v)===Number(item.value));
      present=!!op && (same(outline[item.bound]) || (item.group && outline.rules?.some((r:any)=>r.group===item.group && same(r[item.bound]))) ||
        ['all','any'].some(k=>outline.where?.[k]?.some((v:any)=>v.op===op && same(v.value))));
    }
    if(!present)return false;
  }
  return true;
}
export function itemResults(checks:Requirement[],outline:unknown){
  return checks.map(c=>({quote:c.quote,format:c.kind,status:localDeliveryChecks([c],outline)?'delivered':'missing'}));
}
// end
export async function reviewEngineeringAnswer(question:string, checks:Requirement[], outline:unknown, history:unknown,
  ask:(instruction:string,input:unknown)=>Promise<any>) {
  const items:Requirement[]=checks.length ? checks : [{quote:question,kind:'other'}];
  const verdict=await ask('独立核对本轮实际输出。items 是原问题的交付项，outline 是本机已执行并渲染的结构。按项检查条件、范围、选择、数量和各个结果是否回答。符合条件的候选数、选中对象数、份数及分项乘积是不同的结果，分别核对实际展示证据。'+
    '本机选极值、排序和乘加的执行结果可信，具体工程值保留在本机。不能仅因没看到私有实值而退回。模板引用按实际字段核对；说明列可提供对象的业务名称。'+
    '返回 {"items":["ok","具体缺什么"],"additional":[]}，items 按输入顺序一项一句；原问题中被 items 漏掉且实际也未回答的内容列在 additional。已明确说明不能确定的部分可算已交代。'+
    '只按用户要求验收，不添加额外要求。', {question,items,outline,history});
  if (!Array.isArray(verdict?.items) || verdict.items.length!==items.length || !Array.isArray(verdict.additional) ||
      [...verdict.items,...verdict.additional].some(s=>typeof s!=='string' || !s.trim()))
    throw Error('本轮逐项核对尚未完成');
  const gaps=[...verdict.items.flatMap((s:string,i:number)=>s.trim().toLowerCase()==='ok'?[]:[items[i].quote+'：'+s]),...verdict.additional];
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  for(const missing of itemResults(items,outline).filter(r=>r.status==='missing'))gaps.push(missing.quote+'（'+missing.format+' 缺少对应执行回执）');
// end
  if (gaps.length) throw Error('交付未齐：'+gaps.join('；').slice(0,300));
  return items.map(item=>({quote:item.quote,format:item.kind,status:'delivered'}));
}
// end
