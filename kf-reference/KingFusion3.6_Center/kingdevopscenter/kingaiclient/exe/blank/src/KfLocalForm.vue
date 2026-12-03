<!-- modified by jinlong.feng at 2026-12-02 智能客户端本地表单保存 -->
<script setup>
import { ref, toRaw } from 'vue';
import { useLocalForm } from './local-form.js';

const props = defineProps({
  fields: { type:Array, required:true },
  saveLabel: { type:String, default:'保存' },
  cancelLabel: { type:String, default:'取消' },
});
const emit = defineEmits(['saved']);
const initial = Object.fromEntries(props.fields.map(field => [
  field.key, field.initial ?? (field.type === 'checkbox' ? false : ''),
]));
const { draft, save, cancel } = useLocalForm(initial);
const fieldsElement = ref(null);
const status = ref('');

function commit() {
  const controls = fieldsElement.value.querySelectorAll('input,select,textarea');
  for (const control of controls) {
    if (!control.reportValidity()) {
      status.value = '请检查' + (control.closest('label')?.querySelector('span')?.textContent || '字段');
      return;
    }
  }
  save();
  status.value = '已在本页保存';
  emit('saved', structuredClone(toRaw(draft.value)));
}

function discard() {
  cancel();
  status.value = '已恢复上次保存的值';
}
</script>
<template>
  <section class="kf-local-form">
    <div ref="fieldsElement" class="fields" @input="status = ''">
      <label v-for="field in fields" :key="field.key">
        <span>{{ field.label }}</span>
        <textarea v-if="field.type === 'textarea'" v-model="draft[field.key]" :readonly="field.readonly" :required="field.required" />
        <select v-else-if="field.type === 'select'" v-model="draft[field.key]" :disabled="field.readonly" :required="field.required">
          <option v-for="option in field.options" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
        <input v-else-if="field.type === 'checkbox'" type="checkbox" v-model="draft[field.key]" :disabled="field.readonly" :required="field.required" />
        <input v-else-if="field.type === 'number'" type="number" v-model.number="draft[field.key]" :min="field.min" :max="field.max"
          :step="field.step ?? 'any'" :readonly="field.readonly" :required="field.required" />
        <input v-else type="text" v-model="draft[field.key]" :readonly="field.readonly" :required="field.required" />
      </label>
    </div>
    <div class="actions">
      <button type="button" @click="commit">{{ saveLabel }}</button>
      <button type="button" @click="discard">{{ cancelLabel }}</button>
      <span role="status" aria-live="polite">{{ status }}</span>
    </div>
  </section>
</template>
<style scoped>
.fields { display: grid; gap: .8rem; }
label { display: grid; gap: .3rem; }
input, select, textarea, button { font: inherit; }
input:not([type=checkbox]), select, textarea { padding: .45rem .6rem; width: 100%; box-sizing: border-box; }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; margin-top: 1rem; }
.actions button { padding: .4rem .9rem; cursor: pointer; }
</style>
<!-- end -->
