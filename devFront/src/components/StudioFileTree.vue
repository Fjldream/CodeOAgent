<!-- modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台 -->
<script setup>
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { computed, nextTick, ref } from 'vue';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端文件未保存状态
import { shallowRef, watch } from 'vue';
import { directories, draftSnapshot, unsavedFiles } from '../ai-client/studio-draft-status.js';
// end
import { ElMessage } from 'element-plus';

// modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理
// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { isModel, readGlb, maxModelBytes, maxProjectModelBytes } from '../../../dev/ai-client/src/glb-model.mjs';
import { assetType, assetPrefix, imageType, imagePrefix, maxImageBytes, maxProjectImageBytes, validSourcePath } from '../../../dev/ai-client/src/project-assets.mjs';
// end
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
const upload = ref();
const modelsOnly = ref(false);
let importing = false;
// end
async function importFiles(event) {
  const input = event.target;
  const chosen = [...input.files];
  input.value = '';
// modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗
  if (!chosen.length) return;
  try { await importAssets(chosen, directory.value || 'src/assets', modelsOnly.value); }
  catch (error) { ElMessage.error(error.message); }
}
async function importAssets(chosen, folder, onlyModels) {
  if (!props.allowImport || importing || props.pending) throw Error('工程正在处理请求，请稍后重试。');
  importing = true;
  const projectId = props.projectId;
// end
  const batch = {};
  try {
    for (const file of chosen) {
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
      const path = folder + '/' + file.name.replace(/\.glb$/i,'.glb');
      if (onlyModels && !isModel(path)) throw Error('请选择 GLB 模型文件。');
// end
// end
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
      if (!validSourcePath(path) || !(assetType(path) || path.endsWith('.css'))) throw Error('请选择 GLB 模型、图片、图标或 CSS 文件。');
// end
// end
      const folded = path.normalize('NFC').toLowerCase();
      if ([...Object.keys(props.files),...Object.keys(batch)].some(key => key.normalize('NFC').toLowerCase() === folded)) throw Error('工程已存在同名文件：' + path);
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
      const binary = Boolean(assetType(path));
      const limit = isModel(path) ? maxModelBytes : binary ? maxImageBytes : 128000;
      if (file.size > limit || (binary && !file.size)) throw Error(file.name + ' 为空或超出上限（' + Math.round(limit / 1024) + ' KiB）。');
      if (isModel(path)) readGlb(new Uint8Array(await file.arrayBuffer()));
      if (!binary) batch[path] = await file.text();
// end
      else {
        const data = await new Promise((resolve,reject) => {
          const reader = new FileReader(); reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(Error('读取失败：' + file.name)); reader.readAsDataURL(file);
        });
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
        batch[path] = assetPrefix(path) + data.slice(data.indexOf(',')+1);
// end
      }
    }
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
    if (projectId !== props.projectId || props.pending) throw Error('工程状态已变化，请重新选择资源。');
    const currentPaths = new Set(Object.keys(props.files).map(path => path.normalize('NFC').toLowerCase()));
    if (Object.keys(batch).some(path => currentPaths.has(path.normalize('NFC').toLowerCase()))) throw Error('导入期间出现同名文件，请重新选择。');
// end
    const all = {...props.files,...batch};
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
    const modelBytes = Object.keys(all).filter(isModel).reduce((size, path) =>
      size + (all[path].length - assetPrefix(path).length) * 3 / 4 - (all[path].match(/=+$/)?.[0].length || 0), 0);
    if (modelBytes > maxProjectModelBytes) throw Error('工程 GLB 模型总量超过 16 MiB。');
    if (Object.keys(all).length > 48 || Object.keys(all).filter(imageType).reduce((total,key) =>
// end
      total + Math.floor((all[key].length - imagePrefix(key).length) * 3 / 4) - (all[key].match(/=+$/)?.[0].length || 0),0) > maxProjectImageBytes) throw Error('工程上限为 48 个文件、6 MiB 图片。');
    emit('import',batch);
    return Object.keys(batch);
  }
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  finally { importing = false; }
// end
}
const props = defineProps({
// end
  files:Object, canCreate:Boolean, pending:Boolean, canOrganize:Boolean,
  // modified by jinlong.feng at 2026-12-02 智能客户端文件未保存状态
  draftDirty:Boolean, initialDraft:Object,
  // end
  allowImport:Boolean, initialFolders:Array, revision:String, bindings:Object, projectId:String, api:Function, perform:Function,
});
// modified by jinlong.feng at 2026-12-02 智能客户端文件未保存状态
const emit = defineEmits(['structure','saved','import','draft-status']);
// end
const directory = ref('');
const folders = ref(props.initialFolders || []);
// modified by jinlong.feng at 2026-12-02 智能客户端文件未保存状态
const snapshot = () => draftSnapshot(props.files,props.bindings,folders.value);
const savedDraft = shallowRef(props.draftDirty && props.initialDraft
  ? draftSnapshot(props.initialDraft.files,props.initialDraft.bindings,props.initialFolders)
  : snapshot());
