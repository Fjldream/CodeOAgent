// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
const dataReads = ['realtime', 'history', 'liveAlarm', 'alarmHistory'];
const pathExpression = /^(?:\$|[\p{ID_Start}_$][\p{ID_Continue}$]*)(?:\.[\p{ID_Start}_$][\p{ID_Continue}$]*)*$/u;

export function validDataReads(reads) {
  return Array.isArray(reads) && reads.length <= dataReads.length && reads.every(read => dataReads.includes(read));
}

// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
const alarmWords = /报警|告警|警报|预警|越限事件|异常事件|alarms?/iu;
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
const visualTerms = /字重|字号|字体|颜色|配色|样式|排版|间距|位置|宽度|高度|圆角|加粗|放大|缩小|居中|对齐|背景色|[红橙黄绿青蓝紫黑白灰棕金银]色|#[a-f0-9]{3,8}\b|font|style|color|spacing/iu;
// Quoted old/new labels in a rename are display copy. Keep adjacent commands as data intent.
function dataClauses(text) {
  const literal = '[“「『"‘][^”」』"’\\n]{1,120}[”」』"’]';
  const rename = '(?:改(?:为|成)|换(?:为|成)|修改为|更名为|重命名为|改名为|设为)';
  const label = '(?:标题|文案|文字|标签|名称|按钮名)(?:文字|文本)?';
  const displayCopy = new RegExp('(?:'+label+'\\s*(?:(?:从|由)?\\s*'+literal+')?|'+literal+')\\s*'+rename+'\\s*'+literal,'gu');
  return text.replace(displayCopy,'文字样式').split(/[，,。；;\n]|并且|同时/u);
}
// end
function presentationOnly(clause) {
  return visualTerms.test(clause) && !/(?:另外|同时|并|还要|再)?(?:接入|绑定|查询|查出|改用|订阅|接上|读取|增加|新增|添加|补上)(?!原有样式)/u.test(clause) &&
    !/(?:另|再|还|并)(?:显示|展示|查看|绘制)|趋势看|查看最近|拉取/iu.test(clause);
}
const carryEarlier = /(?:上次|刚才|前面|上一(?:个|张|次|轮|条)|之前)(?:说的|提到的|那(?:个|样|些)|相同|一样|的.{0,5}做法)|(?:继续|接着)(?:做|处理|上一步|上次的|上面说的)(?:吧|一下|那项)?[。！]?$|^(?:继续|接着做|这张也一样|这张也照做)[吧。！]?$/u;
const quantity = {一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10};
const units = {分钟:60000,小时:3600000,天:86400000};
const alarmChoice = {kind:'choice', key:'本次要接入哪种报警？', options:['实时报警','历史报警','实时和历史报警'].map(label=>({label,detail:'',value:label}))};

