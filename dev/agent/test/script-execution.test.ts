// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scriptExecution, wantsScriptExecution } from '../src/script-execution.ts';
import { type Context } from '../src/shared.ts';

const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const selected: Context = {kind:'period', projectId:'plant', object:'id42', dirty:false};
const question = '核查这个脚本最近的执行回执和读写返回码';

async function fixture(t: TestContext, kind: 'period' | 'request' = 'period') {
  const root = await mkdtemp(join(tmpdir(), 'kf-script-exec-'));
  const env = {KF_AGENT_CENTER_SDB:root, KF_AGENT_CALC_NODES:JSON.stringify({node:root}), KF_AGENT_CALC_DIAGNOSTICS:'true'};
  const previous = {...process.env};
  Object.assign(process.env, env);
  t.after(async () => {
    for (const key of Object.keys(env)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
    await rm(root, {recursive:true, force:true});
  });
  const saved = join(root, 'tenant/kingcalculation/plant/project');
  const installed = join(root, 'kingcalculation/plant/calc/project');
  const audit = join(root, 'assistant-calculation/plant/calc');
  for (const path of [saved, join(installed,'Common'), audit]) await mkdir(path, {recursive:true});
  const script = {name:'Diff', GUID:selected.object, file:'Diff.js'};
  const alias = {name:'Station', connectName:'Source', serverName:'Runtime', type:'KingIOServer'};
  const host = kind === 'period' ? 'periods' : 'APIs';
  const code = kind === 'period' ? 'module.exports = async function(){\n' +
    'await KIOQueryDatas("Station", ["ChillerIn"], []);\n' +
    'await KIOUpdateDatas("Station", [{N:"DiffOut",V:0}], []);\n}' :
    'module.exports = async function(){return 0}';
  const access = JSON.stringify({dataAccess:[alias]});
  for (const dir of [saved,installed]) await writeFile(join(dir,script.file), code);
  await writeFile(join(installed,'Common',kind === 'period' ? 'period.json' : 'RESTfulAPI.json'), JSON.stringify({[host]:[script]}));
  await writeFile(join(installed,'Common/dataAccess.json'), access);
  const start = Date.now() - 100;
  const receipt = {
    schema:1, project:'plant', app:'calc', file:hash(script.file), digest:hash(code), access:hash(access),
    id:'1234567890abcdef-42', start, end:start+20, state:'returned', partial:false,
    calls:kind === 'request' ? [] : [
      {method:'KIOQueryDatas', points:[hash('["Station","ChillerIn"]')], state:'returned', code:0},
      {method:'KIOUpdateDatas', points:[hash('["Station","DiffOut"]')], state:'returned', code:-1},
    ],
  };
  await writeFile(join(audit,'executions.jsonl'), JSON.stringify(receipt)+'\n');
  const status = {tenantId:'tenant', canOperate:true, appStatus:'running', appDeployStatus:1};
  const apps = [
    {...status, projectId:'plant', appId:'calc', appName:'Cooling', projectType:0},
    {...status, projectId:'source', appId:'rt', appName:'Runtime', projectType:3},
  ];
  const points = [{tagName:'ChillerIn'}, {tagName:'DiffOut'}];
  const denied = new Set<string>();
  let inventoryReads = 0;
  const center = {
    async identity() { return '["tenant","42"]'; },
    async allowed(_token: string, context: Context) {return !denied.has(context.projectId);},
    async require(_token: string, context: Context) {
      if (denied.has(context.projectId)) throw new Error('revoked');
    },
    async call(_token: string, route: string, query?: Record<string,string>) {
      if (route === '/calculation/projectJsonData') {
        if (query?.type === host) return [{name:'Other', GUID:'other', file:'Other.js'}, script];
        if (query?.type === 'dataAccess') return [alias];
        if (query?.type === 'globalVars') return [];
      }
      if (route === '/opscenter/api/v1/opsResourceData') {
        inventoryReads++;
        return {appResource:apps, nodeResource:[{nodeId:'node',nodeStatus:'running'}],
          nodeProApp:[{nodeId:'node',appPros:apps}]};
      }
      if (route === '/dataSource/getAllDataSource') return [{name:'Source', guid:'source', type:alias.type, config:{engineeringId:'io'}}];
      if (route === '/collect/variables' && query?.projectId === 'io') return points;
      throw new Error('unexpected route ' + route);
    },
  };
  const execute = (q = question) => scriptExecution(center, 'member', {...selected,kind,dirty:true}, q);
  return {execute, center, apps, points, denied, installed, script, inventoryReads:()=>inventoryReads};
}

test('执行回执直读仅在单个周期或请求式脚本的取证问题中命中', () => {
  assert.ok(wantsScriptExecution(question, selected));
  assert.ok(wantsScriptExecution('看看刚才运行的回执', {...selected,kind:'request'}));
  for (const q of ['读写返回码是什么','怎样查执行回执','修改这个脚本，查执行回执','查这个脚本的调用示例','看上次执行结果',
    '查询所有脚本的执行回执','查脚本 Other 的执行回执','查哪些脚本的写回返回码异常'])
    assert.equal(wantsScriptExecution(q,selected),false,q);
  assert.equal(wantsScriptExecution(question,{...selected,kind:'page'}),false);
  assert.equal(wantsScriptExecution(question,{...selected,object:''}),false);
});

test('从选中 GUID 只读保存版，返回调用级读写码并记录计算、来源及数采依赖', async t => {
  const {execute} = await fixture(t);
  const result = await execute();
  const text = result.lines.join('\n');
  assert.match(text,/未保存修改/);
  assert.match(text,/执行回执 .*脚本正常返回/);
  assert.match(text,/读取 .*ChillerIn .*返回码 0/);
  assert.match(text,/写回 .*DiffOut .*返回码 -1（接口失败）/);
  assert.doesNotMatch(text,/Other/);
  assert.deepEqual(result.dependencies.map(d => [d.projectId,d.runtimeApp,d.runtimeNode]), [
    ['plant','calc','node'],['io',undefined,undefined],['source','rt','node'],
  ]);
});

test('请求式纯运算可核对执行但不推断业务写入', async t => {
  const {execute} = await fixture(t,'request');
  const result = await execute();
  assert.match(result.lines.join('\n'),/请求式脚本.*Diff[\s\S]*脚本正常返回/);
  assert.doesNotMatch(result.lines.join('\n'),/写回|ChillerIn/);
  assert.equal(result.dependencies.length,1);
});

test('版本不同、无权限和重复点名不能沿用旧码或泄漏不可见点', async t => {
  const {execute, denied, points, installed, script} = await fixture(t);
  for (const id of ['source', 'io']) {
    denied.add(id);
    assert.doesNotMatch((await execute()).lines.join('\n'),/Station|ChillerIn|DiffOut|返回码|脚本正常返回/);
    denied.delete(id);
  }
  points.push({tagName:'DiffOut'});
  assert.doesNotMatch((await execute()).lines.join('\n'),/DiffOut|返回码 -1/);
  points.pop();
  await writeFile(join(installed,script.file),'module.exports = () => 0;');
  assert.doesNotMatch((await execute()).lines.join('\n'),/返回码|脚本正常返回/);
});

test('拒绝错节点、错误 App、多个运行实例、运行中撤权', async t => {
  const {execute, apps, denied, center, inventoryReads} = await fixture(t);
  await assert.rejects(execute('请查节点 wrong 的执行回执'), {status:409});
  await assert.rejects(execute('请查 App wrong 的执行回执'), {status:409});
  apps.push({...apps[0],appId:'second'});
  await assert.rejects(execute(), {status:409});
  apps.pop();
  const before = inventoryReads();
  const read = center.call;
  center.call = async (...args) => {
    const result = await read(...args);
    if (inventoryReads() >= before+2) denied.add('io');
    return result;
  };
  await assert.rejects(execute(), /revoked/);
});

test('核对期间点表有变化时不交付已读取的回执', async t => {
  const {execute, points, center, inventoryReads} = await fixture(t);
  const read = center.call;
  center.call = async (...args) => {
    if (args[1] === '/collect/variables' && inventoryReads() === 2) points.pop();
    return read(...args);
  };
  await assert.rejects(execute(), {status:409});
});
// end
