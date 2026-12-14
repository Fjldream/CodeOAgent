<!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
<script setup>
import {onBeforeUnmount, ref, watch} from 'vue';
import {MoreFilled} from '@element-plus/icons-vue';

defineProps({label:{type:String,required:true}, preview:Boolean});
const visible = ref(false);
const root = ref(null);
const trigger = ref(null);

function close(returnFocus = false) {
  visible.value = false;
  if (returnFocus) trigger.value?.focus({preventScroll:true});
}
function outside(event) {
  if (event.target === window || !root.value?.contains(event.target)) close();
}
function acted(event) {
  if (visible.value && event.target.closest('button:enabled')) close(true);
}
function escape(event) {
  if (!visible.value) return;
  event.stopPropagation();
  event.preventDefault();
  close(true);
}
function unbind() {
  document.removeEventListener('pointerdown', outside, true);
  document.removeEventListener('focusin', outside, true);
  window.removeEventListener('blur', outside);
}
watch(visible, open => {
  if (!open) return unbind();
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('focusin', outside, true);
  window.addEventListener('blur', outside);
});
onBeforeUnmount(unbind);
defineExpose({focus: () => trigger.value?.focus({preventScroll:true})});
</script>

<template>
  <div ref="root" class="tool-pack" :class="{'preview-pack':preview, 'project-pack':!preview}" @keydown.esc="escape">
    <button type="button" ref="trigger" class="pack-trigger" :title="label" :aria-label="label"
      :aria-expanded="visible" @click="visible = !visible"><MoreFilled aria-hidden="true"/></button>
    <div class="pack-items" :class="{expanded:visible}" role="group" :aria-label="label" @click="acted">
      <slot/>
    </div>
  </div>
</template>

<style scoped>
.tool-pack, .pack-items { display:contents; }
.pack-trigger { display:none; position:relative; width:32px; height:32px; place-items:center; border-radius:6px;
  border:1px solid #d4dfed; background:white; color:#354b67; cursor:pointer; }
.pack-trigger svg { width:17px; height:17px; }
.pack-trigger:hover, .pack-trigger[aria-expanded=true] { background:#eff5ff; color:#1654c6; border-color:#afc9f6; }
.pack-trigger:focus-visible { outline:2px solid #2865d6; outline-offset:1px; }
.project-pack:has(.recoverable) .pack-trigger::after { content:""; position:absolute; right:4px; top:4px;
  width:6px; height:6px; border-radius:50%; background:#b56109; }
@container studio-header (max-width: 620px) {
  .project-pack { display:flex; position:relative; }
  .project-pack .pack-trigger { display:grid; }
  .project-pack .pack-items { display:none; left:0; }
  .project-pack .pack-items.expanded { display:grid; }
}
@container studio-preview (max-width: 635px) {
  .preview-pack { display:flex; position:relative; margin-left:auto; }
  .preview-pack .pack-trigger { display:grid; border-color:transparent; }
  .preview-pack .pack-items { display:none; right:0; }
  .preview-pack .pack-items.expanded { display:grid; }
}
.pack-items.expanded {
  position:absolute; top:calc(100% + 5px); z-index:40; min-width:166px; padding:5px; gap:2px;
  border:1px solid #d8e1ec; border-radius:10px; background:white; box-shadow:0 8px 24px #233f641f;
}
@media(prefers-reduced-motion:no-preference) {
  .pack-items.expanded { animation:show-tools 150ms ease-out; }
  .pack-trigger { transition:background-color 120ms, color 120ms, border-color 120ms; }
}
@keyframes show-tools { from { opacity:0; transform: translateY(-3px); } }
</style>
<!-- end -->
