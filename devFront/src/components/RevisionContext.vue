<!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
<script setup>
import {Close, ChatDotSquare, EditPen} from '@element-plus/icons-vue';
defineProps({editing:Boolean, quote:Object, scope:String});
defineEmits(['dismiss','remove']);
</script>
<template>
  <div v-if="editing" class="message-context">
    <EditPen/><span :title="scope">编辑后重发 · {{scope || '使用当前上下文'}}</span>
    <button type="button" @click="$emit('dismiss')">取消编辑</button>
  </div>
  <div v-if="quote" class="message-context">
    <ChatDotSquare/>
    <button type="button" class="excerpt" :title="'返回原文 · '+quote.text" @click="quote.locate()">
      {{quote.clipped ? '引用前 360 字' : '引用'}} · {{quote.text}}
    </button>
    <button type="button" aria-label="取消引用" title="取消引用" @click="$emit('remove')"><Close/></button>
  </div>
</template>
<style scoped>
.message-context {
  display:flex; align-items:center; gap:6px; padding:3px 6px 3px 9px; margin-bottom:6px;
  border-radius:6px; color:#3156a2; background:#f1f5fc; line-height:20px; font-size:13px;
}
.message-context svg { flex:none; width:15px; height:15px; }
.message-context button {
  display:flex; align-items:center; min-height:24px; flex:none; font:inherit; color:inherit; cursor:pointer;
  background:none; border:0; border-radius:4px; padding:0 4px;
}
.message-context button:hover { background:#e3ebfd; }
.message-context span,.message-context button.excerpt {
  display:block; flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
  padding:0; text-align:left;
}
</style>
<!-- end -->
