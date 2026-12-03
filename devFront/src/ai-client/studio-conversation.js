// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
import { computed, ref } from 'vue';
import { summarizeRound, topicContext } from './studio-topic-context.js';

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
    restored.text = '这轮回复的最终结果尚未同步。';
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
  function persist(record) {
    void save(JSON.parse(JSON.stringify(record)));
  }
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
    const {history, previous} = topicContext(turns.value, topicId);
    return {
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
      history, meta:{roundId:id, topicId}, userMeta:reference ? {reference} : {},
// end
      snapshot(reply) {
        if (reply.status !== 'active') reply.summary = summarizeRound(previous, question, reply);
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
        persist({kind:'round', id, topicId, question, answer:reply, ...(reference && {reference})});
// end
      },
    };
  }
  return {turns, ready, loading, before, loadError, unsaved, flush, load, begin, startTopic};
}
// end
