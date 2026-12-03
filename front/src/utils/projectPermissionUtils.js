// modified by jinlong.feng at 2026-11-09 运维中心权限改造
/** Status/performance remain readable for every application visible in the node list. */
export function getPollableAppIds(apps) {
  return [...new Set((apps || [])
    .filter(app => typeof app?.appId === 'string' && app.appId.length > 0)
    .map(app => app.appId))];
}

/** Apply the ordinary-user display rule before grouping, counting and polling. */
export function getVisibleApps(apps, userType) {
  if (userType === '02' || userType === '05') return apps || [];
  if (userType === '03') return (apps || []).filter(app => app?.canOperate === true);
  return [];
}
// end
