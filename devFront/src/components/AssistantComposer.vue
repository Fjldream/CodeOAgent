<!-- modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件 -->
<script setup>
import { Top } from '@element-plus/icons-vue';
// modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
import { nextTick, ref, watch } from 'vue';
// end

const draft = defineModel({ type: String, required: true });
const props = defineProps({
  label: { type: String, required: true },
  placeholder: String,
// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
  canSend: Boolean,
  canSupplement: Boolean,
// end
  cancelable: Boolean,
  // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
  cancelLabel: String,
  // end
  actionIcon: { type: [Object, Function], default: Top },
  // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
  sendTitle: { type: String, default: 'Enter 发送 · Shift+Enter 换行' },
  // end
});
// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
const emit = defineEmits(['input', 'keydown', 'send', 'cancel', 'supplement']);
// end

// modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
const field = ref();
defineExpose({focus: () => field.value?.querySelector('textarea')?.focus({preventScroll:true})});
// end
watch(draft, async (text, previous, onCleanup) => {
  const element = field.value;
  if (text || !previous || !element?.matches(':focus-within') ||
      !element.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const from = element.clientHeight;
  let animation;
  onCleanup(() => animation?.cancel());
  await nextTick();
  if (!element.isConnected || draft.value) return;
  const to = element.clientHeight;
  if (from > to) animation = element.animate(
    [{height:from + 'px'}, {height:to + 'px'}], {duration:150, easing:'ease-out'}
  );
});
// end
function keydown(event) {
  emit('keydown', event);
// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
  const supplement = props.cancelable && props.canSupplement && draft.value.trim();
  if (event.defaultPrevented || event.key !== 'Enter' || (!supplement && (!props.canSend || props.cancelable))) return;
// end
  if (event.isComposing || event.keyCode === 229 || event.target.composing ||
      event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
  event.preventDefault();
// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
  emit(supplement ? 'supplement' : 'send');
// end
}
</script>
<template>
  <div class="composer">
    <slot name="selection" />
    <!-- modified by jinlong.feng at 2026-12-12 对话界面细节统一 -->
    <!-- modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 -->
    <div ref="field" class="draft-field">
    <!-- end -->
      <div class="draft-measure" aria-hidden="true">{{ draft + '\u200b' }}</div>
      <textarea v-model="draft" rows="2" :placeholder="placeholder" :aria-label="label"
        @input="emit('input', $event)" @keydown="keydown" />
    </div>
    <div class="composer-toolbar">
      <div class="composer-options">
        <slot name="tools" />
        <slot name="model" />
        <slot name="status" />
      </div>
      <div class="send-tools">
    <!-- end -->
<!-- modified by jinlong.feng at 2026-12-11 智能客户端执行中补充 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 -->
        <button v-if="cancelable && canSupplement && draft.trim()" type="button" class="send supplement"
          title="补充本轮要求 · Enter" @mousedown.left.prevent @click="emit('supplement')">发送补充</button>
        <button type="button" class="send" :class="{'stop-edit':cancelable}" :aria-label="cancelable ? cancelLabel || '取消回复' : '发送'"
          :title="cancelable ? cancelLabel || '取消回复' : sendTitle" :disabled="!cancelable && !canSend"
          @mousedown.left.prevent @click="cancelable ? emit('cancel') : emit('send')">
          <span v-if="cancelable" aria-hidden="true" class="stop-glyph"></span>
          <component v-else :is="actionIcon" aria-hidden="true" />
        </button>
        <!-- end -->
        <!-- end -->
        <!-- end -->
      </div>
    </div>
  </div>
</template>
<style scoped>
.composer {
  /* modified by jinlong.feng at 2026-12-12 对话界面细节统一 */
  position: relative;
  container: composer / inline-size;
  min-width: 0;
  padding: 10px;
  border: 1px solid #cbd2dc;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 1px 3px #21303c0a;
  /* end */
}
.composer:focus-within { border-color:var(--blue,#315ed6); box-shadow:0 0 0 2px #315ed612; }
/* modified by jinlong.feng at 2026-12-12 对话界面细节统一 */
.draft-field {
  position: relative;
  min-width: 0;
  font-family: inherit;
  font-size: 14px;
  line-height: 21px;
}
.draft-measure, textarea {
  box-sizing: border-box;
  width: 100%;
  margin: 0;
  padding: 1px 2px;
  font: inherit;
  letter-spacing: inherit;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.draft-measure {
  min-height: 44px;
  max-height: 86px;
  overflow: hidden;
  visibility: hidden;
  pointer-events: none;
}
textarea {
  position: absolute;
  inset: 0;
  height: 100%;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--ink, #202733);
  outline: 0;
  box-shadow: none;
  resize: none;
  overflow-y: auto;
}
/* end */
textarea::placeholder { color:#78848d; }
/* modified by jinlong.feng at 2026-12-12 对话界面细节统一 */
.composer-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: 8px;
  margin-top: 4px;
}
.composer-options, .send-tools {
  display: flex;
  align-items: center;
  gap: 4px;
}
.composer-options {
  min-width: 0;
  flex-wrap: wrap;
}
.composer-options :slotted(small) {
  color: var(--muted, #606b7a);
  font-size: 12px;
}
.send-tools {
  justify-self: end;
}
/* end */
.send {
  display:inline-grid; place-items:center; width:30px; height:30px; margin:0; padding:0;
  border:0; border-radius:7px; background:var(--blue,#315ed6); color:#fff; cursor:pointer;
}
.send svg { width:16px; height:16px; }
/* modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时 */
.send.stop-edit { width:auto; padding:0 10px; font:inherit; font-size:13px; }
/* end */
.send:disabled { background:#e6e9ec; color:#8b969f; cursor:default; }
.send:focus-visible { outline:2px solid #5488c5; outline-offset:2px; }
/* modified by jinlong.feng at 2026-12-12 对话界面细节统一 */
@container assistant (max-height: 460px) {
  .draft-measure { min-height: 25px; }
}
@container composer (max-width: 300px) {
  .composer-toolbar { gap: 4px; }
  .composer-toolbar:has(.supplement) { grid-template-columns: 1fr; }
}
/* end */
@media (prefers-contrast:more) { .composer { border-color:#536372; } }
/* modified by jinlong.feng at 2026-12-11 智能客户端执行中补充 */
.send.supplement {width:auto;padding:0 10px;white-space:nowrap;font-size:12px}
.send-tools:has(.supplement) {gap:7px}
/* end */
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 */
.composer {
  border: 1px solid #ccd6e5;
  border-radius: 12px;
  padding: 10px 12px;
  box-shadow: 0 1px 3px #183e7106;
  transition: border-color 140ms, box-shadow 140ms;
}
.draft-field { font-size: 15px; line-height: 22px; }
.draft-measure { min-height: var(--composer-min-height, 30px); }
.composer-toolbar { margin-top: 6px; align-items: center; }
.composer-options { gap: 7px 12px; }
.send:not(.supplement) {
  /* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
  width: 40px;
  height: 36px;
  /* end */
  padding: 0;
  border-radius: 8px;
  background: var(--blue, #1054de);
  color: white;
  transition: background 140ms;
}
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
.send:enabled:not(.stop-edit, .supplement):hover { background: #0747bf; }
.send.stop-edit { background: #293341; }
/* end */
.send.stop-edit:hover { background: #141b27; }
.send:not(.supplement):disabled { background: #909cab; color: white; }
.send svg { width: 19px; height: 19px; stroke: currentColor; stroke-width: 32; }
.stop-glyph { width: 12px; height: 12px; border-radius: 2px; background: currentColor; }
@container composer (max-width: 385px) {
  .composer-options { gap: 5px; }
  .send:not(.supplement) { width: 33px; height: 32px; }
}
@container assistant (max-height: 460px) {
  .draft-measure { min-height: 24px; }
}
/* end */
/* modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 */
.composer:focus-within {
  border-color: #6d97ec;
  box-shadow: 0 0 0 3px rgb(38 99 222 / 10%);
}
.draft-field textarea { caret-color: var(--blue, #1553ca); }
.send:enabled:active { transform: scale(.96); }
.composer .send { transition: background-color 140ms, transform 100ms ease-out; }
.send.supplement:hover { background-color: #0747bf; }
@media (prefers-reduced-motion: reduce) {
  .composer, .composer .send { transition: none; }
  .send:enabled:active { transform: none; }
}
/* end */
</style>
<!-- end -->