let submittedDraft;
const unsavedPaths = computed(() => unsavedFiles(props.files,props.bindings,savedDraft.value));
const isDirty = computed(() => unsavedPaths.value.size > 0 ||
  Object.keys(savedDraft.value.files).some(path => !Object.hasOwn(props.files,path)) ||
  directories(props.files,folders.value).sort().join('\n') !== savedDraft.value.folders);
watch(() => props.revision, () => {
  savedDraft.value = submittedDraft || snapshot();
  submittedDraft = undefined;
});
watch([isDirty,() => props.draftDirty], ([dirty,reported]) => {
  if (dirty !== reported) emit('draft-status',dirty);
}, {flush:'post'});
// end
const structuralDraft = ref(false);
async function saveDraft(originalSave) {
  // modified by jinlong.feng at 2026-12-02 智能客户端文件未保存状态
  if (props.pending) return;
  submittedDraft = snapshot();
  // end
  if (!structuralDraft.value) return originalSave();
  await props.perform(async () => {
    const data = {revision:props.revision, files:{...props.files}, folders:[...folders.value], bindings:props.bindings};
    // modified by jinlong.feng at 2026-12-02 移除供水站示例入口
    const saved = await props.api('/source-tree','PUT',data);
    if (!saved.revision || saved.projectId !== props.projectId) throw Error('草稿保存回执与工程不匹配。');
    structuralDraft.value = false;
    emit('saved',saved.revision);
    // end
  });
}
// modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台
async function mutate(action, path, name, content) {
  if (props.pending) throw Error('工程正在处理请求。');
  if (action === 'create') {
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
    if (!props.canCreate || !validSourcePath(path) || assetType(path) || Object.keys(props.files).length >= 48 ||
// end
        new TextEncoder().encode(content).length > 128000) throw Error('不能在此处创建该文件。');
    const normalized = path.normalize('NFC').toLowerCase();
    const entries = [...Object.keys(props.files), ...directories(props.files, folders.value)];
    if (entries.some(entry => entry.normalize('NFC').toLowerCase() === normalized)) throw Error('工程中已有同名路径。');
    emit('structure', {files: {...props.files, [path]: content}, folders: folders.value, moved: {}});
    structuralDraft.value = true;
    return;
  }
  if (!props.canOrganize) throw Error('当前工程模板的文件结构固定。');
  const {changeSourceTree} = await import('../ai-client/source-tree.js');
  if (props.pending) throw Error('工程正在处理请求。');
  const change = changeSourceTree(props.files, folders.value, action, path, name);
  structuralDraft.value = true;
  folders.value = change.folders;
  emit('structure', change);
}
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
async function pickAssets(folder, model = false) {
// end
  if (!props.allowImport || props.pending) return;
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  modelsOnly.value = model;
  directory.value = folder || 'src/assets';
  await nextTick();
// end
  upload.value?.click();
}
// modified by jinlong.feng at 2026-12-02 工程变量维护
function acceptSavedVariables(variables) {
  const previous = savedDraft.value;
  const bindings = {...JSON.parse(previous.bindings), variables};
  submittedDraft = {...previous, bindings:JSON.stringify(bindings)};
}
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
function acceptSavedBindings(bindings) {
  submittedDraft = {...savedDraft.value, bindings: JSON.stringify(bindings)};
}
defineExpose({saveDraft, unsavedPaths, folders, mutate, pickAssets, importAssets, acceptSavedVariables, acceptSavedBindings});
// end
// end
// end
</script>
<template>
  <!-- modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台 -->
<!-- modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景 -->
  <input v-if="allowImport" ref="upload" hidden type="file" multiple :accept="modelsOnly ? '.glb' : '.glb,.png,.jpg,.jpeg,.gif,.webp,.svg,.ico,.css'"
    aria-label="选择工程资源" @change="importFiles" />
  <!-- end -->
  <!-- end -->
</template>
<!-- end -->
