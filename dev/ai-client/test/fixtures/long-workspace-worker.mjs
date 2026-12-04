// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
import {once} from 'node:events';
import {editCheckpoints} from '../../src/edit-checkpoints.mjs';
import {generateWorkspaceEdit} from '../../src/workspace-edit.mjs';

async function model({stage,file}) {
  process.send({stage,file});
  const [reply] = await once(process,'message');
  return reply;
}
if (process.send) {
  const [{input,project,directory}] = await once(process,'message');
  await generateWorkspaceEdit(model,input,project,undefined,undefined,editCheckpoints(directory,['test','project']));
  process.disconnect();
}
// end
