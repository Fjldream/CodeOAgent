// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
import { computed, ref } from 'vue';
import { summarizeRound, topicContext } from './studio-topic-context.js';
// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import {taskPauseReason} from './studio-task-meter.js';
// end

function newId(turns) {
  const latest = Number(turns.at(-1)?.roundId?.split('-')[0]) || 0;
  const timestamp = Math.max(Date.now(), latest + 1);
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return timestamp + '-' + Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function restore(record) {
  const {id:roundId, topicId, question, answer} = record;
  if (record.kind === 'topic') return [{role:'topic', roundId, topicId}];
  const restored = {...answer, role:'assistant', roundId, topicId};
  if (restored.status === 'active') {
    restored.status = 'interrupted';
    // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
    if (restored.resume?.candidateReview) restored.text = '已保留候选文件，点「继续修复」复查剩余问题。';
    else restored.text = restored.resume?.taskId ? '点「接回任务」查看进度和结果。' : '这轮回复的最终结果尚未同步。';
    // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
    if (restored.usage?.pause && restored.resume) {
      restored.text = taskPauseReason(restored.usage);
      delete restored.clarification;
    }
    // end
// end
    // end
  }
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
  return [{role:'user', roundId, topicId, text:question, ...(record.reference && {reference:record.reference})}, restored];
// end
}

export function useStudioConversation(store) {
  const turns = ref([]);
  const ready = ref(false), loading = ref(false), before = ref(null), loadError = ref('');
  const unsaved = ref(0);
  const pending = new Map();
  const failed = new Map();
  async function save(record) {
    pending.set(record.id, record);
    try {
      await store.put(record);
      if (pending.get(record.id) === record) {
        pending.delete(record.id);
        failed.delete(record.id);
      }
    } catch {
      if (pending.get(record.id) === record) failed.set(record.id, record);
    }
    unsaved.value = failed.size;
  }
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  const writes = new Map();
  function persist(record) {
    const snapshot = JSON.parse(JSON.stringify(record));
    // modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
    if (snapshot.answer?.steps) {
      snapshot.answer.steps = snapshot.answer.steps.slice(-512);
      for (const step of snapshot.answer.steps) step.detail = step.detail.slice(0,16000);
    }
    // end
    if (snapshot.answer?.status !== 'active') {
      // Both history stores protect terminal receipts from late active snapshots.
      writes.delete(record.id);
      return save(snapshot);
    }
    const next = (writes.get(record.id) || Promise.resolve()).then(() => {
      if (writes.get(record.id) === next) return save(snapshot);
    });
    writes.set(record.id,next);
    return next.finally(() => { if (writes.get(record.id) === next) writes.delete(record.id); });
  }
  // end
  function flush() {
    for (const record of failed.values()) {
      if (pending.get(record.id) === record) void save(record);
    }
  }

  async function load() {
    if (loading.value || (ready.value && !before.value)) return;
    loading.value = true;
    loadError.value = '';
    try {
      const page = await store.page(before.value);
      turns.value.unshift(...page.records.flatMap(restore));
      before.value = page.before;
      ready.value = true;
    } catch {
      loadError.value = '对话历史读取失败';
    } finally { loading.value = false; }
  }
  const topic = computed(() => turns.value.at(-1)?.topicId || 'initial');
  function startTopic() {
    if (!ready.value || !turns.value.length || turns.value.at(-1).role === 'topic') return;
    const id = newId(turns.value);
    turns.value.push({role:'topic', topicId:id, roundId:id});
    persist({kind:'topic', id, topicId:id});
  }
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
  function begin(question, reference) {
// end
    const id = newId(turns.value), topicId = topic.value;
    // modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
    let {history, previous} = topicContext(turns.value, topicId);
    // Keep the visible transcript. Drop pre-correction text and cumulative summaries from model context.
    function applyCutoff(cutoff) {
      if (!cutoff) return;
      const current = turns.value.filter(turn=>turn.roundId>cutoff && turn.roundId<id);
      const filtered = topicContext(current,topicId);
      previous = filtered.previous;
      history.splice(0,history.length,...filtered.history);
    }
    // end
    return {
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
      history, meta:{roundId:id, topicId}, userMeta:reference ? {reference} : {},
      // modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
      applyCutoff,
      // end
// end
      snapshot(reply) {
        if (reply.status !== 'active') reply.summary = summarizeRound(previous, question, reply);
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
        // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
        return persist({kind:'round', id, topicId, question, answer:reply, ...(reference && {reference})});
        // end
// end
      },
    };
  }
  return {turns, ready, loading, before, loadError, unsaved, flush, load, begin, startTopic};
}
// end
