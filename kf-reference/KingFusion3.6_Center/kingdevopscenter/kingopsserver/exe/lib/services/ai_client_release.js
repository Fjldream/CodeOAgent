// modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
const versionPattern = /^[a-f0-9]{32}$/;

function belongsToApp(row, app) {
  return row?.projectType === 7 && row.projectStatus === 0 &&
    row.projectId === app.projectId && String(row.tenantId) === String(app.tenantId) &&
    row.solutionId === app.solutionId && versionPattern.test(row.projectVersion);
}

async function resolveRelease(fileService, app, requestedVersion, accessToken) {
  // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
  let version;
  const catalog = await fileService.getProjectList(accessToken);
  if (catalog?.code !== 0 || !Array.isArray(catalog.data)) throw Error("无法读取已发布工程清单");
  let latestTime = -Infinity;
  // KF 文件服务按登记顺序返回清单，同毫秒发布时取后登记的版本。
  for (const group of catalog.data) {
    if (group.groupType !== 7) continue;
    for (const row of group.projectList) {
      if (!belongsToApp(row, app)) continue;
      const time = Date.parse(row.publishTime);
      if (!Number.isFinite(time)) throw Error("工程发布记录缺少有效的发布时间");
      if (time >= latestTime) {
        latestTime = time;
        version = row.projectVersion;
      }
    }
  }
  if (!version) throw Error("请先发布工程，再部署");
  if (requestedVersion !== undefined && requestedVersion !== version) throw Error("请刷新后部署工程的最新发布内容");
  // end
  const publication = await fileService.getProject({projectId: app.projectId, projectVersion: version}, accessToken);
  const row = publication?.data?.data?.project;
  if (publication?.code !== 0 || publication.data?.code !== 0 ||
      !belongsToApp(row, app) || row.projectVersion !== version) throw Error("目标版本尚未发布或与当前工程不符");
  return version;
}

module.exports = {resolveRelease};
// end
