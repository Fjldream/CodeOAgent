<!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
<script setup>
import {onMounted, onBeforeUnmount, ref, watch} from 'vue';
import {ChatDotSquare} from '@element-plus/icons-vue';
const props = defineProps({disabled:Boolean});
const emit = defineEmits(['cite']);
const menu = ref();
let excerpt;
function hide() {
  if (menu.value?.matches(':popover-open')) menu.value.hidePopover();
  excerpt = null;
}
function refresh() {
  const button = menu.value;
  const selection = document.getSelection();
  if (!button || props.disabled || !selection?.rangeCount || selection.isCollapsed) return hide();
  const range = selection.getRangeAt(0);
  const node = range.commonAncestorContainer;
  const element = node.nodeType === 1 ? node : node.parentElement;
  const source = element?.closest('.answer,.evidence-detail,.evidence-preview,.edit-announcement');
  const container = button.parentElement;
  if (!source || !container.contains(source) || !source.closest('.turn')) return hide();
  const selected = selection.toString().trim();
  if (!selected) return hide();
  const letters = Array.from(selected.slice(0,724));
  const text = letters.slice(0,360).join('');
  excerpt = {
    text, clipped:letters.length > 360,
    locate() {
      if (source.isConnected) source.scrollIntoView({block:'center',inline:'nearest'});
    },
  };
  const box = container.getBoundingClientRect();
  const edge = range.getClientRects()[0] || range.getBoundingClientRect();
  if (!button.matches(':popover-open')) button.showPopover();
  const left = Math.min(box.right,innerWidth) - button.offsetWidth - 5;
  button.style.left = Math.max(4,box.left+5,Math.min(left,edge.left))+'px';
  const top = edge.top - button.offsetHeight - 6;
  button.style.top = Math.max(4,Math.min(innerHeight-button.offsetHeight-4,
    top < box.top ? edge.bottom + 6 : top))+'px';
}
function cite() {
  if (excerpt && !props.disabled) emit('cite',excerpt);
  hide();
  document.getSelection()?.removeAllRanges();
}
function keydown(event) {
  if (!excerpt || event.isComposing) return;
  if (event.key === 'Escape') {
    event.stopPropagation();
    hide();
  } else if (event.altKey && event.code === 'KeyQ') {
    event.preventDefault();
    cite();
  }
}
watch(() => props.disabled,hide);
onMounted(() => {
  document.addEventListener('selectionchange',refresh);
  document.addEventListener('keydown',keydown,true);
  window.addEventListener('scroll',hide,true);
  window.addEventListener('resize',hide);
});
onBeforeUnmount(() => {
  document.removeEventListener('selectionchange',refresh);
  document.removeEventListener('keydown',keydown,true);
  window.removeEventListener('scroll',hide,true);
  window.removeEventListener('resize',hide);
});
</script>
<template>
  <button ref="menu" class="quote-selection" popover="manual" type="button" title="引用追问 · Alt+Q"
    @mousedown.prevent @click="cite"><ChatDotSquare/>引用追问</button>
</template>
<style scoped>
button.quote-selection {
  position:fixed; inset:auto; margin:0; padding:6px 10px; border-radius:7px; background:#fff;
  box-shadow:0 3px 14px #18264020; border:1px solid #dce2ed; color:#214fbd;
  font-size:13px; line-height:19px; cursor:pointer;
}
button.quote-selection:not(:popover-open) { display:none; }
button.quote-selection:popover-open { display:flex; align-items:center; gap:5px; }
button.quote-selection:hover { background:#f3f6fe; }
.quote-selection svg { width:15px; height:15px; }
</style>
<!-- end -->
