// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import {provide,inject,unref} from 'vue';
// end
import {computed,onMounted,onBeforeUnmount,shallowRef} from 'vue';

// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
const snapshot = shallowRef(null);
// end
let consumers = 0;
function update() {
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  snapshot.value = window.__KF_STUDIO_PREVIEW__?.snapshot ?? null;
// end
}

// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
function useSnapshot() {
// end
  onMounted(() => {
    if (consumers++ === 0) window.addEventListener('kf-snapshot-change',update);
    update();
  });
  onBeforeUnmount(() => {
    if (--consumers === 0) {
      window.removeEventListener('kf-snapshot-change',update);
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      snapshot.value = null;
// end
    }
  });
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  return snapshot;
}

// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
export { useSnapshot as useSceneSnapshot };
// end
export function usePoint(alias) {
  const current = useSnapshot();
  return computed(() => {
    const values = current.value?.variables;
    return values && Object.hasOwn(values, alias) ? values[alias] : null;
  });
}

// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
export function useAlarmTransitions(sourceId) {
  const current = useSnapshot();
  return computed(() => (current.value?.alarmTransitions || []).filter(row => sourceId === undefined || row.sourceId === sourceId));
}

// end
export function useAlarms(sourceId) {
  const current = useSnapshot();
  const selectRows = rows => (rows || []).filter(row => sourceId === undefined || row.sourceId === sourceId);
  const sourceErrors = computed(() => selectRows(current.value?.alarmSourceErrors));
  const events = computed(() => selectRows(current.value?.events));
  const alarmError = computed(() => {
    const data = current.value;
    if (!data) return '正在读取报警。';
    if (sourceId === undefined) return data.alarmError || '';
    if (!data.alarmSources?.some(source => source.sourceId === sourceId)) return '该实时报警源未加入工程。';
    return sourceErrors.value[0]?.error || '';
  });
  return {events, alarmError, sourceErrors};
// end
}
// end

// modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
import {defineComponent,h} from 'vue';

// modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
export function queryHistory(alias, start, end, sourceId) {
  return requestHistory('kf-variable-history', {alias, sourceId}, start, end);
}

export function queryAlarmHistory(start, end, sourceId) {
  return requestHistory('kf-alarm-history', {sourceId}, start, end);
}
// end

async function requestHistory(channel, params, start, end) {
  // end
  const snapshot = window.__KF_STUDIO_PREVIEW__?.snapshot;
  if (snapshot?.mode !== 'kf') throw Error('请连接真实 KF 后查询历史记录。');
  const time = input => input instanceof Date ? input.toISOString() : input;
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  const query = {channel,...params,start:time(start),end:time(end),revision:snapshot.releaseId,appId:snapshot.appId};
  // end
  return new Promise((resolve,reject) => {
    const {port1,port2} = new MessageChannel();
    const timeout = setTimeout(() => {
      port1.close();
      reject(Error('历史查询超时，请稍后重新查询。'));
    },22000);
    port1.onmessage = ({data}) => {
      clearTimeout(timeout);
      port1.close();
      if (data?.error) reject(Error(data.error));
      else resolve(data.result);
    };
    parent.postMessage(query,'*',[port2]);
  });
}

// modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
export function isGoodQuality(quality) {
  if (typeof quality === 'string' && quality.trim().toLowerCase() === 'good') return true;
  if (typeof quality !== 'number' && typeof quality !== 'string') return false;
  const code = Number(quality);
  return Number.isSafeInteger(code) && code >= 0 && (code & 192) === 192;
}

function goodSample(point) {
  return Number.isFinite(point.value) && isGoodQuality(point.quality);
}
// end

