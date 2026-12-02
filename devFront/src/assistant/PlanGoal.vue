<!-- modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离 -->
<script setup>
import { ref, watch, onBeforeUnmount } from 'vue';
import { assistantJson } from './api.js';

const props=defineProps({
  plan:String, chat:String, context:Object, token:Function, revision:String,
  description:Object, editable:Boolean, showTask:Boolean,
});
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
const emit=defineEmits(['saved','open-draft']);
const background=ref(null);
const sectionLabels={goal:'业务目标',conditions:'已有条件',scope:'首期范围',route:'工程路线',pending:'待确认项',acceptance:'验收方法'};
// end
const task=ref(null);
const editing=ref(false);
const draft=ref('');
const editVersion=ref(0);
const saving=ref(false);
const error=ref('');
let request;

async function refresh() {
  request?.abort();
  task.value=null;
  error.value='';
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
  background.value=null;
  if (!props.showTask && !props.editable) return;
// end
  const current=new AbortController();
  request=current;
  try {
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    if (props.editable) {
      const shared=await assistantJson(props.token(),'plans/'+props.plan+'/background',{chat:props.chat},current.signal);
      if (!current.signal.aborted) background.value=shared;
    }
    if (!props.showTask || current.signal.aborted) return;
    const {kind,projectId,object,group,calcMenu}=props.context;
// end
    const result=await assistantJson(props.token(),'plans/'+props.plan+'/goal',
      {chat:props.chat,context:{kind,projectId,object,group,calcMenu}},current.signal);
    if (!current.signal.aborted && result.active) task.value=result;
  } catch (e) {
    if (!current.signal.aborted) error.value=e.message;
  }
}
function edit() {
  draft.value=props.description?.text || '';
  editVersion.value=props.description?.version || 0;
  error.value='';
  editing.value=true;
}
async function save() {
  saving.value=true;
  try {
    await assistantJson(props.token(),'plans/'+props.plan+'/description',{text:draft.value,version:editVersion.value});
    editing.value=false;
    emit('saved');
  } catch (e) {error.value=e.message;emit('saved');}
  finally {saving.value=false;}
}
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
watch(()=>[props.plan,props.chat,props.context.kind,props.context.projectId,props.context.object,props.showTask,props.editable,props.revision],
// end
  refresh,{immediate:true});
onBeforeUnmount(()=>request?.abort());
</script>
<template>
  <section v-if="editable || description?.text || task || error" class="plan-goal" aria-label="方案说明和当前任务">
    <form v-if="editing && editable" @submit.prevent="save">
      <label>方案说明 <textarea v-model="draft" rows="2" maxlength="700" placeholder="这套方案的整体用途" /></label>
      <button type="submit" :disabled="saving">保存</button>
      <button type="button" :disabled="saving" @click="editing=false">取消</button>
    </form>
    <div v-else>
      <strong v-if="description?.text">方案说明</strong>{{ description?.text }}
      <button v-if="editable" type="button" class="text-button" @click="edit">{{ description?.text ? '编辑说明' : '添加方案说明' }}</button>
    </div>
    <!-- modified by jinlong.feng at 2026-11-26 方案背景与草稿确认 -->
    <div v-if="editable && background?.notes.length" class="shared-decisions">
      <strong>已采用的方案背景</strong>
      <ul><li v-for="note in background.notes" :key="note.id">
        {{ sectionLabels[note.section] }} · {{ note.text }}
        <small>{{ note.source }} · v{{ note.version }}</small>
      </li></ul>
    </div>
    <button v-if="editable && background?.draft" class="text-button" type="button"
      @click="emit('open-draft',background.draft.version)">查看方案草稿 v{{ background.draft.version }} · {{ background.draft.confirmed ? '已确认' : '待确认' }}</button>
    <!-- end -->
    <template v-if="task">
      <div><strong>当前任务</strong>{{ task.title }}</div>
      <div v-if="task.point"><strong>核对点</strong>{{ task.point }}</div>
      <div><strong>下一步</strong>{{ task.next }}</div>
    </template>
    <p v-if="error" role="status">{{ error }}</p>
  </section>
</template>
<style scoped>
.plan-goal { margin:0 0 14px; padding:12px 16px; background:#f2f6ff; border-left:3px solid #4967ae; color:#233555; line-height:1.6; }
.plan-goal strong {margin-right:6px;}
.plan-goal textarea {display:block;width:100%;box-sizing:border-box;font:inherit;}
.plan-goal form button {margin:6px 8px 0 0;}
/* modified by jinlong.feng at 2026-11-26 方案背景与草稿确认 */
.shared-decisions {margin-top:8px;}
.shared-decisions ul {margin:4px 0;padding-left:20px;}
.shared-decisions small {color:#596980;margin-left:6px;}
/* end */
.plan-goal p {margin:0;}
</style>
<!-- end -->
