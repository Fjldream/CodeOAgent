<!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
<script setup>
defineOptions({ inheritAttrs: false });
defineProps({ embedded: Boolean, title: String });
</script>
<template>
  <section v-if="embedded" class="inspector-surface" :aria-label="title">
    <div class="surface-content"><slot /></div>
    <footer class="surface-footer"><slot name="footer" /></footer>
  </section>
  <el-dialog v-else :title="title" v-bind="$attrs">
    <slot /><template #footer><slot name="footer" /></template>
  </el-dialog>
</template>
<style scoped>
.inspector-surface {
  min-width: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
}
.surface-content {
  min-height: 0;
  overflow: auto;
  flex: 1;
  padding: 16px;
}
.surface-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid #e3e5ea;
}
</style>
<!-- end -->
