<!-- modified by jinlong.feng at 2026-12-03 智能客户端整页参考图 -->
<script setup>
import {ZoomIn, Close} from '@element-plus/icons-vue';
defineProps({picture:{type:Object,required:true},draft:Boolean,disabled:Boolean});
defineEmits(['open','remove']);
</script>
<template>
  <div class="reference" :class="{draft}">
    <button type="button" class="thumbnail" :aria-label="'放大参考图 '+picture.name" @click="$emit('open',picture)">
      <img :src="picture.thumbnail" alt="" loading="lazy">
      <span class="magnify"><ZoomIn/></span>
    </button>
    <span class="caption"><span :title="picture.name">{{ picture.name }}</span><small>{{ picture.width }} × {{ picture.height }}</small></span>
    <button v-if="draft" class="remove" type="button" aria-label="移除参考图" :disabled="disabled" @click="$emit('remove')"><Close/></button>
  </div>
</template>
<style scoped>
.reference {display:flex;flex-direction:column;align-items:flex-start;gap:5px;max-width:100%;margin:6px 0;}
.thumbnail {position:relative;display:block;overflow:hidden;padding:0;border:1px solid #cad3df;border-radius:6px;cursor:zoom-in;background:#edf1f6;}
.thumbnail img {display:block;width:auto;max-width:100%;height:auto;max-height:126px;object-fit:contain;}
.caption {display:flex;min-width:0;max-width:100%;align-items:baseline;gap:7px;font-size:12px;}
.caption span {overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.caption small {color:#607080;white-space:nowrap;font-size:11px;}
.magnify {position:absolute;right:4px;bottom:4px;display:grid;place-items:center;width:21px;height:21px;border-radius:4px;background:#182536bf;color:#fff;}
.magnify svg,.remove svg {width:14px;height:14px;}
.draft {flex-direction:row;align-items:center;gap:8px;width:fit-content;max-width:100%;box-sizing:border-box;background:#f6f8fc;border:1px solid #d9e2ee;border-radius:7px;padding:4px 6px;}
.draft .thumbnail {flex:none;} .draft img {width:54px;height:40px;object-fit:cover;}
.draft .caption {flex-direction:column;align-items:stretch;gap:2px;}
.draft .magnify {width:15px;height:15px;right:1px;bottom:1px;} .draft .magnify svg {width:11px;}
.remove {display:grid;place-items:center;flex:none;width:26px;height:28px;border:0;background:transparent;cursor:pointer;color:#4b5867;}
button:focus-visible {outline:2px solid var(--el-color-primary);outline-offset:2px;}
</style>
<!-- end -->
