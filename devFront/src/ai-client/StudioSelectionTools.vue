<!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
<script setup>
import {onMounted,onBeforeUnmount,ref,watch} from 'vue';

// The frame supplies geometry only. All commands are explicit clicks in the host.
const props = defineProps({anchor:{type:Object,required:true}});
const emit = defineEmits(['action']);
const bar = ref(null);
const tools = [
  {key:'style',label:'调整样式',path:'M3 3h14v6H3z M17 6h4v7H10v3 M8 16h4v5H8z'},
  {key:'binding',label:'修改绑定',path:'M10 13a5 5 0 0 0 7 .1l3-3a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7-.1l-3 3a5 5 0 0 0 7 7l2-2'},
  {key:'source',label:'查看源码',path:'m7 7-5 5 5 5 M17 7l5 5-5 5 M14 4l-4 16'},
  {key:'clear',label:'取消选区',path:'M6 6l12 12M6 18 18 6'},
];

function align() {
  const el = bar.value;
  const {frame,left,top,right,bottom,label} = props.anchor;
  const parent = el.offsetParent;
  if (!parent || !frame.isConnected || frame.inert || !frame.getClientRects().length ||
      frame.parentElement.querySelector('.preview-feedback')) return false;
  const viewport = frame.getBoundingClientRect();
  const host = parent.getBoundingClientRect();
  const clip = frame.closest('.live-snapshot')?.getBoundingClientRect() || viewport;
  const minTop = Math.max(0,clip.top - viewport.top);
  const maxBottom = Math.min(viewport.height,clip.bottom - viewport.top);
  if (bottom <= minTop || top >= maxBottom || left >= viewport.width) return false;

  const gap = 8;
  el.dataset.size = viewport.width < 290 ? 'icons' : viewport.width < 380 ? 'small' : 'normal';
  const width = el.offsetWidth;
  const height = el.offsetHeight;
  if (viewport.width < width + 2 * gap || maxBottom - minTop < height + 2 * gap) return false;
  const maxLeft = viewport.width - width - gap;
  const clampX = value => Math.max(gap,Math.min(maxLeft,value));
  const clampY = value => Math.max(minTop + gap,Math.min(maxBottom - height - gap,value));
  let x = clampX((left + right - width) / 2);
  let y;
  // Keep the filename badge and all controls outside the selected region when possible.
  for (const candidate of [top - height - gap, bottom + gap]) {
    if (candidate < minTop + gap || candidate + height > maxBottom - gap) continue;
    if (label && candidate < label.bottom && candidate + height > label.top &&
        x < label.right + gap && x + width > label.left - gap) {
      if (label.right + gap <= maxLeft) x = label.right + gap;
      else if (label.left >= width + gap * 2) x = label.left - width - gap;
      else {
        const outsideLabel = candidate < top ? label.top - height - gap : label.bottom + gap;
        if (outsideLabel < minTop + gap || outsideLabel + height > maxBottom - gap) continue;
        y = outsideLabel;
        break;
      }
    }
    y = candidate;
    break;
  }
  if (y === undefined) {
    if (right + gap <= maxLeft || left >= width + gap * 2) {
      x = right + gap <= maxLeft ? right + gap : left - width - gap;
      y = clampY((top + bottom - height) / 2);
    } else {
      // Full-bleed components leave no outer margin. Tuck the bar into the nearest free corner.
      x = maxLeft;
      y = clampY(top + gap);
    }
  }
  el.style.left = Math.round(viewport.left - host.left - parent.clientLeft + x) + 'px';
  el.style.top = Math.round(viewport.top - host.top - parent.clientTop + y) + 'px';
  return true;
}

function position() {
  // modified by jinlong.feng at 2026-12-14 智能客户端点选样式精确改稿
  if (!bar.value) return;
  // end
  const visible = align();
  bar.value.style.visibility = visible ? 'visible' : 'hidden';
  bar.value.toggleAttribute('data-visible',visible);
}
const resize = new ResizeObserver(position);
const mutation = new MutationObserver(position);
function observe() {
  resize.disconnect();
  mutation.disconnect();
  const {frame} = props.anchor;
  // modified by jinlong.feng at 2026-12-14 智能客户端点选样式精确改稿
  // A candidate preview can replace the iframe before the toolbar mounts.
  if (!frame.isConnected || !frame.parentElement || !bar.value?.parentElement) {
    position();
    return;
  }
  // end
  for (const target of [frame,bar.value,bar.value.parentElement]) resize.observe(target);
  mutation.observe(frame, {attributes:true,attributeFilter:['style','inert','class']});
  mutation.observe(frame.parentElement, {childList:true});
  position();
}
watch(() => props.anchor.frame,observe,{flush:'post'});
watch(() => props.anchor,position,{flush:'post'});
onMounted(() => {
  observe();
  bar.value.parentElement.addEventListener('scroll',position,true);
});
onBeforeUnmount(() => {
  bar.value.parentElement?.removeEventListener('scroll',position,true);
  resize.disconnect();
  mutation.disconnect();
});
</script>

<template>
  <div class="selection-tools" ref="bar" role="group" aria-label="预览选区操作">
    <button v-for="tool in tools" :key="tool.key" type="button" :title="tool.label"
      :aria-label="tool.label" @click="emit('action',tool.key)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="tool.path"/></svg>
      <span v-if="tool.key !== 'clear'">{{ tool.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.selection-tools {
  visibility:hidden;
  position:absolute;
  z-index:3;
  width:max-content;
  display:flex;
  align-items:center;
  padding:4px;
  gap:2px;
  background:white;
  border:1px solid #ced9ea;
  border-radius:9px;
  box-shadow:0 3px 12px #172b511f, 0 1px 3px #172b5112;
}
button {
  display:inline-flex;
  justify-content:center;
  align-items:center;
  gap:5px;
  padding:0 8px;
  height:32px;
  min-width:32px;
  border:0;
  border-radius:5px;
  font:inherit;
  font-size:14px;
  font-weight:500;
  white-space:nowrap;
  cursor:pointer;
  color:#24344f;
  background:transparent;
}
button:last-child { color:#536681; margin-left:5px; position:relative; }
button:last-child::before {
  content:"";
  position:absolute;
  left:-4px;
  width:1px;
  height:16px;
  background:#dce3ee;
}
svg { width:16px; height:16px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
[data-size="small"] button:not(:last-child) svg, [data-size="icons"] span { display:none; }
[data-size="small"] button { padding-inline:6px; }
button:focus-visible { outline:2px solid #2466dc; outline-offset:-2px; }
@media (hover:hover) {
  button:hover { color:#104ebc; background:#edf3ff; }
}
button:active { background:#dde8ff; }
@media (prefers-reduced-motion:no-preference) {
  button { transition:background-color 120ms ease,color 120ms ease; }
}
</style>
<!-- end -->
