<!-- modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件 -->
<script setup>
import { Top } from '@element-plus/icons-vue';

const draft = defineModel({ type: String, required: true });
const props = defineProps({
  label: { type: String, required: true },
  placeholder: String,
  canSend: Boolean,
  cancelable: Boolean,
  // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
  cancelLabel: String,
  // end
  actionIcon: { type: [Object, Function], default: Top },
  sendTitle: { type: String, default: '发送 · Enter' },
});
const emit = defineEmits(['input', 'keydown', 'send', 'cancel']);

function keydown(event) {
  emit('keydown', event);
  if (event.defaultPrevented || event.key !== 'Enter' || !props.canSend || props.cancelable) return;
  if (event.isComposing || event.keyCode === 229 || event.target.composing ||
      event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
  event.preventDefault();
  emit('send');
}
</script>
<template>
  <div class="composer">
    <slot name="selection" />
    <textarea v-model="draft" rows="2" :placeholder="placeholder" :aria-label="label"
      @input="emit('input', $event)" @keydown="keydown" />
    <div class="composer-toolbar">
      <slot name="tools" />
      <div class="send-tools">
        <slot name="status" />
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时 -->
        <button type="button" class="send" :class="{'stop-edit':cancelable && cancelLabel}" :aria-label="cancelable ? cancelLabel || '取消回复' : '发送'"
          :title="cancelable ? cancelLabel || '取消回复' : sendTitle" :disabled="!cancelable && !canSend"
          @click="cancelable ? emit('cancel') : emit('send')">
          <span v-if="cancelable && cancelLabel">{{ cancelLabel }}</span>
          <component v-else :is="actionIcon" aria-hidden="true" />
        </button>
        <!-- end -->
      </div>
    </div>
  </div>
</template>
<style scoped>
.composer {
  position:relative; min-width:0; border:1px solid #cbd2dc; border-radius:10px;
  padding:9px 10px 8px; background:#fff; box-shadow:0 1px 3px #21303c0a;
}
.composer:focus-within { border-color:var(--blue,#315ed6); box-shadow:0 0 0 2px #315ed612; }
textarea {
  display:block; box-sizing:border-box; width:100%; height:45px; min-height:0; margin:0;
  padding:1px 2px; border:0; background:transparent; outline:0; box-shadow:none; resize:none;
  font:inherit; font-size:13px; line-height:1.55; color:var(--ink,#202733);
}
textarea::placeholder { color:#78848d; }
.composer-toolbar, .send-tools { display:flex; align-items:center; }
/* modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换 */
.composer-toolbar { gap:8px 10px; min-width:0; flex-wrap:wrap; }
/* end */
.send-tools { margin-left:auto; gap:8px; flex-shrink:0; }
.send-tools :slotted(small) { color:var(--muted,#606b7a); font-size:11px; }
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
@container assistant (max-height:460px) { textarea { height:28px; } }
@container assistant (max-width:430px) {
  .composer-toolbar { gap:4px; }
  .send-tools :slotted(small) { display:none; }
}
@media (prefers-contrast:more) { .composer { border-color:#536372; } }
</style>
<!-- end -->