function requestedData(text,pointNames) {
  const reads=new Set(), windows=new Set();
  let alarmMention=false;
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
  for (const clause of dataClauses(text)) {
  // end
    if (presentationOnly(clause) || /(?:保留|保持|维持|沿用原|不要|不(?:修改|调整|需要|动|改|加|接))/u.test(clause)) continue;
    const alarm=alarmWords.test(clause);
    const historical= /趋势|走势|曲线|时序|历史(?:点值|采样|数据|记录)|queryHistory|trend|history chart/iu.test(clause);
    if (historical && (!alarm || /趋势|曲线|queryHistory|trend/iu.test(clause))) {
      reads.add('history');
      for (const m of clause.matchAll(/(?:最近|近|过去)\s*(\d+(?:\.\d+)?|[一二两三四五六七八九十])\s*(?:个)?(分钟|小时|天)/gu)) {
        const ms=(quantity[m[1]]||Number(m[1]))*units[m[2]];
        if (ms>0&&Number.isSafeInteger(ms)) windows.add(ms);
      }
    }
    if (alarm) {
      alarmMention=true;
      if (/(?:实时|当前|活动|订阅|正在|发生和恢复|发生与恢复|live|active|useAlarms)/iu.test(clause)) reads.add('liveAlarm');
      if (/(?:历史|归档|昨天|昨日|过去|上周|history|archiv)/iu.test(clause)) reads.add('alarmHistory');
    }
    const display=/(?:显示|展示|读取|接入|绑定|监测|display|show|read|bind)\s*(?:点位|变量)?\s*[“「"'`]?(.+)/iu.exec(clause);
    const mentionsPoint=pointNames.some(name=>clause.toLowerCase().includes(name.toLowerCase()));
    if ((!alarm && /实时|当前(?:值|读数)|点值|读数|绑点|usePoint|real.?time|reading/iu.test(clause)) ||
        (mentionsPoint && !historical && !alarm) ||
        (pointNames.some(name=>display?.[1].toLowerCase().startsWith(name.toLowerCase())) &&
        (!historical || /实时|当前值|当前读数|并(?:绘制|查看|显示|展示)?(?:趋势|曲线)/u.test(clause)))) reads.add('realtime');
  }
  return {reads,windows,alarmMention};
}

export function selectedReadContract(task, message, pointNames, history=[],decisions=[]) {
  const planned=new Set([...(task.reads||[]),...(task.sources||[]),...(task.data==='none'?[]:[task.data])]);
  const answers=decisions.filter(d=>d.kind==='choice' || d.kind==='point' && !d.picked).map(d=>
    d.kind==='choice' && d.key===alarmChoice.key && /(?:两种|两个|全部|都)(?:都)?(?:要|看|接|显示)/u.test(d.answer)
      ? '实时和历史报警' : d.answer);
  const customerText=[message,...answers].join('\n');
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
  const clauses=dataClauses(customerText).map(clause=>clause.trim()).filter(Boolean);
  // end
  const allPresentation = clauses.some(presentationOnly) && clauses.every(clause =>
    presentationOnly(clause) || /^(?:其余|其他)?(?:保留|维持|保持|不改|不动|不要动)/u.test(clause));
  if (allPresentation) return {reads:[]};
  let intent=requestedData(customerText,pointNames);
  if (carryEarlier.test(message) && (!intent.reads.size || intent.alarmMention)) {
    const previous=history.filter(turn=>turn.role==='user' && turn.text && turn.text!==message)
      .map(turn=>requestedData(turn.text,pointNames)).findLast(item=>item.reads.size || item.alarmMention);
    if (previous) {
      if (!intent.reads.size && !intent.alarmMention) intent=previous;
      else if (intent.alarmMention) {
        for (const read of previous.reads) if (read==='liveAlarm'||read==='alarmHistory') intent.reads.add(read);
      }
    }
  }
  // Business users often describe a measurement or a series without using either SDK name.
  // Accept the planner's interpretation when it quotes a genuine phrase from this request.
  // Configuration, its own reasoning and unrelated prior turns cannot provide such a quote.
  for (const kind of ['realtime','history']) {
    const quote=task.readBasis?.[kind];
    if (!planned.has(kind) || typeof quote!=='string' || quote.trim().length<2 ||
        quote.length>300 || !clauses.some(clause=>!presentationOnly(clause) && !alarmWords.test(clause) &&
          !/(?:保留|保持|维持|沿用原|不要|不(?:修改|动|改|加|接))/u.test(clause) && clause.includes(quote.trim()))) continue;
    // A clearly specified single read stays single even if the planner copied the same phrase twice.
    if (intent.reads.size && !intent.reads.has(kind) && (intent.reads.has('realtime')||intent.reads.has('history'))) {
      const segment=requestedData(quote,pointNames);
      if (segment.reads.has(kind==='realtime'?'history':'realtime')) continue;
    }
    intent.reads.add(kind);
  }
  if (intent.alarmMention && !intent.reads.has('liveAlarm') && !intent.reads.has('alarmHistory')) {
    return {reads:[...intent.reads],clarification:alarmChoice};
  }
  if (!planned.size && !intent.reads.size) return {reads:[]};
  if (!intent.reads.size) return {reads:[],clarification:{kind:'choice',key:'这次需要这个区域读取哪种工程数据？',
    options:[]}};
  return {reads:[...intent.reads], ...(intent.reads.has('history') && intent.windows.size===1 && {windowMs:[...intent.windows][0]})};
}
// end

export function readSelectedInstance(value, file, elementId) {
  if (value === undefined) return undefined;
  const text = (field, max) => typeof field === 'string' && field.length <= max;
  if (!value || value.file !== file || value.elementId !== elementId || !elementId ||
      !text(value.label, 240) || !text(value.instanceLabel, 240) ||
      !Number.isSafeInteger(value.instanceCount) || value.instanceCount < 1 ||
      !Number.isSafeInteger(value.instanceIndex) || value.instanceIndex < 0 || value.instanceIndex >= value.instanceCount ||
      (value.identity !== undefined && !(text(value.identity, 240) || Number.isFinite(value.identity)))) {
    throw Error('选中对象与当前文件不一致，请重新点选。');
  }
  if (value.regionElementId !== undefined && (!text(value.regionElementId, 100) || !value.regionElementId.trim() ||
      !Number.isSafeInteger(value.regionRange?.start) || !Number.isSafeInteger(value.regionRange?.end))) {
    throw Error('点选卡片的源码位置无效，请重新点选。');
  }
  if (value.guardExpression && !validGuard(value.guardExpression)) throw Error('选中实例的定位条件无效，请重新点选。');
  return {file, elementId, label:value.label, instanceLabel:value.instanceLabel, instanceCount:value.instanceCount,
    instanceIndex:value.instanceIndex, identity:value.identity, guardExpression:value.guardExpression || '',
    ...(value.regionElementId && {regionElementId:value.regionElementId,regionRange:value.regionRange})};
}

// Accept comparisons between a Vue property path and a JSON scalar. Never evaluate user text.
function validGuard(guard) {
  if (typeof guard !== 'string' || guard.length > 1500) return false;
  const condition = /\s*([\p{ID_Start}_$][\p{ID_Continue}$.]*)\s*===\s*("(?:[^"\\]|\\.)*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?)\s*/giyu;
  let offset = 0;
  do {
    condition.lastIndex = offset;
    const match = condition.exec(guard);
    if (!match || !pathExpression.test(match[1])) return false;
    try { JSON.parse(match[2]); } catch { return false; }
    offset = condition.lastIndex;
    if (offset === guard.length) return true;
    if (guard.slice(offset,offset+2) !== '&&') return false;
    offset += 2;
  } while(offset < guard.length);
  return false;
}

