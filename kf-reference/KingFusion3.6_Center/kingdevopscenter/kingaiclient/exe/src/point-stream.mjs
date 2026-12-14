// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
import {randomUUID} from 'node:crypto';
import {readPressure, readVariableSamples} from './native-data.mjs';

export const pointStreamType = 'application/x-ndjson';

function pointRows(payload) {
  if (typeof payload === 'string') payload = JSON.parse(payload);
  if (!Array.isArray(payload) && payload && Object.hasOwn(payload,'data')) {
    if (payload.errorCode != null && payload.errorCode !== 0) throw Error('读取首批点值失败');
    payload = payload.data;
    if (typeof payload === 'string') payload = JSON.parse(payload);
  }
  if (!Array.isArray(payload)) throw Error('点值记录格式有误');
  return payload;
}

// A socket belongs to one authorized browser stream and one frozen source/batch.
function pointBatch(WebSocket, token, source, points, pressure, notify) {
  let socket, deadline, heartbeat, confirmed = false, closed = false;
  let problem = '正在连接实时点位。';
  const samples = Object.create(null);
  let initialPending = true;
  let seenPong = true;
  const tags = [...new Set(points.map(point => point.tag))];
  function stopSocket() {
    clearTimeout(deadline);
    clearInterval(heartbeat);
    const previous = socket;
    socket = undefined;
    if (previous?.terminate) previous.terminate();
    else previous?.close();
  }
  function fail(message) {
    stopSocket();
    confirmed = false;
    initialPending = false;
    problem = message;
    notify();
  }
  function connect() {
    if (socket || closed) return;
    const requestId = randomUUID();
    let connection;
    try {
      connection = WebSocket.prototype.terminate
        ? new WebSocket(source.url,{handshakeTimeout:5000,maxPayload:4*1024*1024}) : new WebSocket(source.url);
    } catch { fail('无法建立实时点位连接，正在重试。'); return; }
    socket = connection;
    deadline = setTimeout(() => fail('实时点位订阅超时，正在重连。'),10000);
    connection.addEventListener('open',() => {
      if (socket !== connection) return;
      connection.send(JSON.stringify({requestId,requestType:1,subscribeFlag:1,
        datasourcename:source.dataSourceName,apiId:requestId,token,tag:tags}));
      seenPong = true;
      heartbeat = setInterval(() => {
        if (!seenPong) return fail('实时点位连接中断，正在重连。');
        seenPong = false;
        connection.send('ping');
      },10000);
    });
    connection.addEventListener('message',event => {
      if (socket !== connection) return;
      try {
        if (event.data === 'pang') { seenPong = true; return; }
        const packet = JSON.parse(event.data);
        const initial = packet?.requestId === requestId;
        if (initial && packet.errorCode !== 0) return fail('KF 数据源拒绝了点位订阅，正在重试。');
        const data = initial ? packet.data : packet;
        if (data?.dataType !== 0 || (source.appName && data.appName !== source.appName) ||
            data.dataSourceName !== source.dataSourceName || (!initial && !confirmed)) return;
        const rows = pointRows(initial ? data.firstData : data.data);
        const changedTags = new Set(rows.map(row => row.N));
        const changed = initial && !confirmed ? points : points.filter(point => changedTags.has(point.tag));
        const reply = {errorCode:0,data:rows};
        if (pressure && changed.length) {
          try { samples.point = readPressure(reply,points[0],source.offset || '+08:00'); }
          catch { samples.point = null; }
        } else if (!pressure) Object.assign(samples,readVariableSamples(reply,changed,source.offset || '+08:00'));
        if (Array.isArray(data.tag_err)) {
          const rejected = new Set(data.tag_err);
          for (const point of points) if (rejected.has(point.tag)) {
            if (pressure) samples.point = null;
            else samples[point.alias] = {value:null,error:'KF 来源未接受该点位订阅。'};
          }
        }
        confirmed = true;
        initialPending = false;
        clearTimeout(deadline);
        problem = '';
        notify();
      } catch { fail('KF 点位数据格式异常，正在重新订阅。'); }
    });
    connection.addEventListener('error',() => { if (socket === connection) fail('实时点位连接失败，正在重连。'); });
    connection.addEventListener('close',() => { if (socket === connection) fail('实时点位连接中断，正在重连。'); });
  }
  return {
    connect,
    get waitingForFirstPacket() { return initialPending; },
    get connected() { return confirmed; },
    close() {
      closed = true;
      // KF drops all tags for this client when its dedicated connection closes.
      stopSocket();
    },
    apply(snapshot, problems) {
      if (problem) problems.add(problem);
      if (pressure) {
        snapshot.point = confirmed ? samples.point : null;
        if (!snapshot.point) snapshot.pointError = problem || '缺少有效的点位样本。';
      } else {
        for (const point of points) snapshot.variables[point.alias] = confirmed ? samples[point.alias] :
          {value:null,error:problem,sourceTime:samples[point.alias]?.sourceTime};
      }
    },
  };
}

