<!-- modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗 -->
<script setup>
import {computed, ref, watch} from 'vue';
import {isModel, modelSummary} from '../../../dev/ai-client/src/glb-model.mjs';
import {projectModelReferences} from './source-tree.js';
import {buildModelPreview} from './model-preview.js';

import ResourceListToolbar from './ResourceListToolbar.vue';
const props = defineProps({
  files:{type:Object,required:true}, upload:{type:Function,required:true}, preferred:String, pending:Boolean, picker:Boolean
});
const emit = defineEmits(['choose']);
const paths = computed(() => Object.keys(props.files).filter(isModel).sort());
const referenceIndex = computed(() => projectModelReferences(props.files));
const rows = computed(() => paths.value.map(path => ({
  path, name:path.split('/').at(-1), references:referenceIndex.value(path)
})));
// modified by jinlong.feng at 2026-12-11 工程配置资源交互统一
import ResourceListState from './ResourceListState.vue';
const search = ref('');
const filteredRows = computed(() => rows.value.filter(row => row.path.toLowerCase().includes(search.value.trim().toLowerCase())));
const retry = ref(0);
const active = ref('');
// end
const detail = computed(() => rows.value.find(row => row.path === active.value));
const viewDetails = computed({
  get:() => Boolean(detail.value),
  set:open => { if (!open) active.value = ''; }
});
watch(paths, list => { if (active.value && !list.includes(active.value)) active.value = ''; });
const creating = ref(false), file = ref(null), uploading = ref(false), uploadError = ref('');
function startCreate() {
  file.value = null;
  uploadError.value = '';
  creating.value = true;
}
async function submit() {
  if (!file.value || uploading.value || props.pending) return;
  uploading.value = true;
  uploadError.value = '';
  try {
    const path = await props.upload(file.value);
    creating.value = false;
    if (props.picker) emit('choose',path);
  } catch (cause) { uploadError.value = cause.message; }
  finally { uploading.value = false; }
}
const parts = ref([]), partPage = ref(1), pageSize = 32;
const visibleParts = computed(() => parts.value.slice((partPage.value-1)*pageSize, partPage.value*pageSize));
const preview = ref(''), error = ref('');
// modified by jinlong.feng at 2026-12-11 工程配置资源交互统一
watch([active, () => props.files[active.value], retry], async ([path, encoded], _, invalidate) => {
// end
  let current = true;
  invalidate(() => { current = false; });
  preview.value = ''; partPage.value = 1; parts.value = []; error.value = '';
// modified by jinlong.feng at 2026-12-11 工程配置资源交互统一
  if (!path) return;
// end
  try {
    parts.value = modelSummary(path, encoded, Infinity).parts;
    const html = await buildModelPreview(path, encoded);
    if (current) preview.value = html;
  } catch (cause) { if (current) error.value = cause.message; }
}, {immediate:true});
</script>
<template>
  <section class="model-library" aria-label="工程三维模型">
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
    <ResourceListToolbar v-model="search" label="三维模型" placeholder="搜索模型名称或路径" :count="rows.length" unit="个模型" :disabled="pending" @create="startCreate"/>
    <el-table class="kf-resource-table" :data="filteredRows" row-key="path" max-height="385">
      <template #empty>
        <ResourceListState v-if="rows.length" kind="search" title="没有匹配的三维模型" action="清除筛选" @action="search = ''"/>
        <ResourceListState v-else title="尚未添加三维模型" description="点击「新建」上传 GLB 模型。"/>
      </template>
<!-- end -->
    <el-table-column label="模型名称" min-width="150">
        <template #default="{row}"><span>{{ row.name }}</span><small class="model-path" :title="row.path">{{ row.path }}</small></template>
      </el-table-column>
      <el-table-column label="页面引用" width="90"><template #default="{row}">{{ row.references.pages.length }} 个</template></el-table-column>
      <el-table-column label="操作" :width="picker ? 106 : 72">
        <template #default="{row}">
          <el-button link type="primary" @click="active = row.path">查看</el-button>
          <el-button v-if="picker" link type="primary" :disabled="pending" @click="$emit('choose',row.path)">{{ row.path === preferred ? '已选用' : '选用' }}</el-button>
        </template>
      </el-table-column>
    </el-table>
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
    <el-dialog v-model="creating" title="新建三维模型" class="project-resource-dialog kf-resource-create" width="min(540px,94vw)"
      append-to-body destroy-on-close :close-on-click-modal="false" :close-on-press-escape="!uploading" :show-close="!uploading">
