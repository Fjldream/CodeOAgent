// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
import { createHash } from 'node:crypto';
// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
import { fieldReader } from './field-data.mjs';
import {alarmSourceReader,selectedCondition} from '../src/alarm-source.mjs';
// end
import { createVariableDirectory } from './project-variables.mjs';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
import { ClientError } from '../src/project-store.mjs';
import { groupProjectSources, projectSources } from '../src/project-sources.mjs';
import { readLiveSources } from '../src/multi-source-data.mjs';
// end

// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import {operationSources, calculationMethods} from './operation-sources.mjs';
import {invokeSource, operationTarget,requiresControlPermission} from '../src/public-operation.mjs';
// end
export const emptyBindings = () => ({schema:2, pressure:null, alarm:null});

export function createBindingCatalog(settings, WebSocket, call) {
  const profiles = settings.bindingSources ?? [{sources:settings.sources, bindings:settings.defaultBindings}];
  const byKind = {pressure:new Map(), alarm:new Map()};
  for (const {sources,bindings} of profiles) {
    const reader = fieldReader({...settings,sources},WebSocket,call);
    for (const kind of ['pressure','alarm']) {
      const specs = Array.isArray(bindings[kind]) ? bindings[kind] : [bindings[kind]];
      const targets = kind === 'pressure' ? [sources.point] : [sources.alarm,sources.events];
      for (const binding of specs.filter(Boolean)) {
        const identity = [kind, targets.map(t => [t.projectId,t.appId]),binding.source || binding.serverId,binding.tag,binding.tagId];
        const ref = createHash('sha256').update(JSON.stringify(identity)).digest('hex');
        const meta = {ref, label:binding.label || binding.tag, tag:binding.tag, unit:binding.unit || '',
          source:targets[0].name, projectId:targets[0].projectId, appId:targets[0].appId};
        byKind[kind].set(ref,{meta,binding:{...binding,ref},targets,reader});
      }
    }
  }
  async function candidates(actor) {
    const result = {pressure:[], alarm:[]};
    const checked = new Map();
    for (const [kind, entries] of Object.entries(byKind)) {
      for (const item of entries.values()) {
        const key = JSON.stringify(item.targets);
        if (!checked.has(key)) {
          try { await item.reader.permit(actor.token,item.targets); checked.set(key,true); }
          catch (error) {
            if (!(error instanceof ClientError) || ![403,409].includes(error.status)) throw error;
            checked.set(key,false);
          }
        }
        if (checked.get(key)) result[kind].push(item.meta);
      }
    }
    return result;
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
  const variables = createVariableDirectory(settings,call);
  const readLive = alarmSourceReader(WebSocket);
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  function sourceBinding(instance) {
    return {ref:instance.id, source:instance.name, projectId:instance.projectId, appId:instance.appId};
  }
  async function projectDataSources(actor) {
    const [points, alarms, alarmArchive] = await Promise.all([
      variables.sources(actor), variables.sources(actor,'liveAlarm'), variables.alarmArchiveSources(actor),
    ]);
    const point = points.map(instance => ({...sourceBinding(instance), realtime:instance.realtime}));
    const historySource = points.filter(instance => instance.history).map(sourceBinding);
    const liveAlarmSource = alarms.map(liveBinding);
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
    const additional = await operationSources(settings,actor,call);
    const byCategory = kind => additional.filter(source=>source.kind === kind)
      .map(({ref,source,appId,projectId,driver})=>({ref,source,appId,projectId,driver}));
    const availableSources = groupProjectSources({point, history:historySource, liveAlarm:liveAlarmSource,
      alarmArchive, sql:byCategory('sql'), redis:byCategory('redis'), mongo:byCategory('mongo'), calculation:byCategory('calculation')});
// end
    return {historySource, alarmArchive, liveAlarmSource, availableSources};
  }

  // Existing source identities may be retained in an offline draft. Only the server's
  // authorized inventory can introduce a new instance or replace capability references.
  async function registeredSources(actor, incoming, previous) {
    if (!Array.isArray(incoming)) throw new ClientError(400,'工程数据源清单无效。');
    const saved = new Map(projectSources(previous).map(row => [row.appId,row]));
    const resolved = [], ids = new Set();
    let available;
    for (const row of incoming) {
      if (!row?.appId || typeof row.appId !== 'string' || ids.has(row.appId))
        throw new ClientError(400,'工程数据源缺少实例或重复添加了同一实例。');
      ids.add(row.appId);
      const original = saved.get(row.appId);
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
      const kinds = ['point','history','alarmArchive','liveAlarm','sql','redis','mongo','calculation'];
// end
      const matches = entry => entry && (!row.projectId || row.projectId === entry.projectId) &&
        kinds.every(key => row[key] == null || (row[key].ref && row[key].ref === entry[key]?.ref));
      if (Array.isArray(previous.dataSources) && matches(original)) {
        resolved.push(original);
        continue;
      }
      available ??= new Map((await projectDataSources(actor)).availableSources.map(entry => [entry.appId,entry]));
      const candidate = available.get(row.appId);
      if (matches(candidate)) resolved.push(candidate);
      else if (!candidate && matches(original)) resolved.push(original);
      else throw new ClientError(403,'工程数据源未获授权或实例已变化，请重新选择。');
    }
    return resolved;
  }

// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  async function businessTarget(actor, row, kind, inventory) {
    const targets = inventory ?? await operationSources(settings, actor, call);
    const selected = targets.find(source => source.kind === kind && source.ref === row[kind]?.ref &&
      source.appId === row.appId && source.projectId === row.projectId);
    if (!selected) throw new ClientError(403,'工程来源已变化或当前账号无权使用。');
    if (kind === 'calculation') return {...selected,scripts:await calculationMethods(call, actor.token, row.projectId)};
    return selected;
  }
  async function invoke(actor, bindings, query, beforeDispatch) {
    const {kind,row} = operationTarget(bindings,query);
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
    let target;
    if (kind === 'point' || kind === 'history') {
      const source = (await variables.sources(actor)).find(item=>item.id === row[kind].ref &&
        item.appId === row.appId && item.projectId === row.projectId);
      if (!source) throw new ClientError(403,'当前账号无权读取登记的工程来源。');
      target = {...source,source:source.name,sourceId:source.id,dataSourceName:source.projectName};
    } else if (kind === 'liveAlarm') {
      const source = await liveSource(actor,row.liveAlarm.ref);
      if (source.appId !== row.appId || source.projectId !== row.projectId || !source.alarmTarget)
        throw new ClientError(409,'报警工程与已登记的来源不符。');
      target = {...source,source:source.name,dataSourceName:source.projectName,operatorName:actor.userName};
      if (['ackAlarmCondition','deleteAlarmCondition'].includes(query.operation)) {
        const alarms = readLive(actor.token,liveBinding(source),source.name,source.projectName,'ws://127.0.0.1:'+source.port+'/',source.alarmTarget.name);
        target.selectedCondition = selectedCondition(alarms,row.appId,query.args.eventId);
      }
    } else target = await businessTarget(actor,row,kind);
    if (requiresControlPermission(query.operation) && query.args.apply === true) {
      const projects=[{projectId:row.projectId,projectType:target.projectType ?? 3}];
      if (kind==='liveAlarm') projects.push({projectId:target.alarmTarget.projectId,projectType:4});
      const permission = await call(actor.token,'/api/project/permissions',{projects});
      target.mayControl = projects.every(expected=>permission.items?.some(item=>item.projectId === expected.projectId &&
        Number(item.projectType) === expected.projectType && item.hasProjectPermission === true && item.reason === 'CREATOR'));
    }
    beforeDispatch?.();
    return invokeSource(actor.token,target,'http://127.0.0.1:'+target.port,query,fetch,bindings);
// end
  }
// end
  function registeredPointRefs(bindings) {
    if (Array.isArray(bindings.dataSources)) {
      return new Set(bindings.dataSources.filter(row => row.point).map(row => row.point.ref));
    }
    // A legacy project may only have used its KS instance for alarms or history.
    // Matching an authorized point-directory ref also verifies its deployed identity.
    return new Set(projectSources(bindings).flatMap(row =>
      [row.point,row.history,row.alarmArchive,row.liveAlarm].filter(Boolean).map(capability => capability.ref)));
  }
  function verifyVariableSources(bindings, points) {
    const allowed = registeredPointRefs(bindings);
    const missing = points.find(point => !allowed.has(point?.sourceId));
    if (missing) throw new ClientError(409,'工程变量「'+(missing.alias || missing.tag || '待添加点位')+
      '」引用了未添加的来源。请先添加工程数据源，或换绑、删除该变量。');
  }
  async function variableDirectory(actor, id, bindings) {
    if (!bindings) return variables.directory(actor,id);
    const allowed = registeredPointRefs(bindings);
    if (id && !allowed.has(id)) throw new ClientError(409,'请先在工程数据源管理中添加该来源。');
    if (!allowed.size) return [];
    const rows = await variables.directory(actor,id);
    return id ? rows : rows.filter(row => allowed.has(row.id));
  }
  async function additionalVariables(actor, additions, existing, bindings) {
    if (bindings) verifyVariableSources(bindings, additions);
    return variables.resolve(actor,additions,existing);
  }
// end
  function liveBinding(source) {
    return {ref:source.id,driver:source.driver || 'ks',source:source.name,projectId:source.projectId,appId:source.appId};
  }
  async function liveSource(actor, ref) {
    const found = (await variables.sources(actor,'liveAlarm')).find(source=>source.id===ref);
    if (!found) throw new ClientError(403,'实时报警来源未获授权或实例已变化。');
    return found;
  }
// end
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
  async function resolve(actor, refs, includeVariables = true, includeArchive = true, previous = {}) {
// end
  // end
    // end
    if (refs?.schema !== 2) throw new ClientError(400,'绑定版本无效。');
    const bindings = emptyBindings(), items = {};
    // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    const multi = Object.hasOwn(previous,'dataSources') || Object.hasOwn(refs,'dataSources');
    if (multi && includeArchive && (refs.alarm || (previous.alarm && refs.alarm !== null))) {
      throw new ClientError(409,'切换工程数据源前，请明确确认解除旧的预置报警绑定。');
    }
    for (const kind of ['pressure','alarm']) {
      if (refs[kind] === null || (multi && kind === 'alarm')) continue;
    // end
      const item = byKind[kind].get(refs[kind]?.ref);
      if (!item) throw new ClientError(409,'所选来源已变化，请重新选择。');
      await item.reader.permit(actor.token,item.targets);
      bindings[kind] = item.binding;
      items[kind] = item;
    }
    // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    if (multi && includeArchive) {
      bindings.dataSources = Object.hasOwn(refs,'dataSources') ?
        await registeredSources(actor,refs.dataSources,previous) : previous.dataSources;
      const requested = includeVariables && refs.variables !== undefined ? refs.variables : (previous.variables || []);
      if (!Array.isArray(requested)) throw new ClientError(400,'工程变量清单无效。');
      verifyVariableSources(bindings,requested);
      for (const field of ['alarmArchive','liveAlarmSource','historySource']) {
        if (refs[field] && refs[field].ref !== previous[field]?.ref)
          throw new ClientError(400,'请通过工程数据源清单添加来源。');
      }
    }
    if (includeVariables && Object.hasOwn(refs,'variables')) {
      if (!Array.isArray(refs.variables)) throw new ClientError(400,'工程变量清单无效。');
      if (!multi && previous.schema === 2) verifyVariableSources(previous,refs.variables);
      bindings.variables = await variables.resolve(actor,refs.variables);
    }
// end
    // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    if (includeArchive && !multi) {
// end
      const resolvers = {
        historySource:variables.resolveHistory,
        alarmArchive:variables.resolveArchive,
        liveAlarmSource:async (actor,ref)=>liveBinding(await liveSource(actor,ref)),
      };
      for (const [key,resolveSource] of Object.entries(resolvers)) {
        if (!Object.hasOwn(refs,key)) {
          if (Object.hasOwn(previous,key)) bindings[key] = previous[key];
        } else if (refs[key] === null) bindings[key] = null;
        else if (previous[key]?.ref && refs[key]?.ref === previous[key].ref) bindings[key] = previous[key];
        else bindings[key] = await resolveSource(actor,refs[key]?.ref);
      }
    }
    return {bindings,items};
