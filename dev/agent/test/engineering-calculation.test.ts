// modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
import assert from 'node:assert/strict';
import test from 'node:test';
import {calculateEngineering, requirements, reviewEngineeringAnswer} from '../src/engineering-calculation.ts';
import {engineeringQuery} from '../src/engineering-query.ts';

const rows=[['甲区','A','-3'],['乙区','B','9'],['甲区','C','2.5'],['乙区','D','8']].map(([group,name,defaultValue])=>
  ({group,name,defaultValue,key:name,description:'条目'+name}));
const plan={scope:'inventory',groupBy:'group',field:'defaultValue',pick:'max',quantity:2,show:['rows','count','subtotal','groupTotal','total']};
const words='甲乙两区每项两份，乙区最多八；乙区三份，甲区一份';
const calc=(p:any,input=rows)=>calculateEngineering(p,input,'variables',input.map((_,i)=>i),words,[],[]);
test('分组先筛选后选极值，数量、各项小计、每组合计和总和都来自原行',()=>{
  const result=calc({...plan,rules:[{group:'乙区',max:8,quantity:3}]});
  assert.deepEqual(result.kept,[2,3]);
  assert.match(result.answer,/条目C.*2.5.*2.*5/);
  assert.match(result.answer,/条目D.*8.*3.*24/);
  assert.match(result.answer,/合计 29。/);
  assert.equal(result.receipt.total,29);
  assert.deepEqual(calc({...plan,pick:'min'}).kept,[0,3]);
  assert.throws(()=>calc({...plan,quantity:931}),/用户原话/);
  assert.throws(()=>calc({...plan,field:'description'}),/数值/);
  assert.throws(()=>calc({...plan,where:{ids:[1]}}),/目录/);
});
test('并列极值显式列出，单选含混不交付合计；无匹配及零值可区分',()=>{
  const equal=rows.map(row=>({...row,defaultValue:'0'}));
  const both=calc(plan,equal);
  assert.deepEqual(both.kept,[0,2,1,3]);
  assert.equal(both.receipt.total,undefined);
  assert.match(both.answer,/并列/);
  assert.equal(calc({...plan,ties:'all'},equal).receipt.total,0);
  assert.match(calc({...plan,min:8},[]).answer,/没有匹配/);
});
test('按完整分组处理预览之外的记录；展示的总数与合计来自不同运算',()=>{
  const catalog=Array.from({length:98},(_,i)=>({...rows[i%4],defaultValue:String(i)}));
  const result=calc({...plan,show:['quantityTotal','total']},catalog);
  assert.deepEqual(result.kept,[96,97]);
  assert.match(result.answer,/总数量 4/);assert.match(result.answer,/合计 386/);
  assert.doesNotMatch(result.answer,/条目/);
});
test('分配份数需要唯一解，不能按一套任意分配报数',()=>{
  const opts={...plan,quantity:undefined,allocation:{total:4,comparisons:[{left:'甲区',op:'gt',right:'乙区'}]}};
  const run=(q:string,override:any={})=>calculateEngineering({...opts,...override},rows,'variables',[0,1,2,3],q,[],[]);
  assert.equal(run('甲区比乙区多，共四份').receipt.total,16.5);
  assert.throws(()=>run('甲区比乙区多，共六份',{allocation:{...opts.allocation,total:6}}),/唯一分配/);
});
test('保留同一清单可以改条件重新选，差值比较已核对总额，模型没有接收原始字段',async()=>{
  let reads=0;
  const api={require:async()=>{},call:async()=>{
    reads++;return {message:['甲区','乙区'].map(group=>({[group]:{Variables:rows.filter(r=>r.group===group)
      .map(r=>({name:r.name,comment:r.description,defaultValue:r.defaultValue}))}}))};
  }};
  const context={kind:'client',object:'',projectId:'demo',dirty:false} as const;
  const run=(previous:any,opts:any)=>engineeringQuery(api as any,'t',context,{action:'list',dataset:'variables',aggregate:true,
    from:previous?'previous':'saved'},previous,words,()=>{},async()=>null,async(meta:any)=>{
    assert.equal(meta.aggregate,true);assert.doesNotMatch(JSON.stringify(meta),/条目C|条目D/);
    return opts;
  });
  const first=await run(undefined,plan);
  const candidates=await run(first.state,{scope:'eligible',field:'defaultValue',pick:'all',show:['count']});
  assert.match(candidates.answer,/实际选中 4 项/);
  const winners=await run(first.state,{scope:'previous',field:'defaultValue',pick:'all',show:['count']});
  assert.match(winners.answer,/实际选中 2 项/);
  const second=await run(first.state,{...plan,rules:[{group:'乙区',max:8}],show:['change','rows']});
  assert.equal(reads,1);assert.match(second.answer,/上次合计 23，本次减少 2/);
});
test('交付核对逐项覆盖本轮目标，漏问、漏列、模型少核一项均要求修正',async()=>{
  const q='各组最大值和总数', goals=requirements([{quote:'最大值',kind:'max'},{quote:'总数',kind:'count'},{quote:'假的',kind:'rows'}],q);
  assert.equal(goals.length,2);
  const review=(result:unknown)=>reviewEngineeringAnswer(q,goals,{delivered:['max','count']},[],async()=>result);
  await assert.rejects(review({items:['ok'],additional:[]}),/逐项/);
  await assert.rejects(review({items:['ok','没给数量'],additional:[]}),/总数/);
  await assert.rejects(review({items:['ok','ok'],additional:['还要原字段']}),/原字段/);
  assert.equal((await review({items:['ok','ok'],additional:[]})).length,2);
});
// end

// modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
test('同一次运算分别报告合格数和最终选中数，过滤后没有合格项的组也在结果内',()=>{
  const c=calc({...plan,where:{all:[{field:'defaultValue',op:'lte',value:'8'}]},max:3,
    show:['eligibleCount','selectedCount','rows','total']},rows.map(row=>row.name==='B' ? {...row,defaultValue:'18'} : row));
  assert.deepEqual(c.receipt.eligible,[0,2]);assert.deepEqual(c.kept,[2]);
  assert.match(c.answer,/甲区 · 合格 2 项，选中 1 项/);
  assert.match(c.answer,/乙区 · 合格 0 项，选中 0 项/);
  assert.match(c.answer,/共合格 2 项，实际选中 1 项/);
  assert.match(c.answer,/小计/);
});
test('只有分项乘积才能说明每项贡献，数量合计仍可单独交付',()=>{
  const a=calc({...plan,show:['rows','quantityTotal','total']});
  assert.equal(a.outline.subtotalDisplayed,true);assert.match(a.answer,/条目C.*2.5.*2.*5/);
  const b=calc({...plan,show:['quantityTotal','total']});
  assert.equal(b.outline.subtotalDisplayed,false);assert.doesNotMatch(b.answer,/条目/);
});
// end
