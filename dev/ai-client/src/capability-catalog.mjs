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

// modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
function historyExample({alias, sourceId}) {
  return {
    script: `import { queryHistory, isGoodQuality } from "@kf/client"
import * as echarts from "echarts"
import { ElButton } from "element-plus"
import "element-plus/dist/index.css"
import { ref, shallowRef, onBeforeUnmount, watch } from "vue"
const host = ref(null)
const series = shallowRef(null)
const loading = ref(false)
const historyError = ref("")
let chart, lastQuery = 0
function draw() {
  if (!series.value?.points.length || !host.value) return
  chart ||= echarts.init(host.value)
  const data = series.value.points.map(p => {
    return [p.time, isGoodQuality(p.quality) && Number.isFinite(p.value) ? p.value : null]
  })
  chart.setOption({animation:false, grid:{left:8,right:22,top:18,bottom:10,containLabel:true},
    tooltip:{trigger:"axis",renderMode:"richText",confine:true}, xAxis:{type:"time",min:Date.parse(series.value.start),max:Date.parse(series.value.end)},
    yAxis:{type:"value",scale:true}, series:[{type:"line",connectNulls:false,data}]}, true)
}
onBeforeUnmount(() => { ++lastQuery; chart?.dispose() })
watch(series, draw, {flush:"post"})
async function load(start, end) {
  const query = ++lastQuery
  loading.value = true
  historyError.value = ""
  series.value = null
  try {
    const result = await queryHistory(${literal(alias)}, start, end${sourceId ? ', '+literal(sourceId) : ''})
    if (query === lastQuery) series.value = result
  } catch (error) {
    if (query === lastQuery) historyError.value = error.message
  } finally {
    if (query === lastQuery) loading.value = false
  }
}`,
    template: `<el-button @click="load(new Date(Date.now() - 3600000), new Date())">查询近一小时</el-button>
<p v-if="loading">正在读取历史记录…</p><p v-else-if="historyError">{{ historyError }}</p>
<p v-else-if="series && !series.points.length">此时段没有历史记录</p>
<div ref="host" v-show="series?.points.length" role="img" aria-label="历史趋势" style="width:100%;min-width:0;height:clamp(180px,30vh,320px)"></div>`,
  };
}
// end

// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
function operationExample(method, expression, label) {
  return options => ({
    script:'import { ref } from "vue"\nimport { '+method+' } from "@kf/client"\nconst result = ref(null)\nconst error = ref("")\n'+
      'async function load() { error.value = ""; result.value = null; try { result.value = await '+expression(options)+
      ' } catch (reason) { error.value = reason.message } }',
    template:'<el-button @click="load">'+label+'</el-button>\n<p v-if="error" role="alert">{{ error }}</p><pre v-else>{{ result }}</pre>'
  });
}
// end
export const clientCapabilities = [
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  {id:'scene3d',name:'交互三维场景',status:available,
    usage:'通过 @kf/scene3d 的 Scene3D 组合基础形状或工程 GLB。自然语言可调整布局、材质、各部件状态和点击详情。',
    example:() => ({script:'import { Scene3D } from "@kf/scene3d"\nconst objects = [{id:"unit", type:"box", size:[2,1,1], color:"#5090be"}]',
      template:'<Scene3D :objects="objects" label="三维视图" />'})},
  {id:'binding',name:'工程变量绑点',status:available,
// end
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    usage:'先在「数据源管理」添加工程可用的数据源，再到「工程变量 → 快速添加」从已登记来源按分组或粘贴点名选点，保存工程别名。换绑保留别名，两页可复用同一个变量。Vue 读取已配置的别名。'},
// end
  {id:'value',name:'实时值',status:available,variable:true,
    usage:'usePoint(alias) 返回只读计算属性。模板中读取样本的 value，脚本中读取 sample.value?.value。零值和 false 都有效；未绑定、无权限或样本带 error 时展示实际状态。',example:sampleField('value','暂无读数')},
  {id:'quality',name:'质量',status:available,variable:true,
    // modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
    usage:'展示同一个实时样本的原始 quality。需要判断读数是否有效时，从 @kf/client 引入 isGoodQuality(quality)。质量码 0 属于坏质量，数值 0 且质量良好是有效读数；没有质量时显示未知。',example:sampleField('quality','未知')},
    // end
  {id:'sourceTime',name:'源时间',status:available,variable:true,
    usage:'使用同一个实时样本的 sourceTime。可按显示时区格式化，缺值时提示，保留源端时间。',example:sampleField('sourceTime','暂无源时间')},
  {id:'history',name:'原始历史与趋势',status:available,variable:true,
    // modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    // modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
    usage:'先在「数据源管理」加入支持历史数据的来源，按已导入的工程变量名在真实 KF 预览或已登录的运行页调用 queryHistory(alias,start,end,sourceId?)。优先查变量所属源，仅一个历史源时可直接查询；多个历史源且变量原源不支持历史时，由页面选择使用的 App ID。起止时间用 Date 或带时区的 ISO 字符串。返回 points，每项有 time、value、quality。新趋势使用 ECharts 按原始时间绘制，坏质量和缺值处断线。旧工程仍可使用 HistoryTrend。单次最多 31 天、2 万条。按用户选择的区间查询并区分无记录、读取失败。',
    example:historyExample},
    // end
// end
    // end
  {id:'alarm',name:'报警发生与恢复',status:available,
    // modified by jinlong.feng at 2026-12-02 智能客户端报警删除能力说明
    // modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    usage:'登记多个支持实时报警的来源后，useAlarms() 汇总这些来源，useAlarms(sourceId) 仅读所选 App。sourceErrors 按源报告部分故障，保留其余事件。工程内 src/client-data.js 的 useClientData() 提供 events、alarmError、mode 等 ref。事件以 id 为键，point 是报警点，onset 是发生时间，recovery 只在收到同一事件的恢复记录后有值。先显示来源错误，再区分空事件列表。',example:({file,multiSource,sourceId})=>{
// end
    // end
    // end
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      if (multiSource || sourceId) {
        return {
          script:'import { useAlarms } from "@kf/client"\nconst { events, alarmError, sourceErrors } = useAlarms('+(sourceId ? literal(sourceId) : '')+')',
          template:'<p v-if="alarmError">{{ alarmError }}</p>\n<template v-else><p v-for="s in sourceErrors" :key="s.sourceId">{{ s.source }} · {{ s.error }}</p>\n<p v-if="!events.length && !sourceErrors.length">暂无报警事件</p>\n<ul><li v-for="e in events" :key="e.id">{{ e.source }} · {{ e.point }} · {{ e.onset }} · {{ e.recovery || "尚未恢复" }}</li></ul></template>',
        };
      }
      const depth = file.split('/').length-2;
// end
      const module = (depth > 0 ? '../'.repeat(depth) : './') + 'client-data.js';
      return {script:'import { useClientData } from '+JSON.stringify(module)+'\nconst { events, alarmError } = useClientData()',
        // modified by jinlong.feng at 2026-12-02 智能客户端报警删除能力说明
        template:'<p v-if="alarmError">{{ alarmError }}</p>\n<p v-else-if="!events.length">暂无报警事件</p>\n<ul v-else><li v-for="event in events" :key="event.id">{{ event.point }} · {{ event.onset }} · {{ event.recovery || "尚未收到恢复记录" }}</li></ul>'};
        // end
    }},
  // modified by jinlong.feng at 2026-12-02 智能客户端报警删除能力说明
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  {id:'alarmDeletionEvent',name:'实时报警事件明细',status:available,
    usage:'useAlarmTransitions(sourceId?) 读取本次订阅最近收到的发生、确认、恢复和删除。仅恢复事件填写 recovery，长期记录请查历史报警。',
    example:({sourceId})=>({script:'import { useAlarmTransitions } from "@kf/client"\nconst changes = useAlarmTransitions('+ (sourceId ? literal(sourceId) : '') +')',
      template:'<ul><li v-for="e in changes" :key="e.id">{{ e.source }} · {{ e.point }} · {{ e.eventType }} · {{ e.eventTime }}</li></ul>'})},
