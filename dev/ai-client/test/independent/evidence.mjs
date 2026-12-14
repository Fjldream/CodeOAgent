// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fresh} from './fresh.mjs';
import {otherFaults} from './other-faults.mjs';
import {digest,directory} from './transport.mjs';

export async function supplemental(root,score,original, classify) {
  const read=file=>readFile(join(root,file),'utf8');
  const load=async file=>JSON.parse(await read(file));
  const baseline=await load('recheck/baseline.json');
  assert.equal(baseline.live,true);
  assert.equal(baseline.mode,'recheck');
  for(const [key,hash] of Object.entries(baseline.hashes)) {
    assert.equal(digest(await readFile(join(directory,key+'.mjs'))),hash,key);
    if (score.baseline.hashes[key]) assert.equal(score.baseline.hashes[key],hash);
  }
  const bank=[...fresh,...otherFaults];
  const rows=[];
  const earlier=[...score.rows,...original];
  const projectIds=new Set(earlier.map(r=>r.projectId));
  const unique=row=>{
    assert.ok(!projectIds.has(row.projectId));
    projectIds.add(row.projectId);
  };
  for(const [id,entry,hash] of baseline.plan) {
    const item=bank.find(i=>i.id===id);
    assert.ok(item && digest(item.prompt)===hash);
    const row=await load('recheck/'+entry+'-'+id+'.json');
    assert.ok(row.id===id && row.entry===entry);
    unique(row);
    const {chain,deployed,autoRepair}=classify(row,item.kind);
    const probe=id.startsWith('F');
    if(probe) assert.equal(row.calls.filter(c=>c.fault).length,1);
    const recovered=probe && chain && autoRepair && !!row.runtime;
    const leaked=probe && deployed && row.problems.some(p=>['runtime','mobile','width-390'].includes(p.where));
    rows.push({...row,chain,deployed,autoRepair,recovered,leaked});
  }
  for(const item of bank) {
    const expected=fresh.includes(item)?1:2;
    const matches=rows.filter(r=>r.id===item.id);
    assert.equal(matches.length,expected);
    assert.equal(new Set(matches.map(r=>r.entry)).size,expected);
  }
  const mobile=[];
  for(const [batch,source] of [['original',original],['updated',rows]]) {
    for(const entry of ['native','assistant']) {
      const result=await load('mobile/'+batch+'/'+entry+'/result.json');
      unique(result);
      const first=source.find(r=>r.id==='F04' && r.entry===entry);
      assert.ok(result.entry===entry && result.id==='F04' && result.sourceHash===first.sourceHash);
      const passed=classify(result).pass && result.special?.size?.width===375 && result.identicalSource;
      mobile.push({...result,batch,passed});
    }
  }
  const end=await read('end.log');
  const start=await read('freeze.log');
  const common={};
  for(const record of (await read('runtime.log')+'\n'+await read('host.log')).split('\n')) {
    const match=record.match(/^([a-f0-9]{64})  ((?:center|src|runtime)\/[\w.\-]+)$/);
    if(match) {
      assert.ok(end.includes(record));
      common[match[2]]=match[1];
    }
  }
  assert.equal(Object.keys(common).length,8);
  for(const hash of Object.values(score.baseline.expected))assert.ok(start.includes(hash));
  for(const hash of Object.values(baseline.expected))assert.ok(end.includes(hash));
  const core=start.split('\n')[2];
  assert.ok(core.length===64 && end.split('\n').slice(2,4).every(value=>value===core));
  const versions={
    core,common,initial:start.match(/releases\/([a-f\d]+)/)[1],updated:end.match(/releases\/([a-f\d]+)/)[1],
    started:end.split('ActiveEnterTimestamp=').at(-1).split('\n')[0]
  };
  const count=key=>rows.filter(r=>r[key]).length;
  const summary={normal:rows.filter(r=>r.id.startsWith('B') && r.chain).length,
    recovered:count('recovered'),leaked:count('leaked'),mobile:mobile.filter(r=>r.passed).length};
  return {baseline,versions,bank,rows,mobile,summary};
}
// end
