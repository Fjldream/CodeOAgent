// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
import { createHash } from 'node:crypto';
// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
import { fieldReader } from './field-data.mjs';
// modified by jinlong.feng at 2026-12-11 岗位报警确认授权
import {alarmSourceReader,selectedCondition,currentAlarmForAck,alarmAccess} from '../src/alarm-source.mjs';
// end
// end
import { createVariableDirectory } from './project-variables.mjs';
// modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
import {lookupPoints} from '../src/point-binding.mjs';
// end
// end
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
import { ClientError } from '../src/project-store.mjs';
import { groupProjectSources, projectSources } from '../src/project-sources.mjs';
import { readLiveSources } from '../src/multi-source-data.mjs';
// end

// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import {operationSources, calculationMethods} from './operation-sources.mjs';
// modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
import {invokeSource, operationTarget,requiresControlPermission} from '../src/public-operation.mjs';
import {configuredSetpoint,setpointPermission} from '../src/setpoint-access.mjs';
// end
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
  // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
  async function findPoints(actor,requests,existing) {
    // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
    if (requests && !Array.isArray(requests) && typeof requests.query==='string' && requests.query.length<=120 &&
        typeof requests.source==='string' && requests.source.length<=300 && typeof requests.history==='boolean') {
      const {query,source,history} = requests;
      const allowed = (await variables.sources(actor)).filter(row=>history ? row.history : row.realtime);
      if (!query.trim()) {
        const sources = allowed.filter(row=>!source || row.name===source || row.projectName===source);
        return {sources:sources.slice(0,32).map(({name,projectName,realtime,history})=>
          ({name,projectName,realtime,history})),more:sources.length>32};
      }
      const [result] = await lookupPoints([{name:query,source,history}],allowed,
        row=>variables.points(actor,row),existing,true);
      return result;
    }
    // end
    if (!Array.isArray(requests) || !requests.length || requests.length>64 ||
        requests.some(row=>!row || typeof row.name!=='string' || !row.name.trim() ||
          [row.name,row.source,row.type,row.unit,row.sourceId,row.ref].some(value=>
            value!=null && (typeof value!=='string' || value.length>300)) ||
          (row.history!=null && typeof row.history!=='boolean')))
      throw new ClientError(400,'点位查询条件无效。');
    return lookupPoints(requests,await variables.sources(actor),source=>variables.points(actor,source),existing);
  }
  // end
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
  // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
  // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
  async function authorizeAlarmSource(actor,bindings,ref) {
    const source = await liveSource(actor,ref);
    const row = bindings.dataSources?.find(item=>item.appId===source.appId && item.projectId===source.projectId && item.liveAlarm?.ref===ref);
    if (!row) throw new ClientError(403,'请选择已登记的实时报警来源。');
    const projects = [{projectId:source.projectId,projectType:3}];
    if (source.alarmTarget) projects.push({projectId:source.alarmTarget.projectId,projectType:4});
    const result = await call(actor.token,'/api/project/permissions',{projects});
    if (!projects.every(p=>result.items?.some(item=>item.projectId===p.projectId && Number(item.projectType)===p.projectType &&
        item.hasProjectPermission===true && item.reason==='CREATOR'))) throw new ClientError(403,'授予报警确认权限需要对应来源的控制权限。');
    return {ref,appId:source.appId,projectId:source.projectId,driver:source.driver || 'ks'};
  }
  async function authorizeSetpoint(actor,bindings,ref) {
  // end
    const point = configuredSetpoint(bindings,ref);
    const source = (await variables.sources(actor)).find(row=>row.id===point.sourceId && row.realtime &&
      row.projectId===point.projectId && row.appId===point.appId);
    if (!source) throw new ClientError(403,'设定值来源不可用。');
    const result = await call(actor.token,'/api/project/permissions',{projects:[{projectId:source.projectId,projectType:3}]});
    if (!result.items?.some(row=>row.projectId===source.projectId && Number(row.projectType)===3 &&
        row.hasProjectPermission===true && row.reason==='CREATOR'))
      throw new ClientError(403,'仅持有来源控制权限的工程管理人员可以授权该设定值。');
    return point;
  }
  async function invoke(actor, bindings, query, beforeDispatch, project) {
  // end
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
      // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
      const confirmOperation = ['alarmPermission','ackAlarmCondition'].includes(query.operation);
      if (source.appId !== row.appId || source.projectId !== row.projectId || (!source.alarmTarget && !confirmOperation))
      // end
        throw new ClientError(409,'报警工程与已登记的来源不符。');
      // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
      target = {...source,driver:source.driver || 'ks',source:source.name,dataSourceName:source.projectName,operatorName:actor.userName};
      const access = alarmAccess(project,actor.userId,row);
      if (query.operation==='alarmPermission') return access;
      if (project?.setpointAccess && query.args.apply===true && requiresControlPermission(query.operation) &&
          !(query.operation==='ackAlarmCondition' && access.allowed)) throw new ClientError(403,'当前岗位无权对该报警来源执行此操作。');
      // end
      if (['ackAlarmCondition','deleteAlarmCondition'].includes(query.operation)) {
        // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
        const alarms = readLive(actor.token,liveBinding(source),source.name,source.projectName,'ws://127.0.0.1:'+source.port+'/',source.alarmTarget?.name);
        if (query.operation==='ackAlarmCondition') target.selectedAlarm=currentAlarmForAck(alarms,row.appId,query.args.eventId);
        if (source.alarmTarget) target.selectedCondition = selectedCondition(alarms,row.appId,query.args.eventId);
        // end
      }
    } else target = await businessTarget(actor,row,kind);
    if (requiresControlPermission(query.operation) && query.args.apply === true) {
      const projects=[{projectId:row.projectId,projectType:target.projectType ?? 3}];
      // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
      if (kind==='liveAlarm' && target.alarmTarget) projects.push({projectId:target.alarmTarget.projectId,projectType:4});
      // end
      const permission = await call(actor.token,'/api/project/permissions',{projects});
      // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
      if (project?.setpointAccess && kind==='point' && !permission.items?.some(item=>
        item.projectId===row.projectId && Number(item.projectType)===3 && item.hasProjectPermission===true))
        throw new ClientError(403,'当前账号已失去设定值来源权限。');
      // end
      target.mayControl = projects.every(expected=>permission.items?.some(item=>item.projectId === expected.projectId &&
        // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
        Number(item.projectType) === expected.projectType && item.hasProjectPermission === true && item.reason === 'CREATOR'));
      if (project?.setpointAccess && ['ackAlarmCondition','acknowledgePointAlarm'].includes(query.operation)) {
        target.mayControl = alarmAccess(project,actor.userId,row).allowed && projects.every(p=>permission.items?.some(item=>
          item.projectId===p.projectId && Number(item.projectType)===p.projectType && item.hasProjectPermission===true));
      }
        // end
    }
    // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
    const scoped = project?.setpointAccess && ['writePoint','writeField','setpointPermission'].includes(query.operation);
    if (query.operation==='setpointPermission' || scoped) {
      const access = setpointPermission(project,actor.userId,bindings,target,query);
      if (query.operation==='setpointPermission') return access;
      target.mayControl = target.realtime===true && query.operation==='writePoint' && access.allowed;
      target.readbackSetpoint = target.mayControl;
    }
    beforeDispatch?.();
    // end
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
  // modified by jinlong.feng at 2026-12-11 实时点位按点订阅
async function read(actor, refs, track) {
// end
    // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
    // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
    const {bindings,items} = await resolve(actor,refs,false,false);
    // end
    const result = {point:null,events:[]};
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    if (refs.variables?.length) result.variables = await variables.read(actor,refs.variables,Array.isArray(refs.dataSources),track,WebSocket);
// end
    // end
    if (items.pressure) {
      try { result.point = await items.pressure.reader.pointValue(actor.token,bindings.pressure,track); }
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
  // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
  // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
  // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
  return {findPoints,authorizeAlarmSource,authorizeSetpoint,deployedSources,candidates,resolve,read,projectDataSources,alarmArchiveSources:variables.alarmArchiveSources,alarmHistory:variables.alarmHistory,
  // end
  // end
  // end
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
