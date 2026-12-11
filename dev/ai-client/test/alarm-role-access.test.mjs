// modified by jinlong.feng at 2026-12-11 岗位报警确认授权
import test from 'node:test';
import assert from 'node:assert/strict';
import {alarmAccess,currentAlarmForAck,summarizeAlarms} from '../src/alarm-source.mjs';
import {industrialRequest} from '../src/industrial-queries.mjs';
const source={appId:'ks',projectId:'engineering',liveAlarm:{driver:'ks',ref:'frozen'}};
const project={runtimeUsers:['view','duty'],setpointAccess:{operators:['duty'],alarmSource:{
  appId:'ks',projectId:'engineering',ref:'frozen',driver:'ks'}}};
test('报警岗位绑定真实来源与冻结引用',()=>{
  assert.equal(alarmAccess(project,'view',source).allowed,false);
  assert.equal(alarmAccess(project,'duty',source).allowed,true);
  for(const wrong of [{...source,appId:'other'},{...source,liveAlarm:{driver:'ks',ref:'new'}}])
    assert.equal(alarmAccess(project,'duty',wrong).allowed,false);
});
test('确认 KS 测试报警从当前事件解析点名，拒绝确认已处理的事件',()=>{
  const row={N:'P',AlarmType:3,AlarmDateTime:'2026-12-11 09:00:00',EventDateTime:'2026-12-11 09:00:00',EventType:0};
  const snapshot=summarizeAlarms([row],source.liveAlarm);
  const id=JSON.stringify(['ks',snapshot.events[0].id]);
  const current=currentAlarmForAck(snapshot,'ks',id);
  const payload=industrialRequest({},{driver:'ks',selectedAlarm:current},'ackAlarmCondition',{remark:'核对'});
  assert.deepEqual(payload.body,{tagArray:[{N:'P',AckRemark:'核对'}]});
  assert.throws(()=>currentAlarmForAck(snapshot,'other',id),{status:409});
  const ack=summarizeAlarms([row,{...row,EventType:1,EventDateTime:'2026-12-11 09:00:01'}],source.liveAlarm);
  assert.throws(()=>currentAlarmForAck(ack,'ks',id),{status:409});
});
// end
