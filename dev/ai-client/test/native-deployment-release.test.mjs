// modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
import assert from 'node:assert/strict';
import {test} from 'node:test';
// modified by jinlong.feng at 2026-12-04 开发系统与运维中心源码同步
import backend from '../../../kf-reference/KingFusion3.6_Center/kingdevopscenter/kingopsserver/exe/lib/services/ai_client_release.js';
// end
import {publishedReleases, selectableProjects} from '../../../front/src/utils/aiClientReleases.js';

const app = {projectId:'project', tenantId:'tenant', solutionId:'solution', projectVersion:'f'.repeat(32)};
const first = {...app, projectType:7, projectStatus:0, canOperate:true, publishTime:'2026-12-01T10:00:00.000Z'};
const second = {...first, projectVersion:'1'.repeat(32), publishTime:'2026-12-02T10:00:00.000Z'};
const later = { ...second, publishTime:'2026-12-03T10:00:00.000Z' };
const unwanted = [
  {...later, projectStatus:1}, {...later, projectId:'other'}, {...later, tenantId:'other'},
  {...later, solutionId:'other'}, {...later, projectType:1},
];
function catalog(rows) {
  return {
    getProjectList: async () => ({code:0, data:[{groupType:7, projectList:rows}]}),
    getProject: async ({projectVersion}) => ({code:0, data:{code:0, data:{project:rows.find(row =>
      row.tenantId === app.tenantId && row.solutionId === app.solutionId && row.projectId === app.projectId &&
      row.projectType === 7 && row.projectStatus === 0 && row.projectVersion === projectVersion)}}}),
  };
}

// modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
test('普通部署和重新部署都选择最新发布内容，不能指定历史发布', async () => {
  const publications = [first];
  const service = catalog(publications);
  assert.equal(await backend.resolveRelease(service, app), first.projectVersion);
  publications.unshift(second, ...unwanted);
  assert.equal(await backend.resolveRelease(service, app), second.projectVersion);
  await assert.rejects(backend.resolveRelease(service, app, first.projectVersion), /最新发布内容/);
  await assert.rejects(backend.resolveRelease(service, app, null), /最新发布内容/);
  assert.equal(await backend.resolveRelease(service, app, second.projectVersion), second.projectVersion);
});
// end

test('只有已正式发布并属于该租户和解决方案的版本可部署，清单或复核失败不沿用旧版', async () => {
  // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
  await assert.rejects(backend.resolveRelease(catalog(unwanted), app), /请先发布工程/);
  // end
  await assert.rejects(backend.resolveRelease({...catalog([first]), getProjectList: async () => ({code:9})}, app), /无法读取/);
  await assert.rejects(backend.resolveRelease({...catalog([first]), getProject: async () => ({code:1})}, app), /尚未发布/);
});

test('新建 App 每个智能工程显示一次；同一时间取后登记版，其他类型工程保留原有可见清单', async () => {
  const tie = {...second, projectVersion:'2'.repeat(32)};
  const hidden = {...later, canOperate:false, projectVersion:'3'.repeat(32)};
  const rows = [first, second, tie, hidden, unwanted[0]];
  assert.deepEqual(selectableProjects({groupType:7, projectList:rows}), [tie]);
  assert.deepEqual(publishedReleases(rows), [tie, second, first]);
  assert.equal(await backend.resolveRelease(catalog([first, second, tie]), app), tie.projectVersion);
  assert.deepEqual(selectableProjects({groupType:1, projectList:[first, second, hidden]}), [first, second]);
});
// end
