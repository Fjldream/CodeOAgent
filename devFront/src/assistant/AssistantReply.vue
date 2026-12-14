<!-- modified by jinlong.feng at 2026-11-23 KF计算工程业务总览 -->
<script setup>
// modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
import { computed, defineComponent, h, nextTick, watch } from 'vue';
import { ArrowDown, ArrowUp } from '@element-plus/icons-vue';
// end
import { inlineAnswer, replyBlocks } from './assistant-answer.js';
import AssistantCodeBlock from './AssistantCodeBlock.vue';

// modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
const props = defineProps({
  text: { type: String, default: '' },
  foldable: Boolean,
  reveal: Boolean,
});
const expanded = defineModel('expanded', { type: Boolean, default: false });
watch(() => props.reveal, reveal => {
  if (reveal) expanded.value = true;
}, { immediate: true });

const blocks = computed(() => replyBlocks(props.text).map((block, key) => ({ ...block, key })));
const foldControl = { kind: 'fold', key: 'fold' };

// Limit prose only. A code block keeps its original key and reader throughout the turn.
function excerpt(blocks, fromEnd) {
  const result = new Map();
  let rowsLeft = fromEnd ? 2 : 4;
  let charsLeft = fromEnd ? 100 : 180;
  for (const block of fromEnd ? blocks.slice().reverse() : blocks) {
    if (!rowsLeft || !charsLeft) break;
    if (block.code !== undefined) continue;
    const entries = block.lines || block.rows || [block.text];
    const lines = [];
    for (let i = 0; i < entries.length && rowsLeft && charsLeft; i++) {
      const entry = entries[fromEnd ? entries.length - 1 - i : i];
      if (Array.isArray(entry)) {
        lines.push(entry);
      } else {
        const limit = 2 * (charsLeft + 1);
        const chars = Array.from(fromEnd ? entry.slice(-limit) : entry.slice(0, limit));
        const partial = chars.length > charsLeft;
        lines.push(!partial ? entry : fromEnd
          ? '…' + chars.slice(-charsLeft).join('')
          : chars.slice(0, charsLeft).join('') + '…');
        charsLeft = Math.max(0, charsLeft - chars.length);
      }
      rowsLeft--;
    }
    if (fromEnd) lines.reverse();
    const part = { ...block, key: (fromEnd ? 'last-' : 'first-') + block.key };
    if (block.rows) part.rows = lines;
    else if (block.lines) part.lines = lines;
    else part.text = lines[0];
    if (fromEnd && block.start != null) part.start += entries.length - lines.length;
    result.set(block.key, part);
  }
  return result;
}
const visibleBlocks = computed(() => {
  const all = blocks.value;
  if (!props.foldable) return all;
  const lineLimit = 12;
  const characterLimit = 540;
  let lines = 0;
  let characters = 0;
  for (const block of all) {
    if (block.code !== undefined) continue;
    lines += block.lines?.length ?? block.rows?.length ?? 1;
    if (lines > lineLimit) break;
    for (const line of block.lines || (block.text ? [block.text] : [])) {
      characters += Array.from(line.slice(0, 2 * (characterLimit + 1))).length;
      if (characters > characterLimit) break;
    }
    if (characters > characterLimit) break;
  }
  if (lines <= lineLimit && characters <= characterLimit) return all;
  if (expanded.value) return [...all, foldControl];
  const head = excerpt(all, false);
  const tail = excerpt(all, true);
  const preview = [];
  const lastHeadKey = Array.from(head.keys()).at(-1);
  for (const block of all) {
    if (block.code !== undefined) {
      preview.push(block);
      continue;
    }
    if (head.has(block.key)) preview.push(head.get(block.key));
    if (block.key === lastHeadKey) preview.push(foldControl);
    if (tail.has(block.key)) preview.push(tail.get(block.key));
  }
  return preview;
});
async function toggleProse(button) {
  expanded.value = !expanded.value;
  await nextTick();
  if (!expanded.value) button.scrollIntoView({ block: 'nearest' });
}
// end
const ReplyText = defineComponent({
  props: { value: { type: String, required: true } },
  setup(props) {
    return () => inlineAnswer(props.value).map(token => h(token.tag, token.text));
  },
});
</script>
<template>
  <div class="answer">
    <!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
    <template v-for="block in visibleBlocks" :key="block.key">
      <button v-if="block.kind === 'fold'" class="fold-reply" type="button"
        :aria-expanded="expanded" @click="toggleProse($event.currentTarget)">
        {{ expanded ? '收起全文' : '展开全文' }}
        <component :is="expanded ? ArrowUp : ArrowDown" aria-hidden="true" />
      </button>
      <AssistantCodeBlock v-else-if="block.code !== undefined" :code="block.code" :language="block.language" />
    <!-- end -->
      <component :is="block.kind" v-else-if="block.kind==='h4'||block.kind==='h5'"><ReplyText :value="block.text"/></component>
      <div v-else-if="block.kind==='table'" class="table-wrap" role="region" aria-label="答复表格" tabindex="0">
        <table><thead><tr><th v-for="(cell,n) in block.headers" :key="n" scope="col"><ReplyText :value="cell"/></th></tr></thead>
          <tbody><tr v-for="(row,r) in block.rows" :key="r"><td v-for="(cell,c) in row" :key="c"><ReplyText :value="cell"/></td></tr></tbody>
        </table>
      </div>
      <component :is="block.kind" v-else-if="block.kind==='ul'||block.kind==='ol'" :start="block.start">
        <li v-for="(line,n) in block.lines" :key="n"><ReplyText :value="line"/></li>
      </component>
      <p v-else><ReplyText :value="block.lines.join('\n')"/></p>
    </template>
  </div>
