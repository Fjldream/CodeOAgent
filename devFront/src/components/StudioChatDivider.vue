<!-- modified by jinlong.feng at 2026-12-02 智能客户端对话与预览联动 -->
<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

const props = defineProps({ preferenceKey: { type: String, required: true } });
const minimum = 260;
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
// modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原
const preferred = ref(null);
const defaultWidth = ref(440);
// end
// end
const maximum = ref(440);
// modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原
const width = computed(() => Math.min(maximum.value, Math.max(minimum, preferred.value ?? defaultWidth.value)));
// end
const handle = ref();
const dragging = ref(false);
let panes, observer, pointer, startX, startWidth, previous;

function applyWidth() {
  // modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
  defaultWidth.value = Math.min(520, Math.max(350, Math.round(panes.clientWidth * 0.31)));
  // end
  // end
  maximum.value = Math.max(minimum, panes.clientWidth - handle.value.offsetWidth - 320);
  panes.style.setProperty('--studio-chat-width', width.value + 'px');
}
function resize(value) {
  preferred.value = Math.round(Math.max(minimum, Math.min(maximum.value, value)));
  applyWidth();
}
function remember() {
  try { localStorage.setItem(props.preferenceKey, String(preferred.value)); } catch { /* Storage is optional. */ }
}
function start(event) {
  if (!event.isPrimary || event.button !== 0) return;
  pointer = event.pointerId;
  previous = preferred.value;
  startWidth = width.value;
  startX = event.clientX;
  handle.value.focus({preventScroll:true});
  handle.value.setPointerCapture(pointer);
  dragging.value = true;
}
function move(event) {
  if (dragging.value && event.pointerId === pointer) resize(startWidth + event.clientX - startX);
}
function finish(event) {
  if (!dragging.value || event.pointerId !== pointer) return;
  dragging.value = false;
  if (event.type === 'pointerup') {
    if (startWidth !== width.value) remember();
  } else {
    preferred.value = previous;
    applyWidth();
  }
  if (handle.value.hasPointerCapture(pointer)) handle.value.releasePointerCapture(pointer);
}
function keydown(event) {
  const step = event.shiftKey ? 48 : 16;
  const choices = { ArrowLeft: width.value - step, ArrowRight: width.value + step, Home: minimum, End: maximum.value };
  if (!Object.hasOwn(choices, event.key)) return;
  event.preventDefault();
  resize(choices[event.key]);
  remember();
}
onMounted(() => {
  panes = handle.value.parentElement;
  try {
    const saved = Number(localStorage.getItem(props.preferenceKey));
    if (Number.isFinite(saved) && saved >= minimum) preferred.value = saved;
  } catch { /* Use the initial width. */ }
  applyWidth();
  observer = new ResizeObserver(applyWidth);
  observer.observe(panes);
});
onBeforeUnmount(() => { observer?.disconnect(); });
</script>
<template>
  <div ref="handle" class="chat-divider" role="separator" aria-label="调整对话和预览宽度"
    aria-orientation="vertical" :aria-valuemin="minimum" :aria-valuemax="maximum" :aria-valuenow="width"
    :aria-valuetext="width + ' 像素'" tabindex="0" :data-dragging="dragging"
    @pointerdown.prevent="start" @pointermove="move" @pointerup="finish" @pointercancel="finish"
    @lostpointercapture="finish" @keydown="keydown" />
</template>
<style scoped>
.chat-divider { position:relative; cursor:col-resize; touch-action:none; user-select:none; background:#fff; }
.chat-divider::before { content:''; position:absolute; inset:0 auto 0 50%; width:1px; background:#dce3ef; }
.chat-divider:hover::before, .chat-divider:focus-visible::before, .chat-divider[data-dragging=true]::before {
  inset-inline-start:calc(50% - 1px); width:3px; background:#4379ce;
}
@container (max-width:620px) { .chat-divider { display:none; } }
</style>
<!-- end -->
