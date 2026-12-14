<!-- modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗 -->
<script setup>
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
import { ChatLineRound, Clock, FolderOpened, Plus, ArrowRight, Fold } from '@element-plus/icons-vue';
// end
// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
import { Search, Timer } from '@element-plus/icons-vue';
defineProps({ plans: Array, planId: String, chatId: String, busy: Boolean, pendingCount: Number });
// end
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
const emit = defineEmits(['choose', 'create', 'history', 'collapse', 'manage']);
// end
</script>
<template>
  <aside class="session-sidebar" aria-label="会话栏">
<!-- modified by jinlong.feng at 2026-11-26 KF方案与对话管理 -->
    <button
      type="button"
      class="new-thread"
      :disabled="busy"
      @click="emit('create', 'chat')"
    >
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
      <Plus />新建对话
      <!-- end -->
    </button>
<!-- end -->
    <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
    <div class="history-links">
      <button type="button" @click="emit('history', 'search')"><Search />搜索会话</button>
      <button v-if="pendingCount" type="button" @click="emit('history', 'pending')">
        <Timer />待处理<b class="review-count">{{ pendingCount }}</b>
      </button>
    </div>
    <!-- end -->
    <div class="sidebar-heading">
      <span>个人方案</span
      ><button
        type="button"
        title="新建方案"
        aria-label="新建个人方案"
        :disabled="busy"
        @click="emit('create', 'plan')"
      >
        <Plus />
      </button>
    </div>
    <nav class="session-list" aria-label="个人方案和对话">
      <details v-for="plan in plans" :key="plan.id" :open="plan.id === planId">
<!-- modified by jinlong.feng at 2026-11-26 KF方案与对话管理 -->
        <summary :title="plan.title" @contextmenu.prevent.stop="emit('manage', $event, 'plans', plan)"
          @click="!plan.chats.length && emit('choose', plan.id, '')">
          <ArrowRight class="chevron" /><FolderOpened /><span>{{ plan.title }}</span>
        </summary>
        <button
          v-for="chat in plan.chats"
          :key="chat.id"
          type="button"
          class="session-row"
          :aria-current="chat.id === chatId ? 'page' : undefined"
          :title="chat.title"
          @click="emit('choose', plan.id, chat.id)"
          @contextmenu.prevent.stop="emit('manage', $event, 'chats', chat)"
        >
<!-- end -->
          <ChatLineRound /><span>{{ chat.title }}</span>
          <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
          <b v-if="chat.pendingReviews" class="review-count" :aria-label="chat.pendingReviews+' 项待处理'">
            {{ chat.pendingReviews }}
          </b>
          <!-- end -->
        </button>
      </details>
    </nav>
    <div class="sidebar-foot">
      <button type="button" @click="emit('history')"><Clock />历史</button
      ><button type="button" aria-label="收起会话栏" title="收起会话栏" @click="emit('collapse')">
        <Fold />
      </button>
    </div>
  </aside>
</template>
<style scoped>
.session-sidebar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: clamp(152px, 17%, 202px);
  flex: none;
  min-height: 0;
  padding: 13px 10px 8px;
  border-right: 1px solid #d5dff0;
  background: #eff3fd;
  color: #253653;
  font-size: 13px;
}
.session-sidebar button,
summary {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 7px;
  min-width: 0;
  min-height: 28px;
  border: 0;
  border-radius: 6px;
  color: inherit;
  background: transparent;
  cursor: pointer;
  font: inherit;
}
.session-sidebar svg {
  flex: none;
  width: 14px;
  height: 14px;
}
.session-sidebar .new-thread {
  justify-content: center;
  background: #fff;
  border: 1px solid #cfdaf0;
  font-weight: 600;
  padding: 7px;
}
.sidebar-heading,
.sidebar-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.sidebar-heading {
  padding-left: 6px;
  color: #52617c;
  font-size: 12px;
}
.session-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
}
.session-list details {
  margin: 0 0 5px;
}
summary {
  list-style: none;
  font-weight: 600;
}
summary::-webkit-details-marker {
  display: none;
}
summary .chevron {
  width: 9px;
}
details[open] > summary .chevron {
  transform: rotate(90deg);
}
.session-row {
  width: calc(100% - 11px);
  margin: 2px 0 2px 11px;
  justify-content: flex-start;
  text-align: left;
}
.session-list span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.session-sidebar button:hover:enabled,
summary:hover {
  background: #e2eafa;
}
.session-sidebar .session-row[aria-current] {
  background: #d8e5ff;
  color: #1747ba;
  font-weight: 600;
}
.sidebar-foot {
  color: #526689;
}
@container assistant (max-width: 639px) {
  .session-sidebar {
    position: absolute;
    z-index: 2;
    inset: 0 auto 0 0;
    width: min(225px, 78%);
    box-shadow: 8px 0 20px #1833641c;
  }
}
/* modified by jinlong.feng at 2026-12-13 对话与预览交互优化 */
.history-links { display: grid; gap: 1px; }
.history-links button { text-align: left; justify-content: flex-start; }
.review-count {
  display: inline-block;
  flex: none;
  min-width: 20px;
  padding-inline: 5px;
  border-radius: 7px;
  color: #2555ae;
  background-color: #e5edff;
  text-align: center;
  font: 600 12px/20px system-ui, sans-serif;
  margin-left: auto;
}
.session-row[aria-current] .review-count { background-color: #fff; }
/* end */
</style>
<!-- end -->
