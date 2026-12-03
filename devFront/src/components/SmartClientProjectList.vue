<!-- modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表 -->
<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { aiClientProjectPath } from '@/ai-client/client-api.js';
import { useConfirm } from '@/composables/useConfirm.js';
import AddOrEditProjectDialog from './AddOrEditProjectDialog/AddOrEditProjectDialog.vue';
import CustomOverview from './CustomOverview/CustomOverview.vue';
import CustomStyleTable from './CustomStyleTable/CustomStyleTable.vue';
import MainLable from './Main/MainLable.vue';
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import ShareEngineerDialog from '@/views/Main/MainDialogView/ShareEngineerDialog.vue';
// end

const props = defineProps({
  groupLabel: { type: String, required: true },
  groupId: { type: String, required: true },
  request: { type: Function, required: true },
  rows: { type: Array, required: true },
  pending: Boolean,
  error: String,
});
const search = defineModel('search', { type: String, required: true });
// modified by jinlong.feng at 2026-12-02 移除供水站示例入口
const emit = defineEmits(['open-project', 'refresh', 'deleted']);
// end
const table = ref();
const selected = ref([]);
const createVisible = ref(false);
const working = ref(false);
const disabled = computed(() => working.value || props.pending);
const lifecycle = new AbortController();
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
const sharing = ref(null);
const editing = ref(null);
async function saveInformation(form) {
  if (!editing.value || disabled.value) return;
  working.value = true;
  const {projectId,revision} = editing.value;
  try {
    await props.request(aiClientProjectPath(projectId) + '/information',{
      method:'PUT',signal:lifecycle.signal,data:{revision,name:form.name.trim(),description:form.description.trim()},
    });
    if (!lifecycle.signal.aborted) {
      editing.value = null;
      ElMessage.success('工程信息已保存');
      emit('refresh');
    }
  } catch (cause) {
    if (!lifecycle.signal.aborted) ElMessage.error(cause.message);
  } finally { working.value = false; }
}
async function openSharing(row) {
  if (disabled.value) return;
  working.value = true;
  try {
    const details = await props.request(aiClientProjectPath(row.projectId) + '/sharing',{signal:lifecycle.signal});
    if (!lifecycle.signal.aborted) sharing.value = {...details,projectId:row.projectId};
  } catch (error) {
    if (!lifecycle.signal.aborted) ElMessage.error(error.message);
  } finally { working.value = false; }
}
async function saveSharing(userIds) {
  if (disabled.value || !sharing.value) return;
  working.value = true;
  const {projectId,shareUserIds} = sharing.value;
  try {
    await props.request(aiClientProjectPath(projectId) + '/sharing',{method:'PUT',signal:lifecycle.signal,data:{userIds,expected:shareUserIds}});
    if (!lifecycle.signal.aborted) { sharing.value = null; ElMessage.success('工程共享已更新'); }
  } catch (error) {
    if (!lifecycle.signal.aborted) { ElMessage.error(error.message); sharing.value = null; }
  } finally { working.value = false; }
}
// end
onBeforeUnmount(() => lifecycle.abort());
const nameRules = [{required: true, whitespace: true, message: '请输入工程名称', trigger: 'blur'}];

async function createProject(form) {
  if (disabled.value || !createVisible.value) return;
  working.value = true;
  try {
    const created = await props.request('projects', {
      method: 'POST', signal: lifecycle.signal,
      data: {name: form.name.trim(), description: form.description.trim(), groupId: props.groupId, template: 'blank'},
    });
    if (lifecycle.signal.aborted) return;
    if (created.template !== 2 || !created.projectId) throw Error('工程服务未返回所建空工程，请刷新列表核对。');
    createVisible.value = false;
    emit('open-project', created.projectId);
  } catch (cause) {
    if (!lifecycle.signal.aborted) ElMessage.error(cause.message);
  } finally {
    working.value = false;
  }
}

async function deleteProjects(rows) {
  if (disabled.value || !rows.length) return;
  const targets = rows.map(({projectId, revision, name}) => ({projectId, revision, name}));
  working.value = true;
  try {
    const names = targets.map(row => '「' + row.name + '」').join('、');
    await useConfirm('从当前工程组删除 ' + targets.length + ' 个工程？' + names + '。已部署版本可继续运行。', '确认删除工程', 'warning', '删除', '取消');
    const failures = [];
    const removed = [];
    for (const row of targets) {
      if (lifecycle.signal.aborted) return;
      try {
        const result = await props.request(aiClientProjectPath(row.projectId), {
          method: 'DELETE', signal: lifecycle.signal, data: {confirm: true, groupId: props.groupId, revision: row.revision},
        });
        if (result.projectId !== row.projectId || !result.deleted) throw Error('服务未确认删除');
        removed.push(row.projectId);
      } catch (cause) {
        failures.push(row.name + '：' + cause.message);
      }
    }
    if (lifecycle.signal.aborted) return;
    emit('deleted', removed);
    if (failures.length) ElMessage.error('已删除 ' + removed.length + ' 个工程。' + failures.join('；'));
    else ElMessage.success('已删除 ' + removed.length + ' 个工程');
  } catch (cause) {
    if (cause !== 'cancel' && cause !== 'close' && !lifecycle.signal.aborted) ElMessage.error(String(cause));
  } finally {
    working.value = false;
  }
}
const features = ['AI 对话开发', 'Vue 源码编辑', '运行预览'];
const preferenceKey = 'kf.smartClient.projectGuide.collapsed';
const collapsed = ref(false);
try {
  collapsed.value = localStorage.getItem(preferenceKey) === 'true';
} catch {
  // Storage can be unavailable in an embedded browser.
}

