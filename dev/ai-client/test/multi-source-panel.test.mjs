// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeSavedSourceBindings, registeredPointChoices, sourceVariables, sourceBindingsForSave, sourceOptionLabel,
} from '../../../devFront/src/ai-client/project-source-panel.js';

const first = {source:'同名', appId:'A', projectId:'P', point:{ref:'a-ref'}};
const second = {source:'同名', appId:'B', projectId:'Q', point:{ref:'b-ref'}};
const directory = [{id:'b-ref',name:'同名'}, {id:'a-ref',name:'同名'}, {id:'foreign',name:'外部'}];

test('快速添加与换绑只枚举工程登记且仍可读的点表，空清单不展示全站点表', () => {
  assert.deepEqual(registeredPointChoices({dataSources:[]}, directory), []);
  assert.deepEqual(registeredPointChoices({dataSources:[first]}, directory), [directory[1]]);
  assert.deepEqual(registeredPointChoices({dataSources:[second,first]}, [directory[1]]), [directory[1]]);
  const legacy = {variables:[{alias:'通道', source:'同名', sourceId:'b-ref', appId:'B', projectId:'Q'}]};
  assert.deepEqual(registeredPointChoices(legacy, directory), [directory[0]]);
  assert.deepEqual(sourceVariables(legacy, first), []);
  assert.deepEqual(sourceVariables(legacy, second), legacy.variables);
});

test('保存数据源只更新已提交的绑定字段，保留另行编辑的绑定和后端规范化清单', () => {
  const before = {schema:2, historySource:{ref:'old'}, pressure:null, variables:[], dataSources:[first]};
  const working = {...before,pressure:{tag:'待保存'},variables:[{alias:'未提交'}]};
  const confirmed = {schema:2,pressure:null,variables:[],dataSources:[first,second]};
  assert.deepEqual(mergeSavedSourceBindings(working,before,confirmed),
    {...confirmed,pressure:working.pressure,variables:working.variables});
  assert.deepEqual(mergeSavedSourceBindings(before,before,confirmed), confirmed);
});
test('旧工程只允许从已配置来源和可读点表的交集枚举，同名实例的候选标签能区分', () => {
  const legacy = {historySource:{appId:'A',projectId:'P',ref:'a-ref',source:'同名'}};
  assert.deepEqual(registeredPointChoices(legacy,directory),[directory[1]]);
  assert.deepEqual(registeredPointChoices({dataSources:[{...first,point:null,history:legacy.historySource}]}, directory),[]);
  const options = directory.map((row,i) => ({...row,appId:'实例'+i,projectName:row.name}));
  assert.equal(sourceOptionLabel(options[0],options),'同名 · 实例0');
  assert.equal(sourceOptionLabel(options[1],options),'同名 · 实例1');
  assert.equal(sourceOptionLabel(options[2],options),'外部');
});

test('最早的预置报警绑定仅随已明确确认的迁移解除，取消或拒绝后保留草稿', () => {
  const alarm = {serverId:'水务报警',tag:'P_OUT'};
  const before = {schema:2,alarm};
  assert.throws(() => sourceBindingsForSave(before,[first],false),/确认/);
  assert.equal(before.alarm,alarm);
  assert.deepEqual(sourceBindingsForSave(before,[],true),{schema:2,alarm:null,dataSources:[]});
  assert.deepEqual(sourceBindingsForSave({schema:2,alarm:null},[first],false),{schema:2,alarm:null,dataSources:[first]});
});
// end
