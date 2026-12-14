// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
// Recompute the decision offline without touching 3.32 or rerunning any generation.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {classify,releaseDecision} from './assess.mjs';
import {digest} from './transport.mjs';

const {score,primary,cross,bank,recheck,overview}=JSON.parse(await readFile(join(process.argv[2],'receipts.json'),'utf8'));
const ids=new Set();
for(const batch of [score,primary,cross,recheck]){
  const topics=batch===recheck?recheck.bank:bank;
  assert.equal(batch.rows.length,batch.baseline.plan.length);
  for (const [i,row] of batch.rows.entries()) {
    const item=topics.find(t=>t.id===row.id);
    assert.deepEqual(batch.baseline.plan[i],[item.id,row.entry,digest(item.prompt)]);
    assert.ok(!ids.has(row.projectId));
    ids.add(row.projectId);
    const checked=classify(row,item.kind);
    assert.equal(row.chain,checked.chain);
    if(batch===score){
      assert.equal(row.pass,checked.pass);
      assert.equal(row.first,checked.first);
    }
    if(row.id.startsWith('F')){
      assert.equal(row.calls.filter(c=>c.fault).length,1);
      assert.equal(row.recovered,checked.chain && checked.autoRepair && !!row.runtime);
      assert.equal(row.leaked,checked.deployed && row.problems.some(p=>['runtime','mobile','width-390'].includes(p.where)));
    }
  }
}
for(const row of recheck.mobile){
  assert.ok(!ids.has(row.projectId));
  ids.add(row.projectId);
  const previous=row.batch==='original'?[...primary.rows,...cross.rows]:recheck.rows;
  assert.equal(row.sourceHash,previous.find(r=>r.entry===row.entry && r.id===row.id).sourceHash);
  assert.equal(row.passed,classify(row).pass && row.special?.size?.width===375 && row.identicalSource);
}
const count=(rows,name)=>rows.filter(row=>row[name]).length;
const summary={normal:recheck.rows.filter(row=>row.id.startsWith('B') && row.chain).length,
  recovered:count(recheck.rows,'recovered'),leaked:count(recheck.rows,'leaked'),mobile:count(recheck.mobile,'passed')};
assert.deepEqual(summary,recheck.summary);
assert.equal(ids.size,128);
assert.equal(score.rows.length,100);
const probes=[...primary.rows,...cross.rows];
for(const name of ['deployed','chain','pass','first'])
  assert.equal(count(score.rows,name),overview[name==='deployed'?'completed':name]);
const decision=releaseDecision(score.rows,probes,summary);
assert.deepEqual(decision,{verdict:overview.verdict,blockers:overview.blockers});

// Missing evidence, revoked access unexpectedly accepted or a stale revision must fail closed.
const sample=score.rows.find(r=>r.pass);
for(const patch of [{special:null},{trace:[]},{layout:[]},{status:{...sample.status,revoked:200}},
        {status:{...sample.status,conflict:200}},{status:{...sample.status,sourceHash:'different'}}])
  assert.equal(classify({...sample,...patch}).pass,false);
assert.ok(releaseDecision([sample],[{recovered:false,leaked:true}]).blockers.length);
assert.ok(releaseDecision([],[]).blockers.length);
console.log(ids.size+' 份隔离工程回执核对通过。'+decision.verdict+'。');
// end
