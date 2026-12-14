// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
import { smartClientGuide } from './smart-client-guide.ts';
import type { GuideTopic } from './skills.ts';

// Supplement a model-selected public guide. Never replace an engineering query, a
// scoped symbol lookup or the user's existing native editor with a different host.
export function engineeringGuide(
  guide: { title: string; steps: string[]; version: string },
  topic: GuideTopic | undefined,
  entry: string,
  question: string,
) {
  if (!topic || topic.inquiry) return guide;
  const diagnosis = topic.module === 'calculation' && /周期|定时|每(?:秒|分钟|小时)/.test(question) &&
    /不变|不再变化|不更新|旧值|停写|未更新|不执行|排查|故障|核对|验证/.test(question) &&
    !/接口|函数|参数|调用示例|代码示例|怎么写|写个|写一段|\b(?:KH|KIO|KDB|SQL)\w*/i.test(question) &&
    !(topic.symbol && question.toLowerCase().includes(topic.symbol.toLowerCase()));
  if (diagnosis) {
    return {version: guide.version, title: '周期计算的读点和写回核对', steps: [
      '在计算工程找到周期性脚本，核对启用状态、周期、有效时段。按工程、节点、App 和已部署版本核对脚本正文及最近的触发时间、异常记录。',
      '按脚本实际连接别名核对输入点、读返回码、质量和源时间。对照采样窗口与缺样分支，手工复算。输入恒定时结果可以相同。',
      '找出写回的连接、目标点及返回码。使用 KIO 时按 KIOQueryDatas 和 KIOUpdateDatas 分别查读写，其他适配器按实际接口核对。',
      '在下一周期回读目标点的值和时间，与同一轮输入复算结果及客户端映射比较。未取得执行回执时不要仅凭好质量或进程状态断定写回成功。',
    ]};
  }
  if (topic.symbol || !['page','smart-client','datasource','calculation','runtime','collection','alarm'].includes(topic.module)) return guide;
  const native = /原生|二维|旧版?工程|原有页面|已有客户端|控件库|2D/i.test(question) || ['client','page','report','scene'].includes(entry);
  const page = /界面|画面|页面|看板|仪表盘|大屏|客户端|前端|监控屏/.test(question);
  const point = /实时|采集|数采|点位|点名|读数|变量|取值|数据源|数据绑定|测点|数据刷新/.test(question);
  const extra: string[] = [];
  let base = guide;
  const quality = /质量|缺值|空值|无数据|读不到|零值|显示零|显示\s*0|断线|不刷新/.test(question);
  if (topic.module === 'page' && !native && ['general','smart-client'].includes(entry) && page && (point || quality) &&
      !/控件|事件脚本|报表|三维|属性面板/.test(question)) {
    base = smartClientGuide(['data','preview']);
  }
  if (topic.module === 'page' && native && point) {
    extra.push('工程变量名可以与数采点名不同。到原工程「工程变量」查看映射，按数据源别名找到连接的 App，核对实际点名、数据类型和读写权限。再检查控件绑定的变量名，用同一时刻的点值和源时间验证。');
  }
  if (['collection','datasource'].includes(topic.module) && /数采|采集/.test(question) && /实时源|数据源|订阅/.test(question)) {
    extra.push('数采工程通过设备驱动和寄存器地址把现场信号采成点。工业实时数据源选择目标数采工程和实例，向有权使用的应用提供读数、订阅或写回接口。客户端把源实例和点映射为工程变量，计算工程通过连接别名访问同一来源。');
  }
  if (topic.module === 'alarm' && /订阅|网络模式|没有报警|没有.{0,6}事件|超限|恢复|激活|未触发|不触发|MQTT/i.test(question)) {
    extra.push('先在已保存词条核对使能和触发、恢复条件，再查当前报警，最后用事件 ID 和发生、恢复时间核对历史记录。当前列表为空不能证明没有发生过报警。');
  }
  if (page && quality) {
    extra.push('先看读取错误，再看值是否缺失、质量和源时间。请求失败时显示错误，null 或缺项显示缺值，不能填成 0。数采质量 192 且源时间在有效采样期时，数值 0 应正常显示。坏质量、未知质量和超期样本分别标注，禁止把保留的旧值当成最新测量。');
  }
  if (topic.module === 'runtime' && /节点|实例|同名|版本|加载/.test(question)) {
    extra.push('先按工程 ID、节点 ID 和 App ID 锁定实例，逐台比较最近发布、运维登记和运行宿主实际加载版本。不要仅按名称选中。版本不符时检查部署目标、发布记录和运行页是否仍为旧会话。');
    if (!native && /智能客户端|运行页|加载|同名/.test(question)) {
      extra.push('智能客户端需同一账号打开目标运行页，通过扩展配对后在「核对发布、实装版本与运行数据」中复查。缺少观察时只能确认登记状态。');
    }
  }
  if (topic.module === 'calculation' && /写回|写入|结果|不变|未更新|不执行|排查|故障/.test(question)) {
    extra.push('排查周期计算时先核对实际部署脚本、启用开关、触发时刻及异常记录。按连接别名核实读点，检查 KIOQueryDatas 返回码、输入值、质量和源时间，缺样时核对脚本是否主动停写。');
    extra.push('对照计算公式与窗口，核对 KIOUpdateDatas 目标、返回码及下一周期的回读结果。输入恒定时结果可能不变，需同时看计算时间。仅有好质量或进程运行不能证明本轮成功。');
  }
  return extra.length ? {...base, steps: [...base.steps, ...extra]} : base;
}
// end
