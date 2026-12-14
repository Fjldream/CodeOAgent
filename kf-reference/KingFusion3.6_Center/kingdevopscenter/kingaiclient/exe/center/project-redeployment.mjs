// modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
import { ClientError, resourceKey, revisionKey } from '../src/project-store.mjs';

export function createProjectRedeployment(call) {
  // A node has a single transfer client. Wait for each accepted command before submitting the next.
  async function waitForCommand(token, cmdId) {
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline) {
      try {
        await call(token, '/opscenter/api/v1/apps/cmds/status?cmdId=' + encodeURIComponent(cmdId));
        return;
      } catch (error) {
        if (![20802, 20803].includes(Math.abs(error.kfCode))) throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 750));
    }
    throw new ClientError(504, '节点仍在执行，请稍后刷新并核对运行版本。');
  }

  const active = new Set();
  async function installed(actor) {
    const rows = await call(actor.token, '/opscenter/api/v1/apps/appBaseListData');
    if (!Array.isArray(rows)) throw new ClientError(502, '无法核对运维中心的 App 清单。');
    return rows.filter(app => String(app.tenantId) === actor.tenant && Number(app.projectType) === 7 &&
      Number(app.appDeployStatus) === 1 && !app.debug && !app.isLoadApp);
  }

  async function update(actor, projectId, prepareRelease) {
    const key = actor.tenant + '/' + projectId;
    if (active.has(key)) throw new ClientError(409, '此工程正在更新。');
    active.add(key);
    try {
      const targets = (await installed(actor)).filter(app => app.projectId === projectId);
      if (!targets.length) throw new ClientError(409, '此工程还没有已部署的 App，请先在运维中心部署。');
      for (const app of targets) {
        if (app.canOperate !== true) throw new ClientError(403, '没有此工程全部已部署 App 的运维操作权限。');
        resourceKey(app.appId);
        revisionKey(app.projectVersion);
      }
      const release = await prepareRelease();
      const deployments = [];
      for (const app of targets) {
        if (app.projectVersion === release.releaseId) continue;
        let cmdId;
        try {
          const result = await call(actor.token, '/opscenter/api/v1/apps/deploy', {
            appId: app.appId, projectId, projectVersion: release.releaseId, expectedVersion: app.projectVersion,
          });
          cmdId = resourceKey(result?.cmdId);
          await waitForCommand(actor.token, cmdId);
          deployments.push({ appId: app.appId, cmdId });
        } catch (error) {
          deployments.push({ appId: app.appId, cmdId, error: String(app.appName || app.appId) + '：' + error.message });
        }
      }
      return { ...release, deployments };
    } finally {
      active.delete(key);
    }
  }
  // modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台
  // modified by jinlong.feng at 2026-12-11 智能客户端工程列表状态与运行入口
  async function deployedProjects(actor) {
    const inventory = await call(actor.token,'/opscenter/api/v1/opsResourceData');
    if (![inventory?.appResource,inventory?.nodeResource,inventory?.nodeProApp].every(Array.isArray))
      throw new ClientError(502,'运维中心未返回完整节点清单。');
    const owners = new Map(inventory.nodeProApp.flatMap(group=>(group.appPros || []).map(app=>[app.appId,group.nodeId])));
    const nodes = new Map(inventory.nodeResource.map(node=>[node.nodeId,node]));
    const projects = new Map();
    for (const app of inventory.appResource) {
      if (String(app.tenantId)!==actor.tenant || Number(app.projectType)!==7 || Number(app.appDeployStatus)!==1 || app.debug || app.isLoadApp) continue;
      const node = nodes.get(owners.get(app.appId));
      const online = node?.nodeStatus==='running';
      const canOpen = online && app.appStatus==='running' && app.canOperate===true;
      const rows = projects.get(app.projectId) || [];
      rows.push({appId:app.appId,appName:app.appName,nodeName:node?.nodeName || '',online,
        status:app.appStatus || '',releaseId:app.projectVersion || null,
        ...(canOpen && {address:node.address,port:app.port})});
      projects.set(app.projectId,rows);
    }
    return projects;
  }
  async function runningVersions(actor,projectId) {
    return (await deployedProjects(actor)).get(projectId) || [];
  }
  return { installed, update, runningVersions, deployedProjects };
  // end
  // end
}
// end
