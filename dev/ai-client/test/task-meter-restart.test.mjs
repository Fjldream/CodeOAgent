// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {home,chart} from './visual-task-fixture.mjs';

const fixture=fileURLToPath(new URL('./task-meter-fixture.mjs',import.meta.url));
const local=fileURLToPath(new URL('../src',import.meta.url));
const native=process.env.KF_METER_TEST_NATIVE || local;
const assistant=process.env.KF_METER_TEST_ASSISTANT || local;

for (const entry of ['native','assistant']) test(entry+' 第二个文件执行中进程退出，接回前核对首个文件和计费，确认后只补剩余文件',t=>{
  const root=mkdtempSync(join(tmpdir(),'kf-crash-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const id='d'.repeat(32);
  const message='请把能耗标题改为园区能耗，用电趋势改为本月用电趋势。';
  const steps=()=>readFileSync(join(root,'steps'),'utf8').trim().split('\n');
  function send(status,continueFrom) {
    const worker=spawnSync(process.execPath,[fixture,root,entry,native,assistant],{
      env:{...process.env,KF_METER_TEST_CRASH:'chart'},encoding:'utf8',timeout:25000,maxBuffer:5e6,
      input:JSON.stringify({taskMeter:{id,continueFrom},message}),
    });
    assert.equal(worker.status,status,worker.stderr.slice(-1000));
    if (!status) return JSON.parse(worker.stdout.trim().split('\n').at(-1)).at(-1);
  }
  send(73);
  assert.deepEqual(steps(),['dialogue','plan',home,chart]);
  const pause=send(0);
  assert.equal(pause.taskPause,'interrupted');
  assert.equal(pause.usage.total,300);
  assert.equal(pause.usage.cost,0.03);
  assert.equal(pause.usage.missing,1);
  assert.deepEqual(pause.checkpoint.files,[home]);
  assert.equal(pause.checkpoint.next,chart);
  assert.equal(send(0).usage.pauseId,pause.usage.pauseId);
  assert.equal(steps().length,4);
  const result=send(0,pause.usage.pauseId).result;
  assert.equal(result.usage.total,400);
  assert.equal(result.usage.cost,0.04);
  assert.equal(result.usage.missing,1);
  assert.match(result.updated[home],/园区能耗/);
  assert.match(result.updated[chart],/本月用电趋势/);
  assert.deepEqual(send(0).result.usage,result.usage);
  assert.deepEqual(steps(),['dialogue','plan',home,chart,chart]);
});
// end