<!-- end -->
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
      <label class="model-file">
        <span>GLB 模型文件</span>
        <span class="model-file-control">
          <input type="file" accept=".glb" :disabled="uploading" @change="file = $event.target.files[0] || null; uploadError = ''">
          <span class="model-file-pick">选择文件</span>
          <span class="model-file-name" :title="file?.name">{{ file?.name || '尚未选择文件' }}</span>
        </span>
      </label>
<!-- end -->
      <p>使用内嵌资源的 GLB 文件，单个最大 8 MiB。</p>
      <p v-if="uploadError" role="alert">{{ uploadError }}</p>
      <template #footer>
        <el-button :disabled="uploading" @click="creating = false">取消</el-button>
        <el-button type="primary" :loading="uploading" :disabled="!file || pending" @click="submit">{{ picker ? '添加并选用' : '添加到清单' }}</el-button>
      </template>
    </el-dialog>
    <el-dialog v-model="viewDetails" :title="detail?.name || '模型详情'" class="project-resource-dialog" width="min(650px,94vw)" append-to-body destroy-on-close>
      <template v-if="detail">
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
      <ResourceListState v-if="error" kind="error" title="模型读取失败" :description="error" action="重新加载" @action="retry++"/>
<!-- end -->
      <iframe v-else-if="preview" :srcdoc="preview" title="三维模型预览" sandbox="allow-scripts" referrerpolicy="no-referrer"/>
      <p v-else role="status">正在准备模型预览…</p>
      <div class="model-info">
        <section><h4>模型部件 <small>{{ parts.length }}</small></h4>
          <ul v-if="parts.length"><li v-for="part in visibleParts" :key="part.index"><small>#{{ part.index }}</small> {{ part.name }}</li></ul>
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
          <p v-else-if="preview">暂无部件</p>
<!-- end -->
          <el-pagination v-if="parts.length > pageSize" v-model:current-page="partPage" :page-size="pageSize"
            :total="parts.length" layout="prev, slot, next" size="small"><span>{{ partPage }} / {{ Math.ceil(parts.length/pageSize) }}</span></el-pagination>
        </section>
        <section><h4>页面引用 <small>{{ detail.references.pages.length }}</small></h4>
          <ul v-if="detail.references.pages.length"><li v-for="file in detail.references.pages" :key="file">{{ file }}</li></ul>
          <p v-else>暂无已识别的页面引用</p>
          <details v-if="detail.references.direct.length"><summary>直接引用文件</summary>
            <ul><li v-for="file in detail.references.direct" :key="file">{{ file }}</li></ul></details>
          <p v-if="detail.references.unreadable.length">以下文件暂时无法解析：{{ detail.references.unreadable.join('、') }}</p>
        </section>
      </div>
      </template>
      <template v-if="picker && detail" #footer><el-button type="primary" :disabled="pending || !!error" @click="$emit('choose',active)">选用此模型</el-button></template>
    </el-dialog>
  </section>
</template>
<style scoped>
.model-library {min-width:0;color:#303e54;font-size:14px}
.model-path {display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.model-file {display:grid;gap:10px;margin-bottom:10px}
/* modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 */
.model-file-control {position:relative;display:flex;align-items:center;gap:10px;border:1px dashed var(--el-border-color);border-radius:5px;padding:12px;cursor:pointer}
.model-file-control:focus-within {outline:2px solid var(--el-color-primary);outline-offset:2px}
.model-file input {position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.model-file-pick {padding:5px 10px;border:1px solid var(--el-border-color);border-radius:4px;white-space:nowrap}
.model-file-name {overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--el-text-color-secondary)}
/* end */
[role=alert] {color:var(--el-color-danger)}
iframe {width:100%;height:clamp(170px,30vh,320px);border:1px solid #d9e1eb;border-radius:6px;box-sizing:border-box}
.model-info {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(175px,100%),1fr));gap:12px}
.model-info section {min-width:0}
h4 {margin:0 0 6px;font-size:14px}
small,p,summary {color:#626f83}
p {margin:4px 0;line-height:1.5}
ul {margin:0;padding:0;list-style:none;max-height:145px;overflow:auto}
li {padding:4px 0;overflow-wrap:anywhere}
summary {cursor:pointer;margin-top:6px}

</style>
<!-- end -->
