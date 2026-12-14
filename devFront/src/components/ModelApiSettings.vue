<script setup>
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
import { computed, onMounted, ref, toRaw } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useLoginUserStore } from '@/stores/loginUserStore.js';
import { aiClientRequest } from '@/ai-client/client-api.js';
import { assistantJson } from '@/assistant/api.js';
import { effortLabels } from './useConversationModel.js';

const login = useLoginUserStore();
const data = ref(null),
  draft = ref(null),
  busy = ref(false),
  testing = ref(false),
  error = ref(''),
  importError = ref('');
const allModels = computed(
  () =>
    data.value?.connections
      .filter((c) => c.enabled)
      .flatMap((c) =>
        c.models
          .filter((m) => m.receipt)
          .map((m) => ({ id: c.id + ':' + m.id, name: m.name + ' / ' + c.name })),
      ) || [],
);
const call = (path, body) =>
  aiClientRequest(
    login.accessToken,
    'model-catalog/' + path,
    body === undefined ? {} : { method: 'POST', data: body },
  );
const id = () =>
  crypto.randomUUID?.() ||
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
const newModel = () => ({ id: id(), name: '', modelId: '', image: false, efforts: [], receipt: '' });
async function load() {
  busy.value = true;
  error.value = '';
  importError.value = '';
  try {
    const current = await call('admin');
    data.value = current;
    if (!current.assistantImported && import.meta.env.VITE_KF_ASSISTANT_ENABLED !== 'false') {
      try {
        await assistantJson(login.accessToken, 'model-import', {});
        data.value = await call('admin');
      } catch {
        importError.value = '暂未读取开发助手的已有配置，可稍后重新读取。';
      }
    }
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    window.dispatchEvent(new Event('kf-model-catalog-updated'));
    // end
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
function edit(connection) {
  error.value = '';
  draft.value = connection
    ? structuredClone(toRaw(connection))
    : { id: id(), name: '', baseURL: '', enabled: false, key: '', models: [newModel()] };
}
function invalidate(row) {
  for (const m of row ? [row] : draft.value.models) m.receipt = '';
}
async function test() {
  testing.value = true;
  error.value = '';
  try {
    for (const m of draft.value.models) {
      try {
        m.receipt = (await call('test', { connection: draft.value, id: m.id })).receipt;
      } catch (e) {
        m.receipt = '';
        throw Error((m.name || m.modelId || '模型') + '：' + e.message);
      }
    }
    ElMessage.success('模型测试通过');
  } catch (e) {
    error.value = e.message;
  } finally {
    testing.value = false;
  }
}
function addToList() {
  const c = draft.value;
  if (
    !c.name.trim() ||
    !c.baseURL.trim() ||
    !c.models.length ||
    c.models.some((m) => !m.name.trim() || !m.modelId.trim())
  ) {
    error.value = '请完整填写连接名称、接口地址和模型清单。';
    return;
  }
  if (c.enabled && c.models.some((m) => !m.receipt)) {
    error.value = '启用前请测试所有模型，或先停用此连接。';
    return;
  }
  // modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
  for (const model of c.models) {
    const value = model.maxOutputTokens;
    if (value == null || value === '') {
      model.maxOutputTokens = null;
    } else if (/^[1-9][0-9]*$/.test(String(value)) && Number.isSafeInteger(Number(value))) {
      model.maxOutputTokens = Number(value);
    } else {
      error.value = '单次输出上限须为正整数，也可以留空。';
      return;
    }
  }
  const i = data.value.connections.findIndex((v) => v.id === c.id);
  // end
  if (i < 0) data.value.connections.push(c);
  else data.value.connections.splice(i, 1, c);
  if (!data.value.defaultId && allModels.value.length) data.value.defaultId = allModels.value[0].id;
  if (!allModels.value.length) data.value.defaultId = '';
  draft.value = null;
  error.value = '';
}
function toggle(c) {
  if (!c.enabled && c.models.some((m) => !m.receipt)) {
    edit(c);
    error.value = '请先测试此连接。';
    return;
  }
  c.enabled = !c.enabled;
  if (!allModels.value.length) data.value.defaultId = '';
  else if (!data.value.defaultId) data.value.defaultId = allModels.value[0].id;
}
async function remove(c) {
  try {
    await ElMessageBox.confirm('从配置列表移除“' + c.name + '”？点击系统配置的确定后生效。', '移除 API 连接');
  } catch {
    return;
  }
  data.value.connections = data.value.connections.filter((v) => v.id !== c.id);
  if (!allModels.value.length) data.value.defaultId = '';
}
async function save() {
  if (!data.value || busy.value || testing.value || draft.value) return false;
  if (allModels.value.length && !allModels.value.some((m) => m.id === data.value.defaultId)) {
    error.value = '原默认模型已不可用，请指定新的默认模型。';
    return false;
  }
  if (!allModels.value.length && hadModels.value) {
    try {
      await ElMessageBox.confirm('保存后两个对话入口都将没有可用模型。', '停用最后一个模型');
    } catch {
      return false;
    }
  }
  busy.value = true;
  try {
    data.value = await call('admin', data.value);
    window.dispatchEvent(new Event('kf-model-catalog-updated'));
    ElMessage.success('大模型 API 配置已保存');
    return true;
  } catch (e) {
    error.value = e.message;
    return false;
  } finally {
    busy.value = false;
  }
}
const hadModels = ref(false);
onMounted(async () => {
  await load();
  hadModels.value = !!data.value?.defaultId;
});
defineExpose({ save, editing: computed(() => !!draft.value), busy });
// end
</script>
<template>
  <!-- modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换 -->
  <div v-loading="busy" class="model-settings">
    <el-alert v-if="importError" :title="importError" type="warning" show-icon />
    <el-alert v-if="error" :title="error" type="error" show-icon :closable="false" />
    <template v-if="data && !draft">
      <label class="default-model"
        >新对话默认模型
        <el-select v-model="data.defaultId" placeholder="选择默认模型" :disabled="!allModels.length">
          <el-option v-for="m in allModels" :key="m.id" :label="m.name" :value="m.id" />
        </el-select>
      </label>
      <div class="list-title">
        <b>API 连接</b><el-button type="primary" @click="edit()">＋ 添加连接</el-button>
      </div>
      <div v-if="!data.connections.length" class="empty">暂无 API 连接</div>
      <div v-for="c in data.connections" :key="c.id" class="connection">
        <div>
          <b>{{ c.name }}</b>
          <p>{{ c.models.map((m) => m.name).join('、') }}</p>
        </div>
        <el-tag :type="c.enabled ? 'success' : 'info'" effect="plain">{{
          c.enabled ? '已启用' : '已停用'
        }}</el-tag>
        <div class="actions">
          <el-button link type="primary" @click="edit(c)">编辑</el-button>
          <el-dropdown trigger="click"
            ><el-button link type="primary">更多 ▾</el-button
            ><template #dropdown
              ><el-dropdown-menu>
                <el-dropdown-item
                  @click="
                    edit(c);
                    test();
                  "
                  >测试连接</el-dropdown-item
                ><el-dropdown-item @click="toggle(c)">{{ c.enabled ? '停用' : '启用' }}</el-dropdown-item>
                <el-dropdown-item @click="remove(c)">移除</el-dropdown-item>
              </el-dropdown-menu></template
            ></el-dropdown
          >
        </div>
      </div>
      <el-button v-if="error || importError" link type="primary" @click="load">重新读取配置</el-button>
    </template>
    <el-form v-if="draft" label-position="top" :disabled="testing" @submit.prevent>
      <b>API 连接信息</b>
      <div class="pair">
        <el-form-item label="连接名称"><el-input v-model="draft.name" maxlength="80" /></el-form-item>
        <el-form-item label="接口协议"
          ><el-input model-value="OpenAI 兼容（Chat Completions）" readonly
        /></el-form-item>
        <!-- modified by jinlong.feng at 2026-12-04 局域网 Ollama 接入 -->
        <el-form-item label="接口地址">
          <el-input v-model="draft.baseURL" placeholder="HTTPS 地址或内网 IP:端口" @input="invalidate()" />
          <small>Ollama 示例：192.168.1.20:11434，自动补全 /v1。</small>
        </el-form-item>
        <!-- end -->
        <el-form-item label="API Key"
          ><el-input
            v-model="draft.key"
            type="password"
            autocomplete="new-password"
            :placeholder="draft.hasKey ? '已配置，留空沿用' : '按服务要求填写'"
            @input="
              (value) => {
                if (!value && draft.hasKey) delete draft.key;
                invalidate();
              }
            "
        /></el-form-item>
      </div>
      <div class="list-title">
        <b>模型清单</b><el-button @click="draft.models.push(newModel())">＋ 添加模型</el-button>
      </div>
      <div v-for="m in draft.models" :key="m.id" class="model-row">
        <div class="pair">
          <el-form-item label="显示名称"><el-input v-model="m.name" maxlength="80" /></el-form-item>
          <el-form-item label="模型 ID"
            ><el-input v-model="m.modelId" placeholder="供应商提供的模型 ID" @input="invalidate(m)"
          /></el-form-item>
        </div>
        <!-- modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限 -->
        <el-form-item label="单次输出上限（tokens）">
          <el-input :model-value="m.maxOutputTokens" inputmode="numeric" clearable
            placeholder="留空沿用 OpenCode 默认值" @update:model-value="value => m.maxOutputTokens = /^\d+$/.test(value) ? Number(value) : value || null" />
        </el-form-item>
        <!-- end -->
        <div class="capabilities">
          <el-checkbox v-model="m.image" @change="invalidate(m)">图片输入</el-checkbox>
          <el-select
            v-model="m.efforts"
            multiple
            collapse-tags
            placeholder="可选推理档位"
            @change="invalidate(m)"
          >
            <el-option v-for="(name, effort) in effortLabels" :key="effort" :label="name" :value="effort"
          /></el-select>
          <small>{{ m.receipt ? '可用' : '待测试' }}</small
          ><el-button link @click="draft.models = draft.models.filter((v) => v.id !== m.id)">移除</el-button>
        </div>
      </div>
      <div class="editor-actions">
        <el-switch v-model="draft.enabled" active-text="启用连接" /><el-button :loading="testing" @click="test"
          >测试连接</el-button
        >
        <el-button
          @click="
            draft = null;
            error = '';
          "
          >取消编辑</el-button
        ><el-button type="primary" @click="addToList">加入列表</el-button>
      </div>
    </el-form>
    <el-button v-if="!data && !busy" @click="load">重新读取</el-button>
  </div>
  <!-- end -->
</template>
<style scoped>
/* modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换 */
.model-settings {
  max-height: 64vh;
  min-height: 220px;
  overflow: auto;
  padding: 5px 3px;
  color: #26374a;
}
.default-model,
.list-title,
.editor-actions,
.actions,
.capabilities {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.default-model {
  padding: 8px 0 18px;
  border-bottom: 1px solid #dce2eb;
}
.default-model .el-select {
  width: min(340px, 100%);
}
.list-title {
  justify-content: space-between;
  margin: 16px 0 6px;
}
.connection {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 20px;
  padding: 14px 2px;
  border-bottom: 1px solid #e0e5ec;
}
.connection b,
.connection p {
  overflow-wrap: anywhere;
}
.connection p,
.capabilities small {
  font-size: 12px;
  color: #68778b;
  margin: 4px 0;
}
.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 16px;
  margin-top: 9px;
}
.model-row {
  border-top: 1px solid #d8e0ea;
  padding: 8px 0;
}
.capabilities .el-select {
  width: 165px;
}
.editor-actions {
  margin: 16px 0 4px;
}
.editor-actions .el-switch {
  margin-right: auto;
}
.empty {
  padding: 32px;
  text-align: center;
  color: #66778b;
}
.model-settings .el-alert {
  margin-bottom: 9px;
}
@media (max-width: 640px) {
  .pair {
    grid-template-columns: 1fr;
  }
  .connection {
    grid-template-columns: 1fr auto;
    gap: 8px;
  }
  .actions {
    grid-column: 1/-1;
  }
}
/* end */
</style>
