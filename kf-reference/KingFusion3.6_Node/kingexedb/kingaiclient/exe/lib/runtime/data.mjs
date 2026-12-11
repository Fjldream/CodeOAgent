// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import {randomUUID, createHash} from 'node:crypto';
import {ClientError} from '../src/project-store.mjs';
import {readVariableSamples, readAlarms, readPressure} from '../src/native-data.mjs';
import {historyRange, fetchHistory} from '../center/history.mjs';
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
import {pointHistorySource,readAlarmArchives,readLiveSources} from '../src/multi-source-data.mjs';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
import {fetchAlarmHistory} from '../center/alarm-history.mjs';
// modified by jinlong.feng at 2026-12-11 岗位报警确认授权
import {alarmSourceReader,selectedCondition,currentAlarmForAck,alarmAccess} from '../src/alarm-source.mjs';
// end
// end

// The KF service registry supplies an internal host:port or URL. Pin its physical
// endpoint to the reviewed deployment so a recycled App name requires re-binding.
export function sourceOrigin(discovery, expected) {
  const route = discovery?.unProxyedURL || discovery?.accessUrl;
  if (typeof route !== 'string' || !route) throw new ClientError(503,'KF 尚未登记此数据源的运行地址。');
  let url;
  try { url = new URL(route.includes('://') ? route : 'http://' + route); }
  catch { throw new ClientError(502,'数据源注册地址无效。'); }
  const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
  if (!['http:','https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash ||
      String(expected.address).toLowerCase() !== url.hostname.toLowerCase() || Number(expected.port) !== port) {
    throw new ClientError(409,'KF 数据源注册地址已变化，请核对绑定并重新发布。');
  }
  if (Number(discovery.isAgent) !== 1) return url.origin;
  if (typeof discovery.accessUrl !== 'string' || !discovery.accessUrl || !expected.appName) throw new ClientError(503,'代理数据源缺少 KF 访问地址。');
  const protocol = Number(discovery.nginxHttpType) === 1 ? 'https://' : 'http://';
  let proxy;
  try { proxy = new URL(discovery.accessUrl.includes('://') ? discovery.accessUrl : protocol+discovery.accessUrl); }
  catch { throw new ClientError(502,'KF 代理注册地址无效。'); }
  if (!['http:','https:'].includes(proxy.protocol) || proxy.username || proxy.password || proxy.search || proxy.hash) {
    throw new ClientError(502,'KF 代理注册地址无效。');
  }
  if (proxy.pathname === '/') proxy.pathname = '/'+encodeURIComponent(expected.appName);
  return proxy.href.replace(/\/$/,'');
}

// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
// modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
import {invokeSource,operationTarget,requiresControlPermission} from '../src/public-operation.mjs';
import {setpointPermission} from '../src/setpoint-access.mjs';
// end
// end
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
// modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
export function runtimeData({project, bindings, sources, discover, permitOperation, request = fetch, WebSocket}) {
// end
// end
  const variableSources = new Map(sources.variables.map(source => [source.sourceId,source]));
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
  const streams = new Map();
  const readLive = alarmSourceReader(WebSocket);
// end
  // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  const deployedSources = new Map((sources.dataSources || []).map(row => [row.appId,row]));
  function frozenCapability(row, capability) {
    const frozen = deployedSources.get(row.appId);
    const target = frozen?.[capability];
    const instance = capability === 'liveAlarm' ? target?.targets?.at(-1) : target;
    const ref = capability === 'liveAlarm' ? target?.ref : target?.sourceId;
    if (!target || frozen.projectId !== row.projectId || ref !== row[capability].ref ||
        instance?.projectId !== row.projectId || instance?.appId !== row.appId) {
      throw new ClientError(409,'冻结的数据源与工程配置不一致，请核对发布版本。');
    }
    return target;
  }
  async function liveFrom(token,live) {
    const addresses = await Promise.all(live.targets.map(source=>origin(token,source)));
    const events = live.targets.at(-1);
    return readLive(token,live,events.appName,events.dataSourceName,addresses.at(-1).replace(/^http/,'ws')+'/',
      live.targets.length === 2 ? live.targets[0].appName : undefined);
  }
  // end
  async function origin(token, source) {
    return sourceOrigin(await discover(token, source.appName),source);
  }
  function sourceFor(point) {
    const source = variableSources.get(point.sourceId);
    if (!source || source.projectId !== point.projectId || source.appId !== point.appId) {
      throw new ClientError(409,'冻结变量与来源实例不一致。');
    }
    return source;
  }
  async function boundRequest(token, source) {
    const address = await origin(token, source);
    return (url,options) => request(new URL(address+new URL(url).pathname), options);
  }
  async function realtime(token, source, tags) {
    const address = await origin(token,source);
    const response = await request(new URL(address+'/api/v2/realtimedata'), {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(5000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',datasourcename:encodeURIComponent(source.dataSourceName)},
      body:JSON.stringify({tag:tags}),
    });
    if ([401,403].includes(response.status)) throw new ClientError(403,'运行账号无权读取该数据源。');
    if (!response.ok) throw new ClientError(502,'KF 实时数据接口暂不可用。');
    return response.json();
  }
  async function alarmEvents(token, binding) {
    const [alarm, events] = sources.alarm || [];
    if (!alarm || !events) throw new ClientError(409,'发布版本缺少报警或事件实例。');
    const [,address] = await Promise.all([origin(token,alarm),origin(token,events)]);
    const key = createHash('sha256').update(token).digest('hex');
    let state = streams.get(key);
    if (!state) {
      if (streams.size >= 128) throw new ClientError(503,'报警订阅已满。');
      const socket = new WebSocket(address.replace(/^http/,'ws')+'/',{handshakeTimeout:4000,maxPayload:1048576});
      const requestId = randomUUID();
      state = {socket,rows:[],ready:false};
      streams.set(key,state);
      socket.on('open',()=>socket.send(JSON.stringify({datasourcename:events.dataSourceName,token,requestId,requestType:2,subscribeFlag:1})));
      socket.on('message',bytes=>{
        try {
          const packet = JSON.parse(bytes);
          const initial = packet.requestId === requestId && packet.errorCode === 0;
          const data = initial ? packet.data : packet;
          if (data?.appName !== events.appName || data.dataSourceName !== events.dataSourceName || data.dataType !== 1) return;
          if (initial) state.ready = true;
          const rows = initial ? data.firstData : data.data;
          if (state.ready && Array.isArray(rows)) state.rows = state.rows.concat(rows).slice(-1024);
        } catch { state.ready = false; }
      });
      socket.on('error',()=>{ state.ready = false; });
      socket.on('close',()=>{ clearTimeout(state.timer); if (streams.get(key) === state) streams.delete(key); });
    }
    clearTimeout(state.timer);
    state.timer = setTimeout(()=>state.socket.terminate(),45000);
    state.timer.unref();
    return {events:readAlarms(state.rows,binding,'+08:00'),...(!state.ready && {alarmError:'正在连接 KF 报警事件源。'})};
  }
  return {
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
    // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
    async invoke(token,query,operatorName='',userId) {
    // end
      const {kind,row} = operationTarget(bindings,query);
      const frozen = frozenCapability(row,kind);
      let target = frozen;
      if (kind === 'liveAlarm') {
        // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
        const singleKS = frozen.driver==='ks' && frozen.targets.length===1 && ['alarmPermission','ackAlarmCondition'].includes(query.operation);
        if (!singleKS && (frozen.driver !== 'events' || frozen.targets.length !== 2))
          throw new ClientError(409,'请选择已登记的报警工程数据源。');
        target = {...frozen.targets.at(-1),driver:frozen.driver};
        // end
      }
      if (!permitOperation) throw new ClientError(503,'缺少 KF 运行权限校验。');
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
      let alarmGrant;
      // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
      if (kind === 'liveAlarm' && frozen.driver==='events') {
        alarmGrant=await permitOperation(token,{...frozen.targets[0],projectType:4});
      // end
        await origin(token,frozen.targets[0]);
      }
      const permission = await permitOperation(token,{...target,projectType:target.projectType ?? 3});
      const control = requiresControlPermission(query.operation);
      // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
      // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
      let mayControl = control && permission?.reason === 'CREATOR' && (!alarmGrant || alarmGrant.reason==='CREATOR');
      const access = alarmAccess(project,userId,row);
      if (query.operation==='alarmPermission') return access;
      if (project?.setpointAccess && (kind==='liveAlarm' || query.operation==='acknowledgePointAlarm') && control) {
        mayControl = ['ackAlarmCondition','acknowledgePointAlarm'].includes(query.operation) && access.allowed;
        if (query.args.apply===true && !mayControl) throw new ClientError(403,'当前岗位无权对该报警来源执行此操作。');
      }
      // end
      if (query.operation==='setpointPermission' || project?.setpointAccess && ['writePoint','writeField'].includes(query.operation)) {
        const access = setpointPermission(project,userId,bindings,target,query);
        if (query.operation==='setpointPermission') return access;
        mayControl = target.realtime===true && query.operation==='writePoint' && access.allowed;
        target = {...target,readbackSetpoint:mayControl};
      }
      // end
      if (kind==='liveAlarm' && ['ackAlarmCondition','deleteAlarmCondition'].includes(query.operation)) {
        // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
        const snapshot = await liveFrom(token,frozen);
        if (query.operation==='ackAlarmCondition') target.selectedAlarm=currentAlarmForAck(snapshot,row.appId,query.args.eventId);
        if (frozen.driver==='events') target.selectedCondition=selectedCondition(snapshot,row.appId,query.args.eventId);
        // end
        target.operatorName=operatorName;
      }
      return invokeSource(token,{...target,mayControl,source:row.source},await origin(token,target),query,request,bindings);
// end
    },
// end
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
    async snapshot(token,track) {
// end
      const variables = Object.create(null);
      const result = {point:null,events:[],variables};
      const failure = error => error instanceof ClientError ? error.message : 'KF 来源暂不可读。';
      const groups = new Map();
      for (const point of bindings.variables || []) {
        const source = sourceFor(point);
        if (!groups.has(source)) groups.set(source,[]);
        groups.get(source).push(point);
      }
      await Promise.all([...groups].map(async ([source,points])=>{
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
        if (track && source.realtime) {
          try {
            if (permitOperation) await permitOperation(token,{...source,projectType:3});
            const url = (await origin(token,source)).replace(/^http/,'ws')+'/';
            for (let start=0;start<points.length;start+=256)
              track(WebSocket,token,{url,appName:source.appName,dataSourceName:source.dataSourceName},points.slice(start,start+256));
          } catch (error) {
            for (const point of points) variables[point.alias] = {value:null,error:failure(error)};
            result.pointConnection = failure(error);
          }
          return;
        }
// end
        for (let start = 0; start < points.length; start += 256) {
          const batch = points.slice(start,start+256);
          if (!source.realtime) {
            batch.forEach(point=>{ variables[point.alias] = {value:null,error:'该来源仅提供历史数据。'}; });
          } else {
            try {
              const reply = await realtime(token,source,batch.map(point=>point.tag));
              Object.assign(variables,readVariableSamples(reply,batch,'+08:00'));
            } catch (error) {
              for (const point of batch) variables[point.alias] = {value:null,error:failure(error)};
            }
          }
        }
      }));
      if (bindings.pressure) {
        const source = sources.pressure?.[0];
        if (!source) throw new ClientError(409,'发布版本缺少实时点的运行来源。');
        try {
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
          if (track) {
            if (permitOperation) await permitOperation(token,{...source,projectType:3});
            const url = (await origin(token,source)).replace(/^http/,'ws')+'/';
            track(WebSocket,token,{url,appName:source.appName,dataSourceName:source.dataSourceName},[bindings.pressure],true);
          } else result.point = readPressure(await realtime(token,source,[bindings.pressure.tag]),bindings.pressure,'+08:00');
// end
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
        } catch (error) {
          result.pointError = failure(error);
          if (track) result.pointConnection = result.pointError;
        }
// end
      }
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
      // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      if (Array.isArray(bindings.dataSources)) {
        Object.assign(result,await readLiveSources(bindings.dataSources,row=>liveFrom(token,frozenCapability(row,'liveAlarm'))));
      } else if (bindings.liveAlarmSource) {
      // end
        try {
          const live = sources.liveAlarm;
          if (live?.ref !== bindings.liveAlarmSource.ref || !live.targets?.length) throw new ClientError(409,'冻结的实时报警来源与绑定不一致。');
          // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
          Object.assign(result,await liveFrom(token,live));
          // end
        } catch (error) { result.alarmError = failure(error); }
      } else if (!Object.hasOwn(bindings,'liveAlarmSource') && bindings.alarm) {
// end
        try { Object.assign(result,await alarmEvents(token,bindings.alarm)); }
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
        catch (error) { result.alarmError = failure(error); }
      } else if (Object.hasOwn(bindings,'liveAlarmSource')) result.alarmError = '尚未指定实时报警来源。';
      return result;
// end
    },
    async history(token, query) {
      const range = historyRange(query.start,query.end);
      const point = bindings.variables?.find(item=>item.alias === query.alias);
      if (!point) throw new ClientError(404,'运行版本未绑定此变量。');
      // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      if (Array.isArray(bindings.dataSources)) {
        const registered = pointHistorySource(bindings.dataSources,point,query.sourceId);
        const source = frozenCapability(registered,'history');
        const points = await fetchHistory(await boundRequest(token,source),{token},{...source,projectName:source.dataSourceName},point,range);
        return {alias:point.alias,unit:point.unit || '',...range,points,source:registered.source,sourceId:registered.appId};
      }
      // end
      // modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
      const explicit = Object.hasOwn(bindings,'historySource');
      const source = explicit ? sources.history : sourceFor(point);
      // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      if (query.sourceId !== undefined && query.sourceId !== source?.appId) throw new ClientError(403,'此历史数据源未登记到工程。');
      // end
      if (explicit) {
        if (!bindings.historySource || !source || bindings.historySource.ref !== source.sourceId ||
            source.appId !== bindings.historySource.appId || source.projectId !== bindings.historySource.projectId) throw new ClientError(409,'运行版本尚未配置有效的历史数据来源。');
      }
      // end
      const points = await fetchHistory(await boundRequest(token,source),{token},{...source,projectName:source.dataSourceName},point,range);
      return {alias:point.alias,unit:point.unit || '',...range,points};
    },
    async alarmHistory(token, query) {
      const range = historyRange(query.start,query.end);
      // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      if (Array.isArray(bindings.dataSources)) {
        return readAlarmArchives(bindings.dataSources,query.sourceId,range,async (row,signal) => {
          const source = frozenCapability(row,'alarmArchive');
          return fetchAlarmHistory(await boundRequest(token,source),{token},
            {...source,projectName:source.dataSourceName,name:source.appName},range,signal);
        });
      }
      if (query.sourceId !== undefined && query.sourceId !== bindings.alarmArchive?.appId)
        throw new ClientError(403,'此历史报警源未登记到工程。');
      // end
      const source = sources.archive;
      if (!source || source.sourceId !== bindings.alarmArchive?.ref) throw new ClientError(409,'运行版本未配置有效的历史报警源。');
      return fetchAlarmHistory(await boundRequest(token,source),{token},{...source,projectName:source.dataSourceName,name:source.appName},range);
    },
  };
}
// end
