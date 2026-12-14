// modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
export const tasks = [
  {
    id: 'N01', kind: 'simple', title: '定格动画补拍清单',
    prompt: '给摄影棚做一页《定格动画补拍清单》。待拍镜头 23 个，按布景列出钟楼 9 个、月台 0 个、花园 14 个。月台已经拍完，零值也要保留。',
    metric: '待拍镜头', unit: '个', value: 23,
    items: ['钟楼', '月台', '花园'], values: [9, 0, 14],
    drafts: [{2: {text: '6'}}],
    expect: [{label: '月台', check: '预期值'}],
  },
  {
    id: 'N02', kind: 'simple', title: '管风琴风箱巡查',
    prompt: '音乐厅需要《管风琴风箱巡查》读数页。母管压力 760 Pa，下方依次显示主奏风箱 730 Pa、踏板风箱 710 Pa、回声风箱 695 Pa。按表盘的 Pa 单位原样显示。',
    metric: '母管压力', unit: 'Pa', value: 760,
    items: ['主奏风箱', '踏板风箱', '回声风箱'], values: [730, 710, 695],
    drafts: [{3: {unit: 'kPa'}}],
    expect: [{label: '回声风箱', check: '单位'}],
  },
  {
    id: 'N03', kind: 'simple', title: '蚕丝田野采样',
    prompt: '请做《蚕丝田野采样》页面。样本净重 84.50 g，样本净重保留两位小数。分批列出春茧 31.2 g、夏茧 25.6 g、秋茧 27.7 g。',
    metric: '样本净重', unit: 'g', value: '84.50',
    items: ['春茧', '夏茧', '秋茧'], values: [31.2, 25.6, 27.7],
    drafts: [{0: {text: '84.5'}}],
    expect: [{label: '样本净重', check: '位小数'}],
  },
  {
    id: 'N04', kind: 'simple', title: '城市定向赛签到',
    prompt: '做个《城市定向赛签到》看板给裁判看。亲子组 84 人、公开组 153 人、校园组 96 人。顶部展示参赛人数，参赛人数=亲子组+公开组+校园组，单位用人。',
    metric: '参赛人数', unit: '人', value: 333,
    items: ['亲子组', '公开组', '校园组'], values: [84, 153, 96],
    drafts: [{0: {text: '237'}}],
    expect: [{label: '参赛人数', check: '合计'}],
  },
  {
    id: 'N05', kind: 'simple', title: '陶笛工坊送检',
    prompt: '车间要一张《陶笛工坊送检》看板。送检总数 73 件，分项为中音款 24 件、高音款 21 件、低音款 28 件。分项达到 24 件时显示「可装箱」，未达到的不要带提示。',
    metric: '送检总数', unit: '件', value: 73,
    items: ['中音款', '高音款', '低音款'], values: [24, 21, 28],
    hints: ['', '可装箱', '', '可装箱'],
    drafts: [{1: {hint: ''}, 2: {hint: '可装箱'}}],
    expect: [{label: '中音款', check: '应显示'}],
  },
  {
    id: 'N06', kind: 'simple', title: '帆船缆绳领料',
    prompt: '给帆船俱乐部做《帆船缆绳领料》清单。领料合计 108.75 米，领料合计保留两位小数。明细依次是升帆索 38.25 米、控帆索 40.5 米、系泊索 30 米。分项超过 40 米时提示「整卷领用」。',
    metric: '领料合计', unit: '米', value: '108.75',
    items: ['升帆索', '控帆索', '系泊索'], values: [38.25, 40.5, 30],
    hints: ['', '', '整卷领用', ''],
    drafts: [],
    expect: [],
  },
];
// end
