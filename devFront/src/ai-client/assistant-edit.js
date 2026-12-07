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

// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
// modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
// modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
// modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
export async function editWithAssistant({ token, projectId, file, source, selection, revision, message, history, signal, paths, onDelta, workspace, referenceId, decisions, conversation, modelSelection, readOverrides }) {
// end
// end
// end
// end
// end
// end
  const range = selectedRange(file,source,selection);
  // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
  const result = await requestStreamedEdit('/api/assistant/smart-client/'+encodeURIComponent(projectId)+'/edit',token,
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
    // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    { file,source,selection,range,revision,message,history,paths,workspace,referenceId,decisions, conversation, modelSelection, readOverrides },signal,onDelta);
    // end
    // end
    // end
// end
    // end
  // end
  if (result.projectId !== projectId || result.revision !== revision || !result.model || !result.requestId) {
    throw Error('模型改稿回执与当前工程或版本不一致。');
  }
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  if (result.selectedDataEdit) {
    const {checkSelectedDataReceipt} = await import('./selected-edit-receipt.js');
    checkSelectedDataReceipt({file,source,selection,workspace},result);
  } else if (range && typeof result.source === 'string') {
  // end
    const next = selectedRange(file,result.source,selection);
    if (source.slice(0,range.start) !== result.source.slice(0,next.start) ||
        source.slice(range.end) !== result.source.slice(next.end)) {
      throw Error('模型修改超出了选中的元素，已保留当前草稿。');
    }
  }
  return result;
}
// end
