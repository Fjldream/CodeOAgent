<!-- modified by jinlong.feng at 2026-12-02 智能客户端工作台布局 -->
<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';

// modified by jinlong.feng at 2026-12-02 预览原位最大化
const props = defineProps({maximized:Boolean});
// end
const grip = ref();
let panel;
let drag;

function place(left, top) {
  const x = Math.max(8, Math.min(left, window.innerWidth - panel.offsetWidth - 8));
  const y = Math.max(8, Math.min(top, window.innerHeight - panel.offsetHeight - 8));
  panel.style.setProperty('--preview-left', x + 'px');
  panel.style.setProperty('--preview-top', y + 'px');
}

function startDrag(event) {
  // modified by jinlong.feng at 2026-12-02 预览原位最大化
  if (props.maximized || event.button !== 0 || !event.isPrimary) return;
  // end
  const bounds = panel.getBoundingClientRect();
  drag = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  grip.value.setPointerCapture(event.pointerId);
}
function move(event) {
  if (drag && grip.value.hasPointerCapture(event.pointerId)) {
    place(event.clientX - drag.x, event.clientY - drag.y);
  }
}
function fit() {
  // modified by jinlong.feng at 2026-12-02 预览原位最大化
  if (props.maximized || !panel.matches(':popover-open')) return;
  // end
  const bounds = panel.getBoundingClientRect();
  place(bounds.left, bounds.top);
}
function dismiss(event) {
  // modified by jinlong.feng at 2026-12-02 预览原位最大化
  if (!props.maximized && event.key === 'Escape' && !event.defaultPrevented && panel.matches(':popover-open')) {
  // end
    panel.hidePopover();
  }
}
function yieldToDialog(event) {
  if (event.target.closest?.('[aria-modal="true"]') && panel.matches(':popover-open')) panel.hidePopover();
}
onMounted(() => {
  panel = grip.value.closest('.preview');
  panel.addEventListener('toggle', fit);
  window.addEventListener('resize', fit);
  window.addEventListener('keydown', dismiss);
  document.addEventListener('focusin', yieldToDialog);
});
onBeforeUnmount(() => {
  panel.removeEventListener('toggle', fit);
  window.removeEventListener('resize', fit);
  window.removeEventListener('keydown', dismiss);
  document.removeEventListener('focusin', yieldToDialog);
  for (const property of ['--preview-left', '--preview-top', 'width', 'height']) panel.style.removeProperty(property);
});
</script>
<template>
  <span ref="grip" class="preview-grip" @pointerdown="startDrag" @pointermove="move"
    @lostpointercapture="drag = null">运行预览</span>
</template>
<style scoped>
.preview-grip { flex: 1; align-self: stretch; display: flex; align-items: center; cursor: move; touch-action: none; user-select: none; }
</style>
<!-- end -->
