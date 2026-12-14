// modified by jinlong.feng at 2026-11-25 方案操作一次交付
// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
import { solutionRoute, solutionStage, type StartQuery } from './solution-start.ts';
// end

export type GuideEvidence = {
  links: { alarm: string; source: string; alias: string; upstreamChecked: boolean }[];
  sources: string[];
  alarms: string[];
  pointOptions?: string[];
  pointProject?: string;
  savedRule?: { alarm: string; limits: string; accepted: boolean; candidatePoint?: string };
};

// KF identifiers are literal text inside the existing renderer’s inline-code spans.
export function codeName(name: string) {
  return /[`\r\n]/.test(name) ? '「'+name.replace(/[\r\n]+/g,' ')+'」' : '`'+name+'`';
}

export function sourceInstruction(evidence: GuideEvidence) {
  const { links, sources } = evidence;
  if (links.length === 1) {
    const link = links[0];
    return '使用数据源工程 ' + codeName(link.source) + '。报警工程 ' + codeName(link.alarm) + ' 已保存这条连接，工程内名称是 ' + codeName(link.alias) + '。';
  }
  if (links.length) return '按报警工程的「数据词典」中该点的连接名选择数据源。已保存的对应关系为'
    + links.map(link => codeName(link.alarm) + ' / ' + codeName(link.alias) + ' → ' + codeName(link.source)).join('，') + '。';
  if (sources.length) return '可核对的数据源工程有 ' + sources.map(codeName).join('、') + '。打开目标报警工程的「数据源管理」，对照实例和点表选用其中的实时源，再记下工程内连接名。';
  return '到「数据源管理」打开或新建工业实时源，选择目标数采工程和运行实例，保存并试读该点。';
}

export function planInstructions(query: StartQuery, evidence: GuideEvidence, point: string | undefined, subject: string) {
  const alarm = query.goals.includes('alarm') || query.goals.includes('alarmWindow');
  const hasLiveInputs = ['device', 'point', 'realtime', 'unknown'].includes(query.input);
  const steps: string[] = [];
  const pointName = point || evidence.savedRule?.candidatePoint;
  const target = pointName ? codeName(pointName) : '前面核对的采集点';
  // The source is conditional until an existing input has been identified.
  const inferredInput = query.input === 'unknown' && (alarm || evidence.pointProject)
    ? (evidence.pointProject || evidence.links.length ? 'point' : 'device') : query.input;
  const route = solutionRoute({ ...query, input: inferredInput });
  if (!route.route.length) {
    if (query.input === 'unknown' && query.goals.length) {
      const branches: [StartQuery['input'], string][] = query.goals.includes('report')
        ? [['history','历史记录'],['database','关系库记录'],['static','固定内容']]
        : [['point','实时点'],['static','静态内容']];
      for (const [input,label] of branches) {
        const branch = solutionRoute({...query,input}).route;
        // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
        if (branch.length) steps.push('采用'+label+'时，'+branch.map(key=>solutionStage(key, query)[2]).join(' '));
        // end
      }
      // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
      if (steps.length) steps.push(solutionStage('release', query)[3]);
      // end
    }
    return steps;
  }
  for (const stage of route.route) {
    if (alarm && hasLiveInputs) {
      if (stage === 'acquire' || stage === 'point') {
        if (evidence.pointProject || evidence.savedRule) continue;
        const options = evidence.pointOptions?.length ? '可核对的点有 '+evidence.pointOptions.map(codeName).join('、')+'。' : '';
        steps.push(stage === 'acquire' && !evidence.links.length && !options
          ? '**接入现场设备**　已有'+subject+'的采集点可直接复用。只有现场设备时，在「数采管理」新建数采工程，在「数采设备」配置驱动和通信地址，在「数采变量」按点表建点并保存。'
          : '**核对输入点**　在「数采变量」对照设备、地址和单位，确定'+subject+'对应的完整点名。'+options);
        continue;
      }
      if (stage === 'monitor') {
        if (!evidence.savedRule) steps.push('**核对采集值**　需要时发布数采工程并启动数采 App，在「监视」输入'+(point ? codeName(point) : '完整点名')+'，查看数值、质量和采样时间。');
        continue;
      }
      if (stage === 'realtime' || stage === 'reuseRealtime') {
        if (evidence.links.length) {
          const unchecked = evidence.links.filter(link=>!link.upstreamChecked).map(link=>link.source);
          if (unchecked.length) steps.push('**核对数据源上游**　在「数据源管理」打开 '+[...new Set(unchecked)].map(codeName).join('、')+'，核对上游数采工程和实例，保存后试读目标点。');
        } else steps.push('**选择实时数据源**　'+sourceInstruction(evidence) + (evidence.sources.length ? ' 核对源端的值和采样时间。' : ''));
        continue;
      }
      if (stage === 'alarm') {
        const saved = evidence.savedRule;
        if (saved) {
          if (saved.candidatePoint) steps.push('**核对业务点**　对照现场点表确认'+subject+'是否对应 '+codeName(saved.candidatePoint)+'。若一致，可沿用下面这条已保存的报警规则。若不同，在「数据词典」选择实际点并配置其报警属性。');
          if (!saved.accepted) steps.push('**核对报警限值**　在 '+codeName(saved.alarm)+' →「数据词典」→ '+target+' →「编辑 → 报警属性」对照现场口径。已保存 **'+saved.limits+'**。数值符合现场要求即可沿用，需要调整时按现场单位修改限值、死区或延时并保存。');
        } else {
          const location = evidence.alarms.length === 1 ? '打开报警工程 '+codeName(evidence.alarms[0])
            : evidence.alarms.length ? '从 '+evidence.alarms.map(codeName).join('、')+' 选择目标报警工程'
            : '在「报警管理」打开或新建目标报警工程';
          const link = evidence.links.length === 1 ? '选择连接 '+codeName(evidence.links[0].alias) : '选择已关联的实时源连接';
          steps.push('**配置报警规则**　'+location+'。'+(!evidence.links.length ? '在工程内「数据源管理」关联选定的实时源。' : '')
            +'在「数据词典」查找'+target+'，缺少词条时用「快速添加」'+link+'和对应点。到「编辑 → 报警属性」启用报警，按现场要求填写限值、死区和延时，保存并重开核对。');
        }
        continue;
      }
      if (stage === 'release') {
        const instance = evidence.savedRule?.alarm || (evidence.alarms.length === 1 ? evidence.alarms[0] : undefined);
        steps.push('**发布与更新**　若本次修改了配置，发布变更的工程，在运维中心确认目标节点上的 App 已更新并启动。');
        steps.push('**验证报警**　在'+(instance ? ' '+codeName(instance)+' 对应的报警 App' : '目标报警 App')+' 中用测试输入覆盖触发和恢复条件，核对 '+(evidence.savedRule?.candidatePoint ? '最终选定点' : target)+' 的发生、恢复事件与时间。**运行结果待实测。**');
        continue;
      }
    }
    // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
    const [,label,action,check] = solutionStage(stage, query);
    // end
    steps.push('**'+label+'**　'+action+' '+check);
  }
  return steps;
}

// end
