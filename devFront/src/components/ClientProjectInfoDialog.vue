<script setup>
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
import { useI18n } from 'vue-i18n';
import AddOrEditProjectDialog from './AddOrEditProjectDialog/AddOrEditProjectDialog.vue';
import { regexValidator } from '@/utils/regexRules.js';
const { t } = useI18n();
const props = defineProps({ rowData: Object, editing: Boolean, pending: Boolean, disableProjectName: Boolean });
const visible = defineModel('dialogVisible', { type: Boolean });
const emit = defineEmits(['confirm']);
const nameRule = regexValidator('safaText', t('plsInputSuccessProName'));
const rules = [{
  ...nameRule,
  validator(rule, value, callback) {
    // Existing project names may predate the KF naming convention.
    if (props.editing && value === props.rowData?.name) return callback();
    return nameRule.validator(rule, value, callback);
  },
}];
// end
</script>
<template>
  <!-- modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一 -->
  <AddOrEditProjectDialog v-model:dialog-visible="visible" :title="t(editing ? 'editProject' : 'buildProject')"
    :row-data="rowData" :name-rules="rules" :name-limit="64" :description-limit="1000"
    :disable-project-name="disableProjectName" :pending="pending" confirm-on-enter @confirm="emit('confirm', $event)" />
  <!-- end -->
</template>