export async function servePointStream(res, read) {
  if (res.destroyed || res.writableEnded) return;
  const batches = new Map();
  let retained, base, timer, stopped = false, blocked = false, queued = false;
  let previousFrame, lastWrite = 0;
  function close() {
    stopped = true;
    clearTimeout(timer);
    for (const batch of batches.values()) batch.close();
    batches.clear();
  }
  res.once('close',close);
  function send() {
    if (!base || stopped || blocked) return;
    if (previousFrame === undefined && [...batches.values()].some(batch=>batch.waitingForFirstPacket)) return;
    const snapshot = {...base,variables:Object.assign(Object.create(null),base.variables)};
    const problems = new Set(base.pointConnection ? [base.pointConnection] : []);
    for (const batch of batches.values()) batch.apply(snapshot,problems);
    snapshot.pointConnection = [...problems].join(' ');
    const frame = JSON.stringify(snapshot);
    const changed = previousFrame !== frame;
    if (!changed && Date.now()-lastWrite < 8000) return;
    previousFrame = frame;
    lastWrite = Date.now();
    if (!res.write((changed ? frame : '')+'\n')) {
      blocked = true;
      res.once('drain',() => { blocked = false; if (queued) { queued = false; send(); } });
    }
  }
  function notify() {
    if (blocked) queued = true;
    else send();
  }
  function track(WebSocket,token,source,points,pressure = false) {
    if (stopped) return;
    // modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
    const key = JSON.stringify([source,points.map(p=>[p.alias,p.tag]),pressure,token]);
// end
    retained.add(key);
    if (!batches.has(key)) batches.set(key,pointBatch(WebSocket,token,source,points,pressure,notify));
    batches.get(key).connect();
  }
  async function refresh() {
    retained = new Set();
    try {
      const current = await read(track);
      if (stopped) return;
      for (const [key,batch] of batches) if (!retained.has(key)) { batch.close(); batches.delete(key); }
      base = current;
      if (!res.headersSent) res.writeHead(200,{'Content-Type':pointStreamType,'Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'});
      notify();
      // Renew authorization, refresh the existing alarm cache and retry failed sources.
      // A healthy point subscription stays open and delivers changes immediately.
      const retrying = [...batches.values()].some(batch=>!batch.connected);
      const hasAlarmSource = current.alarmSources ? current.alarmSources.length > 0 : !current.alarmError || current.events?.length > 0;
      timer = setTimeout(refresh,retrying || hasAlarmSource ? 2500 : 10000);
    } catch (error) {
      close();
      if (!res.headersSent) throw error;
      res.end(JSON.stringify({streamError:error.status ? error.message : '实时数据连接中断。',status:error.status || 503})+'\n');
    }
  }
  return refresh();
}
// end
