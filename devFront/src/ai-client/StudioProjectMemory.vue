<!-- modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆 -->
<script setup>
import {computed, nextTick, ref, watch} from 'vue';
import {ElMessageBox} from 'element-plus';
import {Plus, Refresh, Search} from '@element-plus/icons-vue';

const props = defineProps({
  modelValue:Boolean, rows:{type:Array,default:()=>[]}, loading:Boolean, saving:Boolean,
  error:String, disabled:Boolean, seed:String, omitted:Number,
});
const emit = defineEmits(['update:modelValue','save','remove','reset','refresh']);
const groups = [
  {kind:'requirement',label:'确认需求',empty:'还没有确认的需求',action:'新增需求'},
  {kind:'todo',label:'待办',empty:'还没有待办',action:'新增待办'},
  {kind:'page',label:'页面结构',empty:'当前草稿暂无页面摘要'},
  {kind:'binding',label:'数据绑定',empty:'当前草稿暂无数据绑定'},
];
const active = ref(groups[0]);
const query = ref('');
const editor = ref(null);
const field = ref(null);
const submitted = ref(false);
const busy = computed(()=>props.loading || props.saving);
const readOnly = computed(()=>busy.value || props.disabled);
const grouped = computed(()=>Object.fromEntries(groups.map(({kind})=>[kind,props.rows.filter(row=>row.kind===kind)])));
const visible = computed(()=>{
  const search = query.value.trim().toLowerCase();
  return grouped.value[active.value.kind].filter(row=>[row.text,row.sourceText].some(value=>value?.toLowerCase().includes(search)));
});
const original = computed(()=>props.rows.find(row=>row.id===editor.value?.id));
const changed = computed(()=>editor.value?.id && !busy.value && !submitted.value &&
  Object.keys(editor.value.snapshot).some(key=>editor.value.snapshot[key]!==original.value?.[key]));
const tooLong = computed(()=>editor.value?.text.length > 500);

function select(group) {
  active.value = group;
  query.value = '';
}
function edit(row = {kind:active.value.kind,text:''}) {
  const {id,kind,text,done,sourceText,hidden,stale} = row;
  editor.value = {id,kind,text,done,snapshot:{text,done,sourceText,hidden,stale}};
  nextTick(()=>field.value?.focus());
}
watch(()=>props.modelValue,open=>{
  editor.value = null;
  submitted.value = false;
  if (!open) return;
  select(groups[0]);
  if (props.seed?.trim()) edit({kind:'requirement',text:props.seed.trim()});
},{immediate:true});

function save() {
  const {id,kind,text,done} = editor.value;
  if (!text.trim() || tooLong.value || changed.value || readOnly.value) return;
  submitted.value = true;
  emit('save',{...(id ? {id} : {}),kind,text:text.trim(),...(kind==='todo' ? {done:!!done} : {})});
}
// 由父组件回传的保存结果决定是否关闭编辑器，失败后允许原地重试。
watch([()=>props.saving,()=>props.error,()=>props.rows,submitted],()=>{
  if (!submitted.value || props.saving) return;
  submitted.value = false;
  if (props.error || !editor.value) return;
  select(groups.find(group=>group.kind===editor.value.kind));
  editor.value = null;
},{flush:'post'});

async function confirmChange(row,reset=false) {
  const canHide = row.auto && !row.missing;
  const action = reset ? '恢复自动摘要' : canHide ? '隐藏' : '删除';
  const reason = reset ? '将重新使用当前草稿中的摘要，已编辑的备注会被清除。' :
    canHide ? '隐藏会删除已有备注，后续对话将不再使用这条摘要。工程文件和绑定保持不变。' :
    '删除后，后续对话将不再使用这条记忆。';
  try {
    await ElMessageBox.confirm(reason,reset ? '恢复自动摘要？' : action+'这条记忆？',{
      confirmButtonText:action,cancelButtonText:'取消',type:'warning',
    });
  } catch { return; }
  if (props.modelValue && !readOnly.value && props.rows.includes(row)) emit(reset ? 'reset' : 'remove',row.id);
}
</script>