// end
  {id:'deleteActiveAlarm',name:'手动删除当前报警',status:pending,
    usage:'原生报警服务可移除当前报警并产生删除事件。Vue SDK 尚未提供这项操作。'},
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  {id:'alarmArchive',name:'按时间查历史报警',status:available,
    // modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    usage:'先在「数据源管理」登记支持历史报警的来源。真实 KF 模式按事件时间查询：queryAlarmHistory(start,end) 汇总已登记的归档源，传第三个参数 sourceId 可只查一个 App。events 每行携带 source、sourceId，sourceErrors 列出未能读取的源。接口接受 Date 或带时区的 ISO 时间，返回 {source,start,end,events}。每条记录含 point、eventCode、eventType（发生、确认、恢复、删除）、onset（报警发生时间）、eventTime（本条事件时间）、recovery（仅恢复事件有值）。保留每一行。删除不能填入恢复时间。该查询独立于实时报警订阅及工程变量。',
// end
    // end
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    example:({sourceId}) => ({
// end
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      script:`import { ref } from "vue"
import { queryAlarmHistory } from "@kf/client"
const events = ref(null)
const sourceErrors = ref([])
const error = ref("")
const loading = ref(false)
async function load(start, end) {
  if (loading.value) return
  loading.value = true
  sourceErrors.value = []
  error.value = ""
  events.value = null
  try {
    const result = await queryAlarmHistory(start, end${sourceId ? ', '+literal(sourceId) : ''})
    events.value = result.events
    sourceErrors.value = result.sourceErrors || []
  } catch (cause) {
    error.value = cause.message
  } finally {
    loading.value = false
  }
}`,
      template:`<button type="button" :disabled="loading" @click="load(new Date(Date.now() - 3600000), new Date())">查询近一小时</button>
<p v-if="loading">查询中…</p><p v-else-if="error">{{ error }}</p>
<p v-for="s in sourceErrors" :key="s.sourceId">{{ s.source }} · {{ s.error }}</p>\n<table v-if="events?.length"><thead><tr><th>来源</th><th>点名</th><th>事件</th><th>发生时间</th><th>事件时间</th><th>恢复时间</th></tr></thead>
<tbody><tr v-for="(e,i) in events" :key="i"><td>{{ e.source || "—" }}</td><td>{{ e.point }}</td><td>{{ e.eventType }}</td><td>{{ e.onset }}</td><td>{{ e.eventTime }}</td><td>{{ e.recovery ?? "—" }}</td></tr></tbody></table>
<p v-else-if="events && !sourceErrors.length">此时段没有报警记录</p>`
// end
    })},
  // end
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  {id:'alarm-condition',name:'确认、删除当前报警条件',status:available,
    // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
    usage:'用 getAlarmPermission(sourceId) 取得当前账号的 allowed 和 scope。巡检员只读。值班员从 useAlarms().events 选择当前报警，用 ackAlarmCondition(sourceId,id,remark,{apply:true}) 请求确认。KS 按点名确认该点当前报警，报警工程按条件确认。页面显示源回执，并根据确认事件更新状态。',
    // end
    example:()=>({script:'import {ref} from "vue"\nimport {useAlarms,ackAlarmCondition} from "@kf/client"\nconst {events}=useAlarms()\nconst result=ref("")\nasync function check(row){try{result.value=await ackAlarmCondition(row.sourceId,row.id,"已核对")}catch(e){result.value=e.message}}',
      template:'<el-button v-for="row in events.filter(item=>item.condition)" :key="row.id" @click="check(row)">演练确认 {{ row.point }}</el-button><pre>{{ result }}</pre>'})},
  {id:'history-append',name:'KH 历史补录',status:available,variable:true,
    usage:'appendHistory(source,alias,records,{apply}) 默认演练。真实提交后保留 KH 原始回执，逐点按源时间回读。每条需 time、value 和 quality。',
    example:operationExample('appendHistory',({sourceId,alias})=>'appendHistory('+literal(sourceId || '历史源')+', '+literal(alias)+', [{time:new Date().toISOString(),value:0,quality:192}])','演练历史补录')},
  {id:'mqtt',name:'MQTT 设备与模型',status:available,
    usage:'mqttDeviceDirectory(source,"devices" 或 "models") 调用已登记的 MQTT 转换计算 App 原生请求脚本。changeMqttDevice 支持新增、修改和删除，需对应脚本、控制权限及明确确认。',
    example:operationExample('mqttDeviceDirectory',({sourceId})=>'mqttDeviceDirectory('+literal(sourceId || 'MQTT 转换 App')+', "models")','查询设备模型')},
  {id:'alarm-field-change',name:'核对并修改报警字段',status:available,
    usage:'updateAlarmField(source,tag,field,expected,value) 默认演练一个报警工程点的高低限、优先级或文本。正式操作需来源和报警工程控制权限及本次确认，提交前核对原值，提交后回读。',
    example:operationExample('updateAlarmField',({sourceId})=>'updateAlarmField('+literal(sourceId || '报警工程来源')+', "验收点", "HiString", "高限", "超过高限")','演练报警文本修改')},
  {id:'alarm-config',name:'查询报警配置与分组',status:available,
    usage:'readAlarmConfig(source) 查询报警工程配置，传入 {tag,fields} 筛选。listAlarmGroups(source) 查询原生报警组。按已登记实例及其关联报警工程双重核权。',
    example:operationExample('readAlarmConfig',({sourceId})=>'readAlarmConfig('+literal(sourceId || '报警工程来源')+')','读取报警配置')},
  {id:'print-table',name:'打印报表',status:available,
    usage:'printTable(title,rows) 由宿主打开浏览器打印窗口，首行为表头。结果表示窗口已打开。',
    example:operationExample('printTable',()=>'printTable("维修交接记录", [["设备","工时"],["P-01",0]])','打印报表')},
  {id:'account-password',name:'账号密码与普通账号创建',status:available,
    usage:'changeMyPassword() 在 KF 运行宿主输入密码。管理员可用 createRuntimeUser(name,groupId) 或 resetRuntimePassword(id,name) 打开受控窗口。工程只接收操作状态。',
    example:operationExample('changeMyPassword',()=>'changeMyPassword()','修改我的密码')},
  {id:'project-roles',name:'查看工程运行角色与资源',status:available,
    usage:'getProjectAccess() 从当前发布版本读取本人匹配的角色和资源，工程访问策略沿用开发态保存、发布流程。',
    example:operationExample('getProjectAccess',()=>'getProjectAccess()','读取工程运行角色')},
  {id:'sound',name:'播放工程音频',status:available,
    usage:'在 setup 调用 useSound()，用户点击后播放其选择的音频文件或个人工程文件，支持 loop、stop，离开页面释放音频资源。',
    example:()=>({script:'import {ref} from "vue"\nimport {useSound} from "@kf/client"\nconst sound=useSound(),error=ref("")\nasync function play(e){try{if(e.target.files[0])await sound.play(e.target.files[0])}catch(err){error.value=err.message}}',
      template:'<input type="file" accept="audio/*" @change="play"><el-button @click="sound.stop()">停止</el-button><p v-if="error">{{error}}</p>'})},
  {id:'directory-edit',name:'维护用户组和用户资料',status:available,
    usage:'管理账号可用 manageDirectory(kind,action,options) 演练或提交组的新增、修改、删除和用户描述修改、删除。修改和删除须提供目录 id 及 expectedName，对象更名需重新选择。',
    example:operationExample('manageDirectory',()=>'manageDirectory("groups","create",{name:"维修班组",parentId:-1})','演练新增用户组')},
  {id:'page-context',name:'当前 Vue 页面',status:available,
    usage:'在路由或导航外壳中 provideCurrentPage(() => 当前页面名)，后代组件 useCurrentPage() 读取响应式名称。',
    example:()=>({script:'import {useCurrentPage} from "@kf/client"\nconst page=useCurrentPage()',template:'<span>{{page || "未指定页面名"}}</span>'})},
  {id:'app-history',name:'当前 App 的全部登录记录',status:available,
    usage:'getAppLoginHistory(limit) 由 KF 管理账号在已部署实例内读取，最多返回最近 100 条，仅包含账号标识与登退时间。',
    example:operationExample('getAppLoginHistory',()=>'getAppLoginHistory(20)','查看实例登录记录')},
  {id:'identity-directory',name:'用户、组和角色目录',status:available,
    usage:'已部署的 App 可用 listIdentityDirectory("users"、"groups" 或 "roles") 读取 KF 管理目录，仅返回标识和名称。由 KF 管理账号操作。',
    example:operationExample('listIdentityDirectory',()=>'listIdentityDirectory("roles")','读取角色目录')},
  {id:'logout',name:'退出运行登录',status:available,usage:'logout() 由运行宿主确认并退出当前 App，返回 KF 登录页。',
    example:operationExample('logout',()=>'logout()','退出运行 App')},
  // modified by jinlong.feng at 2026-12-11 专用数据源与终端能力
  {id:'terminal-mailbox',name:'跨终端岗位消息',status:available,
    usage:'同一运行实例的已授权用户可用 sendTerminalMessage(recipientId,text) 投递到指定用户收件箱。接收端用 getTerminalInbox() 读取本人最近 100 条；页面可在进入时或用户刷新时读取。草稿预览与发布实例分别存储。返回已投递不代表对方已读。',
    // modified by jinlong.feng at 2026-12-11 终端收件箱公开示例
    example:operationExample('getTerminalInbox',()=>'getTerminalInbox()','读取我的收件箱')},
    // end
  // end
  {id:'client-count',name:'在线客户端数量',status:available,
    usage:'getClientCount() 通过 KF 原生运行会话读取在线数量，按当前账号授权。',
    example:operationExample('getClientCount',()=>'getClientCount()','查询在线数量')},
  {id:'history-count',name:'按条数读取 KH 历史',status:available,
    usage:'queryHistoryByCount(source,aliases,start,count,options) 使用 KH 原生条数接口，保留返回版本和质量字段。',
    example:operationExample('queryHistoryByCount',({sourceId,alias})=>'queryHistoryByCount('+literal(sourceId || '历史源')+', ['+literal(alias)+'], new Date(), 50)','读取原始记录')},
  {id:'nosql-change',name:'修改单键或单文档',status:available,
    usage:'changeRedis(source,command,args,options) 支持单键 SET/HSET/DEL/HDEL。changeMongo(source,collection,action,id,options) 按 _id 修改单文档。实际写入需要来源控制权限和确认，默认演练。',
    example:operationExample('changeRedis',({sourceId})=>'changeRedis('+literal(sourceId || '设备缓存')+', "SET", ["maintenance:state","0"])','演练更新单键')},
  {id:'sql-row',name:'单行关系库修改',status:available,
    usage:'changeSqlRow(source,table,action,{values,where,apply}) 默认演练。实际写入需要来源控制权限和确认，更新、删除用匹配条件，影响行数必须为一。',
    example:operationExample('changeSqlRow',({sourceId})=>'changeSqlRow('+literal(sourceId || '维修台账')+', "maintenance", "update", {where:{device:"P-01"},values:{hours:0}})','演练更新')},
  {id:'docx-text',name:'查看 Word 正文',status:available,usage:'从 @kf/documents 导入 readDocxParagraphs(file)，读取用户所选 DOCX 的正文段落。按原文换行，图片及原模板版式待适配。',
    example:()=>({script:'import {ref} from "vue"\nimport {readDocxParagraphs} from "@kf/documents"\nconst lines=ref([]), problem=ref("")\nasync function open(e){const file=e.target.files[0];if(!file)return;try{problem.value="";lines.value=await readDocxParagraphs(file)}catch(err){lines.value=[];problem.value=err.message}}',
      template:'<input type="file" accept=".docx" @change="open"><p v-if="problem" role="alert">{{problem}}</p><p v-for="(line,i) in lines" :key="i" style="white-space:pre-wrap">{{line}}</p>'})},
  {id:'reports',name:'Excel 与 CSV 表格',status:available,
    usage:'从 @kf/reports 导入 readWorkbook(file,sheetName?)、readCsv(file)、buildWorkbook(rows,sheetName?)。使用 @kf/client 的 downloadTable 导出新工作簿或 CSV，宿主显示下载确认。',
    example:operationExample('downloadTable',()=>'downloadTable("设备记录.xlsx", [["设备","工时"],["P-01",0]])','下载设备记录')},