const steps = [
  { label: '创建工程', iconName: 'describe1', detail: '点击「新建工程」，输入名称，在当前工程组中创建空工程。' },
  { label: '描述页面需求', iconName: 'describe2', detail: '在「AI 开发」中描述页面要展示的内容。需要精确调整时，可切换到「代码编辑」修改 Vue 源码。' },
  { label: '绑定工程数据', iconName: 'describe3', detail: '打开「数据绑定」，核对工程使用的数据源、点位和报警来源，然后确认绑定。' },
  { label: '构建预览', iconName: 'describe4', detail: '点击「构建预览」检查当前草稿。构建报错时，可从问题列表定位到对应文件。' },
  { label: '发布版本', iconName: 'describe5', detail: '保存草稿并核对预览，通过「发布」生成工程版本，再按现场流程部署。' },
];

function toggleGuide() {
  collapsed.value = !collapsed.value;
  try {
    localStorage.setItem(preferenceKey, String(collapsed.value));
  } catch {
    // The current page can still remember the choice in memory.
  }
}

const tableHeight = computed(() => collapsed.value ? 'calc(100vh - 200px)' : 'calc(100vh - 420px)');
const emptyText = computed(() => {
  if (props.error) return '工程列表未能读取';
  if (props.pending) return '正在读取工程…';
  return search.value.trim() ? '没有匹配的工程' : '此工程组暂无工程';
});
watch(search, () => table.value?.handleCurrentPage(1));

function openProject(row) {
  emit('open-project', row.projectId);
}
</script>

<template>
  <section class="smart-project-list">
    <CustomOverview title-name="智能客户端" title-icon="clientEngineer" aria-label="智能客户端使用引导"
      :sub-title-value="features" :steps="steps" :expand="!collapsed" @toggle="toggleGuide" />
    <MainLable :path-items="['智能客户端', groupLabel]" aria-label="当前工程组" :expand="collapsed" @toggle="toggleGuide" />
    <ProjectListToolbar v-model="search" search-label="搜索工程" refresh-label="刷新" :loading="disabled" @refresh="$emit('refresh')">
      <el-button type="primary" :disabled="disabled || !!error" @click="createVisible=true">
        <el-icon class="mr-5"><IEpCirclePlus /></el-icon>新建工程
      </el-button>
      <!-- modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入 -->
      <el-button v-if="rows.some(row => row.lifecycle === 'native')" :disabled="disabled || selected.length !== 1 || !selected[0].canEditInfo"
        @click="editing={...selected[0],description:selected[0].description || ''}">编辑工程</el-button>
      <el-button v-if="selected[0]?.canManage !== undefined || rows.some(row => row.canManage !== undefined)" :disabled="disabled || selected.length !== 1 || !selected[0].canManage" @click="openSharing(selected[0])">共享工程</el-button>
      <el-button type="danger" :disabled="disabled || !selected.length || selected.some(row => row.canDelete === false)" @click="deleteProjects(selected)">
        <el-icon class="mr-5"><IEpDelete /></el-icon>删除
      </el-button>
      <!-- end -->
    </ProjectListToolbar>
    <el-alert v-if="error" :title="error" type="warning" :closable="false" show-icon />
    <CustomStyleTable ref="table" class="layout-card table-custom project-list-table" row-key="projectId"
      :table-data="rows" :loading="pending" :max-height="tableHeight" :empty-text="emptyText"
      @selectionChange="selected = $event" @tableRowDBClick="openProject">
      <el-table-column align="center" type="selection" width="55" />
      <el-table-column prop="name" label="工程名称" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">
          <el-button link type="primary" @click.stop="openProject(row)">{{ row.name }}</el-button>
        </template>
      </el-table-column>
      <el-table-column prop="description" label="描述" min-width="180" show-overflow-tooltip />
      <el-table-column prop="revision" label="草稿版本" min-width="120" show-overflow-tooltip>
        <template #default="{ row }">{{ row.revision?.slice(0, 8) }}</template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="160">
        <template #default="{ row }">
          <el-button link type="primary" @click.stop="openProject(row)">打开</el-button>
          <!-- modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入 -->
          <el-button link type="danger" :disabled="disabled || row.canDelete === false" @click.stop="deleteProjects([row])">删除</el-button>
          <!-- end -->
        </template>
      </el-table-column>
    </CustomStyleTable>
    <!-- modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入 -->
    <AddOrEditProjectDialog v-if="createVisible" v-model:dialog-visible="createVisible" title="新建智能客户端工程" confirm-on-enter
      :name-rules="nameRules" :name-limit="80" :description-limit="1000" :pending="working" @confirm="createProject" />
    <AddOrEditProjectDialog v-if="editing" :dialog-visible="true" title="编辑工程" :row-data="editing" confirm-on-enter
      :name-rules="nameRules" :name-limit="80" :description-limit="1000" :pending="working"
      :disable-project-name="editing.nameLocked" @update:dialog-visible="show => { if (!show) editing=null }" @confirm="saveInformation" />
    <ShareEngineerDialog v-if="sharing" :dialog-visible="true" :project-info="sharing" :candidates="sharing.users"
      @update:dialog-visible="show => { if (!show) sharing = null }" @replace-members="saveSharing" />
    <!-- end -->
  </section>
</template>
<!-- end -->
