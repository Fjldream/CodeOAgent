// modified by jinlong.feng at 2026-12-02 智能客户端对话进度
import { reactive } from 'vue';

// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
export async function runStudioReply(turns, question, work, round) {
  const reply = reactive({
    ...round?.meta, role: 'assistant', text: '', steps: [], status: 'active', created: new Date().toISOString(),
  });
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
  turns.push({...round?.meta, ...round?.userMeta, role: 'user', text: question}, reply);
// end
  round?.snapshot(reply);
  // end
  function step(label, detail = '') {
    const previous = reply.steps.at(-1);
    if (previous) previous.state = 'done';
    reply.steps.push({step: reply.steps.length + 1, label, detail, state: 'running', startedAt: Date.now()});
  }
  try {
    await work(reply, step);
    reply.status = 'completed';
  } catch (error) {
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿失败消息提示
    reply.status = error.name === 'AbortError' ? 'interrupted' : 'failed';
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
    if (error.name === 'AbortError') reply.text = '已停止本轮改稿，原稿已保留。';
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
    if (error.name === 'TimeoutError') reply.text = error.message;
    const failedStep = reply.steps.at(-1);
    if (reply.status === 'failed' && failedStep && error.message)
      failedStep.detail = [failedStep.detail, String(error.message).slice(0,1600)].filter(Boolean).join(' · ');
// end
    // end
    // end
    throw error;
  } finally {
    const last = reply.steps.at(-1);
    if (last) {
      last.state = reply.status === 'completed' ? 'done' : 'failed';
      if (last.state === 'failed' && last.detail) last.detail = '未成功 · ' + last.detail;
    }
    // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
    delete reply.preview;
    // end
    // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
    reply.completedAt = Date.now();
    round?.snapshot(reply);
    // end
  }
}
// end
