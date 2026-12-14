<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
<script setup>
import {Plus, Search} from '@element-plus/icons-vue';
const query = defineModel({type:String, default:''});
defineProps({count:Number, unit:String, label:String, placeholder:String, disabled:Boolean});
defineEmits(['create']);
</script>
<template>
  <div class="resource-list-toolbar">
    <el-input v-model="query" clearable :prefix-icon="Search" :aria-label="placeholder" :placeholder="placeholder"/>
    <slot/>
    <span class="resource-total">共 {{ count }} {{ unit }}</span>
    <el-button type="primary" :icon="Plus" :aria-label="'新建' + label" :disabled="disabled" @click="$emit('create')">新建</el-button>
  </div>
</template>
<style scoped>
.resource-list-toolbar {display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:0 0 12px}
.el-input {flex:1 1 140px;max-width:280px;min-width:0}
.resource-list-toolbar :deep(.el-select) {width:120px}
.resource-total {margin-left:auto;color:var(--el-text-color-secondary);font-size:12px;white-space:nowrap}
</style>
<style>
.kf-resource-table {border:1px solid #dce3ec;border-radius:6px;--el-table-header-bg-color:#f4f6fa;--el-table-header-text-color:#46546a;--el-table-border-color:#e5eaf1}
.kf-resource-table .el-table__inner-wrapper::before {height:0}
.kf-resource-table .el-table__empty-text {width:100%;line-height:1.5}
.el-dialog.kf-resource-create {border-radius:9px;padding:0;max-height:90dvh;display:flex;flex-direction:column;overflow:hidden;margin:5dvh auto}
.kf-resource-create > .el-dialog__header {padding:16px 48px 14px 20px;border-bottom:1px solid #e2e7ef}
.kf-resource-create > .el-dialog__body {padding:16px 20px;overflow:auto;min-height:0}
.kf-resource-create > .el-dialog__footer {padding:12px 20px;border-top:1px solid #e2e7ef}
</style>
<!-- end -->
