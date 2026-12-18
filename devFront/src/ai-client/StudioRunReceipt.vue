<!-- modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话 -->
<script setup>
import {computed} from 'vue';
// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
import StudioRunActivity from './StudioRunActivity.vue';
// end

const props = defineProps({chat:{type:Object,required:true},turn:Object,busy:Boolean});
const current = computed(() => !props.turn || props.chat.focused===props.turn);
const receipt = computed(() => current.value && props.chat.receipt || props.turn?.developmentRun);
const run = computed(() => current.value && props.chat.current);
const needsCheck = computed(() => props.chat.review?.sourceRevision===run.value?.revision &&
  (run.value?.build?.status==='failed' || run.value?.runtime?.status==='failed'));
</script>

<template>
  <section class="run-receipt" aria-label="WorkBuddy 开发任务">
    <!-- modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程 -->
    <!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
    <StudioRunActivity v-if="receipt?.activity?.length" :key="receipt.attempt" :receipt="receipt" :answer="turn?.text"
      :live="current && chat.active" :disconnected="current && chat.disconnected"/>
    <!-- end -->
    <!-- end -->
    <div v-if="receipt" class="facts">
      <span>{{ receipt.modelName || 'WorkBuddy' }}</span>
      <!-- modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程 -->
      <span v-if="!turn || turn.status!=='active'">{{ receipt.status }}</span>
      <!-- end -->
      <span v-if="receipt.delivery">{{ receipt.delivery }} · {{ receipt.revision.slice(0,8) }}</span>
      <span v-if="receipt.credits!=null">累计 {{ receipt.credits }} 积分</span>
      <span>{{ receipt.meter }}</span>
    </div>
    <template v-if="current">
      <p v-if="chat.warning || receipt?.issue" role="alert">{{ chat.warning || receipt.issue }}</p>
      <p v-if="chat.notice" role="status">{{ chat.notice }}</p>
      <!-- modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性 -->
      <p v-if="chat.applied && chat.sameModel && chat.chosen && chat.continuing && run?.controls?.canContinue">已应用到编辑区，继续发送将沿用原会话和当前编辑区。</p>
      <p v-else-if="run && run.changed && !chat.applied && !chat.active && !chat.review && !turn?.developmentRun?.login">查看改动后可应用到编辑区，保存草稿前仍可撤销。</p>
      <!-- end -->
      <p v-if="run && !chat.sameModel && chat.chosen">当前选择的模型和这份工作稿不同。发送新要求会从编辑区开始新任务。</p>
      <p v-if="run && run.controls?.blocked && !receipt?.issue">请核对用量和工作稿，暂时无法续改。</p>
      <div class="actions">
        <button v-if="!chat.active && !chat.sending && (chat.uncertain || run && !run.controls?.canContinue)" type="button"
          :disabled="busy || chat.loading" @click="chat.select('')">从编辑区开始新任务</button>
        <button type="button" :disabled="chat.sending || chat.loading" @click="chat.refresh()">刷新状态</button>
        <button v-if="chat.target && !turn?.developmentRun?.login" type="button" @click="chat.preview()">查看预览</button>
        <button v-if="chat.fallback && !turn?.developmentRun?.login" type="button" @click="chat.preview(chat.fallback)">查看上次可运行版</button>
        <button v-if="run?.controls?.canResume" type="button" :disabled="busy || chat.locked" @click="chat.control('resume')">
          {{ run.execution==='completed' ? '补做预览' : '接回任务' }}
        </button>
        <button v-if="chat.canReview && !chat.active" type="button" :disabled="busy || chat.locked"
          @click="chat.check('inspect')">查看最新改动</button>
        <button v-if="chat.fallback && !chat.active && !turn?.developmentRun?.login" type="button" :disabled="busy || chat.locked"
          @click="chat.check('inspect',chat.fallback)">查看可运行版改动</button>
      </div>
      <div v-if="chat.review" class="changes">
        <strong>待应用 · {{ chat.review.paths.length }} 个文件</strong>
        <p v-if="chat.review.points.length">待绑定的工程变量 {{ chat.review.points.join('、') }}</p>
        <div class="files"><div v-for="path in chat.review.paths" :key="path">{{ path }}</div></div>
        <div class="actions">
          <button v-if="chat.review.paths.length" type="button" :disabled="busy || chat.locked" @click="chat.check('compare',chat.review.sourceRevision)">对比预览</button>
          <button type="button" class="apply" :disabled="busy || chat.locked" @click="chat.check('apply',chat.review.sourceRevision)">
            {{ needsCheck ? '应用未通过检查的源码' : '应用到编辑区' }}
          </button>
        </div>
      </div>
    </template>
    <button v-else-if="chat.selected!==receipt.id" type="button" :disabled="busy || chat.locked"
      @click="chat.select(receipt.id)">查看任务</button>
  </section>
</template>

<style scoped>
.run-receipt { margin-top:8px; font-size:13px; font-weight:400; line-height:1.65; overflow-wrap:anywhere; }
.facts,.actions { display:flex; flex-wrap:wrap; align-items:center; gap:4px 12px; }
.facts { color:var(--muted); font-size:12px; gap:2px 10px; }
.run-receipt p { margin:5px 0; }
[role=alert] { color:var(--el-color-warning-dark-2); }
.run-receipt button { color:var(--blue); background:transparent; border:0; font:inherit; padding:4px 0; cursor:pointer; }
.run-receipt button:hover:enabled { text-decoration:underline; }
.run-receipt button:disabled { cursor:default; opacity:.6; }
.changes { border-left:2px solid var(--line); padding-left:10px; margin-top:6px; }
.files { max-height:10em; overflow:auto; margin:4px 0; }
.run-receipt .apply { padding:4px 10px; border-radius:5px; background:var(--blue); color:white; }
</style>
<!-- end -->
