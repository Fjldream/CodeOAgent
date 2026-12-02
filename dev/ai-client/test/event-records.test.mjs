// modified by jinlong.feng at 2026-12-02 智能客户端现场接入
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { recentEvents } from '../center/event-records.mjs';
test('同一工程的事件跨会话可回读，同名换源隔离，迟到的发生报文保留恢复状态',t => {
  const root=mkdtempSync(join(tmpdir(),'kf-events-')); t.after(()=>rmSync(root,{recursive:true,force:true}));
  const binding={serverId:'water',tagId:'out',tag:'P_OUT'};
  const onset={id:'event-1',point:'P_OUT',onset:'2026-12-01T16:10:48Z',recovery:null};
  const recovered={...onset,recovery:'2026-12-01T16:10:59Z'};
  assert.deepEqual(recentEvents(root,binding,[onset]),[onset]);
  assert.deepEqual(recentEvents(root,binding,[recovered,onset]),[recovered]);
  assert.deepEqual(recentEvents(root,binding,[]),[recovered]);
  assert.deepEqual(recentEvents(root,{...binding,tagId:'another'},[]),[]);
});
// end
