<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
<script setup>
import {FolderOpened, Search, Warning, Loading} from '@element-plus/icons-vue';
const icons = {empty:FolderOpened, search:Search, error:Warning, loading:Loading};
defineProps({kind:{type:String,default:'empty'},title:String,description:String,action:String});
defineEmits(['action']);
</script>
<template>
  <div class="resource-state" :class="kind" :role="kind === 'error' ? 'alert' : 'status'">
    <el-icon aria-hidden="true"><component :is="icons[kind]"/></el-icon>
    <strong>{{ title }}</strong>
    <span v-if="description">{{ description }}</span>
    <el-button v-if="action" link type="primary" @click="$emit('action')">{{ action }}</el-button>
  </div>
</template>
<style scoped>
.resource-state {display:grid;justify-items:center;align-content:center;gap:5px;min-height:156px;padding:18px;text-align:center;color:#657389;font-size:13px;line-height:1.5;overflow-wrap:anywhere;box-sizing:border-box}
.resource-state .el-icon {width:34px;height:34px;margin-bottom:3px;background:#eef3fa;color:#59749a;border-radius:9px;font-size:18px}
.resource-state strong {color:#39495e;font-size:14px;font-weight:600}
.error .el-icon {color:#a75a19;background:#fff2df}
</style>
<!-- end -->
