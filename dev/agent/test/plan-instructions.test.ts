// modified by jinlong.feng at 2026-11-25 方案操作一次交付
import test from 'node:test';
import { inlineAnswer, replyBlocks } from '../../../devFront/src/assistant/assistant-answer.js';
import { guideEntries, replyStyle } from '../src/next-step.ts';
import assert from 'node:assert/strict';
import { applyGoal, goalAnswer, goalView, readGoalTurn, shortRuleReply } from '../src/plan-goal.ts';
import { planInstructions, sourceInstruction } from '../src/plan-instructions.ts';
import { project } from '../src/handoff-catalog.ts';
import { station } from './fixtures/handoff-station.ts';

const title = '我要做供水站出口压力超限报警';
const start = {action:'start',title,subject:'出口压力',goals:['alarm']};
const empty = {links:[],sources:[],alarms:[]};
test('新方案一次列出设备、实时源、词典、发布和实体事件验收，未知输入也给出有条件的步骤', async () => {
  const s = station(false);
  s.reader.allowed = async () => true;
  const entry = {kind:'general',object:'',dirty:false,projectId:''} as const;
  for (const input of ['device','unknown']) {
    const goal = applyGoal(readGoalTurn({...start,input},title,false)!,undefined,entry,[]);
    const view = await goalView(s.reader,s.token,goal,entry);
    const answer = goalAnswer(view,goal,'steps');
    assert.match(answer,/1\. .*数采设备[\s\S]*数据源管理[\s\S]*快速添加[\s\S]*报警属性[\s\S]*运维中心[\s\S]*发生、恢复事件/);
    assert.doesNotMatch(answer,/P_OUT|600|已验证/);
    const blocks = replyBlocks(answer);
    assert.equal(blocks[0].kind,'h5');
    assert.equal(blocks[1].kind,'ol');
    assert.equal(blocks[1].lines.length,6);
    assert.ok(blocks[1].lines.every((line:string)=>inlineAnswer(line)[0].tag==='strong'));
  }
  s.store.db.close();
});

test('半成品按消费端连接直答源名，本轮给出点名待对照之后的操作', async () => {
  const s = station(true);
  const entry = project('alarm','alarm');
  const goal = applyGoal(readGoalTurn(start,title,false)!,undefined,entry,[]);
  const view = await goalView(s.reader,s.token,goal,entry);
  const answer = goalAnswer(view,goal,'source');
  assert.match(answer,/^使用数据源工程 `WaterRT`。.*WaterAlarm.*RtAlarm/);
  assert.doesNotMatch(answer,/发布|验证报警|高报警/);
  assert.match(goalAnswer(view,goal,'steps'),/P_OUT[\s\S]*报警属性[\s\S]*发生、恢复事件/);
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
  const trace = '已回读数采点 WaterIO / P_OUT，设备 SimPLC。';
  const traced = {...view, facts:[...view.facts,trace]};
  assert.ok(!goalAnswer(traced,goal,'steps').includes(trace));
  assert.ok(goalAnswer(traced,goal,'evidence').includes(trace));
// end
  assert.doesNotMatch(answer,/已确认.*P_OUT/);
  assert.match(sourceInstruction({...empty,sources:['A','B']}),/可核对.*`A`、`B`/);
  s.store.db.close();
});

test('点名尚未确认时同轮给出真实限值的条件用法，保持验收状态待完成', async () => {
  const s=station(true);
  const call=s.reader.call;
  s.reader.call=async (token,path,params,body)=>{
    const result=await call(token,path,params,body);
    if (path!=='/alarm/tags') return result;
    return result.map((row:any)=>({...row, Type:2, AlarmEnable:true, AlarmItem:{
      ID:row.ID, AlarmEnable:true, LimitEnable:true, HiEnable:true, HiLimit:42, HiHiEnable:false,
      LoEnable:false, LoLoEnable:false, LimitAlarmDeadEnable:false, LimitAlarmDelayEnable:false,
    }}));
  };
  const entry=project('alarm','alarm');
  const goal=applyGoal(readGoalTurn(start,title,false)!,undefined,entry,[]);
  const view=await goalView(s.reader,s.token,goal,entry);
  assert.equal(view.point,undefined);
  assert.equal(view.ruleKey,undefined);
  assert.match(goalAnswer(view,goal,'steps'),/是否对应 `P_OUT`[\s\S]*高报警 42[\s\S]*运行结果待实测/);
  s.store.db.close();
});

test('已认可限值后只给剩余操作，询问和否定不会触发简短认可', () => {
  const evidence = {...empty,links:[{alarm:'TestAlarm',source:'RT',alias:'A',upstreamChecked:true}],
    savedRule:{alarm:'TestAlarm',limits:'高报警 42',accepted:true}};
  const steps = planInstructions({input:'device',goals:['alarm']},evidence,'PRESS','压力');
  assert.equal(steps.length,2);
  assert.match(steps.join(' '),/发布.*TestAlarm.*PRESS.*待实测/);
  assert.doesNotMatch(steps.join(' '),/请确认|新建数采|报警属性/);
  assert.ok(shortRuleReply('符合要求。'));
  assert.ok(!shortRuleReply('符合要求吗？'));
  assert.ok(!shortRuleReply('不符合要求'));
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
  assert.equal(readGoalTurn({action:'continue'},'符合要求',true)?.action,'continue');
// end
  assert.equal(readGoalTurn(undefined,'符合要求',false),undefined);
});

test('报表和多目标沿用对应原生开发流程', () => {
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  const report = planInstructions({input:'database',goals:['report'],frontend:'client'},empty,undefined,'读数');
  // end
  assert.match(report.join(' '),/关系库.*报表库.*发布/);
  assert.doesNotMatch(report.join(' '),/报警属性/);
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  const multi = planInstructions({input:'point',goals:['calculate','alarmWindow'],frontend:'client'},empty,'Reading','读数');
  // end
  assert.match(multi.join(' '),/计算管理.*报警属性.*报警窗.*报警 App/);
});
test('模型的正文排版约定与实名、限值和脚本的实际渲染一致', () => {
  assert.match(replyStyle,/Markdown.*有序列表/);
  assert.match(guideEntries['step:alarmRule'],/等于限值也包含在内/);
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
  assert.equal(readGoalTurn(undefined,'高报警的限值和死区分别有什么用？只解释这两个术语。',true),undefined);
// end
  const [name, amount, script] = replyBlocks('使用数据源工程 `RT_A`。\n\n已保存 **高报警 42**。\n\n```javascript\nOutParam.value = 42;\n```');
  assert.deepEqual(inlineAnswer(name.lines[0])[1],{tag:'code',text:'RT_A'});
  assert.deepEqual(inlineAnswer(amount.lines[0])[1],{tag:'strong',text:'高报警 42'});
  assert.equal(script.code,'OutParam.value = 42;');
});
// end