export const HistoryTrend = defineComponent({
  name:'HistoryTrend',
  props:{series:Object,label:String},
  setup(props) {
    return () => {
      const series = props.series;
      if (!series) return h('p',{role:'status'},'请选择时间范围并查询。');
      const valid = series.points.filter(goodSample);
      if (!valid.length) return h('p',{role:'status'},series.points.length ? '此时段没有可绘制的有效数值。' : '此时段没有历史记录。');
      const first = Date.parse(series.start), span = Date.parse(series.end) - first;
      const values = valid.map(point => point.value);
      const low = Math.min(...values), high = Math.max(...values);
      const left = 65, right = 630, top = 24, bottom = 166;
      const x = time => left + (Date.parse(time) - first) / span * (right-left);
      const y = value => low === high ? (top+bottom)/2 : bottom - (value-low)/(high-low)*(bottom-top);
      const paths = [], singles = [];
      let segment = [];
      function finishSegment() {
        if (segment.length === 1) singles.push(segment[0]);
        else if (segment.length) paths.push('M'+segment.map(p => p.join(',')).join(' L'));
        segment = [];
      }
      for (const point of series.points) {
        if (goodSample(point)) segment.push([x(point.time),y(point.value)]);
        else finishSegment();
      }
      finishSegment();
      const timeLabel = value => new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',
        hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date(value));
      const label = props.label || [series.alias,series.unit].filter(Boolean).join(' · ');
      const ticks = low === high ? [low] : [high,(high+low)/2,low];
      return h('svg',{viewBox:'0 0 644 204',width:'100%',role:'img','aria-label':label},[
        h('title',label), ...ticks.flatMap(tick => [
          h('line',{x1:left,x2:right,y1:y(tick),y2:y(tick),stroke:'#dce3ec'}),
          h('text',{x:left-7,y:y(tick)+4,'text-anchor':'end',fill:'#475569','font-size':12},String(Number(tick.toPrecision(5)))),
        ]),
        ...paths.map(d => h('path',{d,fill:'none',stroke:'#185adb','stroke-width':2})),
        ...singles.map(([cx,cy]) => h('circle',{cx,cy,r:2.5,fill:'#185adb'})),
        ...[[series.start,left,'start'],[series.end,right,'end']].map(([time,x,anchor]) =>
          h('text',{x,y:191,'text-anchor':anchor,fill:'#475569','font-size':12},timeLabel(time))),
      ]);
    };
  },
});
// end

// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
export function usePoints(aliases) {
  const current = useSnapshot();
  if (!Array.isArray(aliases) || aliases.some(alias => typeof alias !== 'string')) {
    throw new TypeError('请提供工程变量名数组。');
  }
  return computed(() => {
    const values = current.value?.variables || {};
    return Object.fromEntries(aliases.map(alias => [alias, Object.hasOwn(values, alias) ? values[alias] : null]));
  });
}

const pageNameKey=Symbol('kf-current-page');
export function provideCurrentPage(name) {
  const current=computed(()=>{
    const value=typeof name==='function' ? name() : unref(name);
    return typeof value==='string' ? value : '';
  });
  provide(pageNameKey,current);
  return current;
}
export function useCurrentPage() {
  return inject(pageNameKey,computed(()=>''));
}

export function useProjectContext() {
  const current = useSnapshot();
  return computed(() => ({
    projectId: current.value?.appId ?? null,
    instanceId: current.value?.instanceId ?? null,
    revision: current.value?.releaseId ?? null,
    name: current.value?.name ?? '',
    mode: current.value?.mode ?? null,
    variables: Object.keys(current.value?.variables || {}),
  }));
}

async function invokePublicOperation(operation, source, args) {
  const snapshot = window.__KF_STUDIO_PREVIEW__?.snapshot;
  if (snapshot?.mode !== 'kf') throw Error('请切换到真实 KF 以调用工程来源。');
  const {port1, port2} = new MessageChannel();
  try {
    return await new Promise((resolve, reject) => {
      const timer = operation==='accountDialog' ? undefined : setTimeout(() => reject(Error('KF 调用超时，请核对目标服务的实际结果。')), 25000);
      port1.onmessage = ({data}) => {
        clearTimeout(timer);
        if (data?.error) return reject(Error(data.error));
        resolve(data.result);
      };
      try {
        parent.postMessage({channel:'kf-public-operation', operation, source, args,
          revision:snapshot.releaseId, appId:snapshot.appId}, '*', [port2]);
      } catch (error) {
        clearTimeout(timer);
        reject(error);
      }
    });
  } finally {
    port1.close();
    port2.close();
  }
}

export const printTable = (title,rows)=>invokePublicOperation('printTable',null,{title,rows});
export const downloadTable = (filename,rows,sheetName='报表')=>invokePublicOperation('downloadTable',null,{filename,rows,sheetName});
export const changeMyPassword = ()=>invokePublicOperation('accountDialog',null,{action:'password'});
export const createRuntimeUser = (name,groupId=-1)=>invokePublicOperation('accountDialog',null,{action:'create',name,groupId});
export const resetRuntimePassword = (id,name)=>invokePublicOperation('accountDialog',null,{action:'reset',id,name});
export const manageDirectory = (kind,action,options={})=>invokePublicOperation('manageDirectory',null,{...options,kind,action});
export const getProjectAccess = ()=>invokePublicOperation('projectAccess',null,{});
export const listIdentityDirectory = kind=>invokePublicOperation('identityDirectory',null,{kind});
export const logout = ()=>invokePublicOperation('logout',null,{});
// modified by jinlong.feng at 2026-12-11 专用数据源与终端能力
export const getTerminalInbox = () => invokePublicOperation('terminalInbox',null,{});
export const sendTerminalMessage = (recipientId,text) =>
  invokePublicOperation('terminalSend',null,{recipientId,text});
