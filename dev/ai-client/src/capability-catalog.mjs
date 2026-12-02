// modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
const pending = '未接入';
const available = '已接入';

function literal(alias) {
  return JSON.stringify(alias).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
}

function pointReference(alias) {
  const identifier = 'point_' + Array.from(alias, char => /[\p{ID_Continue}]/u.test(char)
    ? char : '$' + char.codePointAt(0).toString(16) + '$').join('');
  return {identifier, script:'import { usePoint } from "@kf/client"\nconst ' + identifier + ' = usePoint(' + literal(alias) + ')'};
}

function sampleField(property, fallback) {
  return ({alias}) => {
    const {identifier,script} = pointReference(alias);
    return {script, template:'<span v-if="'+identifier+'?.error">{{ '+identifier+'.error }}</span>\n<span v-else>{{ '+identifier+'?.'+property+' ?? '+JSON.stringify(fallback)+' }}</span>'};
  };
}

export const clientCapabilities = [
  {id:'binding',name:'工程变量绑点',status:available,
    usage:'在「工程变量 → 快速添加」选择来源点，保存工程别名。换绑保留别名，两页可复用同一个变量。Vue 读取已配置的别名。'},
  {id:'value',name:'实时值',status:available,variable:true,
    usage:'usePoint(alias) 返回只读计算属性。模板中读取样本的 value，脚本中读取 sample.value?.value。零值和 false 都有效；未绑定、无权限或样本带 error 时展示实际状态。',example:sampleField('value','暂无读数')},
  {id:'quality',name:'质量',status:available,variable:true,
    usage:'使用同一个实时样本的 quality，保留原始质量码或字符串。质量为 0 也应展示。',example:sampleField('quality','未知')},
  {id:'sourceTime',name:'源时间',status:available,variable:true,
    usage:'使用同一个实时样本的 sourceTime。可按显示时区格式化，缺值时提示，保留源端时间。',example:sampleField('sourceTime','暂无源时间')},
  {id:'history',name:'原始历史与趋势',status:available,variable:true,
    usage:'在真实 KF 连接或已登录的运行页调用 queryHistory(alias,start,end)。起止时间用 Date 或带时区的 ISO 字符串。返回 points，每项有 time、value、quality。HistoryTrend 按原始时间绘制，坏质量和缺值处断线。单次最多 31 天、2 万条。按用户选择的区间查询并区分无记录、读取失败。',example:({alias})=>({
      script:'import { queryHistory, HistoryTrend } from "@kf/client"\nimport { ref } from "vue"\nconst series = ref(null)\nconst historyError = ref("")\nlet lastQuery = 0\nasync function load(start, end) {\n  const query = ++lastQuery\n  historyError.value = ""\n  series.value = null\n  try {\n    const result = await queryHistory('+literal(alias)+', start, end)\n    if (query === lastQuery) series.value = result\n  } catch (error) {\n    if (query === lastQuery) { series.value = null; historyError.value = error.message }\n  }\n}',
      template:'<button type="button" @click="load(new Date(Date.now() - 3600000), new Date())">查询近一小时</button>\n<p v-if="historyError">{{ historyError }}</p>\n<HistoryTrend v-else :series="series" />'
    })},
  {id:'alarm',name:'报警发生与恢复',status:available,
    // modified by jinlong.feng at 2026-12-02 智能客户端报警删除能力说明
    usage:'在「工程变量 → 报警来源」单独配置报警源。工程内 src/client-data.js 的 useClientData() 提供 events、alarmError、mode 等 ref。事件以 id 为键，point 是报警点，onset 是发生时间，recovery 只在收到同一事件的恢复记录后有值。先显示来源错误，再区分空事件列表。',example:({file})=>{
    // end
      const depth = file.split('/').length-2;
      const module = (depth > 0 ? '../'.repeat(depth) : './') + 'client-data.js';
      return {script:'import { useClientData } from '+JSON.stringify(module)+'\nconst { events, alarmError } = useClientData()',
        // modified by jinlong.feng at 2026-12-02 智能客户端报警删除能力说明
        template:'<p v-if="alarmError">{{ alarmError }}</p>\n<p v-else-if="!events.length">暂无报警事件</p>\n<ul v-else><li v-for="event in events" :key="event.id">{{ event.point }} · {{ event.onset }} · {{ event.recovery || "尚未收到恢复记录" }}</li></ul>'};
        // end
    }},
  // modified by jinlong.feng at 2026-12-02 智能客户端报警删除能力说明
  {id:'alarmDeletionEvent',name:'显示报警删除事件',status:pending,
    usage:'KF 将删除和恢复记录为独立事件。目前 Vue 事件列表仅提供发生和恢复时间。'},
  {id:'deleteActiveAlarm',name:'手动删除当前报警',status:pending,
    usage:'原生报警服务可移除当前报警并产生删除事件。Vue SDK 尚未提供这项操作。'},
  // end
  {id:'alarmArchive',name:'按时间查历史报警',status:pending,usage:'当前 Vue 提供已登记报警来源的发生与恢复事件，尚未开放数据源历史报警库的时间范围检索。'},
  {id:'write',name:'写入点值',status:pending,usage:'Vue SDK 尚未提供设备写值接口。'},
  {id:'ack',name:'报警确认',status:pending,usage:'Vue SDK 尚未提供报警确认接口。'},
  {id:'aggregate',name:'历史聚合与重采样',status:pending,usage:'Vue SDK 当前提供按时间范围的原始记录查询。'}
];

export function capabilityExample(id,{alias,file='src/App.vue'}={}) {
  const item=clientCapabilities.find(capability=>capability.id===id);
  if (!item?.example || (item.variable && (typeof alias!=='string' || !alias.trim()))) return null;
  return item.example({alias,file});
}

export function capabilityGuide(file,includeExamples=true,alias='工程变量名') {
  const lines=['KF 智能客户端的公共能力以本清单为准。用实际工程变量替换示例中的“工程变量名”。usePoint 与 queryHistory 的第一个实参直接写为核对过的工程别名字符串字面量，确保工程变量面板可定位引用。每段示例按所选文件相对导入。同一变量的实时值、质量和源时间复用一次 usePoint。useClientData().point 仅用于明确要求默认点，mode 为 fixture 时标注模拟。找不到工程变量时提示核对。查询历史须读取指定区间，禁止用实时采样代替。'];
  for (const item of clientCapabilities) {
    lines.push(item.name+'（'+item.status+'） '+item.usage);
    if (includeExamples) {
      const example=capabilityExample(item.id,{alias,file});
      if (example) lines.push(example.script,example.template);
    }
  }
  return lines.join('\n');
}
// end
