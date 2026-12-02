// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
import test from 'node:test';
import assert from 'node:assert/strict';
import {publicFact,type CollectionFact} from '../src/collection-facts.ts';
import {querySchema,readQueryArguments} from '../src/query-tools.ts';
import {monitoredValue} from '../src/turn-evidence.ts';
import {Store} from '../src/store.ts';
import {installHandoff} from '../src/plan-handoff.ts';
import {HttpError} from '../src/shared.ts';

const fact: CollectionFact = {ref:'p_0123456789ab',projectId:'io',point:'private-point',
  at:'2026-11-25T00:00:00Z',fields:{registerAddress:'372',device:'private-device',coefficient:'0.02'}};
test('工具接受完整点名或点引用，并拒绝跨工程参数和冲突目标', () => {
  for (const name of ['inspect_collection_setup','read_point_value'] as const) {
    assert.ok(Object.hasOwn(querySchema(name,'collection').properties,'pointRef'));
    assert.equal((readQueryArguments(name,{pointRef:fact.ref}) as any).pointRef,fact.ref);
    assert.throws(()=>readQueryArguments(name,{pointRef:fact.ref,tag:'other'}));
    assert.throws(()=>readQueryArguments(name,{projectId:'other',tag:'private-point'}));
  }
  assert.deepEqual(readQueryArguments('read_point_value',{tag:'Q',app:'A'}),{tag:'Q',app:'A'});
});
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
test('模型只收字段名与来源', () => {
  const projected = JSON.stringify(publicFact(fact));
  for (const raw of ['private-point','private-device','372','0.02','"io"']) assert.ok(!projected.includes(raw));

});
// end
test('监视结果区分未查询、已查无样本与可追溯历史样本', async () => {
  const store = new Store(':memory:'); installHandoff(store.db);
  const plan = store.createPlan('operator','test').id;
  const ctx = {kind:'collection' as const,projectId:'io',object:'',dirty:false};
  let apps = [{name:'one',appId:'1'},{name:'two',appId:'2'}];
  let reads = 0;
  const center = {async require(){},async runtimeAccess(){return apps;},async monitorPoint(_t:string,_c:unknown,_a:string,p:string){
    reads++; if (p==='unknown') throw new HttpError(404,'未唯一匹配'); return {nodeId:'node'};}};
  const get=(point?:string,app?:string,permitted=true)=>monitoredValue(center as any,store,'token',plan,ctx,point,'',async()=>permitted,app);
  try {
    assert.equal((await get()).status,'missing_target');
    assert.equal((await get('Q')).status,'ambiguous_instance');
    assert.equal((await get('Q','absent')).status,'unavailable_instance');
    assert.equal(reads,0);
    assert.equal((await get('unknown','one')).status,'unverified_target');
    assert.equal((await get('Q','one')).status,'queried_empty');
    const receipt={project:'io',point:'Q',detail:'sample',sample:{value:0,quality:0,sourceTime:'sample-time'}};
    store.db.prepare('INSERT INTO handoff_observations(plan,step,signature,at,context,dependencies,receipt) VALUES(?,?,?,?,?,?,?)')
      .run(plan,'monitor','key','time',JSON.stringify(ctx),JSON.stringify([{...ctx,runtimeApp:'1',runtimeNode:'node'}]),JSON.stringify(receipt));
    assert.deepEqual((await get('Q','1')).sample?.fields,{sampleValue:'0',quality:'0',sourceTime:'sample-time'});
    assert.equal((await get('Q','1',false)).sample,undefined);
    apps=[]; assert.equal((await get('Q')).status,'unavailable_instance');
  } finally {store.db.close();}
});
// end
