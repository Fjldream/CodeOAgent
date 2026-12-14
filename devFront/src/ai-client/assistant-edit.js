// modified by jinlong.feng at 2026-12-02 智能客户端复用开发助手模型
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
// Source ranges come from the same compiler walk as preview instrumentation.
// end
// modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
import { requestStreamedEdit } from './streamed-edit.js';
// end

// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
import { elementRange as selectedRange } from './element-locations.js';
// end

// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
function checkEditReceipt(result, {projectId, revision, viaAssistant, modelSelection, workspace}) {
  // Older project services did not include receipt metadata. Never ignore a supplied mismatch.
  if (!result || typeof result !== 'object' || Array.isArray(result) ||
      ((viaAssistant || Object.hasOwn(result, 'projectId')) && result.projectId !== projectId) ||
      ((viaAssistant || Object.hasOwn(result, 'revision')) && result.revision !== revision) ||
      ['requestId', 'model'].some(key => (viaAssistant || Object.hasOwn(result, key)) &&
        (typeof result[key] !== 'string' || !result[key].trim())) ||
      (Object.hasOwn(result, 'taskId') && (!workspace?.taskId || result.taskId !== workspace.taskId))) {
    throw Error('模型改稿回执与当前工程、版本或任务不一致。');
  }
  if (Object.hasOwn(result, 'modelSelection')) {
    const selection = result.modelSelection;
    if (typeof selection?.id !== 'string' || !selection.id.trim() ||
        typeof selection.version !== 'string' || !selection.version.trim() ||
        (selection.effort !== undefined && typeof selection.effort !== 'string') ||
        (modelSelection && (modelSelection.id !== selection.id ||
          (modelSelection.version && modelSelection.version !== selection.version) ||
          (modelSelection.effort || '') !== (selection.effort || '')))) {
      throw Error('模型改稿回执与本轮选择的模型不一致。');
    }
  }
}

async function checkEditScope(input, result) {
  const {file, source, selection, range} = input;
  if (result.selectedDataEdit) {
    const {checkSelectedDataReceipt} = await import('./selected-edit-receipt.js');
    checkSelectedDataReceipt(input, result);
    return;
  }
  if (!range) return;
  if ((result.file !== undefined && (result.file !== file || typeof result.source !== 'string')) ||
      Object.keys(result.files || {}).length ||
      Object.entries(result.updated || {}).some(([path, text]) => path !== file || text !== result.source)) {
    throw Error('模型修改超出了选中的文件，已保留当前草稿。');
  }
  if (typeof result.source !== 'string') return;
  const next = selectedRange(file, result.source, selection);
  if (source.slice(0, range.start) !== result.source.slice(0, next.start) ||
      source.slice(range.end) !== result.source.slice(next.end)) {
    throw Error('模型修改超出了选中的元素，已保留当前草稿。');
  }
}

export async function requestWorkbenchEdit({
  viaAssistant, token, projectId, signal, onDelta,
  file, source, selection, revision, message, history, paths, workspace,
  referenceId, decisions, conversation, modelSelection, readOverrides,
  // modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
  projectMemory,
  // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
  taskMeter,
  // end
  // end
}) {
  const id = encodeURIComponent(projectId);
  const endpoint = viaAssistant ? '/api/assistant/smart-client/' + id + '/edit' : '/api/ai-client/projects/' + id + '/chat';
  const input = {
    file, source, selection, range:selectedRange(file, source, selection), revision, message, history,
    paths, workspace, referenceId, decisions, conversation, modelSelection, readOverrides,
    // modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
    ...(projectMemory && {projectMemory}),
    // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
    ...(taskMeter && {taskMeter}),
    // end
    // end
  };
  const result = await requestStreamedEdit(endpoint, token, input, signal, onDelta);
  // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
  if (result.usage && taskMeter && result.usage.id!==taskMeter.id) throw Error('任务用量回执与当前任务不匹配。');
  // end
  checkEditReceipt(result, {projectId, revision, viaAssistant, modelSelection, workspace});
  await checkEditScope(input, result);
  return result;
}

export function editWithAssistant(options) {
  return requestWorkbenchEdit({...options, viaAssistant:true});
}
// end
// end
