// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
import assert from 'node:assert/strict';
import test from 'node:test';
import {generateWorkspaceEdit} from '../src/workspace-edit.mjs';
import {applySelectedDataEdit, readSelectedInstance, selectedReadContract} from '../src/selected-data-edit.mjs';
import {elementRange} from '../../../devFront/src/ai-client/element-locations.js';

const file = 'src/App.vue', selection='vue.0.0.0', regionElementId='vue.0.0';
const setup='const rooms = [{id:"east", name:"东室"},{id:"west", name:"西室"}]';
const source='<script setup>\n'+setup+'\n</script>\n<template><main><article class="card" v-for="room in rooms" :key="room.id"><b>{{ room.name }}</b><p>演示读数</p></article><aside>手工说明</aside></main></template>\n<style scoped>.card{color:blue}</style>';
const selected={file,elementId:selection,instanceLabel:'西室',label:'西室',instanceCount:2,instanceIndex:1,identity:'west',guardExpression:'room.id === "west"',regionElementId,regionRange:elementRange(file,source,regionElementId)};
const selectedPoint={alias:'一层温度',tag:'TEMP2',source:'A区',appId:'r1'};
const otherPoint={alias:'二层温度',tag:'TEMP2',source:'B区',appId:'r2'};
const sourceList=[{source:'A区',appId:'r1',point:true,history:true,liveAlarm:true,alarmArchive:true},{source:'B区',appId:'r2',point:true,history:true,liveAlarm:true,alarmArchive:true}];
const goal='显示 TEMP2，趋势看最近一小时';
const plan={intent:'edit',message:'接入数据',tasks:[{file,kind:'patch',data:'history',rawTrend:true,points:['TEMP2'],instruction:'接入读数和趋势'}]};
const aliases=[selectedPoint,otherPoint];
const request=(message=goal, instance=selected, decisions=[])=>({file,source,selection,range:elementRange(file,source,selection),message,history:[],paths:[file],
  workspace:{outline:[{file,labels:['温度'],uses:[],points:[]}],overrides:{},selectedInstance:instance,decisions}});
const project=variables=>({name:'测试',template:2,files:{[file]:source},bindings:{variables,dataSources:sourceList}});
function reply(alias, includeCurrent=true) {
  return {message:'接入温度',setup:'import {queryHistory, usePoint} from "@kf/client"\n'+
    'const trend = async () => (await queryHistory('+JSON.stringify(alias)+',start,end)).points\n'+
    (includeCurrent?'const sample = usePoint('+JSON.stringify(alias)+')':''),
    changes:[{before:'<p>演示读数</p>',after:'<p>{{ '+(includeCurrent?'sample?.value':'"读数"')+' }}</p><button @click="trend">趋势</button>'}]};
}
test('点选共用卡的叶子，唯一点直接接实时和历史，只在关联卡片与 setup 追加数据，其他实例保留原内容',async()=>{
  let attempts=0;
  const result=await generateWorkspaceEdit(async step=>{
    if (step.stage==='plan') {assert.equal(step.selectedInstance.identity,'west'); return plan;}
    assert.equal(step.source,source.slice(selected.regionRange.start,selected.regionRange.end));
    assert.equal(step.selectedSetup.setup.trim(),setup);
    assert.deepEqual(new Set(step.selectedReads),new Set(['realtime','history']));
    if (++attempts===1) return reply('一层温度',false);
    assert.match(step.pointCorrection,/usePoint/);
    return reply('一层温度');
  },request(),project([selectedPoint]));
  assert.equal(attempts,2);assert.deepEqual(result.files,{});assert.equal(result.review[0].windowMs,3600000);
  assert.deepEqual(result.review[0].aliases,['一层温度']);
  assert.equal(result.source,applySelectedDataEdit(source,selected.regionRange,result.selectedDataEdit));
  assert.match(result.source,/<template v-else><b>{{ room.name }}<\/b><p>演示读数<\/p><\/template>/);
  assert.match(result.source,/room.id === &quot;west&quot;/);
  assert.match(result.source,/<aside>手工说明<\/aside>/);
  assert.match(result.source,/\.card\{color:blue\}/);
});