// end
    // end
  }
  async function read(actor, refs) {
    // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
    // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
    const {bindings,items} = await resolve(actor,refs,false,false);
    // end
    const result = {point:null,events:[]};
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    if (refs.variables?.length) result.variables = await variables.read(actor,refs.variables,Array.isArray(refs.dataSources));
// end
    // end
    if (items.pressure) {
      try { result.point = await items.pressure.reader.pointValue(actor.token,bindings.pressure); }
      catch { result.pointError = '所选 KF 点暂不可读。'; }
    } else result.pointError = '尚未绑定点位。';
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    if (Array.isArray(refs.dataSources)) {
      let permitted;
      const live = await readLiveSources(refs.dataSources, async row => {
        permitted ??= variables.sources(actor,'liveAlarm');
        const source = (await permitted).find(instance => instance.appId === row.appId &&
          instance.projectId === row.projectId && instance.id === row.liveAlarm.ref);
        if (!source) throw new ClientError(403,'实时报警来源未获授权或实例已变化。');
        return readLive(actor.token,liveBinding(source),source.name,source.projectName || source.name,
          'ws://127.0.0.1:'+source.port+'/',source.alarmTarget?.name);
      });
      Object.assign(result,live);
    } else if (refs.liveAlarmSource) {
// end
      try {
        const source = await liveSource(actor,refs.liveAlarmSource.ref);
        Object.assign(result,readLive(actor.token,liveBinding(source),source.name,source.projectName || source.name,
          'ws://127.0.0.1:'+source.port+'/',source.alarmTarget?.name));
      } catch (error) {
        result.alarmError = error instanceof ClientError ? error.message : '实时报警来源暂不可读。';
      }
    } else if (!Object.hasOwn(refs,'liveAlarmSource') && items.alarm) Object.assign(result,items.alarm.reader.alarmEvents(actor.token,bindings.alarm));
// end
    else result.alarmError = '尚未绑定报警。';
    return result;
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
  // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
  async function deployedSources(actor, bindings) {
    const output = {schema:1, variables:[]};
    const describe = item => ({
      appId:item.appId, projectId:item.projectId, appName:item.name,
      dataSourceName:item.projectName || item.name, address:settings.nodeAddress, port:item.port,
      ...(item.historyDriver && {historyDriver:item.historyDriver}),
      ...(item.realtime !== undefined && {realtime:item.realtime}),
    });
    const find = (list, point, archive) => {
      const instance = list.find(row => row.id === (archive ? point.ref : point.sourceId) &&
        row.appId === point.appId && row.projectId === point.projectId);
      if (!instance) throw new ClientError(403,'发布绑定的来源实例已变化或无权读取。');
      return {...describe(instance), sourceId:instance.id};
    };
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    const registered = Array.isArray(bindings.dataSources);
    const rows = registered ? bindings.dataSources : [];
    const need = key => rows.some(row => row[key]);
    const [points, archives, alarms] = await Promise.all([
      bindings.variables?.length || need('point') || need('history') || bindings.historySource ? variables.sources(actor) : [],
      need('alarmArchive') || bindings.alarmArchive ? variables.sources(actor,true) : [],
      need('liveAlarm') || bindings.liveAlarmSource ? variables.sources(actor,'liveAlarm') : [],
    ]);
    const freezeLive = binding => {
      const source = alarms.find(entry => entry.id === binding.ref && entry.appId === binding.appId && entry.projectId === binding.projectId);
      if (!source) throw new ClientError(403,'发布绑定的实时报警来源已变化或无权读取。');
      const targets = source.alarmTarget ? [source.alarmTarget, source] : [source];
      return {ref:source.id,driver:source.driver || 'ks',targets:targets.map(describe)};
    };
    const histories = points.filter(row => row.history);
    if (bindings.variables?.length) {
      const distinct = new Map(bindings.variables.map(point => [point.sourceId,find(points,point,false)]));
      output.variables = [...distinct.values()];
    }
    if (registered) {
      verifyVariableSources(bindings,bindings.variables || []);
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
      const business = ['sql','redis','mongo','calculation'].some(need) ? await operationSources(settings,actor,call) : [];
      const registeredOperations = new Map();
      for (const row of rows) {
        const kind = ['sql','redis','mongo','calculation'].find(name=>row[name]);
        if (kind) registeredOperations.set(row.appId,{[kind]:await businessTarget(actor,row,kind,business)});
      }
// end
      output.dataSources = rows.map(row => ({
        appId:row.appId, projectId:row.projectId, source:row.source,
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
        ...registeredOperations.get(row.appId),
// end
        ...(row.point && {point:find(points,row.point,true)}),
        ...(row.history && {history:find(histories,row.history,true)}),
        ...(row.alarmArchive && {alarmArchive:find(archives,row.alarmArchive,true)}),
        ...(row.liveAlarm && {liveAlarm:freezeLive(row.liveAlarm)}),
      }));
    } else {
      if (bindings.alarmArchive) output.archive = find(archives,bindings.alarmArchive,true);
      if (bindings.historySource) output.history = find(histories,bindings.historySource,true);
      if (bindings.liveAlarmSource) output.liveAlarm = freezeLive(bindings.liveAlarmSource);
    }
// end
    for (const kind of ['pressure','alarm']) {
      const binding = bindings[kind];
      // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      if (!binding || (registered && kind === 'alarm')) continue;
      // end
      const entries = [...byKind[kind].values()].filter(item => binding.ref ? item.meta.ref === binding.ref :
        item.binding.tag === binding.tag && item.binding.tagId === binding.tagId &&
        item.binding.source === binding.source && item.binding.serverId === binding.serverId);
      if (entries.length !== 1) throw new ClientError(409,'发布绑定未唯一对应到已配置的运行源。');
      const entry = entries[0];
      await entry.reader.permit(actor.token,entry.targets);
      output[kind] = entry.targets.map(describe);
    }
    return output;
  }
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
  return {deployedSources,candidates,resolve,read,projectDataSources,alarmArchiveSources:variables.alarmArchiveSources,alarmHistory:variables.alarmHistory,
  // end
    // end
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
    history:variables.history,variableDirectory,additionalVariables,invoke};
// end
// end
// end
  // end
  // end
}
// end
