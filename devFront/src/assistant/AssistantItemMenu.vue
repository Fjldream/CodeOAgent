<!-- modified by jinlong.feng at 2026-11-26 KF方案与对话管理 -->
<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { Delete, EditPen } from '@element-plus/icons-vue';

const props = defineProps({ item: Object, save: Function });
const emit = defineEmits(['close']);
const stage = ref('menu'), name = ref(props.item.title), busy = ref(false), error = ref('');
const layer = ref(null), box = ref(null), field = ref(null);
const position = ref({ left: '0px', top: '0px' });
const label = computed(() => props.item.kind === 'plans' ? '方案' : '对话');
let observer;

function layout() {
  if (!layer.value || !box.value) return;
  const bounds = layer.value.getBoundingClientRect();
  const { width, height } = box.value.getBoundingClientRect();
  position.value = {
    left: Math.max(4, Math.min(props.item.x - bounds.left, bounds.width - width - 4)) + 'px',
    top: Math.max(4, Math.min(props.item.y - bounds.top, bounds.height - height - 4)) + 'px',
  };
}
function close() {
  if (!busy.value) emit('close');
}
function choose(action) {
  stage.value = action;
  nextTick(() => {
    layout();
    if (field.value) { field.value.focus(); field.value.select(); }
    else box.value?.querySelector('button')?.focus();
  });
}
function menuKey(event) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const buttons = Array.from(box.value.querySelectorAll('button'));
  const index = buttons.indexOf(document.activeElement);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
    : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
  buttons[next].focus();
}
async function submit() {
  if (busy.value || (stage.value === 'rename' && !name.value.trim())) return;
  busy.value = true;
  try {
    await props.save(props.item, stage.value, name.value.trim());
    emit('close');
  } catch (e) {
    error.value = e.message;
  } finally { busy.value = false; }
}
onMounted(() => {
  layout();
  observer = new ResizeObserver(layout);
  observer.observe(layer.value);
  observer.observe(box.value);
  box.value?.querySelector('button')?.focus({ preventScroll: true });
});
watch(box, (el, old) => {
  if (old) observer?.unobserve(old);
  if (el) observer?.observe(el);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div ref="layer" class="item-layer" @pointerdown.self="close" @contextmenu.prevent
    @keydown.esc.stop.prevent="close" @focusout="$event.relatedTarget && !$event.currentTarget.contains($event.relatedTarget) && close()">
    <div v-if="stage === 'menu'" ref="box" class="item-popover commands" :style="position"
      role="menu" :aria-label="label + '操作'" @keydown="menuKey">
      <button type="button" role="menuitem" @click="choose('rename')"><EditPen />重命名</button>
      <button type="button" role="menuitem" class="danger" @click="choose('delete')"><Delete />删除</button>
    </div>
    <form v-else ref="box" class="item-popover details" :style="position" role="dialog"
      :aria-label="(stage === 'rename' ? '重命名' : '删除') + label" @submit.prevent="submit">
      <strong>{{ stage === 'rename' ? '重命名' : '删除' }}{{ label }}</strong>
      <input v-if="stage === 'rename'" ref="field" v-model="name" maxlength="80" :aria-label="label + '名称'" required />
      <!-- modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除 -->
      <p v-else>确定永久删除{{ label }}「{{ item.title }}」及其{{ item.kind === 'plans' ? '全部对话和方案资料' : '问答和运行记录' }}？删除后无法恢复。</p>
      <!-- end -->
      <p v-if="error" role="alert" class="danger">{{ error }}</p>
      <div class="actions">
        <button type="button" :disabled="busy" @click="close">取消</button>
        <button type="submit" :class="stage === 'delete' ? 'destructive' : 'primary'"
          :disabled="busy || (stage === 'rename' && !name.trim())">{{ stage === 'rename' ? '保存' : '确认删除' }}</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.item-layer { position: absolute; inset: 0; z-index: 25; }
.item-popover { box-sizing: border-box; position: absolute; max-width: calc(100% - 8px); max-height: calc(100% - 8px); overflow: auto; border: 1px solid var(--line, #dce1e9); border-radius: 9px; background: white; box-shadow: 0 5px 20px #18233826; color: var(--ink, #202733); font-size: 13px; }
.commands { width: 136px; padding: 4px; }
.item-popover button { border-radius: 5px; cursor: pointer; font: inherit; }
.commands button { display: flex; align-items: center; gap: 9px; width: 100%; padding: 7px 9px; border: 0; background: transparent; color: inherit; text-align: left; }
.commands button:hover, .commands button:focus-visible { background: #eff2f7; }
.commands svg { width: 14px; height: 14px; }
.item-popover .danger { color: #a33036; }
.details { display: grid; gap: 12px; width: 270px; padding: 14px; }
.details p { margin: 0; overflow-wrap: anywhere; }
.details input { box-sizing: border-box; width: 100%; padding: 7px; border: 1px solid #aebbd0; border-radius: 5px; font: inherit; }
.actions { display: flex; justify-content: flex-end; gap: 6px; }
.actions button { padding: 5px 10px; border: 1px solid #d4d9e1; background: white; }
.actions .primary, .actions .destructive { color: white; border-color: transparent; background: var(--blue, #315ed6); }
.actions .destructive { background: #a33036; }
.actions button:disabled { opacity: .5; cursor: default; }
</style>
<!-- end -->
