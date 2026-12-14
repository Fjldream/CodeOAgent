// modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../devFront/src/api/allRequest/collectionAPI.js', import.meta.url), 'utf8');
const variables = runInNewContext(
  source.replace(/^import .*;$/gm, '').replace(/^export const /gm, 'const ') +
    '\n({ editVariableServer, createVariableServer })',
  {
    useCollectionMenuStore: () => ({
      currentCollectionEngineer: { guid: 'selected-project' },
      currentCollectionRow: { actualId: 'selected-group' },
    }),
    axiosRequest: {
      put: (path, params) => ({ method: 'PUT', path, params }),
      post: (path, params) => ({ method: 'POST', path, params }),
    },
  },
  { filename: 'collectionAPI.js' },
);

const hiddenDefaults = {
  spaceTimeName: '',
  spaceTimeTagName: '',
  nonLinearName: '',
  dataCleaningType: 0,
  valueRangeType: 0,
  dataCleaningUpperLimit: 0,
  dataCleaningLowerLimit: 0,
  changeRate: 0,
  deadbandRate: 0,
  uaTrans: 0,
  daTrans: 0,
};
const oldSettings = {
  spaceTimeName: '历史库',
  spaceTimeTagName: '历史压力',
  nonLinearName: '校准表',
  dataCleaningType: 9,
  valueRangeType: 4,
  dataCleaningUpperLimit: 120,
  dataCleaningLowerLimit: -20,
  changeRate: 2.5,
  deadbandRate: 0.25,
  uaTrans: 1,
  daTrans: 1,
};
const batchFields = ['number', 'stepSize', 'nameStepSize'];

function checkFields(actual, expected) {
  for (const [name, value] of Object.entries(expected)) assert.equal(actual[name], value, name);
}

test('只改地址时沿用原行隐藏参数，不传展示文字、批量参数和其他点的标识', async () => {
  const row = Object.freeze({
    ...oldSettings,
    projectId: 'other-project',
    tagId: 7,
    tagGroup: 'old-group',
    tagNanoId: 'read-only-id',
    regAddress: '52.64',
    dataConvertType: 5,
    DataCleaningType: '值范围',
    ValueRangeType: '小于等于最小值',
    UaTrans: '是',
    mqTrans: 2,
    mqInter: 3,
    number: 12,
    stepSize: 16,
    nameStepSize: 4,
  });
  const { method, path, params } = await variables.editVariableServer(row);
  assert.equal(method, 'PUT');
  assert.equal(path, '/collect/variables');
  checkFields(params, {
    ...oldSettings,
    preserveHiddenFields: true,
    projectId: 'selected-project',
    tagId: 7,
    tagGroupId: 'old-group',
    regAddress: '52.64',
    dataConvertType: 5,
    mqTrans: 2,
    mqInter: 3,
  });
  for (const key of [...batchFields, 'tagNanoId', 'DataCleaningType', 'ValueRangeType', 'UaTrans']) {
    assert.equal(Object.hasOwn(params, key), false, key);
  }
});

test('原行的空字符串与零值保持不变，老工程缺失字段仍能提交', async () => {
  const settings = { ...hiddenDefaults, valueRangeType: '' };
  const { params } = await variables.editVariableServer({ ...settings, mqTrans: 0 });
  checkFields(params, { ...settings, mqTrans: 0, preserveHiddenFields: true });
  const missing = await variables.editVariableServer({ spaceTimeName: null, uaTrans: null });
  checkFields(missing.params, { ...hiddenDefaults, preserveHiddenFields: true });
});

test('新增仍用当前分组、创建默认值与单点步长，不启用编辑保留选项', async () => {
  const { method, path, params } = await variables.createVariableServer(oldSettings);
  assert.equal(method, 'POST');
  assert.equal(path, '/collect/variables');
  checkFields(params, { ...hiddenDefaults, tagGroupId: 'selected-group', number: 1, stepSize: 1, nameStepSize: 1 });
  assert.equal(Object.hasOwn(params, 'preserveHiddenFields'), false);
});
// end
