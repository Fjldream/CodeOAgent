// modified by jinlong.feng at 2026-12-03 智能客户端首轮规划与交稿核验
import {buildPreviewDocument} from './preview-build.js';
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
import {pointNamesInFile,projectPageLayout,mountedVueFiles} from './variable-usage.js';
// end
import probe from './delivery-probe.js?raw';

// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
function alarmLayoutSamples(sources, start, end, history, failedSourceId) {
  const input = sources.filter(source => source[history ? 'alarmArchive' : 'liveAlarm']).slice(0,2);
  const count = history ? 18 : 4;
  const events = [];
  for (let i = 0; input.length && i < count; i++) {
    const source = input[i % input.length];
    if (source.appId === failedSourceId) continue;
    const eventCode = history ? [0,2,3][Math.floor(i/input.length) % 3] : (i >= input.length ? 2 : 0);
    const eventTime = new Date(start + Math.floor((end-start)*(i+1)/(count+1))).toISOString();
    const onset = new Date(Math.max(start,Date.parse(eventTime)-65000)).toISOString();
    const point = (history ? 'ArchiveValve' : 'LiveSensor') + (i+1) + '_Utilities_NorthWing_CompressorStation_DischargePressure_HighLimit';
    events.push({id:source.appId + '/' + point, sourceId:source.appId, source:source.source, point,
      eventType:['发生','确认','恢复','删除'][eventCode], eventCode, onset, eventTime,
      recovery:eventCode === 2 ? eventTime : null, alarmType:'HI', description:'公用工程压缩机排气压力超过上限，请核对现场联锁状态。'});
  }
  return events;
}
// end

// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
// modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
export async function reviewDelivery(files, changed, bindings, tasks, signal, original = {}, selectedInstance, visualReview=false) {
// end
// end
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
  const layout = projectPageLayout(files);
  // modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
  if (!layout.pages || layout.pages.length === 1) return reviewPage(files,changed,bindings,tasks,signal,original,selectedInstance,visualReview);
  // end
  const findings = [], notes = [];
  const catalogue = files[layout.registry], [start,end] = layout.defaultRange;
  for (const page of layout.pages) {
    const owners = mountedVueFiles(files,page.file);
    const pageTasks = tasks.filter(task => owners.has(task.file));
    if (page.id !== layout.defaultId && !pageTasks.length && !changed.some(file => owners.has(file) || /^(?:src\/(?:styles|layouts|router)\/)/.test(file))) continue;
    const candidate = {...files,[layout.registry]:catalogue.slice(0,start)+JSON.stringify(page.id)+catalogue.slice(end)};
    // modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
    const report = await reviewPage(candidate,changed,bindings,pageTasks,signal,original,owners.has(selectedInstance?.file) ? selectedInstance : undefined,visualReview);
    // end
    findings.push(...report.findings);
    notes.push(...report.notes);
    if (findings.length) break;
  }
  return {findings,notes};
}

// modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
async function reviewPage(files, changed, bindings, tasks, signal, original, selectedInstance, visualReview) {
// end
  // end
  signal.throwIfAborted();
  const aliases = new Set((bindings.variables || []).map(point=>point.alias));
  const findings = [];
  for (const file of changed) {
    if (!/\.(?:vue|js)$/.test(file)) continue;
    const prior = Object.hasOwn(original,file) ? pointNamesInFile(original,file) : [];
    for (const alias of pointNamesInFile(files,file)) {
      if (!aliases.has(alias) && !prior.includes(alias)) findings.push({file,message:'工程变量「'+alias+'」未登记，请核对当前绑定。'});
    }
  }
  if (findings.length) return {findings,notes:[]};
  const id = [...crypto.getRandomValues(new Uint32Array(4))].join('-');
  const now = new Date().toISOString();
  const sources = bindings.dataSources || [];
  const snapshot = {mode:'kf',name:'候选画面检查',appId:id,releaseId:id,point:null,events:[],alarmSourceErrors:[],
    alarmSources:sources.filter(s=>s.liveAlarm).map(s=>({source:s.source,sourceId:s.appId})),
    variables:Object.fromEntries((bindings.variables||[]).map(p=>[p.alias,{...p,value:0,quality:192,sourceTime:now}]))};
  const candidate = buildPreviewDocument(files,id,bindings,snapshot,true);
  if (candidate.issues.length) return {findings:candidate.issues,notes:[]};
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox','allow-scripts');
  frame.setAttribute('aria-hidden','true');
  frame.tabIndex = -1;
  frame.style.cssText='position:fixed;left:-10000px;top:0;width:390px;height:780px;border:0;pointer-events:none';
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  const taskForCard = selectedInstance && tasks.find(task => task.file === selectedInstance.file);
  const selectedCard = taskForCard && {
    file:selectedInstance.file, elementId:selectedInstance.regionElementId || selectedInstance.elementId,
    guard:selectedInstance.guardExpression || '', aliases:taskForCard.aliases || [],
    windowMs:taskForCard.windowMs, reads:taskForCard.reads || [],
  };
  const liveFiles = (tasks || []).filter(t=>t.data==='realtime' || t.reads?.includes('realtime') ||
    t.data==='history' && /\busePoint\s*\(/.test(files[t.file] || '')).map(t=>t.file);
  // end
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  const historyTasks = (tasks || []).filter(t=>t.rawTrend || t.data==='history' || t.reads?.includes('history'));
  const checkAlarms = selectedCard?.reads.some(read => read === 'liveAlarm' || read === 'alarmHistory');
  const liveSources = sources.filter(source => source.liveAlarm).slice(0,2);
  const archiveSources = sources.filter(source => source.alarmArchive).slice(0,2);
  let partialAlarms = false;
  const sourceError = source => ({sourceId:source.appId,source:source.source,
    error:'SourceArchive_NorthUtility_RedundantConnector_ConnectionTimeout · 备用节点读取超时，请检查数据源连接。'});
  let historyRequestIndex = 0;
  // end
  // end
  let historyRequested=false;
  return new Promise((resolve,reject)=>{
    function done(value,error) {
      clearTimeout(deadline);
      window.removeEventListener('message',receive);
      signal.removeEventListener('abort',abort);
      frame.remove();
      if (error) reject(error); else resolve(value);
    }
    const abort = () => done(null,signal.reason || Error('检查已取消'));
    const deadline = setTimeout(()=>done(null,Error('候选画面交付检查超时，原稿已保留。')),checkAlarms ? 18000 : 10000);
    function receive(event) {
      if (event.source!==frame.contentWindow) return;
      const msg=event.data;
      // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
      if (checkAlarms && msg?.channel === 'kf-review-alarm-phase' && msg.id === id && event.ports[0]) {
        partialAlarms = msg.partial === true;
        const failed = partialAlarms && liveSources.length > 1 ? liveSources.at(-1) : null;
        event.ports[0].postMessage({
          events:alarmLayoutSamples(sources,Date.now()-3600000,Date.now(),false,failed?.appId),
          sourceErrors:failed ? [sourceError(failed)] : [],
        });
        event.ports[0].close();
        return;
      }
      // end
      if (msg?.channel==='kf-vue-preview' && msg.buildId===id) {
        // modified by jinlong.feng at 2026-12-11 智能客户端改稿同轮自修复
        if (msg.event==='error') return done({findings:[{file:msg.data?.file,line:msg.data?.line,message:String(msg.data?.message||'页面运行失败')}],notes:[]});
        // end
        if (msg.event==='ready') {
          frame.contentWindow.postMessage({channel:'kf-start-delivery-review',id,liveFiles,
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
            // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
            // modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
            historyTasks,selectedCard,visualReview},'*');
            // end
            // end
            // end
        }
      }
      if (msg?.channel==='kf-delivery-review' && msg.id===id && Array.isArray(msg.findings) && Array.isArray(msg.notes)) {
        const notes=msg.notes.filter(v=>typeof v==='string').slice(0,6);
        if (!historyRequested && notes.includes('已核对历史零值及断线')) return;
        done({findings:[...findings,...msg.findings.filter(f=>f && typeof f.file==='string' && typeof f.message==='string')],notes});
      }
      if (!['kf-variable-history','kf-alarm-history'].includes(msg?.channel) || !event.ports[0]) return;
      const port=event.ports[0], start=Date.parse(msg.start), end=Date.parse(msg.end);
      const history=msg.channel==='kf-variable-history', capability=history?'history':'alarmArchive';
      const validSource=!msg.sourceId || sources.some(s=>s.appId===msg.sourceId && s[capability]);
      if (!Number.isFinite(start)||!Number.isFinite(end)||end<=start||!validSource||history&&!aliases.has(msg.alias)) {
        const message='查询使用了未登记的变量、来源或无效时间范围。';
        findings.push({file:tasks?.find(t=>t.data===(history?'history':'alarmHistory'))?.file||'src/App.vue',message});
        port.postMessage({error:message});
      } else {
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        const sampleOffset = history && selectedCard ? ++historyRequestIndex : 0;
        const points=[27.25+sampleOffset,0,765.125,null,63.5+sampleOffset].map((value,i)=>({time:new Date(start+(end-start)*(i+1)/6).toISOString(),value,quality:i===2?0:192}));
        const matchesCard = !selectedCard || ((!selectedCard.aliases.length || selectedCard.aliases.includes(msg.alias)) &&
          (!selectedCard.windowMs || Math.abs(end-start-selectedCard.windowMs) <= 1000));
        // end
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        if (history && matchesCard) {
        // end
          historyRequested=true;
          frame.contentWindow.postMessage({channel:'kf-review-history-samples',id,points},'*');
        }
        // end
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        const failedArchive = partialAlarms && archiveSources.length > 1 ? archiveSources.at(-1) : null;
        const requested = value => !msg.sourceId || value.sourceId === msg.sourceId;
        const events = !history && checkAlarms ? alarmLayoutSamples(sources,start,end,true,failedArchive?.appId).filter(requested) : [];
        const sourceErrors = !history && failedArchive ? [sourceError(failedArchive)].filter(requested) : [];
        port.postMessage({result:{start:msg.start,end:msg.end,alias:msg.alias,points,events,
          sources:!history && checkAlarms ? archiveSources.map(s=>({source:s.source,sourceId:s.appId})).filter(requested) : [],sourceErrors}});
        // end
      }
      port.close();
    }
    window.addEventListener('message',receive);
    signal.addEventListener('abort',abort,{once:true});
    // Install the listener before the compiled module starts, including cached module loads.
    frame.srcdoc=candidate.html.replace('<div id="app">',()=>'<script>'+probe+'<'+ '/script><div id="app">');
    document.body.append(frame);
  });
}
// end
