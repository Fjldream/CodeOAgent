<!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
<script setup>
import {Picture, DataLine, ChatDotRound} from '@element-plus/icons-vue';

defineProps({busy:Boolean});
defineEmits(['start']);
const prompts = [
  {kind:'image', icon:Picture, label:'从参考图生成页面'},
  {kind:'dashboard', icon:DataLine, label:'创建数据监控页面'},
  {kind:'discuss', icon:ChatDotRound, label:'先讨论工程方案'},
];
</script>

<template>
  <div class="welcome" aria-label="开始开发">
    <h4><span aria-hidden="true">KF</span>今天想开发什么？</h4>
    <p>描述你的业务需求，或上传一张参考图。</p>
    <div class="starters">
      <button v-for="item in prompts" :key="item.kind" type="button" :disabled="busy"
        @click="$emit('start',item.kind)">
        <component :is="item.icon" aria-hidden="true"/>{{ item.label }}
        <svg class="use" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9"/></svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.welcome { box-sizing:border-box; max-width:364px; margin:clamp(16px,8vh,92px) auto 0; padding:0 5px 16px; }
h4 { display:flex; align-items:center; gap:10px; color:#172944; margin:0; font-size:20px; letter-spacing:-.2px; font-weight:620; }
h4 span { color:#124ccc; font-size:21px; font-weight:850; font-style:italic; letter-spacing:-1.2px; }
p { margin:9px 0 22px; color:#566880; font-size:14px; line-height:1.65; }
.starters { display:grid; gap:8px; }
button { display:flex; align-items:center; min-height:42px; padding:8px 12px; gap:10px; text-align:left;
  border-radius:8px; border:1px solid #dce5f1; background:#fff; color:#263a56; font:inherit; font-weight:500; cursor:pointer; }
button svg { width:18px; height:18px; color:#3864a3; flex:none; }
.use { width:13px; height:13px; margin-left:auto; stroke:currentColor; stroke-width:1.45; fill:none; color:#7c8faa; }
button:hover:enabled { background:#f5f9ff; border-color:#b4cdf7; color:#0648bf; }
button:disabled { opacity:.65; cursor:default; }
button:focus-visible { outline:2px solid #2865d6; outline-offset:1px; }
@media(max-height:720px) {
  .welcome { margin-top:0; }
  p { margin:6px 0 14px; }
  button { min-height:36px; padding-block:5px; }
}
</style>
<!-- end -->
