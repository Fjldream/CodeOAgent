// modified by jinlong.feng at 2026-12-02 智能客户端对话进度
// modified by jinlong.feng at 2026-12-07 智能客户端短文件读取与进度展示
import { reactive } from 'vue';
// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import {taskPauseReason} from './studio-task-meter.js';
// end
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
import {repairResumeLabel} from './candidate-repair.js';
// end

// This live label belongs to the view. It is omitted from JSON conversation snapshots.
export const liveStudioPhase = Symbol('liveStudioPhase');
// end
// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
export function canResumeTurn(turn, turns) {
  if (!turn?.resume || !['interrupted','failed'].includes(turn.status)) return false;
  // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
  if (turn.usage?.pause) {
    const id = turn.usage.id;
    return turn === turns.findLast(item=>item.usage?.id===id || item.stoppedMeter===id ||
      (turn.resume.taskId && item.taskId===turn.resume.taskId));
  }
  // end
  if (!turn.resume.taskId) return turn === turns.at(-1);
  return turn === turns.findLast(item => item.taskId === turn.resume.taskId);
}
// end
// modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
export function attemptEvidence(attempt) {
  if (!attempt) return '';
  const evidence = [];
  if (attempt.stage) {
    const stage = {plan:'规划范围',brief:'核对需求',create:'新建文件',patch:'修改文件',answer:'组织答复'}[attempt.stage];
    if (stage) evidence.push(stage);
  }
  if (attempt.finishReason) evidence.push('结束原因 '+attempt.finishReason);
  if (Number.isInteger(attempt.httpStatus)) evidence.push('HTTP '+attempt.httpStatus);
  if (Number.isInteger(attempt.exitCode)) evidence.push('OpenCode 退出码 '+attempt.exitCode);
  if (Number.isInteger(attempt.deltaBytes)) evidence.push('正文片段 '+attempt.deltaBytes+' 字节');
  if (Number.isInteger(attempt.finalBytes)) evidence.push('最终正文 '+attempt.finalBytes+' 字节');
  if (Number.isInteger(attempt.output)) evidence.push('输出 '+attempt.output+' tokens');
  if (Number.isInteger(attempt.reasoning)) evidence.push('推理 '+attempt.reasoning+' tokens');
  return evidence.join(' · ');
}
// end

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
  // modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
// modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
  function step(label, detail = '', state = 'running', category) {
// end
// modified by jinlong.feng at 2026-12-07 智能客户端短文件读取与进度展示
    delete reply[liveStudioPhase];
    const previous = reply.steps.at(-1);
// end
    if (previous?.state === 'running') previous.state = 'done';
// modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
    reply.steps.push({step:reply.steps.length + 1, label, detail, state, startedAt:Date.now(), ...(category && {category})});
// end
  }
  // end
  try {
    await work(reply, step);
    // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
    delete reply.resume;
    // end
    // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
    reply.status = reply.clarification ? 'waiting' : 'completed';
    // end
  } catch (error) {
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿失败消息提示
    // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    const detached = reply.resume?.taskId && (error.name === 'TaskDetached' || error.name === 'CancellationUnconfirmed' ||
      error.disconnected || error instanceof TypeError);
    // end
    reply.status = error.name === 'AbortError' || detached ? 'interrupted' : 'failed';
    // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
    if (error.taskPause && reply.usage?.pause && reply.resume) {
      reply.status = 'interrupted';
      reply.text = taskPauseReason(reply.usage);
      const last = reply.steps.at(-1);
      if (last?.state==='running') last.state='paused';
      delete reply.clarification;
      throw error;
    }
    // end
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
    if (detached) reply.text = '连接已断开。点「' + repairResumeLabel(reply.resume) + '」继续。';
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    else if (reply.resume?.taskId && !reply.resume.candidateReview && !error.checkpoint && error.name !== 'RepairExhausted' &&
        (!reply.resume.review || error.name === 'AbortError')) delete reply.resume;
    // end
// end
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
    if (error.name === 'AbortError') reply.text = '已停止本轮改稿，原稿已保留。';
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
    if (error.name === 'TimeoutError') reply.text = error.message;
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
    if (reply.status === 'failed' && !reply.text)
      reply.text = '本轮改动尚未应用。'+(error.message || '请重试。');
    // end
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
    if (reply.resume?.candidateReview && !detached)
      reply.text += ' 已保留候选文件，可从剩余问题继续修复。';
// end
    const failedStep = reply.steps.at(-1);
    if (reply.status === 'failed' && failedStep && error.message)
      failedStep.detail = [failedStep.detail, String(error.message).slice(0,1600)].filter(Boolean).join(' · ');
// end
    // end
    // end
    throw error;
  } finally {
// modified by jinlong.feng at 2026-12-07 智能客户端短文件读取与进度展示
    delete reply[liveStudioPhase];
    const last = reply.steps.at(-1);
// end
    // modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
    if (last?.state === 'running') {
    // end
      // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
      // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
      last.state = ['completed','waiting'].includes(reply.status) ? 'done' : reply.status === 'interrupted' && reply.resume?.taskId ? 'paused' : 'failed';
      // end
      // end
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
