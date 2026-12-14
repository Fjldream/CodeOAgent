// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
import {createHash} from 'node:crypto';
import {ClientError} from '../src/project-store.mjs';
// modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
import {publicKfReason} from './kf-request.mjs';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
import {pointHistorySource,readAlarmArchives} from '../src/multi-source-data.mjs';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
import {readVariableSamples} from '../src/native-data.mjs';
import {fetchHistory,historyDriver,historyRange} from './history.mjs';
// end

const identity = parts => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const conflict = message => new ClientError(409,message);

// modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
import { supportsAlarmArchive, fetchAlarmHistory } from './alarm-history.mjs';
// end

export function createVariableDirectory(settings,call,request = fetch) {
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  async function sources(actor, archiveOnly = false) {
  // end
    const [resources,definitions] = await Promise.all([
      call(actor.token,'/opscenter/api/v1/opsResourceData'),
      call(actor.token,'/api/dataSource/getAllDataSource'),
    ]);
    // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
    const siteNodes = (resources.nodeResource || []).filter(item => item.address === settings.nodeAddress);
    if (!siteNodes.some(item => item.nodeId === settings.nodeId)) return [];
    const siteNodeIds = new Set(siteNodes.map(item => item.nodeId));
    // end
    const definitionsById = new Map(definitions.filter(row =>
      // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
      // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
      archiveOnly === 'liveAlarm' ? supportsAlarmArchive(row) || row.type === 'AlarmEngineering' :
      archiveOnly ? supportsAlarmArchive(row) : historyDriver(row) ||
// end
      // end /工业数据源|KingIOServer|KingSCADA/i.test(row.type) &&
      // end
      (Array.isArray(row.config?.dataType) && row.config.dataType.some(type => ['1','实时'].includes(String(type))) ||
        !row.config?.dataType && /KingIO/i.test(row.config?.newWorkDateType || row.type))
    ).map(row => [row.guid,row]));
    // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
    const eligible = [];
    for (const app of resources.appResource) {
      if (app.canOperate !== true || Number(app.projectType) !== 3 || !definitionsById.has(app.projectId)) continue;
      const owners = resources.nodeProApp.filter(node => node.appPros?.some(item => item.appId === app.appId));
      if (owners.length === 1 && siteNodeIds.has(owners[0].nodeId)) eligible.push({app, nodeId:owners[0].nodeId});
    }
    // end
    if (!eligible.length) return [];
    // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
    const projects = [...new Set(eligible.map(({app}) => app.projectId))].map(projectId => ({projectId,projectType:3}));
    // end
    const permissions = await call(actor.token,'/api/project/permissions',{projects});
    const allowed = new Set(permissions.items.filter(p => p.hasProjectPermission === true && Number(p.projectType) === 3).map(p => p.projectId));
    // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
    const accessible = eligible.filter(({app}) => allowed.has(app.projectId));
    const eventDefinitions = accessible.map(({app})=>definitionsById.get(app.projectId))
      .filter(def=>archiveOnly === 'liveAlarm' && def.type === 'AlarmEngineering');
    const alarmProjects = eventDefinitions.length ? await call(actor.token,'/api/alarm/allProjects') : [];
    const alarmIds = new Set(alarmProjects.filter(project=>eventDefinitions.some(def=>def.config?.alarmProject===project.name)).map(project=>project.guid));
    const alarmPermissions = alarmIds.size ? await call(actor.token,'/api/project/permissions',{
      projects:[...alarmIds].map(projectId=>({projectId,projectType:4}))
    }) : {items:[]};
    return accessible.flatMap(({app,nodeId}) => {
// end
    // end
      const port = Number(app.httpPort ?? app.port);
      if (!Number.isInteger(port) || port <= 0 || port > 65535 || !app.appName) return [];
      const definition = definitionsById.get(app.projectId);
      const upstream = definition.config?.engineeringId;
      // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
      const id = identity([app.projectId,app.appId,nodeId,app.appName,port,upstream || '']);
      if (archiveOnly === 'liveAlarm' && definition.type === 'AlarmEngineering') {
        const matches = alarmProjects.filter(project=>project.name===definition.config?.alarmProject);
        if (matches.length !== 1 || !alarmPermissions.items.some(p=>p.projectId===matches[0].guid && Number(p.projectType)===4 && p.hasProjectPermission===true)) return [];
        const alarmApps = resources.appResource.filter(row=>row.projectId===matches[0].guid && Number(row.projectType)===4 &&
          resources.nodeProApp.some(node=>node.nodeId===nodeId && node.appPros.some(item=>item.appId===row.appId)));
        if (alarmApps.length !== 1 || alarmApps[0].canOperate !== true) return [];
        const alarm=alarmApps[0], alarmPort=Number(alarm.httpPort ?? alarm.port);
        if (!alarm.appName || !Number.isInteger(alarmPort) || alarmPort<=0 || alarmPort>65535) return [];
        return [{id:identity([id,alarm.projectId,alarm.appId,alarm.appName,alarmPort]),name:app.appName,projectName:definition.name,
          appId:app.appId,projectId:app.projectId,port,driver:'events',alarmTarget:{name:alarm.appName,projectId:alarm.projectId,appId:alarm.appId,port:alarmPort}}];
      }
// end
      // end
      // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
      const driver = historyDriver(definition);
      const realtime = !definition.config?.dataType || definition.config.dataType.some(type => ['1','实时'].includes(String(type)));
      return [{id,projectId:app.projectId,appId:app.appId,name:app.appName,projectName:definition.name,upstream,port,
        historyDriver:driver, realtime, history:Boolean(driver)}];
      // end
    });
  }
  async function points(actor,source) {
    // modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
    // The caller has already matched this instance to the actor's allowed sources.
    try {
      return await readPoints(actor,source);
    } catch (error) {
      if (!(error instanceof ClientError) || error.status === 401 || error.status === 403) throw error;
      throw new ClientError(error.status,source.name+' 点表读取失败：'+error.message);
    }
  }
  async function readPoints(actor,source) {
    // end
    const response = await call(actor.token,'/api/dataSource/getTagList?guid='+encodeURIComponent(source.projectId));
    let rows = response?.objectList ?? response;
    let directoryKind = '来源点表';
    if (!Array.isArray(rows) && source.upstream) {
      const projects = [{projectId:source.upstream,projectType:2}];
      const access = await call(actor.token,'/api/project/permissions',{projects});
      // modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
      const permission = access?.items?.find(p => p.projectId === source.upstream && Number(p.projectType) === 2);
      if (permission?.hasProjectPermission !== true) {
        if (permission?.hasProjectPermission === false) throw new ClientError(403,'当前账号无权读取关联数采工程的点表。');
        throw new ClientError(502,'KF 未返回关联数采工程的权限确认。');
      }
      // end
      const saved = await call(actor.token,'/api/collect/variables?'+new URLSearchParams({projectId:source.upstream,groupId:'-1'}));
      if (Array.isArray(saved)) {
        directoryKind = '数采工程已保存点表';
        // modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
        rows = saved.map(p => p && ({TagName:p.tagName,Group:p.tagGroupName || '默认组',DataType:p.TagDataType || p.tagDataType,
          TagDescription:p.description,Unit:p.unit,identity:[p.tagId,p.deviceId,p.regAddress]}));
        // end
      } else {
        // modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
        throw conflict(publicKfReason(saved,actor.token) || '关联数采工程未返回有效的点表。');
        // end
      }
    }
    // modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
    if (!Array.isArray(rows)) throw conflict(publicKfReason(rows,actor.token) || 'KF 暂未返回有效的点表，请核对上游实例和变量目录。');
    // end
    const list = new Map(), tagCounts = new Map();
    for (const row of rows) {
      // modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
      if (typeof row?.TagName !== 'string' || !row.TagName.trim()) continue;
      // end
      const tag = row.TagName, group = String(row.Group || '未分组');
      const ref = identity([source.id,tag,group]);
      tagCounts.set(tag,(tagCounts.get(tag) || 0)+1);
      if (list.has(ref)) throw conflict('点表中存在同组同名的重复记录：'+group+' / '+tag);
      list.set(ref,{ref,sourceId:source.id,source:source.name,appId:source.appId,projectId:source.projectId,
        // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
        group,tag,directoryKind,...(source.history && {history:true}),label:String(row.TagDescription || tag),type:String(row.DataType ?? ''),unit:String(row.Unit ?? '')});
        // end
    }
    // modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
    if (rows.length && !list.size) throw conflict('KF 返回的点表记录缺少有效点名。');
    // end
    return [...list.values()].map(point => tagCounts.get(point.tag) > 1 ? {...point,ambiguous:true} : point);
  }
  async function directory(actor,id) {
    const list = await sources(actor);
    // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
    if (!id) return list.map(({port,upstream,historyDriver,...meta}) => meta);
    // end
    const source = list.find(item => item.id === id);
    // modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
    if (!source) throw new ClientError(403,'该数据源当前不可用，请刷新工程数据源清单。');
    // end
    return points(actor,source);
  }
  async function resolve(actor,variables,previous = []) {
    if (!Array.isArray(variables) || variables.length + previous.length > 4096) throw new ClientError(400,'工程变量清单无效或超过 4096 项。');
    if (!variables.length) return [];
    const allowed = new Map((await sources(actor)).map(s => [s.id,s]));
    const tables = new Map(), resolved = [];
    const aliases = new Set(previous.map(point => point.alias.normalize('NFC').toLowerCase()));
    const pointKey = point => JSON.stringify([point.sourceId,point.tag]);
    const refs = new Set(previous.map(pointKey));
    for (const entry of variables) {
      const source = allowed.get(entry?.sourceId);
      if (!source) throw new ClientError(403,'工程变量的数据源不可用或没有权限。');
      if (!tables.has(source.id)) {
        const rows = await points(actor,source);
        tables.set(source.id,new Map(rows.map(row => [row.ref,row])));
      }
      const point = tables.get(source.id).get(entry.ref);
      if (!point) throw conflict('点名或分组已变化，请重新选点。');
      if (point.ambiguous) throw conflict('来源中存在多个同名点，实时接口无法唯一读取：'+point.tag);
      // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
      if (entry.checkOnSave && (entry.type !== point.type || entry.unit !== point.unit ||
          (entry.checkOnSave === 'history' && !source.history) || (entry.checkOnSave === 'realtime' && !source.realtime)))
        throw conflict('点位「'+point.tag+'」的类型、单位或读取能力已变化，请重新核对绑定。');
      // end
      const alias = typeof entry.alias === 'string' ? entry.alias.trim().normalize('NFC') : '';
      if (!alias || alias.length > 128 || /[\u0000-\u001f]/u.test(alias)) throw new ClientError(400,'变量名须为 1–128 个可显示字符。');
      const key = alias.toLowerCase();
      if (aliases.has(key)) throw conflict('工程变量名冲突：'+alias);
      if (refs.has(pointKey(point))) throw conflict('来源点已重复添加：'+point.tag);
      aliases.add(key); refs.add(pointKey(point)); resolved.push({...point,alias});
    }
    return resolved;
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  // modified by jinlong.feng at 2026-12-11 实时点位按点订阅
async function read(actor,variables,isolateUnavailable = false,track,WebSocket) {
// end
  // end
    const values = Object.create(null);
    if (!variables.length) return values;
    const allowed = new Map((await sources(actor)).map(row => [row.id,row]));
    const groups = new Map();
    for (const point of variables) {
      // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      if (!allowed.has(point.sourceId)) {
        if (!isolateUnavailable) throw new ClientError(403,'工程变量来源已撤权或实例已变化。');
        values[point.alias] = {value:null,error:'工程变量来源已撤权或实例已变化。'};
        continue;
      }
      // end
      if (!groups.has(point.sourceId)) groups.set(point.sourceId,[]);
      groups.get(point.sourceId).push(point);
    }
    await Promise.all([...groups].map(async ([id,points]) => {
      const source = allowed.get(id);
      // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
      if (!source.realtime) {
        for (const point of points) values[point.alias] = {value:null,error:'该来源仅提供历史数据。'};
        return;
      }
      for (let i=0; i<points.length; i+=256) {
      // end
        const batch = points.slice(i,i+256);
        try {
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
          if (track) {
            track(WebSocket,actor.token,{url:'ws://127.0.0.1:'+source.port+'/',appName:source.name,
              dataSourceName:source.projectName || source.name},batch);
            continue;
          }
// end
          const response = await request('http://127.0.0.1:'+source.port+'/api/v2/realtimedata',{
            method:'POST',redirect:'error',signal:AbortSignal.timeout(4500),
            // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
            headers:{Authorization:'Bearer '+actor.token,'Content-Type':'application/json',datasourcename:encodeURIComponent(source.projectName || source.name)},
            // end
            body:JSON.stringify({tag:batch.map(p=>p.tag)}),
          });
          // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
          if (!response.ok) throw new ClientError(502,'KF 实时接口返回 HTTP ' + response.status + '。');
          // end
          Object.assign(values,readVariableSamples(await response.json(),batch,'+08:00'));
        // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
        } catch (error) {
          const detail = error instanceof ClientError ? error.message :
            error?.name === 'TimeoutError' ? 'KF 实时接口读取超时。' : '当前来源暂不可读。';
          for (const point of batch) values[point.alias] = {value:null,error:detail};
        }
        // end
      }
    }));
    return values;
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
  // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  async function history(actor, bindings, {alias,start,end,sourceId}) {
  // end
// end
    const range = historyRange(start,end);
    const point = bindings.variables?.find(entry => entry.alias === alias);
    if (!point) throw new ClientError(404,'当前工程版本未绑定此变量。');
    // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    if (Array.isArray(bindings.dataSources)) {
      const registered = pointHistorySource(bindings.dataSources,point,sourceId);
      const source = (await sources(actor)).find(entry => entry.id === registered.history.ref &&
        entry.appId === registered.appId && entry.projectId === registered.projectId && entry.history);
      if (!source) throw new ClientError(403,'历史数据源已撤权或实例已变化。');
      const points = await fetchHistory(request,actor,source,point,range);
      return {alias,unit:point.unit || '',...range,points,source:registered.source,sourceId:registered.appId};
    }
    // end
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
    const explicit = Object.hasOwn(bindings,'historySource');
    if (explicit && !bindings.historySource) throw new ClientError(409,'请在「数据源管理」指定历史数据来源。');
    const source = (await sources(actor)).find(entry => entry.id === (explicit ? bindings.historySource.ref : point.sourceId));
    // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    if (sourceId !== undefined && sourceId !== source?.appId) throw new ClientError(403,'此历史数据源未登记到工程。');
    // end
// end
    if (!source) throw new ClientError(403,'历史变量来源已撤权或实例已变化。');
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
    const points = await fetchHistory(request,actor,source,point,range);
// end
    return {alias,unit:point.unit || '',...range,points};
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  const archiveBinding = source => ({ref:source.id,source:source.name,projectId:source.projectId,appId:source.appId});
  async function alarmArchiveSources(actor) {
    return (await sources(actor,true)).map(archiveBinding);
  }
  async function archiveSource(actor, ref) {
    const source = (await sources(actor,true)).find(item => item.id === ref);
    if (!source) throw new ClientError(403,'历史报警来源不可见、已撤权或实例已变化。');
    return source;
  }
  async function resolveArchive(actor, ref) {
    return archiveBinding(await archiveSource(actor,ref));
  }
  async function alarmHistory(actor, bindings, query) {
    // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    if (Array.isArray(bindings.dataSources)) {
      const range = historyRange(query.start,query.end);
      let directory;
      return readAlarmArchives(bindings.dataSources,query.sourceId,range,async (row,signal) => {
        directory ??= sources(actor,true);
        const source = (await directory).find(item => item.id === row.alarmArchive.ref &&
          item.appId === row.appId && item.projectId === row.projectId);
        if (!source) throw new ClientError(403,'历史报警来源不可见、已撤权或实例已变化。');
        return fetchAlarmHistory(request,actor,source,range,signal);
      });
    }
    if (query.sourceId !== undefined && query.sourceId !== bindings.alarmArchive?.appId)
      throw new ClientError(403,'此历史报警源未登记到工程。');
    // end
    if (!bindings.alarmArchive?.ref) throw new ClientError(409,'本工程尚未配置历史报警来源。');
    const range = historyRange(query.start,query.end);
    const source = await archiveSource(actor,bindings.alarmArchive.ref);
    return fetchAlarmHistory(request,actor,source,range);
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
  async function historySources(actor) {
    return (await sources(actor)).filter(source => source.history).map(archiveBinding);
  }
  async function resolveHistory(actor, ref) {
    const found = (await historySources(actor)).find(source => source.ref === ref);
    if (!found) throw new ClientError(403,'历史数据来源未获授权、实例已变化或不支持历史查询。');
    return found;
  }
  // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
  return {directory,points,resolve,read,history,historySources,resolveHistory,alarmArchiveSources,resolveArchive,alarmHistory,sources};
  // end
// end
  // end
  // end
  // end
}
// end
