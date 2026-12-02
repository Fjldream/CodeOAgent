// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
import {createHash} from 'node:crypto';
import {ClientError} from '../src/project-store.mjs';
// modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
import {readVariableSamples} from '../src/native-data.mjs';
import {fetchHistory,historyDriver,historyRange} from './history.mjs';
// end

const identity = parts => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const conflict = message => new ClientError(409,message);

export function createVariableDirectory(settings,call,request = fetch) {
  async function sources(actor) {
    const [resources,definitions] = await Promise.all([
      call(actor.token,'/opscenter/api/v1/opsResourceData'),
      call(actor.token,'/api/dataSource/getAllDataSource'),
    ]);
    const node = resources.nodeResource?.find(item => item.nodeId === settings.nodeId && item.address === settings.nodeAddress);
    if (!node) return [];
    const definitionsById = new Map(definitions.filter(row =>
      // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
      historyDriver(row) || /工业数据源|KingIOServer|KingSCADA/i.test(row.type) &&
      // end
      (Array.isArray(row.config?.dataType) && row.config.dataType.some(type => ['1','实时'].includes(String(type))) ||
        !row.config?.dataType && /KingIO/i.test(row.config?.newWorkDateType || row.type))
    ).map(row => [row.guid,row]));
    const eligible = resources.appResource.filter(app => {
      const owners = resources.nodeProApp.filter(item => item.appPros?.some(a => a.appId === app.appId));
      return app.canOperate === true && Number(app.projectType) === 3 && definitionsById.has(app.projectId) &&
        owners.length === 1 && owners[0].nodeId === node.nodeId;
    });
    if (!eligible.length) return [];
    const projects = [...new Set(eligible.map(a => a.projectId))].map(projectId => ({projectId,projectType:3}));
    const permissions = await call(actor.token,'/api/project/permissions',{projects});
    const allowed = new Set(permissions.items.filter(p => p.hasProjectPermission === true && Number(p.projectType) === 3).map(p => p.projectId));
    return eligible.filter(a => allowed.has(a.projectId)).flatMap(app => {
      const port = Number(app.httpPort ?? app.port);
      if (!Number.isInteger(port) || port <= 0 || port > 65535 || !app.appName) return [];
      const definition = definitionsById.get(app.projectId);
      const upstream = definition.config?.engineeringId;
      const id = identity([app.projectId,app.appId,node.nodeId,app.appName,port,upstream || '']);
      // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
      const driver = historyDriver(definition);
      const realtime = !definition.config?.dataType || definition.config.dataType.some(type => ['1','实时'].includes(String(type)));
      return [{id,projectId:app.projectId,appId:app.appId,name:app.appName,projectName:definition.name,upstream,port,
        historyDriver:driver, realtime, history:Boolean(driver)}];
      // end
    });
  }
  async function points(actor,source) {
    const response = await call(actor.token,'/api/dataSource/getTagList?guid='+encodeURIComponent(source.projectId));
    let rows = response?.objectList ?? response;
    let directoryKind = '来源点表';
    if (!Array.isArray(rows) && source.upstream) {
      const projects = [{projectId:source.upstream,projectType:2}];
      const access = await call(actor.token,'/api/project/permissions',{projects});
      if (!access.items?.some(p => p.projectId === source.upstream && Number(p.projectType) === 2 && p.hasProjectPermission === true)) {
        throw conflict('来源未返回在线点表，当前账号也没有关联数采工程的目录权限。');
      }
      const saved = await call(actor.token,'/api/collect/variables?'+new URLSearchParams({projectId:source.upstream,groupId:'-1'}));
      if (Array.isArray(saved)) {
        directoryKind = '数采工程已保存点表';
        rows = saved.map(p => ({TagName:p.tagName,Group:p.tagGroupName || '默认组',DataType:p.TagDataType || p.tagDataType,
          TagDescription:p.description,Unit:p.unit,identity:[p.tagId,p.deviceId,p.regAddress]}));
      }
    }
    if (!Array.isArray(rows)) throw conflict('KF 暂未返回该数据源的点表，请核对上游实例和变量目录。');
    const list = new Map(), tagCounts = new Map();
    for (const row of rows) {
      if (typeof row.TagName !== 'string' || !row.TagName.trim()) continue;
      const tag = row.TagName, group = String(row.Group || '未分组');
      const ref = identity([source.id,tag,group]);
      tagCounts.set(tag,(tagCounts.get(tag) || 0)+1);
      if (list.has(ref)) throw conflict('点表中存在同组同名的重复记录：'+group+' / '+tag);
      list.set(ref,{ref,sourceId:source.id,source:source.name,appId:source.appId,projectId:source.projectId,
        // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
        group,tag,directoryKind,...(source.history && {history:true}),label:String(row.TagDescription || tag),type:String(row.DataType ?? ''),unit:String(row.Unit ?? '')});
        // end
    }
    return [...list.values()].map(point => tagCounts.get(point.tag) > 1 ? {...point,ambiguous:true} : point);
  }
  async function directory(actor,id) {
    const list = await sources(actor);
    // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
    if (!id) return list.map(({port,upstream,historyDriver,...meta}) => meta);
    // end
    const source = list.find(item => item.id === id);
    if (!source) throw new ClientError(403,'当前账号无权读取该数据源或实例已变化。');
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
      const alias = typeof entry.alias === 'string' ? entry.alias.trim().normalize('NFC') : '';
      if (!alias || alias.length > 128 || /[\u0000-\u001f]/u.test(alias)) throw new ClientError(400,'变量名须为 1–128 个可显示字符。');
      const key = alias.toLowerCase();
      if (aliases.has(key)) throw conflict('工程变量名冲突：'+alias);
      if (refs.has(pointKey(point))) throw conflict('来源点已重复添加：'+point.tag);
      aliases.add(key); refs.add(pointKey(point)); resolved.push({...point,alias});
    }
    return resolved;
  }
  async function read(actor,variables) {
    const values = Object.create(null);
    if (!variables.length) return values;
    const allowed = new Map((await sources(actor)).map(row => [row.id,row]));
    const groups = new Map();
    for (const point of variables) {
      if (!allowed.has(point.sourceId)) throw new ClientError(403,'工程变量来源已撤权或实例已变化。');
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
  async function history(actor, bindings, {alias,start,end}) {
    const range = historyRange(start,end);
    const point = bindings.variables?.find(entry => entry.alias === alias);
    if (!point) throw new ClientError(404,'当前工程版本未绑定此变量。');
    const source = (await sources(actor)).find(entry => entry.id === point.sourceId);
    if (!source) throw new ClientError(403,'历史变量来源已撤权或实例已变化。');
    const points = await fetchHistory(request,actor,source,point,range);
    return {alias,unit:point.unit || '',...range,points};
  }
  return {directory,resolve,read,history};
  // end
}
// end
