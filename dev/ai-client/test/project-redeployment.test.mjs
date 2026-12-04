// modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
import test from 'node:test';
import assert from 'node:assert/strict';
import {createProjectRedeployment} from '../center/project-redeployment.mjs';

const old = 'a'.repeat(32), latest = 'b'.repeat(32);
const actor = {tenant: 'tenant', token: 'fixture'};
const row = {appId: 'one', projectType: 7, projectId: 'target', tenantId: 'tenant',
  appDeployStatus: 1, canOperate: true, projectVersion: old};

test('工程更新只部署同租户同工程已安装旧版的实例，依次等待节点回执', async () => {
  const targets = [row, {...row, appId: 'two'}, {...row, appId: 'three', projectVersion: latest},
    {...row, tenantId: 'another'}, {...row, projectId: 'another'}, {...row, appDeployStatus: 0},
    {...row, projectType: 1}, {...row, debug: true}];
  const calls = [];
  const service = createProjectRedeployment(async (token, path, data) => {
    assert.equal(token, actor.token);
    if (path.endsWith('appBaseListData')) return targets;
    calls.push(data ?? path);
    if (data) return {cmdId: 'cmd-' + data.appId};
  });
  const result = await service.update(actor, 'target', () => ({releaseId: latest}));
  assert.deepEqual(result.deployments.map(item => item.appId), ['one','two']);
  assert.deepEqual(calls, ['one','two'].flatMap(appId => [
    {appId,projectId:'target',projectVersion:latest,expectedVersion:old},
    '/opscenter/api/v1/apps/cmds/status?cmdId=cmd-' + appId,
  ]));
});

test('无已部署实例或权限不全时停止发布，节点失败保留实例和命令回执', async () => {
  let rows = [];
  const service = createProjectRedeployment(async (_token, path, data) => {
    if (path.endsWith('appBaseListData')) return rows;
    if (data) return {cmdId: 'c1'};
    throw Error('节点拒绝');
  });
  let published = 0;
  const publish = () => { published++; return {releaseId: latest}; };
  await assert.rejects(service.update(actor,'target',publish), /没有已部署/);
  rows = [row,{...row,appId:'two',canOperate:false}];
  await assert.rejects(service.update(actor,'target',publish), /权限/);
  assert.equal(published,0);
  rows = [row];
  const result = await service.update(actor,'target',publish);
  assert.match(result.deployments[0].error,/节点拒绝/);
  assert.equal(result.deployments[0].cmdId,'c1');
});
// end