</template>
<style scoped>
.answer { min-width:0; max-width:84ch; line-height:1.72; color:inherit; overflow-wrap:anywhere; }
.answer > * { margin:0; }
.answer > * + * { margin-block-start:.65em; }
.answer h4 { margin-block-start:1.25em; padding-top:.72em; border-top:1px solid #dce4ee; font-size:1.05em; font-weight:680; color:#233b5d; }
.answer h4:first-child { margin:0; padding:0; border:0; }
.answer h5 { margin-block-start:1em; color:#344a64; font-size:1em; font-weight:650; }
.answer h4 + *, .answer h5 + * { margin-block-start:.28em; }
.answer p { white-space:pre-wrap; }
.answer ul,.answer ol { padding-inline-start:1.55em; }
.answer li { padding-inline-start:.15em; }
.answer li + li { margin-top:.25em; }
.answer li::marker { color:#596f89; }
.answer :deep(strong) { font-weight:650; }
.answer :deep(p code),.answer :deep(li code),.answer :deep(td code),.answer :deep(th code) { font-family:ui-monospace,SFMono-Regular,Consolas,monospace; font-size:.91em; color:#274969; background:#eff3f8; padding:.07em .22em; border-radius:3px; }
.table-wrap { max-width:100%; overflow-x:auto; }
.table-wrap:focus-visible { outline:2px solid #4379c4; outline-offset:2px; }
.answer table { border-collapse:collapse; font-size:.95em; }
.answer th,.answer td { text-align:start; vertical-align:top; border-bottom:1px solid #dce4ee; padding:.4em .7em; }
.answer th { color:#314d69; background:#f3f6fa; }
/* modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 */
.answer .fold-reply {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 28px;
  padding: 0;
  border: 0;
  background: transparent;
  font: inherit;
  font-size: 13px;
  color: #49618a;
  cursor: pointer;
  user-select: none;
  overflow-anchor: none;
}
.fold-reply::before, .fold-reply::after { content: ''; flex: 1; height: 1px; background: #dfe6ef; }
.fold-reply svg { width: 12px; height: 12px; }
.answer .fold-reply:hover { color: #2359cb; }
.answer .fold-reply:focus-visible { outline: 2px solid #3464cb; outline-offset: 1px; }
/* end */
</style>
<!-- end -->
