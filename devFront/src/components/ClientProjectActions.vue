<script setup>
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
import { useI18n } from 'vue-i18n';
const { t } = useI18n();
defineProps({ actions: { type: Object, required: true }, busy: Boolean, createDisabled: Boolean });
defineEmits(['create', 'edit', 'remove', 'share', 'publish', 'update', 'unpublish']);
// end
</script>
<template>
  <!-- modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一 -->
  <el-button type="primary" :disabled="busy || createDisabled" @click="$emit('create')">
    <el-icon class="mr-5"><IEpCirclePlus /></el-icon>{{ t('buildProject') }}
  </el-button>
  <el-button :disabled="busy || !actions.edit" @click="$emit('edit')">
    <el-icon class="mr-5"><IEpEditPen /></el-icon>{{ t('editProject') }}
  </el-button>
  <el-button type="danger" :disabled="busy || !actions.remove" @click="$emit('remove')">
    <el-icon class="mr-5"><IEpDelete /></el-icon>{{ t('delete') }}
  </el-button>
  <slot name="tools" />
  <el-button :disabled="busy || !actions.share" @click="$emit('share')">
    <el-icon class="mr-5"><IEpShare /></el-icon>{{ t('editShare') }}
  </el-button>
  <slot name="offline" />
  <el-button type="primary" :disabled="busy || !actions.publish" @click="$emit('publish')">
    <el-icon class="mr-5"><IEpPosition /></el-icon>{{ t('publish') }}
  </el-button>
  <el-button type="primary" :disabled="busy || !actions.update" @click="$emit('update')">
    <el-icon class="mr-5"><IEpConnection /></el-icon>{{ t('update') }}
  </el-button>
  <el-button type="danger" :disabled="busy || !actions.unpublish" @click="$emit('unpublish')">
    <el-icon class="mr-5"><IEpRefreshLeft /></el-icon>{{ t('unpublish') }}
  </el-button>
  <!-- end -->
</template>
