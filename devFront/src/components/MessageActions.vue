<!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
<script setup>
import {ref, onBeforeUnmount} from 'vue';
import {Check, CopyDocument, EditPen} from '@element-plus/icons-vue';

const props = defineProps({text:String, disabled:Boolean});
defineEmits(['edit']);
const feedback = ref('');
let timer;
async function copy() {
  try {
    await navigator.clipboard.writeText(props.text);
    feedback.value = '已复制';
  } catch {
    feedback.value = '请手动复制';
  }
  clearTimeout(timer);
  timer = setTimeout(() => { feedback.value = ''; }, 1600);
}
onBeforeUnmount(() => clearTimeout(timer));
</script>
<template>
  <span class="message-actions" :class="{feedback}" role="group" aria-label="提问操作">
    <small v-if="feedback" role="status">{{feedback}}</small>
    <button type="button" title="复制提问" aria-label="复制提问" @click="copy">
      <Check v-if="feedback==='已复制'"/><CopyDocument v-else/>
    </button>
    <button type="button" aria-label="编辑后重发" :disabled="disabled"
      :title="disabled ? '请先完成当前操作' : '编辑后重发 · 保留原对话'" @click="$emit('edit',text)">
      <EditPen/>
    </button>
  </span>
</template>
<style scoped>
.message-actions {
  position:absolute; inset:100% 0 auto auto; z-index:2; display:flex; align-items:center;
  gap:2px; height:24px; color:#647186; user-select:none; white-space:nowrap;
  transition:opacity 120ms ease;
}
.message-actions button {
  display:grid; place-items:center; padding:0; margin:0; height:24px; width:26px;
  border:0; border-radius:5px; background:#fff; color:inherit; cursor:pointer;
}
.message-actions svg { width:15px; height:15px; }
.message-actions small { font-size:12px; line-height:1.5; background:white; }
.message-actions button:disabled { opacity:.5; cursor:default; }
.message-actions button:enabled:is(:hover,:focus-visible) { background:#eef3ff; color:#174bcc; }
@media (hover:hover) and (pointer:fine) {
  .question:not(:hover):not(:focus-within) .message-actions:not(.feedback) {
    opacity:0; pointer-events:none;
  }
}
</style>
<!-- end -->
