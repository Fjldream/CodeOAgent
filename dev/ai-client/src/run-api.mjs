// modified by jinlong.feng at 2026-12-17 智能客户端开发执行核心重写
import {body, json} from './http.mjs';
import {editTransferLimit} from './project-assets.mjs';
import {ClientError} from './project-store.mjs';

const fields = {
  start:['engine','revision','prompt','edits'],
  resume:['attempt','revision'],
  // modified by jinlong.feng at 2026-12-17 智能客户端工作台与开发引擎接入
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  followup:['attempt','revision','prompt','sourceRevision','editor'],
  // end
  // end
  // end
  stop:['attempt'],
  review:['sourceRevision','revision','edits'],
};

export async function serveRuns(req,res,url,core,scope) {
  const project = core.project(scope);
  if (req.method === 'GET') {
    const query = url.searchParams;
    const runId = query.get('runId');
    const view = query.get('view') || 'status';
    const result = view === 'status' ? await project.status(runId,Number(query.get('after'))) :
      await project.artifact(runId,view,query.get('revision'));
    return json(res,result);
  }
  if (req.method === 'POST') {
    const input = await body(req,editTransferLimit);
    // modified by jinlong.feng at 2026-12-17 智能客户端工作台与开发引擎接入
    // A tab opened on the simulator must never reach a provider after a restart.
    // Mode is an assertion about the server, not a choice of transport.
    if (core.capabilities?.mode) {
      const requested = input.mode === undefined ? 'simulation' : input.mode;
      if (requested !== core.capabilities.mode) throw new ClientError(409,'开发引擎模式已变化，请重新打开工程。');
      delete input.mode;
    }
    // end
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    const {action,selection} = input;
    const allowed = core.capabilities?.modelSelection === true && ['start','followup','resume'].includes(action);
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
    if (input.editor !== undefined && (action!=='followup' || !allowed || !selection ||
        core.capabilities.mode!=='provider'))
      throw new ClientError(400,'仅工作台原会话续改可同步编辑区。');
    // end
    if (selection !== undefined && (!allowed || !selection || typeof selection !== 'object' ||
        Array.isArray(selection) || selection.provider !== 'workbuddy' ||
        typeof selection.id !== 'string' || !/^wb_[a-f0-9]{24}$/.test(selection.id) ||
        typeof selection.version !== 'string' || !/^[a-f0-9]{64}$/.test(selection.version) ||
        (selection.effort !== undefined && selection.effort !== '') ||
        Object.keys(selection).some(key => !['id','version','provider','effort'].includes(key))))
      throw new ClientError(400,'开发模型选择无效，请重新选择 WorkBuddy 模型。');
    if (typeof action !== 'string' || !Object.hasOwn(fields,action) ||
        Object.keys(input).some(key => !['action','runId','selection',...fields[action]].includes(key)))
      throw new ClientError(400,'开发任务操作或参数无效。');
    // end
    return json(res,await project[action](input),action === 'review' ? 200 : 202);
  }
  throw new ClientError(405,'开发任务不支持该操作。');
}
// end