<template>
  <el-dialog :model-value="modelValue" title="工程记忆" append-to-body align-center destroy-on-close
    width="min(700px, calc(100vw - 24px))" class="kf-project-memory" :close-on-click-modal="false"
    :close-on-press-escape="!editor && !saving" :show-close="!saving"
    @update:model-value="emit('update:modelValue',$event)" @opened="field?.focus()">
    <section class="memory">
      <p class="scope">仅当前账号使用。已确认的方案和选项会自动记录，换话题或切换模型后继续沿用。</p>
      <p v-if="omitted" class="warning" role="status">上下文空间有限，本轮有 {{ omitted }} 条记忆未带入。可精简或合并旧记录。</p>
      <div v-if="error" class="error" role="alert">
        <span>{{ error }}</span>
        <el-button link type="primary" :disabled="busy" @click="emit('refresh')">重新读取</el-button>
      </div>
      <template v-if="editor">
        <form @submit.prevent="save">
          <el-radio-group v-if="!editor.id" v-model="editor.kind" :disabled="readOnly" aria-label="记忆类型">
            <el-radio-button value="requirement">确认需求</el-radio-button>
            <el-radio-button value="todo">待办</el-radio-button>
          </el-radio-group>
          <strong v-else>{{ original?.auto ? '编辑备注' : '编辑'+active.label }}</strong>
          <p v-if="original?.auto" :class="{warning:original.stale}">
            {{ original.stale ? '来源已变化。请核对后再保存，旧备注暂不带入对话。' : '备注将用于后续对话，工程文件和绑定保持不变。' }}
          </p>
          <p v-if="original?.sourceText" class="source">当前草稿 · {{ original.sourceText }}</p>
          <el-input ref="field" v-model="editor.text" type="textarea" aria-label="记忆内容"
            :placeholder="editor.kind==='todo' ? '填写后续需要完成的事项' : '填写希望 AI 在后续对话中记住的内容'"
            :rows="6" maxlength="500" show-word-limit resize="none" :disabled="readOnly"/>
          <p v-if="changed" role="alert" class="warning">原记录已变更，请复制需要保留的内容，再重新打开核对。</p>
          <p v-else-if="tooLong" role="alert" class="warning">请精简到 500 字以内再保存。</p>
          <footer>
            <el-button :disabled="saving" @click="editor=null">取消</el-button>
            <el-button type="primary" native-type="submit" :loading="saving"
              :disabled="readOnly || !editor.text.trim() || tooLong || changed">保存记忆</el-button>
          </footer>
        </form>
      </template>
      <template v-else>
        <nav aria-label="记忆分类">
          <button v-for="group in groups" :key="group.kind" type="button"
            :aria-pressed="active.kind===group.kind" @click="select(group)">
            {{ group.label }} <span>{{ grouped[group.kind].length }}</span>
          </button>
        </nav>
        <div class="tools">
          <el-input v-model="query" clearable :prefix-icon="Search" :placeholder="'搜索'+active.label"
            :aria-label="'搜索'+active.label"/>
          <el-button :icon="Refresh" title="刷新" aria-label="刷新" :disabled="busy" @click="emit('refresh')"/>
          <el-button v-if="active.action" :icon="Plus" type="primary" :disabled="readOnly" @click="edit()">
            {{ active.action }}
          </el-button>
        </div>
        <p v-if="!active.action">摘要随当前草稿更新。编辑备注或隐藏摘要只影响工程记忆。</p>
        <section class="entries" :aria-label="active.label" :aria-busy="busy">
          <p v-if="loading" class="empty" role="status">正在读取工程记忆…</p>
          <p v-else-if="!visible.length" class="empty" role="status">
            {{ error ? '暂时无法显示记忆' : query.trim() ? '没有匹配的记录' : active.empty }}
          </p>
          <article v-for="row in visible" v-else :key="row.id">
            <el-checkbox v-if="row.kind==='todo'" :model-value="!!row.done" :disabled="readOnly"
              :aria-label="row.done ? '重新打开待办' : '标为已完成'"
              @change="emit('save',{id:row.id,kind:row.kind,text:row.text,done:$event})"/>
            <div class="content">
              <div :class="{done:row.done,muted:row.hidden}">{{ row.text }}</div>
              <p v-if="row.missing" class="warning">来源已移除，这条记录不再带入对话。</p>
              <p v-else-if="row.hidden">已隐藏，不带入对话</p>
              <p v-else-if="row.stale" class="warning">来源已变化，旧备注暂不带入对话。请更新备注或恢复自动摘要。</p>
              <p v-else-if="row.customized">已编辑备注</p>
              <p v-if="row.sourceText && row.sourceText!==row.text">当前草稿 · {{ row.sourceText }}</p>
            </div>
            <div v-if="row.missing" class="actions">
              <el-button link type="danger" :disabled="readOnly" @click="confirmChange(row)">删除</el-button>
            </div>
            <div v-else class="actions">
              <el-button v-if="!row.hidden" link type="primary" :disabled="readOnly" @click="edit(row)">{{ row.auto ? '编辑备注' : '编辑' }}</el-button>
              <el-button v-if="row.hidden || row.customized || row.stale" link type="primary" :disabled="readOnly"
                @click="confirmChange(row,true)">恢复自动摘要</el-button>
              <el-button v-if="!row.hidden" link :type="row.auto ? 'default' : 'danger'" :disabled="readOnly"
                @click="confirmChange(row)">{{ row.auto ? '隐藏' : '删除' }}</el-button>
            </div>
          </article>
        </section>
      </template>
    </section>
  </el-dialog>
