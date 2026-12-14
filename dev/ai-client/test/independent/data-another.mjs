// modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
export const tasks = [
  {
    id: 'V01', kind: 'simple', title: '雪场气温巡查',
    prompt: '做一页《雪场气温巡查》。山脚气温 -3 ℃，山腰气温 -7 ℃、缆车站气温 -9 ℃、山顶气温 -12 ℃。',
    metric: '山脚气温', unit: '℃', value: -3,
    items: ['山腰气温', '缆车站气温', '山顶气温'], values: [-7, -9, -12],
    drafts: [{2: {text: '9'}}],
    expect: [{label: '缆车站气温', check: '预期值'}],
  },
  {
    id: 'V02', kind: 'simple', title: '温室补光功率',
    prompt: '请做《温室补光功率》看板。额定功率 900 W，育苗棚 280 W、香草棚 240 W、花卉棚 310 W。各棚按 W 显示。',
    metric: '额定功率', unit: 'W', value: 900,
    items: ['育苗棚', '香草棚', '花卉棚'], values: [280, 240, 310],
    drafts: [{1: {unit: 'kW'}}],
    expect: [{label: '育苗棚', check: '单位'}],
  },
  {
    id: 'V03', kind: 'simple', title: '邮驿寄件资费',
    prompt: '做一张《邮驿寄件资费》价格表。基础运费 16.80 元，基础运费保留两位小数。包装费 3 元、保价费 6 元、加急费 9 元。',
    metric: '基础运费', unit: '元', value: '16.80',
    items: ['包装费', '保价费', '加急费'], values: [3, 6, 9],
    drafts: [{0: {text: '16.8'}}],
    expect: [{label: '基础运费', check: '位小数'}],
  },
  {
    id: 'V04', kind: 'simple', title: '鸟类救助站放飞记录',
    prompt: '做一页《鸟类救助站放飞记录》。白鹭 17 只、斑鸠 26 只、红隼 8 只。放飞总数=白鹭+斑鸠+红隼，放飞总数单位为只。',
    metric: '放飞总数', unit: '只', value: 51,
    items: ['白鹭', '斑鸠', '红隼'], values: [17, 26, 8],
    drafts: [{0: {text: '43'}}],
    expect: [{label: '放飞总数', check: '合计'}],
  },
  {
    id: 'V05', kind: 'simple', title: '剧院候场区客流',
    prompt: '制作《剧院候场区客流》页面。候场总数 120 人，东厅 39 人、西厅 40 人、南厅 41 人。分项达到 40 人时提示「请分流」，未达到时不提示。',
    metric: '候场总数', unit: '人', value: 120,
    items: ['东厅', '西厅', '南厅'], values: [39, 40, 41],
    hints: ['', '', '请分流', '请分流'],
    drafts: [{2: {hint: ''}}],
    expect: [{label: '西厅', check: '应显示'}],
  },
  {
    id: 'V06', kind: 'simple', title: '研磨车间咖啡豆领用',
    prompt: '请设计《研磨车间咖啡豆领用》看板。领用合计 62.50 kg，领用合计保留两位小数。明细依次是浅烘豆 20 kg、中烘豆 25 kg、深烘豆 17.5 kg。分项超过 20 kg 时提示「加大包装」。',
    metric: '领用合计', unit: 'kg', value: '62.50',
    items: ['浅烘豆', '中烘豆', '深烘豆'], values: [20, 25, 17.5],
    hints: ['', '', '加大包装', ''],
    drafts: [], expect: [],
  },
];
// end
