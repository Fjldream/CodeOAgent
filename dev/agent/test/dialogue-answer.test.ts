// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
import test from 'node:test';
import assert from 'node:assert/strict';
import {composeDialogue,type DialogueGroup} from '../src/dialogue-answer.ts';

const group:DialogueGroup={key:'private-key',kind:'saved',tool:'read_fixture',question:'查这个对象',fields:{数量:372,名称:'private-name'}};
test('一次交付更正后的数值、比较和解释，原始字段始终留在本机',async()=>{
  const result=await composeDialogue('原来的增量改成四再加零点五，报总数和名称。',[{question:'原来加六'}],[group],async(_,input:any)=>{
    assert.doesNotMatch(JSON.stringify(input),/372|private-name|private-key/);
    if(!input.goals)return {mode:'answer',goals:[{need:'总数',use:['c1']},{need:'对象名称',use:['f2']}],
      calculations:[{label:'修改后的总数',expression:'f1+4+0.5'}]};
    return {answer:'{{f2}} 合计 {{c1}}。',coverage:['合计 {{c1}}','{{f2}}']};
  });
  assert.equal(result?.answer,'private-name 合计 376.5。');
  assert.deepEqual({...result?.note.derived},{修改后的总数:376.5});
  assert.doesNotMatch(result!.note.summary,/376|private-name/);
});
test('跨不同来源比较，推导可以作为下一次修订的输入，旧值与新值各自有来源',async()=>{
  const prior:DialogueGroup={key:'prior',kind:'derived',tool:'dialogue_calculation',question:'上次估算',fields:{估算:401}};
  const result=await composeDialogue('上次估算比记录大吗？差多少？',[],[group,prior],async(_,input:any)=>{
    if(!input.goals)return {mode:'answer',goals:[{need:'比较和差值',use:['c1','c2']}],
      calculations:[{label:'是否大于',expression:'f3>f1'},{label:'差值',expression:'f3-f1'}]};
    assert.equal(input.computed[0].outcome,true); assert.equal(input.computed[1].outcome,undefined);
    return {answer:'估算较大，相差 {{c2}}。',coverage:['估算较大，相差 {{c2}}']};
  });
  assert.equal(result?.answer,'估算较大，相差 29。');
});
test('同轮补回遗漏字段；未知引用、猜测常数、非法表达式不能作为事实',async()=>{
  let drafts=0;
  const result=await composeDialogue('给我数量和名称。',[],[group],async(_,input:any)=>{
    if(!input.goals)return {mode:'answer',goals:[{need:'两项',use:['f1','f2']}]};
    drafts++; return drafts===1 ? {answer:'{{f1}}',coverage:['{{f1}}']} : {answer:'{{f2}} × {{f1}}',coverage:['{{f2}} × {{f1}}']};
  });
  assert.equal(drafts,2);assert.equal(result?.answer,'private-name × 372');
  for(const expression of ['f1+8','process.exit()','constructor','f1/0','f1) + (1','f8+1','f2+1']) {
    const bad=await composeDialogue('加一',[],[group],async()=>({mode:'answer',goals:[{need:'结果',use:['c1']}],
      calculations:[{label:'结果',expression}]}));
    assert.equal(bad,undefined);
  }
});
test('必须重新读取时交回现有工具，历史样本和用户自己的算例可以分别引用',async()=>{
  assert.equal(await composeDialogue('重新核实',[],[group],async()=>({mode:'lookup'})),undefined);
  const old:DialogueGroup={...group,kind:'observation',at:'2026-01-01',fresh:false};
  const result=await composeDialogue('现在已确定吗？',[],[old],async(_,input:any)=>{
    assert.equal(input.catalog[0].kind,'observation');
    if(!input.goals)return {mode:'answer',goals:[{need:'时效',use:[]}]};
    return {answer:'只取得了历史记录，现在的状态待确认。',coverage:['现在的状态待确认']};
  });
  assert.match(result!.answer,/待确认/);
});
// end
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
test('资料不足时从可用只读工具选取真实查询，并在本机绑定前轮对象',async()=>{
  const calls:any[]=[];
  const lookup={tools:[{name:'read_fixture',purpose:'读取资料'}],select:(...args:any[])=>calls.push(args)};
  for (const request of [{tool:'read_fixture',group:1},{tool:'outside',group:1},{tool:'read_fixture',group:7},
    {tool:'read_fixture',target:'杜撰对象'}]) {
    assert.equal(await composeDialogue('查刚才那个',[],[group],async()=>({mode:'lookup',...request}),lookup),undefined);
  }
  assert.deepEqual(calls,[['read_fixture','private-key',undefined]]);
});
// end
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
test('独立复核拒绝算错的含义后在本轮重算，并按交付项目合并成段',async()=>{
  let plans=0;
  const result=await composeDialogue('比原值多一的总数是多少？',[],[group],async(instruction,input:any)=>{
    if(instruction.startsWith('作为独立复核者'))return plans===1?{correct:false,fix:'要增加而非减少'}:{correct:true};
    if(!input.goals){plans++;return {mode:'answer',goals:[{need:'总数',use:['c1']}],calculations:[{label:'总数',expression:plans===1?'f1-1':'f1+1'}]};}
    return {parts:[{goals:[1],text:'总数为 {{c1}}。'}]};
  },{tools:[],select(){}});
  assert.equal(result?.answer,'总数为 373。');assert.equal(plans,2);
});
// end
