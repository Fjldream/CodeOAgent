// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
// Group by the deployed instance, including when two instances have the same name.
export function groupProjectSources(capabilities) {
  const sources = new Map();
  for (const [kind, items] of Object.entries(capabilities)) {
    for (const item of items) {
      if (!item?.appId || !item.projectId || !item.ref) continue;
      const {appId, projectId, source} = item;
      if (!sources.has(appId)) sources.set(appId, {appId, projectId, source});
      sources.get(appId)[kind] = item;
    }
  }
  return [...sources.values()];
}

export function projectSources(bindings) {
  if (Array.isArray(bindings?.dataSources)) return bindings.dataSources;
  const points = (bindings?.variables || []).map(({appId, projectId, source, sourceId}) =>
    ({appId, projectId, source, ref:sourceId}));
  return groupProjectSources({
    point:points,
    history:[bindings?.historySource],
    liveAlarm:[bindings?.liveAlarmSource],
    alarmArchive:[bindings?.alarmArchive],
  });
}
// end
