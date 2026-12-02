// modified by jinlong.feng at 2026-11-30 工程对象续问与验证
import { alarmTags, ruleSnapshot } from './alarm-rule.ts';
// modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
import { calculateEngineering, requirements } from './engineering-calculation.ts';
// end
import type { Center } from './center.ts';
import { clientVariableGroups } from './client-variables.ts';
import { inspectControlBinding } from './control-binding.ts';
import { availableDatasets, columnCatalog, datasets, describeRow, matchingWords, renderViews, selectViews, type Dataset, type ObjectRow, type Workset } from './engineering-view.ts';
import { controlKind, selectedControls } from './page-trace.ts';
import { HttpError, type Context } from './shared.ts';

// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
type Reader = Pick<Center, 'require'|'allowed'|'call'|'runtime'> & Partial<Pick<Center,'runtimeAccess'>>;
// end

type Dependency = Context & { runtimeApp?: string; runtimeNode?: string };
type BrowserRead = (target: Context) => Promise<{browser?: unknown; editor?: unknown} | null>;
const value = (v: unknown) => typeof v === 'string' || typeof v === 'number' ? String(v) : '';

async function readRows(reader: Reader, token: string, context: Context, dataset: Dataset, selected: boolean): Promise<ObjectRow[]> {
  const project = {projectId: context.projectId};
  if (dataset === 'variables') {
    const groups = clientVariableGroups(await reader.call(token, '/client/getVariableList', project));
    return groups.flatMap(({group,rows}) => rows.map(r => ({key: JSON.stringify([group,r.name]), group, name: r.name, description: value(r.comment ?? r.description),
      defaultValue: typeof r.defaultValue === 'boolean' ? String(r.defaultValue) : value(r.defaultValue),
      type: ({'0':'布尔','1':'数值','2':'字符串'} as Record<string,string>)[value(r.dataType)] ?? value(r.dataType),
      mapped: r.isMap === true ? '是' : r.isMap === false ? '否' : '未知'})));
  }
  if (dataset === 'controls') {
    const files = await reader.call(token, '/client/batchGetPageFile', {...project, pageArr: JSON.stringify([context.object])});
    if (files?.success?.length !== 1 || files.success[0]?.pageProperty?.name !== context.object ||
        !Array.isArray(files.success[0].objects)) throw new HttpError(409, '当前保存页面未能唯一读回。');
    const objects = files.success[0].objects;
    const scoped = selected ? selectedControls(objects, context) : objects;
    return scoped.map((r: any) => ({key: value(r.guid), name: value(r.name),
      description: value(r.text) || value(r.Caption) || value(r.caption), type: value(r.prototypeName) || controlKind(r)}));
  }
  if (dataset === 'points') {
    const rows = await reader.call(token, '/collect/variables', {...project, groupId: '-1'});
    if (!Array.isArray(rows)) throw new HttpError(502, '未取得数采变量清单。');
    return rows.map(r => ({key: JSON.stringify([r.deviceName, r.tagName]), name: value(r.tagName),
      description: value(r.description), device: value(r.deviceName), address: value(r.regAddress), unit: value(r.unit)}));
  }
  const names = new Map<string,string>();
  const rows = await alarmTags(reader, token, {...context, object: selected ? context.object : ''},undefined,
    (id,name)=>names.set(id,name));
  return rows.map(r => {
    const rule = ruleSnapshot(context.projectId,r);
    const active = rule.master === true && rule.limitEnabled === true &&
      typeof r.AlarmItem?.ID === 'string' && (Array.isArray(r.AlarmItem.Tags) ?
        r.AlarmItem.Tags.includes(r.ID) : r.ID === r.AlarmItem.ID) ?
      rule.levels.filter(level=>level.enabled && level.limit !== null) : [];
    const limits = active.map(level=>level.label+' '+level.limit).join('、');
    const messages = active.map(level=>[level.label,level.limit,value(r.AlarmItem[level.key+'String'])].filter(v=>v!=='').join(' ')).join('、');
    return {key:value(r.ID),name:rule.name,description:value(r.Comment),group:names.get(rule.group) ?? rule.group,
      source:rule.alias,limits,messages,updated:value(r.UpdateTime)};
  });
}