// end
export const getClientCount = ()=>invokePublicOperation('onlineCount',null,{});
export const getAppLoginHistory = (limit=20)=>invokePublicOperation('appLoginHistory',null,{limit});
export const getLoginHistory = (limit=20)=>invokePublicOperation('loginHistory',null,{limit});
export const getCurrentUser = ()=>invokePublicOperation('currentUser',null,{});

// A channel belongs to the Vue application inside this frame. Disposing a page removes its listener.
const pageBus = new EventTarget();
export function usePageMessage(topic,listener) {
  if (typeof topic !== 'string' || !topic || typeof listener !== 'function') throw new TypeError('请指定消息主题和处理函数。');
  const handle = event=>listener(event.detail);
  onMounted(()=>pageBus.addEventListener(topic,handle));
  onBeforeUnmount(()=>pageBus.removeEventListener(topic,handle));
}
export function sendPageMessage(topic,payload) {
  if (typeof topic !== 'string' || !topic) throw new TypeError('请指定消息主题。');
  pageBus.dispatchEvent(new CustomEvent(topic,{detail:payload}));
}

export const projectFiles = Object.freeze({
  async upload(path,file,version) {
    if (!(file instanceof Blob) || file.size>256*1024) throw Error('文件最多 256 KiB。');
    const bytes=new Uint8Array(await file.arrayBuffer());
    let binary='';
    for (let offset=0;offset<bytes.length;offset+=8192) binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
    return invokePublicOperation('uploadProjectFile',null,{path,version,base64:btoa(binary)});
  },
  async readBlob(path) {
    const result=await invokePublicOperation('files',null,{action:'blob',path});
    return new Blob([Uint8Array.from(atob(result.base64),ch=>ch.charCodeAt(0))],{type:result.mime});
  },
  find:(name,path='')=>invokePublicOperation('files',null,{action:'find',name,path}),
  async importText(path,file,version) {
    if (!(file instanceof Blob) || file.size>24*1024) throw Error('请选择 24 KiB 以内的文本文件。');
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    return invokePublicOperation('files',null,{action:'write',path,text,version});
  },
  download:path=>invokePublicOperation('downloadProjectFile',null,{path}),
  list:(path='')=>invokePublicOperation('files',null,{action:'list',path}),
  stat:path=>invokePublicOperation('files',null,{action:'stat',path}),
  read:path=>invokePublicOperation('files',null,{action:'read',path}),
  write:(path,text,version)=>invokePublicOperation('files',null,{action:'write',path,text,version}),
  mkdir:path=>invokePublicOperation('files',null,{action:'mkdir',path}),
  copy:(path,to,version)=>invokePublicOperation('files',null,{action:'copy',path,to,version}),
  move:(path,to,version)=>invokePublicOperation('files',null,{action:'move',path,to,version}),
  remove:(path,version)=>invokePublicOperation('files',null,{action:'remove',path,version}),
});

export function changeSqlRow(source,table,action,{values={},where={},apply=false}={}) {
  return invokePublicOperation('changeSqlRow',source,{table,action,where,values,apply});
}

export function useSound() {
  let context, source, generation=0;
  function stop() {
    generation++;
    if (source) {try {source.stop();} catch {} source.disconnect();source=null;}
    if (context) {void context.close().catch(()=>{});context=null;}
  }
  onBeforeUnmount(stop);
  async function play(file,{loop=false}={}) {
    stop();
    const active=generation;
    if (typeof AudioContext!=='function') throw Error('当前浏览器没有音频播放能力。');
    const audio=new AudioContext();
    context=audio;
    try {
      await audio.resume();
      const asset=typeof file==='string' ? await projectFiles.readBlob(file) : file;
      if (!(asset instanceof Blob) || asset.size>2*1024*1024) throw Error('请选择不超过 2 MiB 的音频文件。');
      const buffer=await audio.decodeAudioData(await asset.arrayBuffer());
      if (generation!==active) return;
      const node=audio.createBufferSource();
      source=node;node.buffer=buffer;node.loop=loop===true;node.connect(audio.destination);
      node.onended=()=>{if(generation===active)stop()};
      node.start();
    } catch (error) {
      if (generation!==active) return;
      stop();throw error;
    }
  }
  return {play,stop};
}

