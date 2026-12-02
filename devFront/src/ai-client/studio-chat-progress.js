// modified by jinlong.feng at 2026-12-02 智能客户端对话进度
import { reactive } from 'vue';

// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
export async function runStudioReply(turns, question, work, round) {
  const reply = reactive({
    ...round?.meta, role: 'assistant', text: '', steps: [], status: 'active', created: new Date().toISOString(),
  });
  turns.push({...round?.meta, role: 'user', text: question}, reply);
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
    if (error.name === 'TimeoutError') reply.text = error.message;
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
