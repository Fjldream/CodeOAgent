// modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
// 文件服务同一工程保留每次发布。时间相同时按文件服务登记顺序从新到旧排列。
export function publishedReleases(rows) {
  return rows.filter(row => row.canOperate === true && row.projectType === 7 &&
    (row.projectStatus === undefined || row.projectStatus === 0) &&
    /^[0-9a-f]{32}$/.test(row.projectVersion) && Number.isFinite(Date.parse(row.publishTime)))
    .reverse().sort((left, right) => Date.parse(right.publishTime) - Date.parse(left.publishTime));
}

export function selectableProjects(group) {
  if (group.groupType !== 7) return group.projectList.filter(row => row.canOperate === true);
  const projects = new Map();
  for (const row of publishedReleases(group.projectList)) {
    const key = JSON.stringify([row.tenantId, row.solutionId, row.projectId]);
    if (!projects.has(key)) projects.set(key, row);
  }
  return [...projects.values()];
}
// end
