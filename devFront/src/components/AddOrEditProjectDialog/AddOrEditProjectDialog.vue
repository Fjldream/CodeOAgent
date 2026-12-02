<script setup>
import { useI18n } from 'vue-i18n';
import { regexValidator } from '@/utils/regexRules';
import CustomDialog from '@/components/CustomDialog/CustomDialog.vue';

const { t } = useI18n();
const props = defineProps({
  dialogVisible: Boolean,
  rowData: Object,
  title: String,
  disableProjectName: Boolean,
  // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
  nameRules: Array,
  nameLimit: Number,
  descriptionLimit: Number,
  pending: Boolean,
  // end
});
const emit = defineEmits(['update:dialogVisible', 'confirm']);
// 表单控件
const formRef = ref(null);
const formRules = ref({
  // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
  name: props.nameRules ?? [
    regexValidator('safaText', t('plsInputSuccessProName'))
  ],
  // end
  description: [regexValidator('noXss', t('illegalInput'), false)],
});
const defaultForm = { name: '', description: '' };
const form = reactive({ ...defaultForm, ...props.rowData });

const emitConfirm = () => {
  formRef.value.validate((valid, errorFields) => {
    if (valid) {
      emit('confirm', form);
    }
  });
};
</script>
<template>
  <CustomDialog
    :dialogVisible="dialogVisible"
    :title="title"
    :width="420"
    :define-disable="pending"
    @confirm="emitConfirm"
    @update:dialogVisible="emit('update:dialogVisible', $event)"
  >
    <el-form ref="formRef" :model="form" :rules="formRules" label-width="auto">
      <el-form-item :label="t('name')" prop="name">
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表 -->
        <el-input v-model="form.name" :maxlength="nameLimit" :disabled="props.disableProjectName || pending"
          @keyup.enter="nameRules && !pending && emitConfirm()" />
        <!-- end -->
      </el-form-item>
      <el-form-item :label="t('description')" prop="description">
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表 -->
        <el-input v-model="form.description" :maxlength="descriptionLimit" :disabled="pending" :rows="2" type="textarea" />
        <!-- end -->
      </el-form-item>
    </el-form>
  </CustomDialog>
</template>