// end
  {id:'files',name:'工程内个人文件',status:available,
    usage:'projectFiles.list/read/stat/write/mkdir/copy/move/remove 操作个人工程文件，find 搜索，importText 导入 UTF-8 文本。upload 和 readBlob 读写图片、报表、文档和音频，download 下载。保存已有文件传上次读取的 version，预览文件与运行实例隔离。',
    example:operationExample('projectFiles',()=>'projectFiles.list()','列出个人文件')},
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  {id:'loginHistory',name:'本人运行登录记录',status:available,
    usage:'在正式运行页读取当前账号在此 App 的登录和退出时间。一次最多 100 行。',
    example:operationExample('getLoginHistory',()=>'getLoginHistory(20)','查看登录记录')},
// end
  {id:'currentUser',name:'当前登录用户',status:available,
    usage:'读取当前宿主已核对的登录身份。返回本人 id、name、type。',
    example:operationExample('getCurrentUser',()=>'getCurrentUser()','读取当前用户')},
// end
  {id:'context',name:'工程上下文',status:available,
    usage:'useProjectContext() 返回工程、运行实例、版本、模式及已绑定变量名。',
    example:()=>({script:'import { useProjectContext } from "@kf/client"\nconst project = useProjectContext()',
      template:'<span>{{ project.name }} · {{ project.mode }}</span>'})},
  {id:'redis',name:'Redis 读取',status:available,
    usage:'已登记的 Redis 来源支持 GET、MGET、HGET、HMGET、TTL、EXISTS、TYPE。空值保留为 null。',
    example:operationExample('queryRedis',({sourceId})=>'queryRedis('+literal(sourceId || '设备缓存')+', "GET", ["status"])','读取缓存')},
  {id:'mongo',name:'MongoDB 文档查询',status:available,
    usage:'在已登记的 MongoDB 来源按集合及字段值筛选，limit 最多 500 行。',
    example:operationExample('queryDocuments',({sourceId})=>'queryDocuments('+literal(sourceId || '维修档案')+', "maintenance", {device:"P-01"}, 50)','查询文档')},
