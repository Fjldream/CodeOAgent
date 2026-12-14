<!-- modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板 -->
<script setup>
import {computed, nextTick, onMounted, ref} from 'vue';

const props = defineProps({question:{type:Object,required:true}, busy:Boolean, stale:Boolean});
const emit = defineEmits(['respond']);
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
const selected = ref(null);
const filterText = ref('');
const searchable = computed(() => !confirm.value && !permission.value && props.question.options.length > 5);
const choices = computed(() => {
  const words = filterText.value.trim().toLowerCase().split(/\s+/);
  return props.question.options.filter(item => {
    const description = [item.label,item.detail].join(' ').toLowerCase();
    return words.every(word => description.includes(word));
  });
});
const selectionHidden = computed(() => !!selected.value &&
  !choices.value.some(item => item.value === selected.value.value));
const headingText = computed(() => props.question.title || props.question.key ||
  (permission.value ? '是否允许本次操作？' : confirm.value ? '确认实施方案' : '选择一项或补充说明'));
// end
const note = ref('');
const editing = ref(false);
const field = ref(null);
const heading = ref(null);
const permission = computed(() => props.question.mode === 'permission');
const confirm = computed(() => props.question.mode === 'confirm');
onMounted(() => heading.value?.focus({preventScroll:true}));
function respond(action) {
  if (props.busy || (props.stale && action !== 'stop')) return;
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
  if (action === 'answer' && (selectionHidden.value || (!selected.value && !note.value.trim()))) return;
  // end
  emit('respond',{action, option:selected.value, note:note.value.trim()});
}
async function supplement() {
  editing.value = true;
  await nextTick();
  field.value?.focus();
}
</script>
<template>
  <section class="question-panel" aria-label="待回答的问题">
    <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
    <header>
      <h4 ref="heading" tabindex="-1">{{ headingText }}</h4>
      <button type="button" class="stop" :disabled="busy" @click="respond('stop')">停止</button>
    </header>
    <p v-if="stale" role="status">当前草稿已变化，请停止这次任务，再按最新草稿提出要求。</p>
    <template v-if="searchable">
      <input v-model="filterText" class="choice-search" type="search" aria-label="筛选候选项"
        placeholder="搜索名称或说明" :disabled="busy || stale" @keydown.esc.stop="filterText=''"/>
      <div class="filter-status" role="status">
        <span>{{ choices.length ? '找到 ' + choices.length + ' 项' : '没有匹配项' }}</span>
        <button v-if="selectionHidden" type="button" :disabled="busy || stale"
          @click="filterText = ''">显示已选的「{{ selected.label }}」</button>
      </div>
    </template>
    <fieldset v-if="!confirm && !permission && question.options.length" :disabled="busy || stale">
      <legend>选择一个选项，也可直接补充</legend>
      <label v-for="item in choices" :key="item.value" :class="{picked:selected?.value === item.value}">
        <input v-model="selected" type="radio" :value="item" name="studio-answer"/>
        <span>{{ question.options.indexOf(item) + 1 }}. {{ item.label }}<small v-if="item.detail">{{ item.detail }}</small></span>
      </label>
    </fieldset>
    <textarea v-if="(!confirm && !permission) || editing" ref="field" v-model="note" rows="2" maxlength="2000"
      :disabled="busy || stale" aria-label="补充说明或其他想法" placeholder="补充说明，或直接输入你的想法…"/>
    <!-- end -->
    <footer v-if="!stale">
      <template v-if="permission">
        <el-button :disabled="busy" @click="respond('deny')">拒绝</el-button>
        <el-button type="primary" :disabled="busy" @click="respond('allow')">允许本次</el-button>
      </template>
      <template v-else-if="confirm && !editing">
        <el-button :disabled="busy" @click="supplement">继续补充</el-button>
        <el-button type="primary" :disabled="busy" @click="respond('start')">开始实施</el-button>
      </template>
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
      <el-button v-else type="primary" :disabled="busy || selectionHidden || (!selected && !note.trim())" @click="respond('answer')">提交回答</el-button>
      <!-- end -->
    </footer>
  </section>
</template>
<style scoped>
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
.question-panel { display:flex; flex-direction:column; gap:9px; flex:0 1 auto; min-height:0; max-height:58%;
  overflow:auto; overscroll-behavior:contain; margin:0 14px 12px; padding:13px; border:1px solid #bdd0ed;
  border-radius:11px; background:#fff; color:#22324d; }
header,footer,.filter-status { display:flex; gap:8px; align-items:center; justify-content:space-between; }
h4 { margin:0; font-size:14px; line-height:1.55; white-space:pre-wrap; overflow-wrap:anywhere;
  max-height:11em; overflow:auto; }
.stop,.filter-status button { flex:none; padding:4px; background:transparent; border:0; color:#52637a; cursor:pointer; }
.stop:hover { color:#af392e; }
p,.filter-status { margin:0; font-size:12px; color:#5c6d84; }
.filter-status button { color:#1853bb; max-width:66%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
fieldset { display:grid; gap:6px; padding:2px; border:none; margin:-2px; overflow:auto; min-inline-size:0;
  min-height:52px; overscroll-behavior:contain; scrollbar-width:thin; }
legend { position:absolute; clip-path:inset(50%); width:1px; height:1px; overflow:hidden; }
label { display:flex; align-items:baseline; gap:9px; padding:8px 10px; border:1px solid #dce5f0; border-radius:7px;
  cursor:pointer; font-size:14px; overflow-wrap:anywhere; line-height:1.45; }
label:hover { border-color:#b4cbed; background:#f7faff; }
label.picked { color:#154da4; background:#edf4ff; border-color:#6795e4; }
label input[type="radio"] { display:inline-block; appearance:auto; width:14px; height:14px; margin:0;
  flex:none; accent-color:#1455c6; align-self:center; }
label:has(:focus-visible),button:focus-visible { outline:2px solid #2965ce; outline-offset:1px; }
small { display:block; color:#526783; margin-top:3px; font-size:13px; }
textarea,.choice-search { box-sizing:border-box; width:100%; padding:8px; border:1px solid #d6e1ef;
  border-radius:7px; font:inherit; font-size:13px; color:inherit; }
textarea { resize:vertical; min-height:48px; max-height:90px; }
textarea:focus,.choice-search:focus { outline:none; border-color:#5586d5; }
footer { justify-content:flex-end; flex-wrap:wrap; }
footer .el-button { margin-left:0; }
@media(prefers-reduced-motion:no-preference) {
  .question-panel { animation:question-appear .15s ease-out; }
  label,textarea,.choice-search { transition:background-color 120ms,border-color 120ms; }
}
@keyframes question-appear { from {opacity:0} }
/* end */
</style>
<!-- end -->
