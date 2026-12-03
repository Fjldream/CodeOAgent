// modified by jinlong.feng at 2026-12-02 智能客户端本地表单保存
import { ref, toRaw } from 'vue';

// Each mounted form owns its last saved values. Fields are cloneable plain data.
export function useLocalForm(initialValues) {
  const copy = values => structuredClone(toRaw(values));
  let saved = copy(initialValues);
  const draft = ref(copy(saved));

  function save() {
    saved = copy(draft.value);
  }

  function cancel() {
    draft.value = copy(saved);
  }

  return { draft, save, cancel };
}
// end
