<!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
<script setup>
import {computed} from 'vue';

const props = defineProps({
  review:{type:Object,required:true},
  canCompare:Boolean,
  canEdit:Boolean,
});
const emit = defineEmits(['choose','compare','edit','close']);
const total = computed(() => props.review.options.length);
const current = computed(() => props.review.options[props.review.index]);
function step(direction) {
  const start = props.review.index < 0 && direction < 0 ? 0 : props.review.index;
  emit('choose',(start + direction + total.value) % total.value);
}
</script>
<template>
  <div class="change-navigator" role="group" aria-label="本轮修改定位">
    <strong>本轮修改</strong>
    <button type="button" title="上一处" aria-label="上一处" :disabled="!total || (total === 1 && !!current)" @click="step(-1)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg><span>上一处</span>
    </button>
    <span class="count" role="status" aria-atomic="true">{{ total ? (review.index + 1) + ' / ' + total : '定位中…' }}</span>
    <button type="button" title="下一处" aria-label="下一处" :disabled="!total || (total === 1 && !!current)" @click="step(1)">
      <span>下一处</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
    </button>
    <label :title="current ? current.label + ' · ' + current.file : '选择要查看的组件'">
      <span class="name">{{ current?.label || (review.stale ? '画面已变化，请重新选择' : '选择要查看的组件') }}</span>
      <span v-if="current" class="file">{{ current.file.split('/').pop() }}</span>
      <svg v-if="total > 1 || !current" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      <select aria-label="选择要查看的组件" :value="review.index" @change="emit('choose', Number($event.target.value))">
        <option v-if="!current" disabled value="-1">选择要查看的组件</option>
        <option v-for="(option, index) of review.options" :key="index" :value="index">
          {{ index + 1 }} · {{ option.label }} · {{ option.file }}
        </option>
      </select>
    </label>
    <button type="button" v-if="canCompare" title="对比改稿前后" aria-label="对比改稿前后" @click="emit('compare')">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M9 5H4v14h5m6 0h5V5h-5"/></svg><span>对比</span>
    </button>
    <button type="button" class="edit" title="继续修改" aria-label="继续修改" :disabled="!canEdit || !current" @click="emit('edit')">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 15 12-12 5 5-12 12-6 1 1-6ZM14 5l5 5"/></svg><span>继续修改</span>
    </button>
    <button type="button" title="关闭定位" aria-label="关闭定位" @click="emit('close')">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
    </button>
  </div>
</template>
<style scoped>
.change-navigator {
  flex:none;
  display:flex;
  align-items:center;
  gap:6px;
  padding:5px 12px;
  border-bottom:1px solid #dbe3f1;
  background:#f6f9ff;
  color:#354865;
  font:400 14px/1.4 system-ui,sans-serif;
  white-space:nowrap;
}
strong { font-weight:600; color:#233d65; margin-right:6px; }
.count { font-variant-numeric:tabular-nums; color:#455c7e; }
button,label { display:inline-flex; gap:5px; align-items:center; border-radius:6px; height:30px; padding:0 7px; }
button { flex:none; cursor:pointer; font:inherit; color:inherit; border:0; background:transparent; }
button.edit { background:#e5eeff; color:#104fc6; }
button:disabled { opacity:.46; cursor:default; }
button:hover:not(:disabled),label:hover { background:#dbe8ff; color:#104fc6; }
button:focus-visible,label:focus-within { outline:2px solid #2465da; }
label { min-width:0; position:relative; margin-right:auto; }
select { opacity:0; position:absolute; inset:0; width:100%; height:100%; cursor:pointer; }
.name,.file { overflow:hidden; text-overflow:ellipsis; }
.name { font-weight:500; }
.file { flex:0 3 auto; font-size:13px; color:#62748c; margin-left:4px; }
svg { flex:none; width:16px; height:16px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
@container studio-preview (max-width:850px) {
  .change-navigator { gap:3px; padding-inline:5px; }
  strong,button:not(.edit) span,.file { display:none; }
}
@container studio-preview (max-width:500px) {
  .change-navigator { gap:1px; font-size:13px; }
  button span { display:none; }
  button { padding:0 8px; height:34px; }
  label { padding-inline:4px; gap:1px; }
}
</style>
<!-- end -->