export function querySql(source, sql, params = []) {
  return invokePublicOperation('querySql', source, {sql, params});
}

export function callCalculation(app, script, input = {}) {
  return invokePublicOperation('callCalculation', app, {script, input});
}
// end

// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
async function pointCommand(operation,source,alias,options) {
  if (window.__KF_STUDIO_PREVIEW__?.snapshot?.mode === 'fixture') {
    if (options.apply === true) throw Error('请先切换到真实 KF。');
    if (!Object.hasOwn(window.__KF_STUDIO_PREVIEW__.snapshot.variables || {},alias)) throw Error('找不到工程变量。');
    return {simulated:true,operation,aliases:[alias]};
  }
  return invokePublicOperation(operation,source,{...options,aliases:[alias]});
}
// modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
export const writePoint=(source,alias,value,{apply=false}={})=>pointCommand('writePoint',source,alias,{value,apply});
export function getSetpointPermission(source,alias) {
  if (window.__KF_STUDIO_PREVIEW__?.snapshot?.mode==='fixture') return Promise.resolve({allowed:false,role:'巡检员'});
  return invokePublicOperation('setpointPermission',source,{aliases:[alias]});
}
// end
export const writeField=(source,alias,field,value,{apply=false}={})=>pointCommand('writeField',source,alias,{value,field,apply});
export const acknowledgePointAlarm=(source,alias,remark='',{apply=false}={})=>pointCommand('acknowledgePointAlarm',source,alias,{remark,apply});
export const historyAtTimes=(source,aliases,times,mode=0)=>invokePublicOperation('historyAtTimes',source,{aliases,times:times.map(t=>new Date(t).toISOString()),mode});

export const changeRedis = (source,command,args,{apply=false}={})=>invokePublicOperation('changeRedis',source,{command,arguments:args,apply});
export const changeMongo = (source,collection,action,id,{values={},objectId=false,apply=false}={})=>invokePublicOperation('changeMongo',source,{collection,action,id,values,objectId,apply});
export const queryRedis = (source,command,keys)=>invokePublicOperation('queryRedis',source,{command,keys});
export const queryDocuments = (source,collection,filter={},limit=100)=>invokePublicOperation('queryDocuments',source,{collection,filter,limit});
export const appendHistory = (source,alias,records,{apply=false}={})=>invokePublicOperation('appendHistory',source,{aliases:[alias],records,apply});
export const mqttDeviceDirectory = (source,kind='devices')=>invokePublicOperation('mqttDeviceDirectory',source,{kind});
export const changeMqttDevice = (source,action,input,{apply=false}={})=>invokePublicOperation('changeMqttDevice',source,{action,input,apply});
export function queryHistoryByCount(source,aliases,start,count,options={}) {
  return invokePublicOperation('queryHistoryByCount',source,{...options,aliases,start:new Date(start).toISOString(),count});
}
// modified by jinlong.feng at 2026-12-11 岗位报警确认授权
export function getAlarmPermission(source) {
  if (window.__KF_STUDIO_PREVIEW__?.snapshot?.mode==='fixture') return Promise.resolve({allowed:false,role:'巡检员'});
  return invokePublicOperation('alarmPermission',source,{});
}
export const ackAlarmCondition = (source,eventId,remark='',{apply=false}={})=>invokePublicOperation('ackAlarmCondition',source,{eventId,remark,apply});
// end
export const deleteAlarmCondition = (source,eventId,{apply=false}={})=>invokePublicOperation('deleteAlarmCondition',source,{eventId,apply});
export function updateAlarmField(source,tag,field,expected,value,{apply=false}={}) {
  return invokePublicOperation('updateAlarmField',source,{tag,field,expected,value,apply});
}
export const readAlarmConfig = (source,filter={}) => invokePublicOperation('readAlarmConfig',source,filter);
export const listAlarmGroups = source => invokePublicOperation('listAlarmGroups',source,{});
export const readFields = (source,aliases,fields) => invokePublicOperation('readFields',source,{aliases,fields});
export const listHistoryGroups = source => invokePublicOperation('listHistoryGroups',source,{});
export const listHistoryTags = (source,groupId) => invokePublicOperation('listHistoryTags',source,{groupId});
export function queryRawHistory(source,aliases,start,end,options = {}) {
  return invokePublicOperation('queryRawHistory',source,{...options,aliases,start:new Date(start).toISOString(),end:new Date(end).toISOString()});
}
export function querySampledHistory(source,aliases,start,end,options) {
  return invokePublicOperation('querySampledHistory',source,{...options,aliases,start:new Date(start).toISOString(),end:new Date(end).toISOString()});
}
// end