function localTimestamp(value: string) {
  // KF tables use local time; only compare equally precise timestamps with this unambiguous layout.
  return /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/.exec(value)?.slice(1).join(' ');
}

// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
import {appTarget,matchApp} from './runtime.ts';
// end
export function runtimeConclusion(receipt: Awaited<ReturnType<Center['runtime']>>, saved?: string, updated?: string, brief = false) {
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  if(receipt.targetIssue)return receipt.targetIssue;
// end
  const published = receipt.publications.join('、');
  const publication = published || (receipt.publishedResourceVisible ? '该工程已有可见的发布资源，版本号待核对' : '当前权限下未读到发布版本');
  const changed = updated && localTimestamp(updated);
  const dates = receipt.publications.map(p=>localTimestamp(p.split(' · 发布时间 ')[1] || ''));
  const older = Boolean(changed && dates.length && dates.every(date=>date && date < changed));
  const boundary = older ? '可见的发布记录早于该对象保存时间，尚无这次配置进入发布包的回执' :
    '尚无这次配置进入该发布包的内容比对回执';
  if (brief && !receipt.screen?.sampleAt) {
    const first = [saved,'发布记录 · '+publication,boundary].filter(Boolean).join('，');
    const instances = receipt.apps.map(app=>app.name+'（'+app.nodeId+'）'+(app.configuredVersion?'配置版本 '+app.configuredVersion+'、':'')+app.deployed+'、'+app.process).join('，');
    return first+'。\n'+(instances ? '实例回读为'+instances+'，请核对包含本次配置的发布包和目标 App 实际加载版本' :
      '尚未取得目标实例回执，请运维核对目标节点，按需部署并启动包含本次配置的版本')+
      '，在目标应用打开后用已知输入核对现场输出，再确认生效。';
  }
  const lines = ['核对时间 ' + receipt.at,
    ...(saved ? [saved] : []), '发布记录 · ' + publication];
  if (saved) lines.push(boundary+'。');
  for (const app of receipt.apps) lines.push('目标 App · ' + app.name + '（' + app.nodeId + '） · ' +
    (app.configuredVersion ? '配置版本 ' + app.configuredVersion + ' · ' : '') + app.deployed + ' · ' + app.process);
  if (!receipt.apps.length) lines.push('目标 App · 未取得可匹配的部署与进程回执。');
  if (receipt.screen) lines.push(...receipt.screen.lines);
  else if (receipt.publishedResourceVisible && !receipt.apps.length) lines.push('下一步请运维核对目标节点和发布包，按需部署并启动目标 App，打开应用后再使用已知输入实测。');
  else if (!receipt.publications.length) lines.push('下一步核对开发中心该工程的发布记录，再到运维中心确认绑定的节点和 App。');
  else if (!receipt.apps.length || receipt.apps.some(a => a.deployed !== '已部署' || a.process !== '运行中'))
    lines.push('下一步在运维中心核对目标 App 的配置版本、部署结果及进程状态。');
  else lines.push('下一步在目标 App 用已知输入核对业务输出；本次仅取得部署和进程状态。');
  return lines.join('\n');
}

// modified by jinlong.feng at 2026-11-30 工程清单范围续用
function remapSelection(previous: Workset, rows: ObjectRow[], selection = previous.kept) {
  const identity = (row:ObjectRow) => JSON.stringify([row.key,row.name]);
  const byIdentity = new Map<string,number>();
  rows.forEach((row,i)=>{
    const key = identity(row);
    byIdentity.set(key,byIdentity.has(key) ? -1 : i);
  });
  return selection.flatMap(i=>{
    const row = previous.rows[i];
    const index = row?.key ? byIdentity.get(identity(row)) : undefined;
    return index !== undefined && index >= 0 ? [index] : [];
  });
}
// end

// modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
export type ReadProgress = {
  question:string;
  current?:Workset;
  save:(state:Workset,tools:string[])=>Promise<void>;
};
// end

export async function engineeringQuery(reader: Reader, token: string, context: Context, request: any,
  previous: Workset | undefined, userWords: string, depend: (dep: Dependency) => void, browserRead: BrowserRead,
  // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
  prepare?: (metadata:unknown)=>Promise<any>, hintWords = userWords, progress?:ReadProgress) {
  // end
  const projectRuntime = request?.dataset === 'runtime' || request?.action === 'verify' && !request.dataset;
  const action = projectRuntime ? 'verify' : request?.action;
  if (!['list','locate','binding','verify'].includes(action)) throw Error('未知的工程操作');
  const dataset: Dataset | undefined = projectRuntime ? undefined : request.dataset || (request.from === 'previous' && previous?.dataset) || undefined;
  const from = projectRuntime ? 'saved' : request.from ?? 'saved';
  if (!['saved','previous','selected'].includes(from) || !context.projectId || context.dirty ||
      (dataset ? !availableDatasets(context).includes(dataset) : action !== 'verify' || from !== 'saved') ||
      (action === 'binding' && dataset !== 'controls')) throw Error('当前入口不支持该清单或操作');
  await reader.require(token, context);
  let target = context, state: Workset | undefined, saved: string | undefined, updated: string | undefined;
  const tools: string[] = [], basis: string[] = [];
  if (dataset) {
    // modified by jinlong.feng at 2026-11-30 工程清单范围续用
    const prior = previous?.dataset === dataset ? previous : undefined;
    if (from === 'previous' && !prior) throw Error('没有可续用的同一清单');
    const hasSelection = dataset === 'controls' && !!context.control || dataset === 'alarms' && !!context.object;
    if (from === 'selected' && !hasSelection) throw Error('当前没有对应选区');
    let rows: ObjectRow[], at: string, origin: NonNullable<Workset['origin']>;
    let priorIndices: number[] | undefined;
    basis.push(datasets[dataset].tool);
    // Older records can contain a truncated array with no indication of its original scope.
    // With an active selection keep that boundary until the user requests a fresh inventory.
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    // A point may be inherited by identity while its saved configuration needs a fresh observation.
// end
    if (from === 'previous' && !request.refreshReferences && prior && (prior.origin === 'saved' || prior.origin === 'selected' || !prepare || hasSelection)) {
      ({rows,at} = prior);
      origin = prior.origin ?? 'legacy';
      priorIndices = prior.kept;
    } else {
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
      origin = from === 'selected' || from==='previous' && prior?.origin==='selected' ? 'selected' : 'saved';
// end

      tools.push(datasets[dataset].tool);
      // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
      if (progress?.current?.dataset === dataset && progress.current.origin === origin) {
        ({rows,at} = progress.current);
        tools.pop();
      } else {
        rows = await readRows(reader, token, context, dataset, origin === 'selected');
        at = new Date().toISOString();
      }
      // end
      if (prior && from !== 'selected') priorIndices = remapSelection(prior,rows);
    }
    if (rows.some(row => !row?.name)) throw new HttpError(502,'清单缺少可识别的对象名称，请核对保存配置。');
    // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
    if (prior?.pending && !prior.pending.hasFocus) priorIndices = undefined;
    // end
    const newTerms:string[] = Array.isArray(request.keywords) ? request.keywords.filter((v:unknown)=>
      typeof v==='string' && v.trim().length>=2 && v.length<=32).slice(0,12) : [];
    const probes = [...new Set([...newTerms,...(prior?.searchTerms ?? [])])].slice(0,24);
    const inventory = rows.map((_,i)=>i);
    const recentTemplates = priorIndices ? prior?.deliveryTemplates ?? [] : [];
    const previousIds = new Set(priorIndices);
    // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
    let misplacedProjection = false;
    // end
    let scope = from === 'previous' && priorIndices ? priorIndices : inventory;
    // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
    const questions = [...(prior?.pending?.questions ?? []),progress?.question ?? ''].filter(Boolean).slice(-4);
    const retain = async (snapshot:Workset) => {
      if (!progress) return;
      await progress.save(snapshot,tools);
      progress.current = snapshot;
    };
    // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
    const oldCalculation=from==='selected' ? undefined : prior?.calculation;
    const previousCalculation=oldCalculation?.eligible && prior && prior.rows!==rows ?
      {...oldCalculation,eligible:remapSelection(prior,rows,oldCalculation.eligible)} : oldCalculation;
    // end
    if (progress && !progress.current) {
      await reader.require(token,context);
      await retain({dataset,origin,at,rows,kept:priorIndices ?? [],searchTerms:probes,deliveryTemplates:recentTemplates,
        pending:{stage:'read',hasFocus:priorIndices !== undefined,questions},
        // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
        calculation:previousCalculation});
        // end
    }
    // end
    // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
    const checks=requirements(request.checks,progress?.question ?? userWords.split('\n')[0]);
    const aggregate=action==='list' && (request.aggregate === true || request.calculation || request.compute === true && prior?.calculation ||
      checks.some(c=>['max','min','subtotal','groupTotal','total','change'].includes(c.kind)));
    let calculationPlan=request.calculation;
    // end
    if (prepare) {
      const available: Workset = {rows,kept:inventory,dataset,at};
      const [current,...earlier] = hintWords.split('\n');
      const matches = matchingWords(available,current.slice(0,2000));
      const earlierMatches = matchingWords(available,earlier.join(' ').slice(-1200));
      const tokens = [...new Set([...matches,...earlierMatches].map(hit=>hit.word).concat(probes))];
      const numbers = [...new Set(hintWords.slice(0,3200).match(/[-+]?(?:\d+(?:\.\d*)?|\.\d+)/g) ?? [])].slice(0,24);
      const addedLastTurn = prior && priorIndices && prior.added ?
        (rows === prior.rows ? prior.added : remapSelection(prior,rows,prior.added)) : undefined;
      const matchingRows = rows.slice(0,64).map((row,i)=>({id:i+1,
        ...(priorIndices && {inPrevious:previousIds.has(i)}),
        hits:Object.fromEntries(datasets[dataset].fields.map(field=>[field,[...new Set([...tokens.filter(word=>row[field]?.includes(word)),...numbers.filter(n=>row[field]===n)])]])
          .filter(([,hits])=>hits.length))}));
      const rowDelivery = rows.length <= 64 && request.compute !== true && ['list','locate'].includes(action);
      const input = {dataset,action,origin,rowDelivery,
        // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
        aggregate:!!aggregate,checks,previousPlan:previousCalculation?.plan,hasPreviousTotal:previousCalculation?.total!==undefined,
        // end
        // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
        compute:request.compute === true,pending:prior?.pending,
        // end
        columns:columnCatalog(dataset),availableCount:rows.length,
        priorCount:priorIndices?.length,previousOrder:priorIndices?.slice(0,64).map(i=>i+1),
        addedLastTurn:addedLastTurn?.slice(0,64).map(i=>i+1),previousTemplates:recentTemplates,
        matches,earlierMatches,matchingRows,completePreview:rows.length<=64};
      const plan = await prepare(input);
      // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
      if (aggregate) {
        calculationPlan=plan;
      } else {
      // end
        if (plan?.mode === 'compute') throw Error('请使用本机计算格式处理本轮条件');
        if (plan?.mode !== 'work') throw Error('请确认所需列和交付格式');
        // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
        const extraKeys = Object.keys(plan).filter(key=>!['mode','scope','views','template','keep','confirmEmpty','dataset','action','from'].includes(key));
        misplacedProjection = extraKeys.length > 0;
        if (extraKeys.some(key=>!['table','columns','headers','format'].includes(key)))
        // end
          throw Error('顶层只接收 scope、views、keep、template、confirmEmpty。多对象并排请直接写行标题和分隔符，用 {{r行号.name}} 填每个位置，不要另加 table 或 columns。');
        if (priorIndices && !['previous','inventory'].includes(plan.scope))
          throw Error('有前轮结果时须明确 scope=previous（只在其中选）或 inventory（回到本次授权清单改条件）');
        // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
        if (plan.scope === 'previous' && !priorIndices && !prior?.pending)
          throw Error('本轮没有同一清单的前轮结果，请使用 inventory');
        scope = plan.scope === 'previous' && priorIndices ? priorIndices : inventory;
        // end
        let views = plan.views;
        if (views === undefined && typeof plan.template === 'string' && rows.length <= 64) {
          const referenced = [...plan.template.matchAll(/\{\{r(\d+)\.\w+\}\}/g)].map(match=>Number(match[1]));
          if (referenced.length) views = [{ids:[...new Set(referenced)]}];
        }
        // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
        const template = plan.template ?? (views?.length === 1 && views[0]?.columns ? '{{1.table}}' : undefined);
        request = {...request,views,keep:plan.keep,template,confirmEmpty:plan.confirmEmpty === true};
        // end
      // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
      }
      // end
    } else if (from === 'previous' && request.views) {
      // Direct callers number rows within the previous visible result.
      request = {...request,views:request.views.map((view:any)=> Array.isArray(view?.ids) ?
        {...view,ids:view.ids.map((id:number)=>Number.isSafeInteger(id) && id>0 ? scope[id-1]+1 : NaN)} : view)};
    }
    // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
    if (aggregate) {
      if (!calculationPlan || calculationPlan.scope && !['inventory','previous','eligible'].includes(calculationPlan.scope))
        throw Error('请明确这轮从原清单还是此前范围计算');
      if (calculationPlan.scope==='previous' && !prior) throw Error('没有同一授权清单的前次结果');
      let scopeIndices=calculationPlan.scope==='previous' && priorIndices ? priorIndices : inventory;
      if (calculationPlan.scope==='eligible') {
        if (!prior || !previousCalculation?.eligible) throw Error('没有上次合格候选清单，需要从原清单复算');
        scopeIndices=previousCalculation.eligible;
      }
      const calc=calculateEngineering(calculationPlan,rows,dataset,scopeIndices,userWords,probes,checks,previousCalculation);
      await reader.require(token,context);
      state={dataset,rows,kept:calc.kept,at,origin,searchTerms:probes,deliveryTemplates:recentTemplates,
        added:priorIndices ? calc.kept.filter(i=>!previousIds.has(i)) : undefined,calculation:calc.receipt};
      if (progress) await retain({...state,calculation:previousCalculation,pending:{stage:'filtered',hasFocus:true,questions}});
      return {answer:calc.answer,state,tools,basis,outline:calc.outline};
    }
    // end
    const {selected, kept} = selectViews(request, rows, dataset, userWords, probes, scope,
      !prepare && from === 'previous' ? scope.length <= 64 : rows.length <= 64);
    if (prepare && action === 'list' && rows.length <= 64 && scope.length && !request.confirmEmpty) {
      const empty = selected.findIndex((indices,i)=>!indices.length && request.views?.[i]?.ids?.length !== 0);
      if (empty >= 0) throw Error('本机执行第 '+(empty+1)+' 组后为零行。all 中的条件必须在同一行成立。核对 matchingRows 后可直接用 {{r行号.字段}} 拼出所需结果并省略 views；确无匹配时保留条件并填 confirmEmpty:true');
    }
    // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
    state = {dataset, rows, kept, at, origin, searchTerms:probes, deliveryTemplates:recentTemplates,calculation:previousCalculation};
    // end
    // end
    await reader.require(token, context);
    // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
    if (progress && Array.isArray(request.views) && request.views.length) {
      await retain({...state,pending:{stage:'filtered',hasFocus:true,questions}});
    }
    if (misplacedProjection)
      throw Error('顶层的 table、columns、headers、format 应放入对应结果组。多对象并排请用带行号的字段引用。');
    if (prepare && typeof request.template === 'string') {
      for (const match of request.template.matchAll(/\{\{(\d+)\.table\}\}/g)) {
        if (!Array.isArray(request.views?.[Number(match[1])-1]?.columns))
          throw Error('table 需在对应 view 指定真实字段 columns。若用户要同一行摆放多个不同对象，请直接把 {{r行号.字段}} 写入各单元格。');
      }
    }
    // end
    // modified by jinlong.feng at 2026-11-30 工程清单范围续用
    if (action === 'list') {
      const displayed = new Set<number>(), retained = new Set(kept);
      const answer = renderViews(request.template,selected,rows,dataset,request.views,userWords,displayed);
      state.kept = [...displayed].filter(index=>retained.has(index));
      if (priorIndices) state.added = state.kept.filter(index=>!previousIds.has(index));
      // Store the model's wording before local interpolation. No engineering-cell values enter subsequent prompts.
      if (prepare) state.deliveryTemplates = [...recentTemplates,request.template.slice(0,1200)].slice(-3);
      // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
      const fields=new Set<string>();
      const shown=new Set<string>();
      for(const match of request.template.matchAll(/\{\{(r?\d+)\.(\w+)\}\}/g)){
        const [,index,field]=match;
        if(field==='count'){shown.add('count');continue;}
        shown.add('rows');
        if(field==='table')for(const col of request.views?.[Number(index)-1]?.columns??datasets[dataset].fields)fields.add(col);
        else if(field==='rows')for(const col of datasets[dataset].fields)fields.add(col);
        else fields.add(field==='names'?'name':field);
      }
      if(request.views?.some((v:any)=>['all','any','none'].some(k=>v[k]?.length)))shown.add('filter');
      return {answer,state,tools,basis,outline:{template:request.template,views:request.views,selected:state.kept.length,
        delivered:[...shown],columns:[...fields]}};
// end
      // end
    }
    // end
    if (selected.length !== 1) throw Error('请用一个结果组定位对象');
    const matches = selected[0].map(i => rows[i]);
    if (matches.length !== 1) {
      const answer = matches.length ? '查到 ' + matches.length + ' 个候选，请指出其中一个：\n' +
        matches.slice(0,12).map((row, i) => (i+1) + '. ' + describeRow(row,dataset)).join('\n') +
        (matches.length > 12 ? '\n这里只列前 12 个，可以再给一个区分条件。' : '') :
        '这份清单中没有符合当前条件的对象。请给一个名称片段或说明中的关键词。';
      // A no-match clarification must be able to search the original scope on the next turn.
      // modified by jinlong.feng at 2026-11-30 工程清单范围续用
      if (!matches.length) state.kept = scope;
      // end
      return {answer, state, tools, basis};
    }
    let row = matches[0];
    if (action === 'locate') return {answer: request.template ? renderViews(request.template, selected, rows, dataset,request.views,userWords) :
      '已定位到 ' + describeRow(row, dataset) + '。', state, tools, basis};
    if (from === 'previous') {
      tools.push(datasets[dataset].tool);
      // modified by jinlong.feng at 2026-11-30 工程清单范围续用
      const selectedOnly = origin === 'selected' || origin === 'legacy' && hasSelection;
      const current = await readRows(reader, token, context, dataset, selectedOnly);
      // end
      const refreshed = current.filter(r => r.key === row.key && r.name === row.name);
      if (!row.key || refreshed.length !== 1)
        throw new HttpError(409, '先前选中的对象在当前保存版本中已无法唯一定位，请重新查询。');
      row = refreshed[0];
      // modified by jinlong.feng at 2026-11-30 工程清单范围续用
      state = {dataset,rows:current,kept:[current.indexOf(row)],at:new Date().toISOString(),origin:selectedOnly ? 'selected' : 'saved',searchTerms:probes,deliveryTemplates:recentTemplates};
      // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
      if (progress) await retain({...state,pending:{stage:'filtered',hasFocus:true,questions}});
      // end
      // end
    }
    saved = '已保存对象 · ' + describeRow(row,dataset);
    updated = row.updated;
    if (dataset === 'controls') {
      if (!row.key) throw new HttpError(409, '控件缺少可核对的标识，请在编辑器单选目标。');
      target = context.control === row.key || context.buttonName === row.name ?
        context : {...context, control: row.key, buttonName: undefined};
    } else if (context.control || context.buttonName) {
      target = {...context, control: undefined, buttonName: undefined};
    }
    if (action === 'binding') {
      const binding = await inspectControlBinding(reader, token, target, {}, depend);
      return {answer: binding.lines.join('\n'), state, tools: [...new Set([...tools,'inspect_control_binding'])],
        basis: [...new Set([...basis,'inspect_control_binding'])]};
    }
  }
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  const currentWords=typeof request.currentQuestion==='string'?request.currentQuestion:userWords.split('\n')[0];
  const selector=appTarget(currentWords,request.targetApp);
  const sampleControl=target.kind==='page' && !!target.control;
  const canSample=sampleControl && (!selector || reader.runtimeAccess && matchApp(selector,await reader.runtimeAccess(token,target)).selected);
  const browser=canSample ? await browserRead(target) : null;
  const runtime=await reader.runtime(token,target,browser?.browser,browser?.editor,selector);
  const resolution=selector && matchApp(selector,runtime.apps);
  const named=resolution?.selected && !runtime.targetIssue?[resolution.selected]:[];
  const scoped=selector && !runtime.targetIssue ? {...runtime,apps:resolution?.selected?runtime.apps.filter(a=>a.appId===resolution.selected!.appId && a.nodeId===resolution.selected!.nodeId):[],screen:runtime.verifiedTarget?.appId===resolution?.selected?.appId && runtime.verifiedTarget ? runtime.screen : undefined,
    targetIssue:resolution?.selected?undefined:resolution?.message} : runtime;
  for(const app of runtime.candidates??[])depend({...target,runtimeApp:app.appId,runtimeNode:app.nodeId});
// end
  for (const app of scoped.apps) depend({...target, runtimeApp: app.appId, runtimeNode: app.nodeId});
  let answer = runtimeConclusion(scoped,saved,updated,request.brief === true);
  if (!scoped.screen && named.length === 1) {
    const app = named[0];
    answer += '\n验收顺序 · 先核对本次保存内容进入的发布包，再在 '+app.name+' 核对安装版本与进程；若版本不符，更新部署并重新确认。';
    if (previous?.kept.length && previous.kept.length <= 12) {
      const items = previous.kept.map(i=>previous.rows[i]).map(row=>row.name+
        (previous.dataset === 'variables' && row.defaultValue !== '' ? '（初值 '+row.defaultValue+'）' : ''));
      answer += '按前次清单在目标实例逐项实测 '+items.join('、')+'，结果一致后再签收。';
    } else answer += '在同一实例进行一次有已知预期的业务验证，留存实际输出后再签收。';
  }
  // modified by jinlong.feng at 2026-11-30 工程清单范围续用
  if (request.editorStatus === true) {
    const editor = target.dirtyReported ? '本轮编辑器报告没有待保存改动' : '本轮未取得编辑器的待保存状态';
    answer = editor + '。' + answer;
    if (request.brief === true && !scoped.screen) answer = answer.replace(/。\s*(?=.)/gu,'，').replace(/\n/g,'，');
  }
  // end
  return {answer, state, verified:!scoped.targetIssue && scoped.apps.length>0, tools: [...tools,'read_runtime'], basis: [...basis,'read_runtime']};
}
// end
