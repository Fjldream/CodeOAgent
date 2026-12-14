// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdir, mkdtemp, readFile, realpath, rm, writeFile, symlink} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';
import {calculationExecutions} from '../src/calc-executions.ts';
import {calculationReadback} from '../src/smart-client-runtime.ts';

const require = createRequire(import.meta.url);
const hash = (text:string) => createHash('sha256').update(text).digest('hex');
const globals = globalThis as any;
const uses = [
  {method:'KIOQueryDatas', direction:'read' as const, tag:'IN', alias:'Rt', appId:'rt', source:'source', pageAliases:['in'], line:2},
  {method:'KIOUpdateDatas', direction:'write' as const, tag:'OUT', alias:'Rt', appId:'rt', source:'source', pageAliases:['out'], line:3},
];

for (const kind of ['Node', 'Center']) test(kind + ' 宿主回执区分写失败、脚本异常、未写、零值、异步未决和并发调用', async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'kf-receipts-')));
  const projectPath = join(root, 'kingcalculation', 'projectA', 'appA', 'project');
  const output = join(root, 'assistant-calculation', 'projectA', 'appA');
  await mkdir(join(projectPath, 'Common'), {recursive:true});
  await mkdir(output, {recursive:true});
  const source = `module.exports = async function(value) {
    await KIOQueryDatas("Rt", ["IN"], []);
    if (value === 1) return;
    if (value === 2) throw new Error("secret error");
    if (value === 3) { KIOUpdateDatas("Rt", [{N:"OUT",V:4}], []); return; }
    return await KIOUpdateDatas("Rt", [{N:"OUT",V:value}], []);
  }`;
  await writeFile(join(projectPath, 'Common', 'dataAccess.json'), '{}');
  await writeFile(join(projectPath, 'period.js'), source);
  await writeFile(join(projectPath, 'other.js'), 'module.exports = () => { throw Error("sync"); };');
  const prior = process.env.KF_AGENT_CALC_DIAGNOSTICS;
  const original = {execProjectPath:globals.execProjectPath, KIOQueryDatas:globals.KIOQueryDatas, KIOUpdateDatas:globals.KIOUpdateDatas};
  t.after(async () => {
    if (prior === undefined) delete process.env.KF_AGENT_CALC_DIAGNOSTICS;
    else process.env.KF_AGENT_CALC_DIAGNOSTICS = prior;
    Object.assign(globals, original);
    await rm(root, {recursive:true, force:true});
  });
  process.env.KF_AGENT_CALC_DIAGNOSTICS = 'true';
  globals.execProjectPath = projectPath;
  globals.KIOQueryDatas = async () => 0;
  globals.KIOUpdateDatas = async (_alias:string, rows:any[]) => {
    const value = rows[0].V;
    if (value === 4) await wait(30);
    if (value === 5) throw Error('write exception');
    return value === 0 ? 0 : -1;
  };
  const guard = require('../../../kf-reference/KingFusion3.6_' + kind + '/kingexedb/kingcalculation/exe/lib/service/globalScriptMng/scriptGuard.js');
  const run = (value:number) => guard.safeRunScript(guard.SCRIPT_TYPE.PERIOD, 'cycle', require(join(projectPath,'period.js')), [value]);
  const target = {root, project:'projectA', app:'appA', file:'period.js', access:hash('{}'), digest:hash(source), uses, intervalMs:1000};
  const log = join(output, 'executions.jsonl');
  async function records(count:number) {
    for (let i=0;i<80;i++) {
      const text = await readFile(log,'utf8').catch(()=>'');
      if (text.split('\n').length === count+1) return text;
      await wait(10);
    }
    throw Error('missing receipts');
  }
  assert.deepEqual(await Promise.all([run(0),run(6)]),[0,-1]);
  await records(2);
  const first = await calculationExecutions(target);
  assert.match(first.join('\n'), /脚本正常返回/);
  assert.match(first.join('\n'), /写回 .*OUT .*返回码 0/);
  assert.match(first.join('\n'), /写回 .*OUT .*返回码 -1（接口失败）/);
  assert.equal(new Set(first.filter(x=>x.startsWith('执行回执')).map(x=>x.split(' · ')[2])).size,2);
  assert.deepEqual(await calculationExecutions({...target,digest:hash('old')}),[]);
  assert.deepEqual(await calculationExecutions({...target,access:hash('different')}),[]);
  assert.deepEqual(await calculationExecutions({...target,app:'wrong'}),[]);
  assert.deepEqual(await calculationExecutions({...target,project:'../'}),[]);
  assert.deepEqual(await calculationExecutions(target,Date.now()+86400001),[]);
  assert.match((await calculationExecutions(target,Date.now()+10000)).join(''),/仅供历史/);
  const flow = {installed:'same' as const, uses, projectId:'projectA', project:'计算',scriptId:'abc',script:'cycle',host:'周期',gaps:[],executions:first};
  assert.doesNotMatch(calculationReadback(flow,[],Date.now()).join(''),/未取得该脚本的执行回执/);
  assert.doesNotMatch(calculationReadback({...flow,installed:'different'},[],Date.now()).join(''),/接口成功/);
  await run(1);
  await run(2);
  await run(3);
  await records(5);
  const result = (await calculationExecutions(target)).join('\n');
  assert.match(result,/脚本执行异常/);
  assert.match(result,/未观察到.*OUT/);
  assert.match(result,/脚本结束时未取得返回码/);
  assert.equal(await run(5),undefined);
  assert.equal(await guard.safeRunScript(guard.SCRIPT_TYPE.PERIOD,'other',require(join(projectPath,'other.js'))),undefined);
  assert.doesNotMatch(await records(7),/secret|write exception|IN|OUT|sync|Rt|errorStack/);
  assert.match((await calculationExecutions(target)).join(''), /写回 .*调用异常/);
  process.env.KF_AGENT_CALC_DIAGNOSTICS = 'false';
  assert.deepEqual(await calculationExecutions(target),[]);
  await wait(35);
});

test('回执不读取符号链接或用户日志文本',async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(),'kf-receipt-link-')));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const folder = join(root,'assistant-calculation','a','b');
  await mkdir(folder,{recursive:true});
  const file=join(root,'log');
  await writeFile(file,'{"state":"returned"}\n');
  await symlink(file,join(folder,'executions.jsonl'));
  const prior = process.env.KF_AGENT_CALC_DIAGNOSTICS;
  try {
    process.env.KF_AGENT_CALC_DIAGNOSTICS='true';
    assert.deepEqual(await calculationExecutions({root,project:'a',app:'b',file:'x.js',access:hash('{}'),digest:hash('x'),uses}),[]);
  } finally {
    if(prior===undefined) delete process.env.KF_AGENT_CALC_DIAGNOSTICS;
    else process.env.KF_AGENT_CALC_DIAGNOSTICS=prior;
  }
});
// end
