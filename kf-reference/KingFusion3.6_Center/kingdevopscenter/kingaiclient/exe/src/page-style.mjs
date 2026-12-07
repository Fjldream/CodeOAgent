// modified by jinlong.feng at 2026-12-04 智能客户端通用KF默认视觉
export const defaultPageDesign = '客户的文字、参考图和已经确定的工程设计优先，已有页面延续配色和排版。未定风格的新界面采用 KF 开发态默认风格。首屏优先展示用户最关心的内容，突出一个主要操作。手机以一整块连续白底承载内容，核心读数直接排在页面上；紧凑的辅助摘要之后马上露出多行记录。列表旁的小主按钮和当前导航使用 KF 蓝，记录用细线分隔、图标单色。桌面沿用这些层级并按任务扩充分栏或表格。';

const palette = '--app-primary:#0348dd、--app-bg:#e9edf2、--app-surface:#ffffff、--app-text:#18263a、--app-text-secondary:#576779、--app-border:#e2e7ed';

// modified by jinlong.feng at 2026-12-04 智能客户端通用KF默认视觉
const layoutReference = [
  '选用 KF 默认风格时，下面是同一工作面的 CSS 排版示例。按职责映射到实际元素和选择器，只取本页需要的部分。',
  '.page { background:#fff; color:#18263a; padding:16px; }',
  '.key-value { font-size:clamp(32px,8vw,44px); font-weight:650; line-height:1.1; font-variant-numeric:tabular-nums; }',
  '.supporting-summary { padding:10px 12px; background:#f1f5fb; border-radius:8px; }',
  '.section-heading { display:flex; align-items:center; justify-content:space-between; gap:12px; }',
  '.section-heading .primary-action { width:auto; background:#0348dd; color:#fff; border-radius:6px; }',
  '.record { display:flex; align-items:center; gap:12px; min-height:46px; border-bottom:1px solid #e2e7ed; }',
  '.record-icon { color:#576779; background:#f1f5fb; border-radius:6px; }',
  '让主要信息区和明细共用白底，不给每组另画边框。若有多条记录，390×760 手机首屏以可读字号露出约三至四行；压缩摘要和次要操作占用的空间。分类图标沿用同一种中性色，优先使用线形图标，状态色只用于需要区分的状态。'
].join('\n');
// end

export function pageStyleGuide(stage, file, referenceImage, scoped, projectLayout) {
  if (stage === 'answer' || (['create', 'patch'].includes(stage) && file?.endsWith('.js'))) return '';
  if (scoped) return '仅调整本轮选区。按客户文字和参考图处理，延续周边的层级、间距和色彩。客户明确要切换到 KF 风格时，只在选区内使用白色内容面、深色主信息、KF 蓝操作或选中态。';
  if (referenceImage !== undefined) return '按本轮文字说明和参考图实现视觉设计。仅借用布局时沿用工程配色；若工程配色也未定，采用白色内容面、深色文字、浅分隔线、KF 蓝主操作和选中态。主题变量为 ' + palette + '。';
  if (stage === 'brief') return defaultPageDesign;
  return [
    defaultPageDesign,
    '先根据本页的使用场景决定首屏的一项核心信息、一个常用动作和紧接着可读的业务内容。总览可突出关键读数与最近记录或待办；列表突出可比较的行；表单突出当前输入与提交；详情突出对象及其关键属性。按实际功能取舍，不为凑布局增设模块或按钮。',
    '使用主题变量 ' + palette + '。手机使用连续白色工作面，桌面可在蓝灰背景上放一块白色工作面。相邻组用留白或 1px 浅分隔线区分；辅助摘要可用 #f1f5fb 浅底和 6–8px 圆角。避免深色渐变大卡、明显投影、每项一张卡、彩色圆形快捷入口和装饰徽章。',
    '系统中文字体。页面标题 20–28px 半粗，如有核心数值用 32–44px 深色等宽数字，比标签明显大；正文 14–16px，次要标签 12–14px。金额或同类读数右对齐，说明、时间用次级文字。小图标统一单色线形，来源用工程已有图标或内联矢量图形，避免 emoji。状态只在对应数值或标记上用色，同时保留文字。',
    '每个工作面只强调一个高频操作，紧邻它所操作的内容，次要操作使用文本或轻描边。桌面让筛选、列标题及数据对齐；窄屏让摘要紧凑，常用记录或待办在首屏就露出实际行。若需求包含手机导航，在视口底部留白底标签栏、图标加短文字，当前项着蓝色，同时为末行预留栏高和安全区；触控目标至少 44×44px。按需求和工程路由确定栏目。',
    // modified by jinlong.feng at 2026-12-04 智能客户端通用KF默认视觉
    layoutReference,
    // end
    projectLayout?.factoryPageStyle && '当前为出厂占位工程。单页将变量显式写在本次生成的 Vue 根容器，替换下例选择器；多页可用本次生成的共享主题。示例：.home-page { ' + palette.replaceAll('、', '; ') + '; --el-color-primary:var(--app-primary); color:var(--app-text); background:var(--app-surface); min-height:100vh; }',
    'related 中的定制主题和同组页面 CSS 是延续现有设计的依据。只有占位页与出厂基础 CSS 时视为未设计。客户明确要求整页切换风格时按指定范围应用。交稿前按目标视口检查首屏内容、主操作、行对齐和底部遮挡。'
  ].filter(Boolean).join('\n');
}
// end
