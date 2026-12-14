// modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
import {projectSources} from './project-sources.mjs';

const text = value => String(value ?? '').normalize('NFC').trim();
const fold = value => text(value).toLowerCase();
const unit = value => text(value).replace(/℃/g,'°C').replace(/m³/g,'m3');
const same = (left,right) => fold(left) === fold(right);
function family(type) {
  const name = fold(type);
  if (/^(1|bool|boolean|布尔|开关量)$/.test(name)) return '布尔';
  if (/^(2|3|4|6|数值|数字|模拟量|number|float(32|64)?|double|u?int(8|16|32|64)?|real|long|short)$/.test(name)) return '数值';
  if (/^(5|11|string|text|字符串|文本)$/.test(name)) return '字符串';
  return '';
}

export function pointDescription(point) {
  return [point.source+'/'+point.tag, family(point.type) || point.type || '类型未知', point.unit || '无单位'].join(' · ');
}

function compatible(point, request) {
  if (!family(point.type) || point.ambiguous) return false;
  if (request.unit && unit(request.unit) !== unit(point.unit)) return false;
  if (!request.type || same(request.type,point.type)) return true;
  // A concrete storage type is stricter than a value family.
  const kind = fold(request.type);
  return /^(number|数值|数字|模拟量|boolean|bool|布尔|开关量|string|text|字符串|文本)$/.test(kind) &&
    family(kind) === family(point.type);
}

// Called inside the KF service only. The caller supplies the actor's filtered sources.
// A partial directory must never make a duplicate appear unique.
export async function lookupPoints(requests, sources, read, existing = [], search = false) {
  const aliases = new Map(existing.map(row=>[fold(row.alias),row.ref]));
  const queries = requests.map(request => {
    const source = text(request.source), name = text(request.name);
    const matches = sources.filter(row => (request.history ? row.history : row.realtime) &&
      (!source || [row.name,row.projectName,row.appId].some(s=>same(source,s))) &&
      (!request.sourceId || request.sourceId === row.id));
    return {request,name,matches,rows:[],incomplete:false};
  });
  const queue = [...new Set(queries.flatMap(item=>item.matches))];
  async function worker() {
    while (queue.length) {
      const source = queue.shift();
      const relevant = queries.filter(query=>query.matches.includes(source));
      try {
        const rows = await read(source);
        for (const query of relevant) {
          for (const point of rows) {
            if (search) {
              if ([point.tag,point.label,point.group].some(value=>fold(value).includes(fold(query.name)))) {
                if (query.rows.length<=24) query.rows.push(point);
              }
              continue;
            }
            if (query.request.ref && point.ref !== query.request.ref) continue;
            if (point.ref !== aliases.get(fold(query.name)) &&
                ![point.tag,point.source+'/'+point.tag,point.label].some(name=>same(name,query.name))) continue;
            query.rows.push(point);
          }
        }
      } catch (error) {
        if (error?.status === 401 || error?.name === 'AbortError') throw error;
        for (const query of relevant) query.incomplete = true;
      }
    }
  }
  await Promise.all(Array.from({length:Math.min(3,queue.length)},worker));
  return queries.map(({name,rows,request,incomplete}) => {
    if (incomplete) return {issue:'部分授权点表读取失败，无法确认「'+name+'」的唯一来源，请指定来源或稍后重试。'};
    if (search) return {points:rows.slice(0,24).map(({source,tag,group,label,type,unit,ambiguous})=>
      ({source,tag,group,label,type:family(type) || type,unit,ambiguous})),more:rows.length>24};
    if (!rows.length) return {issue:'当前账号的可用来源中未找到「'+name+'」，请核对点名、读取方式和权限。'};
    const candidates = rows.filter(row=>compatible(row,request)).sort((a,b)=>a.ref.localeCompare(b.ref));
    if (!candidates.length || rows.some(row=>row.ambiguous)) {
      const reason = rows.some(row=>row.ambiguous) ? '同一实例内有重名点，KF 无法按点名唯一读取' :
        '类型或单位不匹配，期望 '+[request.type,request.unit].filter(Boolean).join(' ')+'，点表为 '+rows.slice(0,4).map(pointDescription).join('、');
      return {issue:'「'+name+'」'+reason+'，未绑定。'};
    }
    if (candidates.length > 16) return {issue:'「'+name+'」有多个匹配点，请补充数据源名称以缩小范围。'};
    return {candidates};
  });
}

function nextAlias(row, used) {
  const tag = text(row.tag);
  let alias = tag.slice(0,128);
  for (let index=1; used.has(fold(alias)); index++) {
    const suffix = index === 1 ? '' : '_'+index;
    alias = (row.source+'_'+tag).slice(0,128-suffix.length)+suffix;
  }
  return alias;
}

