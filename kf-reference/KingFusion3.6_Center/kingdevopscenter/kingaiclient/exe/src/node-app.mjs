// modified by jinlong.feng at 2026-12-01 KF AI客户端一期
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { atomicJson, ClientError, readJson, resourceKey, revisionKey, verifiedRelease, withInstanceLock } from './project-store.mjs';

export function createNode(root) {
  const appPath = (tenant, appId) => join(resolve(root), 'tenants', resourceKey(tenant), 'apps', resourceKey(appId));
  function current(directory) {
    return existsSync(join(directory, 'active.json')) ? readJson(join(directory, 'active.json')) : null;
  }
  function installed(directory, releaseId) {
    return join(directory, 'releases', revisionKey(releaseId));
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
  function operationState(active, command) {
    return {
      status: active?.status ?? 'running',
      commandId: randomUUID(),
      updatedAt: new Date().toISOString(),
      ...(command && { nodeId: command.nodeId, operatorId: command.operatorId, action: command.action }),
    };
  }
  function activate(directory, appId, release, active, command) {
    // end
    const deployment = {
      tenant: release.tenant, projectId: release.projectId, appId, releaseId: release.releaseId,
      // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
      ...operationState(active, command),
      // end
      revision: release.revision, previous: active?.releaseId ?? null, activatedAt: new Date().toISOString(),
    };
    atomicJson(join(directory, 'active.json'), deployment);
    return deployment;
  }
  function compare(active, projectId, expected, command) {
    // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
    if (command && active?.nodeId && active.nodeId !== command.nodeId) throw new ClientError(409, '运行 App 已关联其他节点。');
    if (command && command.expectedCommand !== undefined && (active?.commandId ?? null) !== command.expectedCommand) {
      throw new ClientError(409, '节点状态已变化，请刷新后重新操作。');
    }
    // end
    if (active && active.projectId !== projectId) throw new ClientError(409, '该 App 已属于其他工程。');
    if ((active?.releaseId ?? null) !== expected) throw new ClientError(409, '运行版本已变化，请重新核对后操作。');
  }
  function verifyIdentity(release, tenant, projectId, releaseId) {
    if (release.tenant !== tenant || release.projectId !== projectId || release.releaseId !== releaseId) {
      throw new ClientError(409, '该运行包不属于此工程或版本。');
    }
  }

  return {
    // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
    setRunning(tenant, projectId, appId, expected, command) {
      const directory = appPath(tenant, appId);
      return withInstanceLock(directory, () => {
        const active = current(directory);
        compare(active, projectId, expected, command);
        if (!active) throw new ClientError(409, '请先部署运行版本。');
        const status = command.action === 'start' ? 'running' : 'stopped';
        const deployment = { ...active, ...operationState(active, command), status };
        atomicJson(join(directory, 'active.json'), deployment);
        return deployment;
      });
    },
    // end
    read(tenant, appId) {
      const directory = appPath(tenant, appId);
      const deployment = current(directory);
      return deployment && { deployment, directory: installed(directory, deployment.releaseId) };
    },
    // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
    deploy(tenant, projectId, appId, { directory: source, release }, expected, command) {
    // end
      const directory = appPath(tenant, appId);
      verifyIdentity(release, tenant, projectId, release.releaseId);
      return withInstanceLock(directory, () => {
        const active = current(directory);
        // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
        compare(active, projectId, expected, command);
        // end
        // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
        if (active?.releaseId === release.releaseId) {
          if (!command) return active;
          const deployment = { ...active, ...operationState(active, command) };
          atomicJson(join(directory, 'active.json'), deployment);
          return deployment;
        }
        // end
        const destination = installed(directory, release.releaseId);
        if (!existsSync(destination)) {
          const staging = `${destination}.${randomUUID()}`;
          mkdirSync(dirname(destination), { recursive: true });
          try {
            cpSync(source, staging, { recursive: true, force: false, errorOnExist: true });
            verifyIdentity(verifiedRelease(staging), tenant, projectId, release.releaseId);
            renameSync(staging, destination);
          } finally {
            rmSync(staging, { recursive: true, force: true });
          }
        } else {
          verifyIdentity(verifiedRelease(destination), tenant, projectId, release.releaseId);
        }
        // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
        return activate(directory, appId, release, active, command);
        // end
      });
    },
    // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
    rollback(tenant, projectId, appId, expected, command) {
    // end
      const directory = appPath(tenant, appId);
      return withInstanceLock(directory, () => {
        const active = current(directory);
        // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
        compare(active, projectId, expected, command);
        // end
        if (!active?.previous) throw new ClientError(409, '此 App 没有上一个已部署版本。');
        const release = verifiedRelease(installed(directory, active.previous));
        verifyIdentity(release, tenant, projectId, active.previous);
        // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
        return activate(directory, appId, release, active, command);
        // end
      });
    },
  };
}
// end
