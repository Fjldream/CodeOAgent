<!-- modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表 -->
<script setup>
import { Search } from '@element-plus/icons-vue';
import { useI18n } from 'vue-i18n';

const search = defineModel({ type: String, required: true });
defineProps({ loading: Boolean, searchLabel: String, refreshLabel: String });
defineEmits(['refresh']);
const { t } = useI18n();
</script>

<template>
  <header class="toolbar">
    <div class="button"><slot /></div>
    <div class="search-box">
      <el-input v-model="search" :placeholder="t('plsInputKeywordSearch')"
        :aria-label="searchLabel || t('plsInputKeywordSearch')" :suffix-icon="Search"
        class="search-input" clearable size="default" />
      <el-button class="refresh" :aria-label="refreshLabel || t('reLoad')"
        :title="refreshLabel || t('reLoad')" :loading="loading" @click="$emit('refresh')">
        <el-icon v-if="!loading" class="mr-5"><IEpRefresh /></el-icon>
      </el-button>
    </div>
  </header>
</template>

<style scoped>
.toolbar { gap: 12px; }
.button { flex-wrap: wrap; }
.button :deep(.el-button) { border-radius: 4px; }
.refresh { width: 36px; }
</style>
<!-- end -->
