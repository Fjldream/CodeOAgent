<!-- modified by jinlong.feng at 2026-12-04 智能客户端节点直连与全屏运行 -->
<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
const props = defineProps({ app: { type: Object, required: true }, address: { type: String, required: true } });
const { t } = useI18n();
const url = computed(() => {
  const port = Number(props.app.port);
  const address = props.address;
  if (!/^[a-f0-9:.]+$/i.test(address) || !Number.isInteger(port) || port < 1 || port > 65535) return '';
  const protocol = import.meta.env.VITE_KF_AI_RUNTIME_PROTOCOL || 'http';
  if (!['http', 'https'].includes(protocol)) return '';
  try {
    return new URL(protocol + '://' + (address.includes(':') ? '[' + address + ']' : address) + ':' + port + '/').href;
  } catch {
    return '';
  }
});
</script>
<template>
  <el-button v-if="url" tag="a" :href="url" target="_blank" rel="noopener noreferrer">{{ t('aiRun') }}</el-button>
</template>
<!-- end -->