function elementParts(element) {
  const match = /^<(?:[\w.-]+:)?[\w.-]+\b(?:[^'"<>]|"[^"]*"|'[^']*')*>/u.exec(element);
  const end = /<\/([\w.:-]+)\s*>$/u.exec(element);
  if (!match || !end || !match[0].startsWith('<' + end[1]) || match[0].length > end.index) {
    throw Error('此选区没有可容纳数据的完整元素，请点选外层卡片。');
  }
  return {open:match[0], close:end[0], content:element.slice(match[0].length,end.index)};
}

export function applySelectedDataEdit(source, range, receipt) {
  if (!range || !Number.isSafeInteger(range.start) || !Number.isSafeInteger(range.end) ||
      range.start < 0 || range.end <= range.start || range.end > source.length ||
      typeof receipt?.element !== 'string' || !receipt.element.trim() || typeof receipt.setup !== 'string' ||
      !Number.isSafeInteger(receipt.setupEnd) || receipt.setupEnd < -1 || receipt.setupEnd > source.length ||
      /<\/?(?:script|style)(?:\s|>|\/)/iu.test(receipt.element) || /<\/script(?:\s|>)/iu.test(receipt.setup)) {
    throw Error('选区数据改稿的结构无效，原稿已保留。');
  }
  const old = source.slice(range.start,range.end);
  const oldParts = elementParts(old);
  const next = elementParts(receipt.element);
  if (next.open !== oldParts.open || next.close !== oldParts.close) {
    throw Error('请保留选中元素的原始开始及结束标签、属性和布局，只修改标签内部。');
  }
  const guard = receipt.guardExpression || '';
  let element = receipt.element;
  if (guard) {
    if (!validGuard(guard)) throw Error('选中实例的定位条件无效。');
    const attr = guard.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    element = oldParts.open + '<template v-if="' + attr + '">' + next.content +
      '</template><template v-else>' + oldParts.content + '</template>' + oldParts.close;
  }
  const updated = source.slice(0,range.start) + element + source.slice(range.end);
  if (!receipt.setup.trim()) return updated;
  if (receipt.setupEnd === -1) return updated + '\n<script setup>\n' + receipt.setup + '\n</script>\n';
  if (receipt.setupEnd >= range.start && receipt.setupEnd < range.end ||
      !/^<\/script\s*>/iu.test(source.slice(receipt.setupEnd))) throw Error('组件脚本位置已经变化，请重新点选。');
  const offset = receipt.setupEnd < range.start ? receipt.setupEnd : receipt.setupEnd + element.length - old.length;
  return updated.slice(0,offset) + '\n' + receipt.setup + '\n' + updated.slice(offset);
}
// end
