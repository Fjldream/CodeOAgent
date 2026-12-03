// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join, posix } from 'node:path';
import { atomicJson, ClientError, projectReleases, publish, publishedRelease, readJson, resourceKey, revisionKey, verifiedRelease } from '../src/project-store.mjs';

export function runtimeRoles(project) {
  return {currentAuth: 1, roleResourceList: [{
    id: project.projectId, name: '运行查看', status: true,
    user: project.runtimeUsers ?? [], resourceAuthInfo: [project.projectId + 'v'],
  }]};
}

export function createNativePublication({sdbRoot, solution, register, sources, groupName}) {
  if (!sdbRoot || !solution?.GUID || !solution.solutionName) throw Error('缺少 KF 工程目录或解决方案配置。');
  const inProgress = new Set();
  function marker(directory, releaseId) {
    return join(directory, 'native-publications', revisionKey(releaseId) + '.json');
  }
  function listed(store, tenant, id) {
    const {directory} = store.open(tenant, id);
    return projectReleases(store, tenant, id).filter(item => existsSync(marker(directory, item.releaseId)));
  }
  async function publishProject(store, actor, id, revision, build, reauthorize) {
    const tenant = resourceKey(actor.tenant);
    resourceKey(id);
    const state = store.open(tenant, id);
    if (state.deleted || state.project.lifecycle !== 'native' || revisionKey(revision) !== state.revision) throw new ClientError(409, '工程或草稿版本已变化。');
    const key = tenant + '/' + id;
    if (inProgress.has(key)) throw new ClientError(409, '工程正在发布，请稍后核对发布版本。');
    inProgress.add(key);
    try {
      const previous = projectReleases(store, tenant, id).find(row => row.revision === revision);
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
      atomicJson(receipt, {projectId: id, releaseId: release.releaseId, revision, publishedAt: release.publishedAt});
      return release;
    } finally { inProgress.delete(key); }
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
  function nameLocked(store,tenant,id) {
    if (inProgress.has(tenant + '/' + id)) return true;
    const receipts = join(store.open(tenant,id).directory,'native-publications');
    return existsSync(receipts) && readdirSync(receipts).some(name => /^[a-f0-9]{32}\.json$/.test(name));
  }
  return {publish: publishProject, list: listed, nameLocked};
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
