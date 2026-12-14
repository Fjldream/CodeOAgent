// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
function sourceQuestion({ name, device, address }) {
  const details = [device && '设备「' + device + '」', address && '地址「' + address + '」'].filter(Boolean);
  return '请继续核对输入点「' + name + '」的来源' +
    (details.length ? '，本次选择' + details.join('，') : '') + '。请核实能否唯一定位。';
}

export function reviewChoices(board, turn, context) {
  if (board?.membership !== 'inside' || turn?.status !== 'done' ||
      turn.context?.projectId !== context.projectId || turn.context?.kind !== context.kind) return;
  const text = [turn.question, turn.answer].join('\n');
  const points = board.points || [];
  const readable = points.filter(point => point.read);
  const name = board.point;
  const pointPending = board.steps?.some(step => step.key === 'point' && step.status !== '已回读');
  if (pointPending && !board.appPending && (/点位|点名|同名点|输入点|数采点|采集点/.test(text) || (name && text.includes(name)))) {
    const matches = name ? readable.filter(point => point.name === name) : readable;
    const rowKey = point => JSON.stringify([point.device, point.name, point.address]);
    if (matches.length > 1 && new Set(matches.map(rowKey)).size === matches.length) {
      const counts = new Map();
      for (const point of points) counts.set(point.name, (counts.get(point.name) || 0) + 1);
      // The generated follow-up includes the name again. Do not prompt for the same source on its own reply.
      if (matches.some(point => counts.get(point.name) > 1 && turn.question === sourceQuestion(point))) return;
      return {
        title: name ? '请选择 ' + name + ' 的来源' : '请选择要核对的输入点',
        rows: matches.map(point => ({
          id: rowKey(point),
          label: [point.device, point.name].filter(Boolean).join(' / '),
          detail: point.address ? '地址 ' + point.address : '',
          point,
          // The saved focus API only accepts a unique point name.
          followUp: counts.get(point.name) > 1,
          question: counts.get(point.name) > 1 ? sourceQuestion(point) : undefined,
        })),
      };
    }
  }
  const uniquePoint = !name || points.filter(point => point.name === name).length === 1;
  if (uniquePoint && !board.app && board.apps?.length > 1 &&
      new Set(board.apps.map(app => app.appId)).size === board.apps.length && /目标实例|运行实例|目标\s*App|选择实例|多个实例/i.test(text)) {
    return {
      title: '请选择要核对的目标实例',
      rows: board.apps.map(app => ({
        id: app.appId, label: app.name,
        detail: board.apps.some(other => other !== app && other.name === app.name && other.nodeId === app.nodeId)
          ? [app.nodeId,app.appId].filter(Boolean).join(' · ') : app.nodeId,
        app,
      })),
    };
  }
}
// end
