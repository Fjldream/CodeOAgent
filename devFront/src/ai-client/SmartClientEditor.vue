<!-- modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台 -->
<script setup>
import { nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
import StudioSourceSearch from '../components/StudioSourceSearch.vue';
import {buildModelPreview} from './model-preview.js';
// end
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { assetType } from '../../../dev/ai-client/src/project-assets.mjs';
// end

const props = defineProps({
  projectId: String, file: String, files: Object, bindings: Object, manager: Object,
  issues: Array, readOnly: Boolean, dirty: Boolean, allowImport: Boolean, visible: Boolean,
});
const emit = defineEmits(['edit', 'select', 'save', 'ready']);
const workbench = shallowRef();
const error = ref('');
const loading = ref(true);
const search = ref(false);
const attempt = ref(0);
const opened = ref(props.visible);
watch(() => props.visible, visible => { if (visible) opened.value = true; });
let queuedLine;
const live = ref(true);
let layout;

function report(cause) { if (live.value) error.value = cause?.message || String(cause); }
async function execute(operation) {
  try { await operation; } catch (cause) { report(cause); }
}
async function save() {
  if (!live.value || !props.dirty) return;
  if (!props.readOnly) emit('save');
  await nextTick();
  if (props.readOnly) await new Promise(resolve => {
    const off = watch([() => props.readOnly, live], ([busy, mounted]) => { if (!busy || !mounted) { off(); resolve(); } }, {flush:'sync'});
  });
  if (!live.value || props.dirty) throw Error('KF 草稿未保存，请查看工程提示后重试。');
}
async function loaded(event) {
  const frame = event.target;
  const current = () => live.value && frame.isConnected;
  loading.value = true;
  error.value = '';
  try {
    const start = frame.contentWindow.startKFWorkbench;
    if (typeof start !== 'function') throw Error('代码工作台资源加载失败。');
    const api = await start({
      files: () => props.files, bindings: () => props.bindings, folders: () => props.manager?.folders || [],
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
      modelDocument: path => buildModelPreview(path, props.files[path]),
// end
      isAsset: path => Boolean(assetType(path)), active: current, locked: () => !current() || props.readOnly,
// end
      dirty: path => props.manager?.unsavedPaths.has(path), error: report, layout, remember: state => { layout = state; },
      search: () => { search.value = true; },
      select(path) {
        if (current() && props.visible && path !== props.file && (path === 'bindings.json' || Object.hasOwn(props.files, path))) emit('select', path);
      },
      edit(path, source) {
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
        if (current() && !props.readOnly && Object.hasOwn(props.files, path) && !assetType(path)) emit('edit', path, source);
// end
      },
      async mutate(action, path, name, content) {
        if (!current() || !props.manager || props.readOnly) throw Error('工程状态已变化，请重新选择。');
        try { await props.manager.mutate(action, path, name, content); }
        catch (cause) { report(cause); throw cause; }
        await nextTick();
      },
      // modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
      async pasteImages(images, folder, allocateNames = true) {
        if (!current() || !props.visible || !props.allowImport || props.readOnly) throw Error('当前工程无法导入图片。');
        await props.manager.importAssets(images,folder,false,allocateNames);
        await nextTick();
      },
      save,
      // end
    });
    if (!current()) return;
    workbench.value = api;
    api.syncFiles();
    api.updateIssues(props.issues);
    await api.updateLocks();
    await api.open(props.file, queuedLine);
    queuedLine = undefined;
    emit('ready');
  } catch (cause) { if (current()) report(cause); }
  finally { if (current()) loading.value = false; }
}
watch([() => props.files, () => props.bindings, () => props.manager?.folders], () => workbench.value?.syncFiles(), {deep: true});
watch(() => props.issues, issues => workbench.value?.updateIssues(issues));
watch(() => props.readOnly, () => execute(workbench.value?.updateLocks()));
watch(() => props.manager?.unsavedPaths, () => workbench.value?.committed(), {flush: 'post'});
watch([() => props.file, () => props.visible], ([path, visible]) => {
  if (visible) execute(workbench.value?.open(path));
});
function focusLine(line) {
  if (workbench.value) execute(workbench.value.open(props.file, line));
  else queuedLine = line;
}
function remapPaths(moved) {
  return Object.hasOwn(moved, props.file) ? moved[props.file] : props.file;
}
async function openMatch(match) {
  search.value = false;
  emit('select', match.path);
  await nextTick();
  await execute(workbench.value?.open(match.path, match.line, match.column, match.length));
}
function retry() { workbench.value = undefined; loading.value = true; error.value = ''; attempt.value++; }
onBeforeUnmount(() => { live.value = false; });
defineExpose({focusLine, remapPaths});
</script>
<template>
  <section class="code-workbench">
    <nav aria-label="代码工作台" class="workbench-actions">
      <strong>CodinGame 工作台</strong>
      <span v-if="loading" role="status">正在载入…</span>
      <button v-if="allowImport" type="button" :disabled="readOnly" @click="manager?.pickAssets()">导入资源</button>
      <button type="button" @click="search = !search">工程搜索</button>
      <button type="button" :disabled="!workbench || readOnly" @click="execute(workbench.format())">格式化</button>
      <button type="button" :disabled="!workbench" @click="execute(workbench.split())">向右分栏</button>
      <button type="button" :disabled="!workbench" @click="execute(workbench.problems())">问题</button>
    </nav>
    <StudioSourceSearch v-if="search" :files="files" @open="openMatch" @close="search=false" />
    <p v-if="error" role="alert">{{ error }} <button v-if="!workbench" type="button" @click="retry">重新载入</button><button v-else type="button" @click="error = ''">关闭提示</button></p>
    <iframe v-if="opened" :key="attempt" src="./kf-workbench/index.html" title="CodinGame 工程代码工作台" @load="loaded" />
  </section>
</template>
<style scoped>
.code-workbench { display: flex; flex: 1; flex-direction: column; min-height: 0; min-width: 0; background: #1f1f1f; }
iframe { width: 100%; flex: 1; border: 0; min-height: 0; color-scheme: dark; }
.workbench-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 4px 10px; min-height: 30px; background: #272a30; border-bottom: 1px solid #393c42; color: #d5d8de; font: 12px/1.5 system-ui, sans-serif; }
strong { margin-right: auto; font-weight: 550; }
button { padding: 2px 8px; border: 1px solid #4a4e55; border-radius: 4px; color: #d9dfeb; background: transparent; cursor: pointer; font: inherit; }
button:hover, button:focus-visible { background: #373d47; }
button:disabled { opacity: .5; cursor: default; }
p { margin: 0; padding: 5px 10px; color: #efbf93; }
</style>
<!-- end -->
