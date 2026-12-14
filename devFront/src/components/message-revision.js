// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
import { computed, nextTick, ref, shallowRef } from 'vue';

export function quotedMessage(text, excerpt) {
  const input = text.trim();
  if (!input || !excerpt || input.includes(excerpt)) return input;
  return input + '\n\n引用原文：\n> ' + excerpt.replace(/\n/g, '\n> ');
}

// Keep the ordinary draft independent of a temporary edit. A resend is a new
// turn, so it never mutates earlier answers or repeats an old tool action.
export function useMessageRevision(draft, focus) {
  const edit = shallowRef(null);
  const quote = shallowRef(null);
  const editingText = ref('');
  const value = computed({
    get: () => edit.value ? editingText.value : draft.value,
    set: text => {
      if (edit.value) editingText.value = text;
      else draft.value = text;
    },
  });
  function revise(text) {
    if (edit.value || !text?.trim()) return;
    edit.value = {previousQuote:quote.value};
    quote.value = null;
    editingText.value = text;
    nextTick(focus);
  }
  function cite(selection) {
    quote.value = selection;
    nextTick(focus);
  }
  function cancel() {
    if (edit.value) {
      quote.value = edit.value.previousQuote;
      editingText.value = '';
      edit.value = null;
    } else quote.value = null;
    nextTick(focus);
  }
  function reset() {
    edit.value = null;
    quote.value = null;
    editingText.value = '';
  }
  function submission() {
    const revision = edit.value;
    const citation = quote.value;
    const input = value.value;
    return {
      text:quotedMessage(input, citation?.text),
      editing:!!revision,
      input,
      accept() {
        if (edit.value !== revision || quote.value !== citation || value.value !== input) return false;
        if (revision) cancel();
        else {
          draft.value = '';
          quote.value = null;
        }
        return true;
      },
    };
  }
  return {edit,quote,value,revise,cite,cancel,reset,submission};
}
// end