export async function planPointBindings(tasks, needsPoint, project, decisions, pins = []) {
  const requests = [], owners = [];
  const variables = [...(project.bindings?.variables || [])];
  const used = new Set(variables.map(point=>fold(point.alias)));
  const pointTasks = tasks.filter(needsPoint);
  for (const task of pointTasks) {
    const specs = task.pointSpecs || [];
    const names = task.points?.length ? task.points : specs.map(spec=>spec.name);
    if (!names.length && !variables.length)
      return {stop:{message:'要绑定哪个 KF 点位？请提供点名或点位描述。'}};
    const requested = [...new Set(names)].flatMap(name=>{
      const matches = specs.filter(row=>same(row.name,name));
      return matches.length ? matches : [{name}];
    });
    for (const spec of requested) {
      const {name} = spec;
      const scoped = name.split('/');
      const request = {name,source:spec.source || (scoped.length===2 ? scoped[0].trim() : undefined),
        type:spec.type,unit:spec.unit,history:task.data==='history'};
      const previous = pins.find(item=>item.file===task.file && item.name===name && item.source===request.source && item.history===request.history);
      if (previous) Object.assign(request,{sourceId:previous.sourceId,ref:previous.ref});
      requests.push(request);
      owners.push(task);
    }
  }
  if (!requests.length) return;
  if (requests.length > 64) return {stop:{message:'单轮最多核对 64 个点位，请分批绑定。'}};
  const results = await project.findPoints(requests);
  const selected = new Map(), assignments = new Map(), resolved = [];
  for (const [index,request] of requests.entries()) {
    const task = owners[index], {name,history} = request;
    const {issue,candidates} = results[index];
    if (issue) return {stop:{message:issue}};
    const key = 'KF 点位 '+JSON.stringify([name,request.source || '',request.type || '',request.unit || '',history]);
    const answer = decisions.findLast(row=>row.kind==='choice' && row.key===key);
    const choices = !answer ? candidates : candidates.filter(row=>answer.picked ? row.ref===answer.answer :
      [row.source,row.appId,row.source+'/'+row.tag].some(value=>same(value,answer.answer)) ||
        (row.source && answer.answer.includes(row.source)));
    if (answer?.picked && !choices.length) return {stop:{message:'所选点位已不可用或权限已变化，请重新选点。'}};
    if (choices.length!==1) {
      const options = candidates.map(row=>({value:row.ref,label:pointDescription(row),
        detail:[row.group,row.label,row.appId].filter(Boolean).join(' · ')}));
      return {stop:{message:'「'+name+'」匹配到多个点位，要使用哪一个？',clarification:{kind:'choice',key,options}}};
    }
    const row = choices[0];
    const pin = pins.find(item=>item.file===task.file && item.name===name && item.source===request.source && item.history===history);
    if (pin && (pin.type!==row.type || pin.unit!==row.unit))
      return {stop:{message:'点位「'+name+'」的类型或单位已变化，已暂停接回，请重新核对。'}};
    const existing = variables.find(point=>point.ref===row.ref);
    if (existing && (existing.type !== row.type || existing.unit !== row.unit))
      return {stop:{message:'工程变量「'+existing.alias+'」的类型或单位已变化，请先核对工程变量。'}};
    const point = {...row,alias:existing?.alias || nextAlias(row,used)};
    if (!existing) { variables.push(point); used.add(fold(point.alias)); }
    selected.set(point.ref,{...point,readHistory:history || !!selected.get(point.ref)?.readHistory});
    resolved.push({file:task.file,name,source:request.source,history,sourceId:point.sourceId,ref:point.ref,type:point.type,unit:point.unit});
    if (!assignments.has(task)) assignments.set(task,[]);
    assignments.get(task).push(point);
  }
  const updated = tasks.map(task=>{
    const rows = assignments.get(task);
    if (!rows) return task;
    return {...task,points:rows.map(point=>point.alias),instruction:task.instruction+'\n已核对 KF 点表，请用精确别名读取并按真实类型、单位显示。保留零值，坏质量、缺失和断线须明确提示，禁止伪造读数。\n'+
      rows.map(point=>JSON.stringify({alias:point.alias,point:pointDescription(point)})).join('\n')};
  });
  return {tasks:updated,bindings:[...selected.values()],pins:resolved};
}

export async function verifiedPendingPoints(pending, findPoints) {
  if (!Array.isArray(pending) || !pending.length || pending.length>64 ||
      pending.some(point=>!point || !text(point.alias) || typeof point.alias!=='string' ||
        point.alias.length>128 || !point.ref || !point.sourceId || !point.tag))
    throw Error('待保存的点位信息无效，请先保存工程变量。');
  const requests = pending.map(({tag,sourceId,ref,readHistory})=>({name:tag,sourceId,ref,history:!!readHistory}));
  const results = await findPoints(requests);
  return pending.map(({ref,alias,type,unit},index)=>{
    const {issue,candidates} = results[index];
    if (issue) throw Error(issue);
    const point = candidates?.[0];
    if (!point || point.ref!==ref || point.type!==type || point.unit!==unit)
      throw Error('点表已变化，请重新核对绑定。');
    return {...point,alias};
  });
}

// Apply only the selected instances. Other capabilities and existing variables stay intact.
export function mergePointBindings(bindings, points) {
  if (!points?.length) return bindings;
  const dataSources = [...projectSources(bindings)], variables = [...(bindings.variables || [])];
  for (const point of points) {
    const {sourceId:ref,source,projectId,appId,alias} = point;
    const index = dataSources.findIndex(row=>row.appId===appId);
    const prior = dataSources[index];
    if (prior && (prior.projectId!==projectId || (prior.point && prior.point.ref!==ref) ||
        (point.history && prior.history && prior.history.ref!==ref))) throw Error('工程数据源已变化，请核对后重试。');
    const entry = {ref,source,projectId,appId};
    const row = {...(prior || {source,projectId,appId}),point:prior?.point || entry,
      ...(point.history && {history:prior?.history || entry})};
    if (prior) dataSources[index] = row;
    else dataSources.push(row);
    const current = variables.find(item=>item.ref===point.ref || same(item.alias,alias));
    if (current && (current.ref!==point.ref || current.alias!==alias || current.type!==point.type || current.unit!==point.unit))
      throw Error('工程变量「'+alias+'」已变化，请先保存当前变量后重试。');
    if (!current) variables.push(point);
  }
  return {...bindings,dataSources,variables};
}
// end
