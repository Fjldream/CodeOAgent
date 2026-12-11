// modified by jinlong.feng at 2026-12-02 智能客户端现场接入
import { createHash, randomUUID } from 'node:crypto';
import { readAlarms, readPressure } from '../src/native-data.mjs';
import { ClientError } from '../src/project-store.mjs';

export function fieldReader(config, WebSocket, call) {
  const streams = new Map();
  const source = config.sources;
  // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
  async function permit(token, sources = [source.point, source.alarm, source.events]) {
  // end
    const projects = sources.map(({projectId,projectType}) => ({projectId,projectType}));
    const [permissions, resources] = await Promise.all([
      call(token, '/api/project/permissions', {projects}),
      call(token, '/opscenter/api/v1/opsResourceData'),
    ]);
    for (const target of sources) {
      if (!permissions.items?.some(p => p.projectId === target.projectId && Number(p.projectType) === target.projectType && p.hasProjectPermission === true)) {
        throw new ClientError(403,'当前账号没有绑定来源工程的权限。');
      }
      const app = resources.appResource?.filter(a => a.appId === target.appId && a.projectId === target.projectId && a.canOperate === true);
      const nodes = resources.nodeProApp?.filter(n => n.appPros?.some(a => a.appId === target.appId));
      const host = resources.nodeResource?.find(n => n.nodeId === nodes?.[0]?.nodeId);
      if (app?.length !== 1 || nodes?.length !== 1 || host?.address !== config.nodeAddress || Number(app[0].httpPort ?? app[0].port) !== target.port) {
        throw new ClientError(409,'目标 App 的权限、节点或端口与绑定记录不符。');
      }
    }
  }
  function subscription(token) {
    const key = createHash('sha256').update(token).digest('hex');
    let entry = streams.get(key);
    if (!entry) {
      if (streams.size >= 128) throw new ClientError(503,'当前运行订阅已满。');
      const connection = new WebSocket('ws://127.0.0.1:' + source.events.port + '/', {handshakeTimeout:4000, maxPayload:1048576});
      entry = {connection, rows:[], ready:false, problem:'报警订阅正在连接。'};
      streams.set(key,entry);
      const id = randomUUID();
      connection.on('open', () => connection.send(JSON.stringify({datasourcename:source.events.name,token,requestId:id,requestType:2,subscribeFlag:1})));
      connection.on('message', bytes => {
        try {
          const packet = JSON.parse(bytes);
          const first = packet.requestId === id && packet.errorCode === 0;
          const data = first ? packet.data : packet;
          if (data?.appName !== source.events.name || data.dataSourceName !== source.events.name || data.dataType !== 1) return;
          if (first) { entry.ready = true; entry.problem = ''; }
          const rows = first ? data.firstData : data.data;
          if (entry.ready && Array.isArray(rows)) entry.rows = entry.rows.concat(rows).slice(-1024);
        } catch { entry.problem = '事件源返回格式无法识别。'; }
      });
      connection.on('error', () => { entry.problem = '报警事件源连接失败。'; });
      connection.on('close', () => { clearTimeout(entry.timer); if (streams.get(key) === entry) streams.delete(key); });
    }
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => { entry.connection.terminate(); },45000);
    entry.timer.unref();
    return entry;
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
  async function pointValue(token, binding, track) {
    if (track) {
      track(WebSocket,token,{url:'ws://127.0.0.1:'+source.point.port+'/',appName:source.point.name,
        dataSourceName:source.point.projectName || source.point.name},[binding],true);
      return null;
    }
// end
    const response = await fetch('http://127.0.0.1:' + source.point.port + '/api/v2/realtimedata', {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(4500),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',datasourcename:encodeURIComponent(source.point.name)},
      body:JSON.stringify({tag:[binding.tag]}),
    });
    if (!response.ok) throw Error();
    return readPressure(await response.json(),binding,'+08:00');
  }
  function alarmEvents(token, binding) {
    const stream = subscription(token);
    return {events:readAlarms(stream.rows,binding,'+08:00'), ...(stream.problem && {alarmError:stream.problem})};
  }
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
  async function read(token, bindings, track) {
// end
    await permit(token);
    if (bindings.pressure.source !== source.point.name || bindings.alarm.serverId !== source.alarm.name) {
      throw new ClientError(409,'绑定来源与现场已配置的运行 App 不一致。');
    }
    const snapshot = {point:null, ...alarmEvents(token,bindings.alarm)};
    try { snapshot.point = await pointValue(token,bindings.pressure,track); }
    catch { snapshot.pointError = '点位暂不可读，请核对数据源和上游数采 App 的运行状态。'; }
    return snapshot;
  }
  return Object.assign(read, {permit, pointValue, alarmEvents});
  // end
}
// end
