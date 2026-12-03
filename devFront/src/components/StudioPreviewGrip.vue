<!-- modified by jinlong.feng at 2026-12-02 智能客户端工作台布局 -->
<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';

// modified by jinlong.feng at 2026-12-02 预览原位最大化
// modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
const props = defineProps({maximized:Boolean, project:String});
const emit = defineEmits(['dismiss']);
// end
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
// modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
  const left = parseFloat(panel.style.getPropertyValue('--preview-left'));
  const top = parseFloat(panel.style.getPropertyValue('--preview-top'));
  if (Number.isFinite(left) && Number.isFinite(top)) place(left, top);
// end
}
function dismiss(event) {
  // modified by jinlong.feng at 2026-12-02 预览原位最大化
  // modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
  if (!panel.inert && !props.maximized && event.key === 'Escape' && !event.defaultPrevented && panel.matches(':popover-open')) {
  // end
// modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
    emit('dismiss');
// end
  }
  // end
}
function yieldToDialog(event) {
  // modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
  if (!panel.inert && event.target.closest?.('[aria-modal="true"]') && panel.matches(':popover-open')) emit('dismiss');
  // end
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
  <!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
  <span ref="grip" class="preview-grip" @pointerdown="startDrag" @pointermove="move"
    @lostpointercapture="drag = null"><i-ep-monitor aria-hidden="true"/><strong>构建预览</strong><small>{{ project }}</small></span>
<!-- end -->
</template>
<style scoped>
.preview-grip { flex: 1; align-self: stretch; display: flex; align-items: center; cursor: move; touch-action: none; user-select: none; }
/* modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 */
.preview-grip { gap:9px; min-width:0; }
.preview-grip strong { white-space:nowrap; font-size:14px; }
.preview-grip svg { flex:none; color:#315fbc; }
.preview-grip small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; padding-left:10px; border-left:1px solid #d5dce6; color:#64748b; font-weight:400; }
@media(max-width:640px) { .preview-grip small { display:none; } }
/* end */
</style>
<!-- end -->
