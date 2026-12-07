// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { aiClientRequest } from '@/ai-client/client-api.js';

const catalogPath = 'model-catalog';
export function useConversationModel(token, scope) {
  const unavailable = ref(false);
  const models = ref([]),
    defaultId = ref(''),
    preference = ref(null),
    error = ref(''),
    ready = ref(false),
    managed = ref(false);
  let generation = 0,
    change = 0,
    write = Promise.resolve(),
    disposed = false;
  const selection = computed(() => {
    const pref = preference.value;
    const id = pref?.id || defaultId.value;
    const model = models.value.find((row) => row.id === id);
    if (!model || (pref?.effort && !model.efforts.includes(pref.effort))) return null;
    return { id, effort: pref?.effort || '', version: model.version };
  });
  const current = computed(() => models.value.find((m) => m.id === selection.value?.id));
  async function refresh() {
    const currentToken = token(),
      currentScope = scope(),
      seq = ++generation,
      revision = change;
    if (!currentToken || !currentScope) return;
    try {
      const [catalog, saved] = await Promise.all([
        aiClientRequest(currentToken, catalogPath),
        currentScope === 'assistant/new'
          ? Promise.resolve({ selection: preference.value })
          : aiClientRequest(
              currentToken,
              catalogPath + '/preference?scope=' + encodeURIComponent(currentScope),
            ),
      ]);
      if (disposed || seq !== generation || scope() !== currentScope || token() !== currentToken) return;
      if (!Array.isArray(catalog.models)) throw Error('服务未返回可用模型清单。');
      models.value = catalog.models;
      defaultId.value = catalog.defaultId;
      managed.value = !!(catalog.revision || catalog.models.length);
      if (revision === change) preference.value = saved.selection;
      unavailable.value = false;
      error.value = '';
    } catch (reason) {
      if (seq === generation && !disposed) {
        unavailable.value = reason.status !== 404;
        error.value = reason.message;
      }
    } finally {
      if (!disposed && seq === generation) ready.value = true;
    }
  }
  async function choose(model, effort = '', targetScope = scope()) {
    if (!model || !targetScope) return;
    const next = { id: model.id, version: model.version, effort },
      prior = preference.value;
    const seq = ++change,
      currentToken = token();
    preference.value = next;
    if (targetScope === 'assistant/new') return;
    const save = async () =>
      aiClientRequest(currentToken, catalogPath + '/preference?scope=' + encodeURIComponent(targetScope), {
        method: 'POST',
        data: { selection: next },
      });
    const result = write.then(save, save);
    write = result.catch(() => {});
    try {
      await result;
    } catch (reason) {
      if (!disposed && seq === change && targetScope === scope()) {
        preference.value = prior;
        error.value = reason.message;
      }
      throw reason;
    }
  }
  watch(
    () => [token(), scope()],
    () => {
      preference.value = null;
      ready.value = false;
      error.value = '';
      models.value = [];
      defaultId.value = '';
      managed.value = false;
      ++change;
      void refresh();
    },
    { immediate: true },
  );
  const wake = () => {
    void write.then(refresh);
  };
  onMounted(() => {
    window.addEventListener('focus', wake);
    window.addEventListener('kf-model-catalog-updated', wake);
  });
  onBeforeUnmount(() => {
    disposed = true;
    ++generation;
    window.removeEventListener('focus', wake);
    window.removeEventListener('kf-model-catalog-updated', wake);
  });
  return {
    unavailable,
    models,
    defaultId,
    current,
    selection,
    preference,
    managed,
    ready,
    error,
    refresh: wake,
    choose,
  };
}
export const effortLabels = {
  minimal: '最低',
  low: '低',
  medium: '中',
  high: '高',
  xhigh: '极高',
  max: '最高',
};
// end
