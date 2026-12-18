// modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
// The shared assistant ships without the browser SDK. Keep only public names
// here. Tests compare these entries against the sources embedded by Center.
export const sdkExports=Object.freeze({
  '@kf/client':Object.freeze([
    'usePoint','usePoints','useSceneSnapshot','isGoodQuality','readFields','writePoint','writeField',
    'getSetpointPermission','queryHistory','queryRawHistory','querySampledHistory','queryHistoryByCount',
    'historyAtTimes','appendHistory','listHistoryGroups','listHistoryTags','HistoryTrend',
    'alarmLevel','filterAlarmEvents','alarmStatistics','useAlarmTransitions','useAlarms','queryAlarmHistory',
    'acknowledgePointAlarm','getAlarmPermission','ackAlarmCondition','deleteAlarmCondition',
    'ackAlarmConditions','deleteAlarmConditions','updateAlarmField','readAlarmConfig','listAlarmGroups',
    'provideCurrentPage','useCurrentPage','useProjectContext','usePageMessage','sendPageMessage',
    'printTable','downloadTable','projectFiles','useSound','querySql','changeSqlRow','callCalculation',
    'queryRedis','changeRedis','queryDocuments','changeMongo','mqttDeviceDirectory','changeMqttDevice',
    'changeMyPassword','createRuntimeUser','resetRuntimePassword','manageDirectory','getProjectAccess',
    'listIdentityDirectory','logout','getTerminalInbox','sendTerminalMessage','getClientCount',
    'getAppLoginHistory','getLoginHistory','getCurrentUser'
  ]),
  '@kf/scene3d':Object.freeze(['Scene3D']),
  '@kf/documents':Object.freeze(['readDocxParagraphs']),
  '@kf/reports':Object.freeze(['readWorkbook','buildWorkbook','readCsv'])
});

export const previewImports=Object.freeze([
  'vue','element-plus','@element-plus/icons-vue','element-plus/es/locale/lang/zh-cn','element-plus/dist/index.css',
  'echarts',...Object.keys(sdkExports)
]);

// A registered source is not proof of permission. Never forward driver
// settings, references, project identities or credentials in this summary.
const sourceKinds=['point','history','liveAlarm','alarmArchive','sql','redis','mongo','calculation','mqtt'];
export function sourceSummary(row) {
  return {source:row.source,appId:row.appId,capabilities:sourceKinds.filter(kind=>row[kind])};
}
// end