// end
  {id:'sql',name:'SQL 业务表查询',status:available,
    usage:'从已登记的关系库按列查询，使用 ? 传参数，返回 columns 和 rows。需支持表查询的连接器。',
    example:operationExample('querySql',({sourceId})=>'querySql('+literal(sourceId || '维修台账')+
      ', "SELECT device, hours FROM maintenance WHERE device = ?", ["P-01"])','查询业务表')},
  {id:'calculation',name:'调用请求式计算脚本',status:available,
    usage:'调用已登记计算 App 的请求函数，传入对象并读取脚本实际回包。',
    example:operationExample('callCalculation',({sourceId})=>'callCalculation('+literal(sourceId || '维修计算')+
      ', "estimate", {device:"P-01"})','调用计算')},
  {id:'fields',name:'按工程变量批量读域',status:available,variable:true,
    usage:'从已登记的点源按工程变量读取原生变量域。',
    example:operationExample('readFields',({sourceId,alias})=>'readFields('+literal(sourceId || '点值来源')+
      ', ['+literal(alias)+'], ["Value"])','读取变量域')},
  {id:'nativeSamples',name:'KH 服务端采样',status:available,variable:true,
    usage:'由已登记的 KH 历史源执行采样，间隔和计算模式沿用目标驱动。',
    example:operationExample('querySampledHistory',({sourceId,alias})=>'querySampledHistory('+literal(sourceId || '历史来源')+
      ', ['+literal(alias)+'], new Date(Date.now()-3600000), new Date(), {interval:60000,mode:0,calculationMode:0})','查询采样记录')},
