<!-- modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入 -->
<script setup>
import { computed, ref, onBeforeUnmount, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { deployApps, getCmdStatus } from '@/api/allRequest/appAPI.js';
import { fileResourceData } from '@/api/allRequest/verifyAPI.js';

const props = defineProps({app:{type:Object,required:true}});
const { t } = useI18n();
const visible = ref(false);
const busy = ref(false);
const versions = ref([]);
const selected = ref('');
const message = ref('');
const installed = computed(() => Number(props.app.appDeployStatus) === 1 ? props.app.projectVersion : null);
const url = computed(() => '/api/ai-runtime/' + encodeURIComponent(props.app.appId) + '/');
let ticket = 0;
watch(() => props.app.appId, () => { ticket++; visible.value = false; busy.value = false; });
onBeforeUnmount(() => { ticket++; });

async function chooseRelease() {
  const current = ++ticket;
  visible.value = true;
  busy.value = true;
  message.value = '';
  selected.value = '';
  versions.value = [];
  try {
    const resources = await fileResourceData();
    if (current !== ticket) return;
    if (resources?.code !== 0) throw Error(resources?.message || t('messageProjectInfoError'));
    versions.value = resources.data.projectResource.flatMap(group => group.groupType === 7 ? group.projectList : [])
      .filter(item => item.canOperate === true && item.projectId === props.app.projectId && /^[0-9a-f]{32}$/.test(item.projectVersion))
      .sort((a,b) => new Date(b.publishTime) - new Date(a.publishTime));
    selected.value = versions.value.find(item => item.projectVersion !== installed.value)?.projectVersion || '';
  } catch (error) { if (current === ticket) message.value = error.message; }
  finally { if (current === ticket) busy.value = false; }
}
async function deploy() {
  if (!props.app.canOperate || busy.value || !selected.value) return;
  const current = ++ticket;
  busy.value = true;
  message.value = '';
  try {
    const receipt = await deployApps({appId:props.app.appId, projectType:7, projectVersion:selected.value,
      expectedVersion:installed.value, deployMode:'quick'});
    if (current !== ticket) return;
    if (receipt?.code !== 0 || !receipt.data?.cmdId) throw Error(receipt?.message || t('messageProjectInfoError'));
    message.value = receipt.data.cmdId;
    for (let attempt = 0; attempt < 90; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      if (current !== ticket) return;
      const status = await getCmdStatus(receipt.data.cmdId);
      if (current !== ticket) return;
      if (status.code === 0) { message.value = t('messageDeploySuccess'); return; }
      if (![20802,20803].includes(Number(status.code))) throw Error(status.message || status.msg || t('messageProjectInfoError'));
    }
    message.value = t('messageDeployTimeout') + ' · ' + receipt.data.cmdId;
  } catch (error) { if (current === ticket) message.value = error.message; }
  finally { if (current === ticket) busy.value = false; }
}
</script>
<template>
  <el-button link type="primary" :disabled="app.canOperate !== true || busy" @click="chooseRelease">{{ t('aiRelease') }}</el-button>
  <a v-if="app.canOperate === true && app.appStatus === 'running'" :href="url" target="_blank" rel="noopener">{{ t('aiRun') }}</a>
  <el-dialog v-model="visible" append-to-body width="510px" :title="t('aiSelectVersion')">
    <p>{{ app.appName }} · {{ t('aiInstalled') }} {{ installed || '—' }}</p>
    <el-select v-model="selected" :aria-label="t('aiRelease')" :disabled="busy">
      <el-option v-for="item in versions" :key="item.projectVersion" :value="item.projectVersion" :label="item.projectVersion" />
    </el-select>
    <p v-if="message" role="status">{{ message }}</p>
    <template #footer>
      <el-button @click="visible=false">{{ t('close') }}</el-button>
      <el-button type="primary" :disabled="busy || !selected || installed === selected || app.canOperate !== true" @click="deploy">{{ t('deploy') }}</el-button>
    </template>
  </el-dialog>
</template>
<!-- end -->
