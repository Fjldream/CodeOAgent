// modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
// modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
export function requestsAlarmArchive(message) {
  return /queryAlarmHistory|alarm history|historical alarms|历史报警|报警(?:历史|归档)|(?:昨天|昨日|昨晚|上周|过去|上个月).{0,18}报警/iu.test(message);
}
// end
export function requestsHistoryData(message) {
  if (/(?:怎么|如何|为什么|解释|只讨论|先讨论|不要改|不改代码|是否支持|支持.{0,20}[吗么]|能(?:否|不能)查询|可以查询.{0,25}吗|how to)/iu.test(message)) return false;
  if (/(?:颜色|样式|字号|字体|布局)/u.test(message) &&
      !/(?:接入|改用|调用|查上来|读取|对接|按.{0,12}接口)/u.test(message)) return false;
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  if (requestsAlarmArchive(message) && !/queryHistory|历史(?:曲线|趋势)/iu.test(message)) return false;
  // end
  return /(?:历史(?:数据|记录|曲线|趋势|查询)|historical|queryHistory|history (?:data|query|chart))/iu.test(message) &&
    /(?:查询|查出|查上来|读取|接入|改用|使用|显示|展示|绘制|生成|添加|新增|画|query|fetch|load|show)/iu.test(message) &&
    !/(?:只|仅)(?:改|调).{0,8}(?:样式|颜色|位置|字号)/u.test(message);
}
// end