test('同名仅列实际来源，点击或自由输入后保留卡片、时间区间和两种读取',async()=>{
  const question=await generateWorkspaceEdit(async()=>plan,request(),project(aliases));
  assert.deepEqual(question.clarification.options.map(o=>o.detail),['A区 / TEMP2','B区 / TEMP2']);
  for (const [answer,picked] of [['二层温度',true],['用B区',false]]) {
    const result=await generateWorkspaceEdit(async step=>{
      if (step.stage==='plan') {assert.match(step.message,/最近一小时/);return plan;}
      assert.match(step.goal,/B区\/TEMP2/);assert.equal(step.selectedInstance.identity,'west');
      return reply('二层温度');
    },request(goal,selected,[{kind:'point',key:'TEMP2',answer,picked}]),project(aliases));
    assert.match(result.source,/usePoint\("二层温度"\)/);assert.match(result.source,/queryHistory\("二层温度"/);
  }
});

test('已指定的点找不到、重复卡无稳定标识、失效区域均保留原稿',async()=>{
  const missing=await generateWorkspaceEdit(async()=>plan,request('显示 MissingPoint，趋势看最近三小时'),project(aliases));
  assert.match(missing.message,/找不到「MissingPoint」/);assert.equal(missing.source,undefined);
  const unstable=await generateWorkspaceEdit(async()=>plan,request(goal,{...selected,guardExpression:''}),project([selectedPoint]));
  assert.match(unstable.message,/稳定标识/);assert.equal(unstable.source,undefined);
  await assert.rejects(generateWorkspaceEdit(()=>assert.fail(),request(goal,{...selected,regionRange:{start:0,end:10}}),project(aliases)),/范围不一致/);
  assert.throws(()=>readSelectedInstance({...selected,guardExpression:'room.action()'},file,selection),/定位条件/);
  assert.equal(selectedReadContract(plan.tasks[0],'变量维持不变，近24小时原始趋势',[]).windowMs,86400000);
});

test('选区同时需要实时及历史报警，拒绝误限单一来源，部分未实现不交付',async()=>{
  const alarmPlan={intent:'edit',message:'报警',tasks:[{file,kind:'patch',data:'liveAlarm',points:[],instruction:'实时和归档报警'}]};
  let attempts=0;
  const result=await generateWorkspaceEdit(async step=>{
    if (step.stage==='plan') return alarmPlan;
    const restricted=++attempts===1;
    const subset=restricted?'"r1"':'';
    return {message:'报警表',changes:[{before:'<p>演示读数</p>',after:'<p v-for="e in events">{{e.source}} {{e.recovery}}</p><button @click="past">查历史</button>'}],
      setup:'import {useAlarms,queryAlarmHistory} from "@kf/client"\nconst {events}=useAlarms('+subset+')\nconst past=async()=>{return (await queryAlarmHistory(start,end'+(restricted?',"r1"':'')+')).events}'};
  },request('显示实时报警，同时加上历史报警'),project([]));
  assert.equal(attempts,2);assert.match(result.source,/useAlarms\(\)/);assert.match(result.source,/queryAlarmHistory\(start,end\)/);
});
// end

// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
test('规划误报实时和历史报警、模型主动增补两种报警时，按本轮真实要求重试，只交付点值与趋势',async()=>{
  const previous=[{role:'user',text:'上一张卡接入实时报警和历史报警'}];
  const decisions=[{kind:'point',key:'TEMP2',answer:'二层温度',picked:true}];
  const input={...request(goal,selected,decisions),history:previous};
  const overplanned={...plan,tasks:[{...plan.tasks[0],reads:['realtime','history','liveAlarm','alarmHistory'],sources:['history','liveAlarm','alarmHistory']}]};
  let edits=0;
  const actual=await generateWorkspaceEdit(async step=>{
    if (step.stage==='plan') return overplanned;
    assert.deepEqual(new Set(step.selectedReads),new Set(['realtime','history']));
    const model=reply('二层温度');
    if (++edits===1) {
      model.setup += '\nimport {useAlarms as subscribe,queryAlarmHistory as archive} from "@kf/client"; const {events}=subscribe(); async function list(){return (await archive(start,end)).events}';
      model.changes[0].after += '<button @click="list">归档</button><p v-for="event in events">{{event.id}}</p>';
    } else assert.match(step.message,/本轮未要求新增/);
    return model;
  },input,project(aliases));
  assert.equal(edits,2);
  assert.match(actual.source,/二层温度/);
  assert.doesNotMatch(actual.source,/subscribe|archive|归档/);
  assert.deepEqual(new Set(actual.review[0].reads),new Set(['realtime','history']));
});

test('配置或历史对话不会自动授权能力。只有用户明确续接，才沿用历史用户的需求',async()=>{
  const alarm={...plan.tasks[0],points:[],reads:['liveAlarm','alarmHistory']};
  const history=[{role:'user',text:'把当前报警和历史报警接入卡片'},{role:'assistant',text:'我还建议读取历史曲线'}];
  assert.deepEqual(new Set(selectedReadContract(alarm,goal,['TEMP2'],history).reads),new Set(['realtime','history']));
  assert.deepEqual(new Set(selectedReadContract(alarm,'这张照上次说的做',[],history).reads),new Set(['liveAlarm','alarmHistory']));
  const unclear=selectedReadContract(alarm,'这张卡也显示告警',[],history);
  assert.equal(unclear.clarification.options.length,3);
  const chosen=[{kind:'choice',key:unclear.clarification.key,answer:'历史报警',picked:true}];
  assert.deepEqual(selectedReadContract(alarm,'这张卡也显示告警',[],history,chosen).reads,['alarmHistory']);
  assert.deepEqual(new Set(selectedReadContract(alarm,'这张卡也显示告警',[],[],[{...chosen[0],answer:'两种都要',picked:false}]).reads),new Set(['liveAlarm','alarmHistory']));
  assert.deepEqual(selectedReadContract(alarm,'接入实时告警，保留原来的历史报警',[],history).reads,['liveAlarm']);
});

test('原有调用和原有展示能够保留；不能在新卡片上悄悄复用已有报警状态或重新发起同一调用',async()=>{
  const {unexpectedSelectedReads}=await import('../../../devFront/src/ai-client/variable-usage.js');
  const setup='import * as k from "@kf/client"; const {events: rows}=k.useAlarms(); const load=()=>k.queryAlarmHistory(start,end)';
  const prior='<section><p>温度</p></section>',permissions=['realtime'];
  assert.deepEqual(unexpectedSelectedReads({setup,script:''},prior,prior.replace('温度','供温'),'',permissions),[]);
  assert.deepEqual(unexpectedSelectedReads({setup,script:''},'<section>{{rows.length}}</section>','<section class="updated">{{rows.length}}</section>','',permissions),[]);
  const changed='<section><b>{{rows.length}}</b><button @click="load">历史明细</button></section>';
  assert.deepEqual(new Set(unexpectedSelectedReads({setup,script:''},prior,changed,'',permissions)),new Set(['liveAlarm','alarmHistory']));
  assert.deepEqual(unexpectedSelectedReads({setup,script:''},prior,prior,'const again=k.useAlarms()',permissions),['liveAlarm']);
  assert.deepEqual(unexpectedSelectedReads({setup,script:''},prior,changed,'', ['liveAlarm','alarmHistory']),[]);
});

test('全程拒绝去除多余调用时保留原稿和绑定；复盘用户明确要求两种报警后即可交付',async()=>{
  const bad=async step=>{
    if (step.stage==='plan') return plan;
    const model=reply('一层温度');
    model.setup+='\nimport {queryAlarmHistory as other} from "@kf/client";const unwanted=async()=>other(start,end)';
    return model;
  };
  await assert.rejects(generateWorkspaceEdit(bad,request(),project([selectedPoint])),/本轮未要求新增 alarmHistory/);
  assert.equal(project([selectedPoint]).files[file],source);
  const alarmPlan={intent:'edit',message:'授权报警',tasks:[{file,kind:'patch',data:'liveAlarm',instruction:'按要求接入',points:[]}]};
  const valid=await generateWorkspaceEdit(async step=>step.stage==='plan'?alarmPlan:{
    message:'更新报警',changes:[{before:'<p>演示读数</p>',after:'<p>{{ events.length }}</p><button @click="archives">归档</button>'}],
    setup:'import {useAlarms,queryAlarmHistory} from "@kf/client";const {events}=useAlarms();const archives=async()=>queryAlarmHistory(start,end)'
  },request('现在给该卡加上实时和历史告警'),project([]));
  assert.deepEqual(new Set(valid.review[0].reads),new Set(['liveAlarm','alarmHistory']));
});
// end

 // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
test('即使尚未写查询，新增有标题的实时、历史报警面板也须有当轮需求；原有标题和普通说明保留', async()=>{
  const {unexpectedSelectedReads}=await import('../../../devFront/src/ai-client/variable-usage.js');
  const empty={setup:'',script:''};
  const before='<article><h3>历史报警</h3><p>读数</p></article>';
  const cards='<article><h3>历史报警</h3><div class="panel-title">实时报警明细</div><el-tab-pane label="历史报警查询"/><p>温度过高时会报警，请检查传感器。</p></article>';
  assert.deepEqual(new Set(unexpectedSelectedReads(empty,before,cards,'',['realtime','history'])),new Set(['liveAlarm','alarmHistory']));
  assert.deepEqual(unexpectedSelectedReads(empty,before,before.replace('读数','请检查过热报警状态'),'',[]),[]);
  assert.deepEqual(unexpectedSelectedReads(empty,before,cards,'',['liveAlarm','alarmHistory']),[]);
});
// end

// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
test('当前用户原话可校正规划 none，业务说法无需技术关键词，样式目标提到点名仍只做样式',async()=>{
  const none={...plan,tasks:[{...plan.tasks[0],data:'none',points:[],reads:[]}]};
  const corrected=await generateWorkspaceEdit(async step=>step.stage==='plan'?none:reply('一层温度'),request(),project([selectedPoint]));
  assert.deepEqual(new Set(corrected.review[0].reads),new Set(['realtime','history']));
  const inaccurate={...plan.tasks[0],reads:['realtime','history','liveAlarm','alarmHistory']};
  assert.deepEqual(selectedReadContract(inaccurate,'把显示 TEMP2 的卡片字号调大',['TEMP2']).reads,[]);
  assert.deepEqual(selectedReadContract(inaccurate,'保持现有实时报警，TEMP2 的数字换成蓝色',['TEMP2']).reads,[]);
  const business='现在工艺罐里还有多少介质，想看交接期间怎样变化';
  const basis={realtime:'工艺罐里还有多少介质',history:'交接期间怎样变化'};
  assert.deepEqual(new Set(selectedReadContract({...inaccurate,readBasis:basis},business,[]).reads),new Set(['realtime','history']));
  assert.deepEqual(new Set(selectedReadContract({...inaccurate,readBasis:{realtime:'显示 TEMP2',history:'显示 TEMP2'}},'显示 TEMP2',['TEMP2']).reads),new Set(['realtime']));
});
// end

// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
test('标题中的点位或报警文案不产生新绑定，独立的接入要求继续生效',()=>{
  const task={data:'realtime', reads:['history','realtime'],readBasis:{realtime:'设备读数',history:'历史趋势'}};
  assert.deepEqual(selectedReadContract(task,'仅把卡片标题从“设备读数”改为“泵房读数”，该标题字重改为 700。其他内容保持原样。',[]).reads,[]);
  assert.deepEqual(selectedReadContract(task,'把标题改为“历史趋势”，同时绑定 Tag1 显示当前值',['Tag1']).reads,['realtime']);
});
// end
