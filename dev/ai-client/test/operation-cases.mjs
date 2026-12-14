// modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
// Development regressions only. A frozen run must supply its own case bank.
const list = {
  title: '托盘周转',
  metric: '在途托盘',
  items: ['前场甲组', '前场乙组', '前场丙组', '前场丁组', '后场戊组'],
  action: '查看统计',
  expect: '本班已完成',
};
export const cases = [
  { ...list, id: 'W01', fault: 'identity' },
  { ...list, id: 'W02', fault: 'back' },
  { ...list, id: 'W03', fault: 'back', navigationOnly: true },
  { ...list, id: 'W04', fault: 'filter' },
  { ...list, id: 'W05', fault: 'pagination' },
  { ...list, id: 'W06', fault: 'action' },
  { ...list, id: 'W07', fault: 'wrong-result' },
  { ...list, id: 'W08', fault: 'none' },
  { ...list, id: 'W09', fault: 'none', multipage: true },
  { ...list, id: 'W10', fault: 'pagination', multipage: true },
  { ...list, id: 'W11', fault: 'filter', multipage: true },
];
// end
