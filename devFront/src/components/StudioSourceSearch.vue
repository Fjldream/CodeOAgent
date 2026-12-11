<!-- modified by jinlong.feng at 2026-12-02 智能客户端多文件编辑 -->
<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';

// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { assetType } from '../../../dev/ai-client/src/project-assets.mjs';
// end
// end
const props = defineProps({files:{type:Object,required:true}});
const emit = defineEmits(['open','close']);
const query = ref('');
const matchCase = ref(false);
const field = ref();
const resultList = ref();
const active = ref(0);
const limit = 200;
const matches = computed(() => {
  const rows = [];
  if (!query.value) return rows;
  const literal = Array.from(query.value, char => '^$\\.*+?()[]{}|'.includes(char) ? '\\' + char : char).join('');
  const pattern = new RegExp(literal, matchCase.value ? 'g' : 'gi');
  for (const [path, text] of Object.entries(props.files)) {
    // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
    if (assetType(path)) continue;
// end
    // end
    const lines = text.split(/\r\n|\r|\n/);
    for (const [index, line] of lines.entries()) {
      for (const match of line.matchAll(pattern)) {
        const start = match.index;
        rows.push({path, line:index+1, column:start+1, length:match[0].length,
          before:line.slice(Math.max(0,start-45),start), hit:match[0], after:line.slice(start+match[0].length,start+match[0].length+65)});
        if (rows.length > limit) return rows;
      }
    }
  }
  return rows;
});
function move(offset) {
  const count = Math.min(limit,matches.value.length);
  if (!count) return;
  active.value = (active.value + offset + count) % count;
  nextTick(() => resultList.value?.children[active.value]?.scrollIntoView({block:'nearest'}));
}
watch(matches, () => { active.value = 0; });
onMounted(() => field.value.focus());
</script>
<template>
  <section class="project-search" aria-label="搜索整个工程" @keydown.esc.stop="emit('close')">
    <div class="search-bar">
      <input ref="field" v-model="query" type="search" aria-label="搜索源码" placeholder="在整个工程中搜索源码"
        @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="matches[active] && emit('open',matches[active])"/>
      <label><input type="checkbox" v-model="matchCase"/>区分大小写</label>
      <button type="button" aria-label="关闭工程搜索" @click="emit('close')">×</button>
    </div>
    <small v-if="query" aria-live="polite">{{ matches.length > limit ? '显示前 200 处匹配，请缩小搜索范围' : matches.length + ' 处匹配' }}</small>
    <div ref="resultList" class="matches">
      <button v-for="(match,index) in matches.slice(0,limit)" :key="match.path+':'+match.line+':'+match.column" type="button"
        :class="{current:index===active}" @click="emit('open',match)">
        <strong>{{ match.path }}:{{ match.line }}:{{ match.column }}</strong>
        <code>{{ match.before }}<mark>{{ match.hit }}</mark>{{ match.after }}</code>
      </button>
    </div>
  </section>
</template>
<style scoped>
.project-search { display:flex; flex-direction:column; min-height:0; max-height:44%; padding:8px 10px; gap:5px; color:#dce2eb; background:#292d33; }
.search-bar { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
.search-bar input[type=search] { flex:1; min-width:90px; padding:5px 7px; background:#1e2024; color:inherit; border:1px solid #626d7c; border-radius:4px; }
.search-bar label { display:flex; align-items:center; gap:3px; font-size:12px; }
.project-search button { background:transparent; border:0; cursor:pointer; color:inherit; }
.matches { overflow:auto; }
.matches button { display:flex; width:100%; gap:10px; align-items:baseline; text-align:left; padding:5px; }
.matches button:hover, .matches .current { background:#354251; }
.matches strong { font:12px/1.5 ui-monospace,monospace; color:#b6cdee; overflow-wrap:anywhere; }
.matches code { white-space:pre; overflow:hidden; text-overflow:ellipsis; }
.matches mark { background:#6f5427; color:white; }
</style>
<!-- end -->