// end
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  {id:'write',name:'写入点值或变量域',status:available,variable:true,
    // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
    usage:'先用 getSetpointPermission(来源,变量别名) 查询 allowed 和 role；巡检员只展示 usePoint 的当前值。值班员调用 writePoint(来源,别名,新值,{apply:true})，宿主确认后显示 receipt 和 readback 的实际值、质量与源时间。回读失败或与设定不符时明确提示。writeField 单独校验。',
    // end
    example:operationExample('writePoint',({sourceId,alias})=>'writePoint('+literal(sourceId || '点值来源')+', '+literal(alias)+', 0)','演练写入')},
// end
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  {id:'ack',name:'KS 按点确认报警',status:available,variable:true,
    usage:'acknowledgePointAlarm 目标为已导入的 KS 变量。一次按点确认可处理该点的多个当前报警。演练后需明确提交方会实际确认。',
    example:operationExample('acknowledgePointAlarm',({sourceId,alias})=>'acknowledgePointAlarm('+literal(sourceId || 'KS 来源')+', '+literal(alias)+', "已核对")','演练确认')},
// end
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  {id:'aggregate',name:'跨驱动通用历史聚合',status:pending,usage:'KH 的服务端采样见上方条目。其他驱动的聚合须按原生接口另行适配。'}
// end
];

// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
export function capabilityExample(id,{alias,file='src/App.vue',sourceId,multiSource=false}={}) {
// end
  const item=clientCapabilities.find(capability=>capability.id===id);
  if (!item?.example || (item.variable && (typeof alias!=='string' || !alias.trim()))) return null;
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  return item.example({alias,file,sourceId,multiSource});
// end
}

// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
export function capabilityGuide(file,includeExamples=true,alias='工程变量名',multiSource=false) {
// end
  const lines=['KF 智能客户端的公共能力以本清单为准。用实际工程变量替换示例中的“工程变量名”。usePoint 与 queryHistory 的第一个实参直接写为核对过的工程别名字符串字面量，确保工程变量面板可定位引用。每段示例按所选文件相对导入。同一变量的实时值、质量和源时间复用一次 usePoint。useClientData().point 仅用于明确要求默认点，mode 为 fixture 时标注模拟。找不到工程变量时提示核对。查询历史须读取指定区间，禁止用实时采样代替。'];
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  lines.push('configuredSources 是本工程登记的来源。多个来源按能力列出各自的 source 和 appId。实时报警和历史报警默认汇总所有已登记的兼容源。明确指定一个来源时将其 appId 传给 SDK；显示每条事件的来源和部分失败。趋势默认按变量所属源或唯一兼容源查询；多个候选且无法从变量确定时，请用户选择或提供页面选择器。不要猜来源或改变工程登记。');
// end
  for (const item of clientCapabilities) {
// end
    lines.push(item.name+'（'+item.status+'） '+item.usage);
    if (includeExamples) {
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      const example=capabilityExample(item.id,{alias,file,multiSource});
// end
      if (example) lines.push(example.script,example.template);
    }
  }
  return lines.join('\n');
}
// end
