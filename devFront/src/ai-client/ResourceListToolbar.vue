<!-- modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗 -->
<script setup>
defineProps({count:Number, unit:String, disabled:Boolean});
defineEmits(['create']);
</script>
<template>
  <div class="resource-list-toolbar">
    <span>共 {{ count }} {{ unit }}</span>
    <el-button type="primary" :disabled="disabled" @click="$emit('create')"><i-ep-plus aria-hidden="true"/>新建</el-button>
  </div>
</template>
<style scoped>
.resource-list-toolbar {display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}
.resource-list-toolbar span {font-size:13px;color:var(--el-text-color-secondary)}
.resource-list-toolbar svg {width:14px;height:14px;margin-right:5px}
</style>
<!-- end -->
