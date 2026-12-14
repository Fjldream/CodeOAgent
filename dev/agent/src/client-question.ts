// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import type {Context} from './shared.ts';
import {smartClientGuide} from './smart-client-guide.ts';
import {readSkill} from './skills.ts';
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
import {nativeUpgradeSteps, nativeUpgradeIntent} from './native-upgrade.ts';
import {wantsScriptExecution} from './script-execution.ts';
// end

export type InventoryScope = {revision:string; unreferenced:boolean; page:number};
type Prior = {context:Context; inventory?:InventoryScope};
type ClientRead =
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
  | {kind:'native-upgrade'}
  | {kind:'script-execution'}
// end
  | {kind:'guide'; module:'smart-client'|'page'; sections?:string[]; lines:string[]}
  | {kind:'inventory'; unreferenced:boolean; page:number; revision?:string}
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
  | {kind:'trace'}
  | {kind:'native-binding'}
// end
  | {kind:'runtime'; explainQuality:boolean};

// Resolve only single-purpose, read-only product operations. Mixed deliverables, edits,
// scripts to author and user-defined filters still go through the regular planner.
export function clientRead(question:string, context:Context, prior?:Prior): ClientRead | undefined {
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
  if (wantsScriptExecution(question, context)) return {kind:'script-execution'};
// end
  const q=question.replace(/\s+/g,'');
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
  if (nativeUpgradeIntent(q, context)) {
    if (context.kind === 'page' && context.object) return {kind:'native-upgrade'};
    return {kind:'guide', module:'page', lines:[
      '先在「客户端管理 → 页面管理」打开原二维页面，单选已有控件后可按保存绑定复查。本轮未读取具体页面。',
      ...nativeUpgradeSteps,
    ]};
  }
// end
  if (q.length>280 || !['general','client','page','smart-client'].includes(context.kind) ||
      /改写|改成|生成|帮我写|帮我删|请删除|批量|导出|做成|按.+(?:排序|分组)|改稿|写个|给我代码|迁移到|同时|另外|顺便/.test(q)) return;
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
  const how=/如何|怎么|怎样|哪里|哪儿|从哪|步骤|操作流程|怎么做|哪个入口/.test(q);
  if (context.kind === 'page' && context.control && context.object &&
      /选中|选区|这个控件|该控件|当前控件|当前标签/.test(q) &&
      /已保存.{0,8}(绑定|映射)|绑定了|绑定的.{0,6}变量|从哪一?个变量|刷新间隔|刷新周期/.test(q) &&
      !/运行|实际显示|实时值|当前值|现在的值|版本|发布|部署|状态|改绑|修改|添加|删除|新建|脚本怎么写|报警|计算|怎么绑定|应.*绑定|推荐|设置|属性列表/.test(q)) {
    return {kind:'native-binding'};
  }
// end
  const native=/原生(?:二维|2D|客户端)|(?:旧|原来|已有|现有|老)(?:的)?(?:二维|2D)(?:客户端|工程|画面)/i.test(q);
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
  const smart=/智能客户端|草稿联调|更新到节点|工作台.*工程版本/.test(q);
  if (context.kind === 'general' && how && !native && /节点|实例/.test(q) && /版本/.test(q) &&
      /同名|辨别|区分|识别|分辨/.test(q) && /运行|加载|部署/.test(q) &&
      !/当前|帮我查|列出|哪个版本|报警|脚本|计算|方案|工程组|回滚/.test(q)) {
    return {kind:'guide',module:'smart-client',sections:['release'],lines:[
      '先在运维中心按工程 ID、节点 ID、App ID 和端口逐台定位，同名应用不要合并。',
      '逐台记录最近发布标识、节点实装记录、运行页实际加载标识。已有原生工程沿用原入口，对照运行页面与已部署内容，版本字符串相同也要核对具体页面。',
      '智能客户端在「节点运行 → 工程版本」核对草稿和发布。用同一账号逐个打开目标运行页，点击扩展配对。在「工程工具 → 核对发布、实装版本与运行数据」选对应节点和 App，核对宿主版本、点值、质量和源时间。没有运行页观察时，只能确认登记信息。'
    ]};
  }
  if (context.kind === 'general' && native && !smart &&
      /工程变量|变量别名|映射点/.test(q) && /点名|数采点|采集点|源点|映射/.test(q) &&
      (how || /必须|需要一致|可以不同|一定要/.test(q)) &&
      !/脚本|列出|当前|帮我查|帮我改|实际绑定|报警|计算|报表|三维|方案|新建/.test(q)) {
    return {kind:'guide',module:'page',lines:[
      '原生二维工程的变量名与采集点名可以不同。仅凭名称相同或读数相近无法确认来源。',
      '沿用「客户端管理」打开原工程，按页面控件的绑定或连接脚本找到工程变量。在「工程变量」核对映射开关、订阅、数据源别名和映射点名。',
      '在「数据源管理」按别名核对目标数据源和 App，继续比对数采工程、设备及点地址。选中已保存控件可用工程工具追踪引用，再核对相同源时间的值、质量和画面显示。'
    ]};
  }
// end
  if (how && native && !smart && /接手|保留|继续|原来|原有|旧|已有|既有|原工程|现有|老工程/.test(q) &&
      !/接口|脚本|属性|事件|函数|报表|三维|3D|查询|列出|控件库|对比|区别/i.test(q)) {
    const page=readSkill('page');
    return {kind:'guide',module:'page',lines:[
      '沿用「客户端管理」中的原生二维工程。核对工程名、原页面与现用版本，先留存可恢复的副本。',
      '在原工程的「数据源管理」核对连接。需要新点时，在「工程变量 → 快速添加」选择目标点，核对别名和映射 Tag。',
      ...page.steps,
      '在原页新增或修改对应控件，按控件支持的方式绑定工程变量，保留其他控件、原首页和导航。保存后重开同一页面，先在测试实例核对状态变化和原有功能。确认后沿原客户端发布路径更新目标 App。'
    ]};
  }
  const newScreen = /新建|新做|新加|新画面|新页面|新看板|第一次|从零|首次/.test(q);
  const telemetry = /数采|采集点|实时点|实时数据|现场读数|实时读数|点值/.test(q);
  if (how && newScreen && telemetry && /画面|页面|前端|看板|智能客户端/.test(q) &&
      (context.kind==='general' || context.kind==='smart-client') && !native &&
      !/原生|旧|报警|计算|脚本|趋势|历史|报表|方案|架构|发布|部署|设备地址|驱动|报错|失败|为什么/.test(q)) {
    const sections=['start','data'];
    const guide=smartClientGuide(['start']);
    return {kind:'guide',module:'smart-client',sections,lines:[guide.title,...guide.steps,
      '已有数采点时先在「数据源管理」核对或创建工业实时数据源，确认连接到目标数采工程和运行实例。再回到智能客户端配置工程内来源。',
      ...smartClientGuide(['data']).steps]};
  }
  if (how && smart && !native && /App|节点|实例|运行页|发布版本/i.test(q) &&
      /版本|发布|部署|用了|用上|生效|更新|上线|加载/.test(q) &&
      !/报警|采集|计算|接口|脚本|帮我查|现在是|哪个版本|报错|失败|数据库/.test(q)) {
    const guide=smartClientGuide(['release']);
    return {kind:'guide',module:'smart-client',sections:['release'],lines:[guide.title,...guide.steps,
      '在运行标签页点击「KF 运行画面核对」扩展，再到同账号开发助手的「工程工具 → 核对发布、实装版本与运行数据」。指定目标 App 和节点，比较最近发布标识和宿主实际加载标识，再对照现场点值、质量、源时间与画面。缺少运行回执时只能确认发布或登记状态。']};
  }
  if (context.kind!=='smart-client' || native || /别的工程|其他工程|另一工程|跨工程|所有工程下|整个方案/.test(q)) return;
  const sameProject=prior?.context.kind===context.kind && prior.context.projectId===context.projectId;
  const previous=sameProject ? prior?.inventory : undefined;
  const page=/第(\d{1,5})页/.exec(q);
  if (previous && /^(?:请|再|看|继续|翻到|查看)*(?:下一页|上一页|第\d{1,5}页)[。.？?！!]*$/.test(q)) {
    const requested=page ? Number(page[1]) : previous.page+(q.includes('下一页')?1:-1);
    return {kind:'inventory',...previous,page:Math.max(1,requested)};
  }
  const unused=/未(?:发现|被|见|再)?(?:使用|引用|用到)|没(?:有)?(?:被|发现|在用|找到)?(?:用到|引用|使用)|闲置/.test(q);
  const inventory=/(?:工程|全部|所有|全量|哪些|多少个?)变量|变量(?:总数|清单|列表|一共)/.test(q);
  const follow=previous && /其中|那|这些|上面|刚才|哪些/.test(q);
  const list=/多少|哪些|多少个|几个|总数|清单|列表|列出|列举|全部|所有|分别|一共|引用位置/.test(q);
  if ((inventory && (list || unused) || follow && unused) &&
      !/当前(?:页面|组件|选区|文件)|这个(?:页面|组件|文件)|来源|点名|点址|寄存器|数据源|设备|脚本|计算|报警|趋势|实时|运行|质量|新增|如何添加|怎么添加|变量类型|单位|包含|开头|结尾|过滤/.test(q)) {
    return {kind:'inventory',unreferenced:unused,page:Math.max(1,Number(page?.[1]??1)),
      ...(follow && {revision:previous.revision})};
  }
  const quality=/质量(?:码)?/.test(q) && /写回|写入|脚本执行/.test(q) && /成功|生效|证明|确认|判断/.test(q);
  if (quality && !/阈值|报警|公式|代码|怎么写|哪些点/.test(q)) return {kind:'runtime',explainQuality:true};
  if (/脚本/.test(q) && /哪个|哪段|哪些|哪一个|追踪|追溯|从哪/.test(q) &&
      /读点|读了|读取|输入点|输出点|写回|写到|写入/.test(q) &&
      !/实时|运行|当前值|实测|验证|核验|发布|报警|怎么写|如何写|如何调用|示例|代码|建议|报错/.test(q)) return {kind:'trace'};
}

export const qualityExplanation =
  '仅凭质量码不能确认某轮脚本写回成功。旧值也可能保持好质量，采样源时间和脚本执行时间可能不同。请核对同一版本、节点与 App 的触发时刻、输入、写回返回码以及下一周期的结果变化。';
// end
