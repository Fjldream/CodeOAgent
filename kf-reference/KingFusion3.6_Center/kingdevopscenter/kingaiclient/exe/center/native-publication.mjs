// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
// modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
import { cpSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
// end
import { join, posix } from 'node:path';
import { atomicJson, ClientError, projectReleases, publish, publishedRelease, readJson, resourceKey, revisionKey, verifiedRelease } from '../src/project-store.mjs';

export function runtimeRoles(project) {
  return {currentAuth: 1, roleResourceList: [{
    id: project.projectId, name: '运行查看', status: true,
    user: project.runtimeUsers ?? [], resourceAuthInfo: [project.projectId + 'v'],
  }]};
}

// modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
export function createNativePublication({sdbRoot, solution, register, unregister, sources, groupName}) {
// end
  if (!sdbRoot || !solution?.GUID || !solution.solutionName) throw Error('缺少 KF 工程目录或解决方案配置。');
  const inProgress = new Set();
  function marker(directory, releaseId) {
    return join(directory, 'native-publications', revisionKey(releaseId) + '.json');
  }
  // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
  function withdrawalState(directory) {
    const path = join(directory, 'native-withdrawal.json');
    return existsSync(path) ? readJson(path) : {};
  }
  function eligible(store, tenant, id, directory) {
    // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
    const adoption = join(directory, 'native-adoption.json');
    const through = withdrawalState(directory).through || (existsSync(adoption) && readJson(adoption).through);
    // end
    return projectReleases(store, tenant, id).filter(item => !through || item.publishedAt > through);
  }
  function listed(store, tenant, id) {
    const {directory} = store.open(tenant, id);
    return eligible(store, tenant, id, directory).flatMap(item => {
      const receipt = marker(directory, item.releaseId);
      if (!existsSync(receipt)) return [];
      return [{...item, status: readJson(receipt).updated ? 'updated' : 'published'}];
    });
  }
  async function publishProject(store, actor, id, revision, build, reauthorize, expectedReleaseId) {
  // end
    const tenant = resourceKey(actor.tenant);
    resourceKey(id);
    const state = store.open(tenant, id);
    if (state.deleted || state.project.lifecycle !== 'native' || revisionKey(revision) !== state.revision) throw new ClientError(409, '工程或草稿版本已变化。');
    const key = tenant + '/' + id;
    if (inProgress.has(key)) throw new ClientError(409, '工程正在发布，请稍后核对发布版本。');
    inProgress.add(key);
    try {
      // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
      if (withdrawalState(state.directory).pending) throw new ClientError(409, '撤销发布尚未完成，请先重试撤销。');
      if (expectedReleaseId !== undefined) {
        const latest = listed(store, tenant, id)[0];
        if (!latest || latest.releaseId !== revisionKey(expectedReleaseId))
          throw new ClientError(409, '发布版本已变化，请刷新工程列表。');
        if (latest.revision === revision) throw new ClientError(409, '当前草稿已经发布。');
      }
      const previous = eligible(store, tenant, id, state.directory).find(row => row.revision === revision);
      // end
      const descriptor = previous ?? await publish(store, tenant, id, revision, build, async (directory, draft) => {
        atomicJson(join(directory, 'authManager.json'), runtimeRoles(draft.project));
        const bindings = readJson(join(draft.draftPath, 'bindings.json'));
        atomicJson(join(directory, 'runtime-sources.json'), await sources(actor, bindings));
      });
      const {directory, release} = publishedRelease(store, tenant, id, descriptor.releaseId);
      await reauthorize();
      const receipt = marker(state.directory, release.releaseId);
      if (existsSync(receipt)) return release;
      const projectRoot = join(sdbRoot, tenant, 'kingaiclient', id);
      const info = readJson(join(projectRoot, 'project.json'));
      if (info.guid !== id) throw new ClientError(409, 'KF 工程登记与发布包不匹配。');
      const target = join(projectRoot, release.releaseId);
      if (!existsSync(target)) {
        const stage = mkdtempSync(join(projectRoot, '.publishing-'));
        try {
          mkdirSync(join(stage, 'project'));
          cpSync(directory, join(stage, 'project', 'release'), {recursive: true});
          atomicJson(join(stage, 'project.json'), {
            guid: id, name: state.project.name, projectType: 7, tenantId: tenant,
            projectVersion: release.releaseId, releaseId: release.releaseId,
          });
          renameSync(stage, target);
        } finally { rmSync(stage, {recursive: true, force: true}); }
      }
      const frozen = verifiedRelease(join(target, 'project', 'release'));
      if (frozen.releaseId !== release.releaseId || JSON.stringify(frozen) !== JSON.stringify(release)) throw new ClientError(409, '运维发布目录与冻结版本不一致。');
      const row = {
        projectType: 7, projectId: id, projectVersion: release.releaseId, projectTypeVersion: ['1.0.0.1'],
        creator: info.createBy, createTime: info.createTime ?? release.publishedAt, modifyTime: release.publishedAt,
        projectName: state.project.name, projectDescription: state.project.description || '', publishTime: release.publishedAt,
        projectGroupName: groupName?.(actor, state.project.groupId) ?? info.groupInfo?.name ?? (state.project.groupId === 'default' ? '默认工程组' : state.project.groupId),
        tenantId: tenant, solutionId: solution.GUID, solutionName: solution.solutionName,
        projectDir: posix.join('sdb', tenant, 'kingaiclient', id, release.releaseId),
      };
      await register(actor, row);
      mkdirSync(join(state.directory, 'native-publications'), {recursive: true});
      // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
      atomicJson(receipt, {projectId: id, releaseId: release.releaseId, revision, updated: expectedReleaseId !== undefined, publishedAt: release.publishedAt});
      // end
      return release;
    } finally { inProgress.delete(key); }
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
  // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
  async function withdraw(store, actor, id, revision, expectedReleaseId, reauthorize) {
    const {tenant} = actor;
    const state = store.open(tenant, id);
    const key = tenant + '/' + id;
    if (inProgress.has(key)) throw new ClientError(409, '工程发布操作正在进行，请稍后重试。');
    if (state.deleted || state.project.lifecycle !== 'native' || state.revision !== revisionKey(revision))
      throw new ClientError(409, '工程或草稿版本已变化。');
    const latest = listed(store, tenant, id)[0];
    if (!latest || latest.releaseId !== revisionKey(expectedReleaseId))
      throw new ClientError(409, '发布版本已变化，请刷新工程列表。');
    if (!unregister) throw new ClientError(503, 'KF 文件服务尚未配置撤销发布。');
    inProgress.add(key);
    try {
      await reauthorize();
      const path = join(state.directory, 'native-withdrawal.json');
      const previous = withdrawalState(state.directory);
      const versions = eligible(store, tenant, id, state.directory);
      atomicJson(path, {...previous, pending: true});
      // Revoke oldest first so a partial failure cannot promote an older release to latest.
      for (const item of [...versions].reverse()) {
        await unregister(actor, {projectId: id, projectVersion: item.releaseId});
      }
      atomicJson(path, {through: versions[0].publishedAt});
      return {projectId: id, revision, withdrawnReleaseId: latest.releaseId};
    } finally { inProgress.delete(key); }
  }
  function nameLocked(store, tenant, id) {
    return inProgress.has(tenant + '/' + id) || listed(store, tenant, id).length > 0;
  }
  return {publish: publishProject, withdraw, list: listed, nameLocked};
  // end
  // end
}

export function fileServerRegistration(origin) {
  return async (actor, row) => {
    const post = async (operation, data) => {
      const response = await fetch(new URL('/api/v1/' + operation, origin), {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: {Authorization: 'Bearer ' + actor.token, 'Content-Type': 'application/json'},
        body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok || result.code !== 0) throw new ClientError(502, 'KF 文件服务未确认发布（' + operation + '，' + (result.code ?? response.status) + '）。');
    };
    await post('publishProjectBegin', row);
    await post('publishProjectEnd', {projectId: row.projectId, projectVersion: row.projectVersion});
  };
}
// end

// modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
export function fileServerWithdrawal(origin) {
  return async (actor, version) => {
    const response = await fetch(new URL('/api/v1/deleteProject', origin), {
      method: 'DELETE', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: {Authorization: 'Bearer ' + actor.token, 'Content-Type': 'application/json'},
      body: JSON.stringify(version),
    });
    const result = await response.json();
    // 20601 is PROJECT_NOT_EXITS on deleteProject, including a retry after a lost reply.
    if (response.status === 400 && result.code === 20601) return;
    if (!response.ok || result.code !== 0)
      throw new ClientError(502, 'KF 文件服务未确认撤销发布，请重试。');
  };
}
// end
