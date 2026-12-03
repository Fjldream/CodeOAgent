<!-- modified by jinlong.feng at 2026-12-02 智能客户端空工程开发 -->
<script setup>
import { ref, onMounted } from "vue";
// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
const props = defineProps({ bindings: Object, load: Function, kind: String });
// end
const emit = defineEmits(["confirm", "close"]);
const choices = ref({ pressure: [], alarm: [] }),
  busy = ref(true),
  error = ref("");
// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
const fields = [
  { kind: "pressure", title: "实时点位" },
  { kind: "alarm", title: "报警来源" },
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  ...(props.kind === 'alarmArchive' ? [{kind:'alarmArchive', title:'历史报警源'}] : []),
  // end
].filter((field) => !props.kind || props.kind === field.kind);
// end
const picked = ref(
  Object.fromEntries(
    fields.map(({ kind }) => [kind, props.bindings[kind]?.ref || ""]),
  ),
);
onMounted(async () => {
  try {
    choices.value = await props.load();
  } catch (err) {
    error.value = err.message;
  } finally {
    busy.value = false;
  }
});
function confirm() {
  // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
  const bindings = { ...props.bindings, schema: 2 };
  // end
  for (const { kind } of fields) {
    const item = choices.value[kind].find(
      (candidate) => candidate.ref === picked.value[kind],
    );
    if (picked.value[kind] && !item) {
      error.value = "来源不可见或已变化，请重新选择。";
      return;
    }
    bindings[kind] = item ? { ...item } : null;
  }
  emit("confirm", bindings);
}
</script>
<!-- modified by jinlong.feng at 2026-12-02 工程变量面板交互优化 -->
<template>
  <form class="binding-picker" @submit.prevent="confirm">
    <div v-for="field in fields" :key="field.kind" class="binding-field">
      <label :for="'kf-bind-' + field.kind">{{ field.title }}</label>
      <el-select
        :id="'kf-bind-' + field.kind"
        v-model="picked[field.kind]"
        filterable
        :aria-label="field.title"
        :loading="busy"
        :disabled="busy || !!error"
        placeholder="暂不绑定"
      >
        <el-option label="暂不绑定" value="" />
        <el-option
          v-for="item in choices[field.kind]"
          :key="item.ref"
          :value="item.ref"
          :label="
            [item.label, item.tag, item.source, item.appId]
              .filter(Boolean)
              .join(' · ')
          "
        />
      </el-select>
      <small v-if="!busy && !error && !choices[field.kind].length"
        >当前账号没有可选来源</small
      >
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="binding-buttons">
      <el-button @click="emit('close')">取消</el-button
      ><el-button
        native-type="submit"
        type="primary"
        :disabled="busy || !!error"
        >确认绑定</el-button
      >
    </div>
  </form>
</template>
<style scoped>
.binding-field {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr);
  align-items: center;
  gap: 8px 14px;
  max-width: 710px;
  padding: 28px 24px;
}
.binding-field label {
  font-size: 14px;
  color: #40516a;
}
.binding-field small {
  grid-column: 2;
  color: #64738a;
}
.binding-buttons {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 20px;
  background: #fafbfd;
  border-top: 1px solid #dfe5ed;
}
.binding-buttons .el-button {
  margin: 0;
}
.binding-picker p {
  margin: 0;
  padding: 0 24px 12px;
  color: #a84424;
}
</style>
<!-- end -->
<!-- end -->
