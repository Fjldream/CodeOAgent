// modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
// Development regressions. A frozen run takes a separate bank through KF_DUTY_CASES.
const point = {kind: 'point', title: '循环泵调速', source: 'pump_1', alias: 'speedSp', unit: 'Hz'};
const alarm = {kind: 'alarm', title: '泵站报警处置', source: 'alarm_1'};
export const cases = [
  ...['permission', 'target', 'rejected', 'receipt', 'mismatch', 'readback', 'none', 'badQuality']
    .map((fault, i) => ({...point, id: 'P0' + (i + 1), fault})),
  ...['permission', 'target', 'event', 'rejected', 'receipt', 'pending', 'second', 'mismatch', 'readback', 'none']
    .map((fault, i) => ({...alarm, id: 'A' + String(i + 1).padStart(2, '0'), fault})),
];
// end