</template>

<style scoped>
.memory {color:#243752;font-size:14px;line-height:1.6;max-height:calc(100dvh - 110px);overflow:auto;overscroll-behavior:contain}
p {margin:0;color:#586b86;font-size:13px;overflow-wrap:anywhere}
.scope {margin-bottom:14px}
nav,.tools,.actions,.error,footer {display:flex;align-items:center;gap:10px}
nav {border-bottom:1px solid #dbe4ef;gap:24px}
nav button {color:#51637d;background:none;cursor:pointer;border:0;border-bottom:2px solid transparent;
  padding:7px 0 10px;font:inherit;margin-bottom:-1px}
nav button:hover,nav button[aria-pressed=true] {color:#124fca}
nav button[aria-pressed=true] {border-color:currentColor;font-weight:600}
nav button span {font-size:12px;margin-left:4px;font-variant-numeric:tabular-nums}
.tools {padding:14px 0;gap:8px}
.tools .el-input {max-width:340px;margin-right:auto;min-width:0}
.memory :deep(.el-button+.el-button) {margin-left:0}
.entries {height:min(300px,47dvh);overflow:auto;scrollbar-width:thin;overscroll-behavior:contain}
.empty {display:grid;place-items:center;height:90%}
article {display:flex;align-items:flex-start;gap:10px;padding:14px 0;border-bottom:1px solid #e8edf5}
article .el-checkbox {height:24px;margin:0}
.content {flex:1;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}
.content p {margin-top:4px}
.done,.muted {color:#667890}
.done {text-decoration:line-through}
.actions {gap:7px;flex-wrap:wrap;justify-content:flex-end}
.warning {color:#97540c}
.source {background:#f5f8fc;border-radius:5px;padding:9px 12px}
.error {justify-content:space-between;overflow-wrap:anywhere;background:#fff3f0;color:#af3d23;padding:8px 10px;margin-bottom:12px}
form {display:grid;gap:12px}
footer {justify-content:flex-end}
@media(max-width:600px){
  nav {gap:6px;justify-content:space-between}
  nav button {font-size:13px}
  nav button span {display:block;margin:0}
  .tools .el-button {padding-inline:9px}
  article {flex-wrap:wrap;gap:5px}
  .actions {width:100%}
}
</style>
<!-- end -->
