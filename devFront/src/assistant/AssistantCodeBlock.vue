<!-- modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗 -->
<script setup>
// modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
import { computed, inject, nextTick, onBeforeUnmount, ref, watch } from 'vue';
// end
// modified by jinlong.feng at 2026-12-12 对话界面细节统一
import { Aim, ArrowDown, ArrowRight, Back, Check, CopyDocument, Document, FullScreen } from '@element-plus/icons-vue';
// end

const props = defineProps({
  // modified by jinlong.feng at 2026-12-12 对话界面细节统一
  code: String,
  fileMode: { type: String, default: '' },
  directoryHint: String,
  canLocate: Boolean,
  // end
  language: { type: String, default: 'JavaScript' },
  title: { type: String, default: '' },
  selectableExample: Boolean,
  reading: Boolean,
  // modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
  tailLines: { type: Number, default: 0 },
  // end
});
// modified by jinlong.feng at 2026-12-12 对话界面细节统一
defineEmits(['open-source', 'toggle-file', 'locate-file']);
const filename = computed(() => props.title.split(/[\\/]/).at(-1));
const inlineLabel = computed(() => {
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
  if (props.fileMode === 'diff') return '收起差异';
  // end
  if (props.fileMode === 'full') return '收起代码';
  return props.fileMode === 'tail' ? '查看全部代码' : '查看代码';
});
// end
// modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
const container = ref(null);
const codeViewport = ref(null);
const wrapChoice = ref(null);
const narrow = ref(false);
const wrapCode = computed(() => wrapChoice.value ?? narrow.value);

// Use the actual code column, including after dragging the conversation splitter.
watch([container, () => props.fileMode === 'closed', wrapChoice], ([node, closed, choice], _, onCleanup) => {
  if (!node || closed || choice !== null) return;
  const observer = new ResizeObserver(([entry]) => {
    if (entry.contentRect.width) narrow.value = entry.contentRect.width <= 520;
  });
  observer.observe(node);
  onCleanup(() => observer.disconnect());
});

// Six logical lines can be taller than the viewport once wrapped. Respect a manual scroll up.
watch([codeViewport, () => props.code, wrapCode], async ([node], [previous]) => {
  if (!node || !props.tailLines) return;
  if (node === previous && node.scrollHeight - node.clientHeight - node.scrollTop > 4) return;
  await nextTick();
  if (node === codeViewport.value && props.tailLines) node.scrollTop = node.scrollHeight;
});
// end
const viewer = inject('kfAssistantCodeReader');
const feedback = ref('');
let resetFeedback;
const isJavaScript = computed(() => /^(?:js|javascript|jsx|ts|typescript|json)$/i.test(props.language));
const languageLabel = computed(() =>
  /^(?:javascript|js)$/i.test(props.language) ? 'JavaScript' : props.language,
);
// modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
const visibleCode = computed(() => {
  const lines = props.code.split(/\r\n|\r|\n/);
  if (!props.tailLines) return {first:0, lines};
  // A newline at the stream boundary opens the next line before any code arrives.
  if (lines.length > 1 && lines.at(-1) === '') lines.pop();
  const first = Math.max(0, lines.length - props.tailLines);
  return {first, lines:lines.slice(first)};
});
// end
const tokenPattern =
  /(\/\/.*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:async|await|break|case|catch|const|continue|else|false|finally|for|function|if|let|new|null|return|throw|true|try|var|while)\b)/g;
function tokens(line) {
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
  if (!isJavaScript.value && !(props.fileMode && props.language === 'vue')) return [line];
  // end
  return line.split(tokenPattern);
}
function color(token) {
  if (token.startsWith('//')) return 'comment';
  if (/^['"]/.test(token)) return 'string';
  return 'keyword';
}
async function copy() {
  const original = props.code;
  try {
    await navigator.clipboard.writeText(original);
    feedback.value = '已复制';
  } catch {
    const previous = document.activeElement;
    const field = document.createElement('textarea');
    field.value = original;
    field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.append(field);
    try {
      field.focus({ preventScroll: true });
      field.select();
      feedback.value = document.execCommand('copy') ? '已复制' : '请选中代码复制';
    } catch {
      feedback.value = '请选中代码复制';
    } finally {
      field.remove();
      previous?.focus?.({ preventScroll: true });
    }
  }
  clearTimeout(resetFeedback);
  resetFeedback = setTimeout(() => {
    feedback.value = '';
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
  }, feedback.value === '已复制' ? 1500 : 2200);
  // end
}
onBeforeUnmount(() => {
  clearTimeout(resetFeedback);
  viewer.release(props);
});
</script>

<template>
  <!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
  <section ref="container"
    class="code-output"
    :class="{ 'reading-code': reading, 'wrap-code': wrapCode }"
    :aria-label="title || languageLabel + ' 代码'"
  >
  <!-- end -->
    <!-- modified by jinlong.feng at 2026-12-12 对话界面细节统一 -->
    <header class="code-toolbar">
      <button v-if="fileMode" class="file-title file-link" type="button" :title="title"
        :aria-label="(directoryHint ? directoryHint + '/' : '') + filename + ' ↗'" @click="$emit('open-source')">
        <Document aria-hidden="true" />
        <span class="file-basename">{{ filename }}</span>
        <small v-if="directoryHint" class="file-directory">{{ directoryHint }}</small>
      </button>
      <span v-else class="file-title" :title="title || languageLabel">
        <Document aria-hidden="true" />
        <strong class="file-basename">{{ filename || languageLabel }}</strong>
        <small v-if="directoryHint" class="file-directory">{{ directoryHint }}</small>
        <small v-if="title" class="file-language">{{ languageLabel }}</small>
      </span>
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
      <slot name="file-status"/>
      <div class="code-actions">
        <button v-if="fileMode && code != null" type="button" :aria-expanded="fileMode === 'full' || fileMode === 'diff'"
          :aria-label="inlineLabel" :data-hint="inlineLabel" @click="$emit('toggle-file')">
          <component :is="fileMode === 'closed' ? ArrowRight : ArrowDown" aria-hidden="true" />
          <span>{{ inlineLabel }}</span>
        </button>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 -->
        <button v-if="canLocate" class="locate-preview" type="button" aria-label="定位到预览" data-hint="定位到预览" @click="$emit('locate-file')">
          <Aim aria-hidden="true" /><span>定位到预览</span>
        </button>
        <!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
        <button v-if="fileMode !== 'closed' && (code != null || fileMode === 'diff')" type="button"
          aria-label="自动换行" :aria-pressed="wrapCode" :data-hint="wrapCode ? '关闭自动换行' : '开启自动换行'"
          @click="wrapChoice = !wrapCode">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 5h18M3 11h14a4 4 0 1 1 0 8h-5m3-3-3 3 3 3M3 19h4"/>
          </svg>
          <span>换行</span>
        </button>
        <!-- end -->
        <button v-if="code != null" type="button" :aria-label="feedback || '复制'" :data-hint="feedback || '复制'" @click="copy">
          <component :is="feedback === '已复制' ? Check : CopyDocument" aria-hidden="true" />
          <span>{{ feedback || '复制' }}</span>
        </button>
        <button v-if="reading" type="button" data-close-code aria-label="收起" data-hint="收起阅读视图" @click="viewer.close">
          <Back aria-hidden="true" /><span>收起</span>
        </button>
        <button v-else-if="code != null" type="button" aria-label="展开" data-hint="展开阅读视图" @click="viewer.open(props, $event.currentTarget)">
          <FullScreen aria-hidden="true" /><span>{{ fileMode ? '阅读' : '展开' }}</span>
        </button>
        <!-- end -->
      </div>
      <span class="copy-feedback" role="status">{{ feedback }}</span>
    </header>
    <!-- end -->
    <textarea
      v-if="selectableExample && !reading"
      readonly
      aria-label="KF 脚本正文"
      :value="code"
      @focus="$event.target.select()"
      spellcheck="false"
    />
    <!-- modified by jinlong.feng at 2026-12-12 对话界面细节统一 -->
    <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
    <slot v-else-if="fileMode === 'diff'" name="file-diff" :tokens="tokens" :color="color"/>
    <!-- end -->
    <!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
    <div v-else-if="code != null && fileMode !== 'closed'" ref="codeViewport" class="code-scroll" tabindex="0" aria-label="代码正文">
    <!-- end -->
      <div class="code-lines">
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随 -->
        <div v-for="(line, index) in visibleCode.lines" :key="visibleCode.first + index" class="code-row">
          <span class="line-number" aria-hidden="true">{{ visibleCode.first + index + 1 }}</span>
          <!-- end -->
          <code class="source-line"
            ><span
              v-for="(token, part) in tokens(line)"
              :key="part"
              :class="part % 2 ? color(token) : undefined"
              v-text="token"
          /></code>
        </div>
      </div>
    </div>
    <!-- end -->
  </section>
</template>

<style scoped>
/* modified by jinlong.feng at 2026-12-12 对话界面细节统一 */
.code-output {
  --code-border: #dce2e9;
  container: code-file / inline-size;
  min-width: 0;
  margin: 10px 0;
  border: 1px solid var(--code-border);
  border-radius: 7px;
  color: #253348;
  background: #f7f8fa;
}
.code-toolbar {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 6px;
  min-height: 32px;
  border-radius: 6px 6px 0 0;
  background: #f0f2f5;
  font: inherit;
  font-size: 12px;
}
.code-toolbar:last-child { border-radius: inherit; }
.code-toolbar:not(:last-child) { border-bottom: 1px solid var(--code-border); }
.file-title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  margin-inline-end: auto;
  text-align: start;
  font: inherit;
  font-weight: 600;
}
.file-title svg { flex: none; width: 15px; height: 15px; color: #59687e; }
.file-basename { min-width: 0; overflow-wrap: anywhere; line-height: 1.4; }
.file-language, .file-directory {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #566579;
  font-size: 11px;
  font-weight: 400;
}
.file-title.file-link, .code-actions button {
  border: 0;
  border-radius: 4px;
  padding: 4px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.file-title.file-link { min-height: 28px; }
.code-actions { display: flex; flex: none; align-items: center; gap: 2px; }
.code-actions button {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 28px;
  min-height: 28px;
  font: inherit;
  color: #47576c;
  white-space: nowrap;
}
.code-actions svg { width: 15px; height: 15px; }
.code-toolbar button:hover { background: #e2e7ee; }
.code-toolbar button:focus-visible { outline: 2px solid #3464cb; outline-offset: -2px; }
.copy-feedback {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
@container code-file (max-width: 520px) {
  .code-actions button > span, .file-language { display: none; }
  .code-actions button:is(:hover, :focus-visible)::after {
    content: attr(data-hint);
    position: absolute;
    z-index: 2;
    top: calc(100% + 2px);
    right: 0;
    padding: 3px 7px;
    border-radius: 4px;
    color: #fff;
    background: #293548;
    pointer-events: none;
  }
}
@container code-file (max-width: 250px) {
  .code-toolbar:has(.file-link) { flex-wrap: wrap; }
  .file-title.file-link { flex-basis: 100%; }
  .code-actions { margin-inline-start: auto; }
}
@media (pointer: coarse) {
  .code-actions button, .file-title.file-link { min-height: 36px; }
  .code-actions button { min-width: 36px; }
}
/* end */
.code-scroll,
textarea {
  overflow: auto;
  max-height: 280px;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.code-lines,
textarea {
  margin: 0;
  padding: 9px 0;
  white-space: pre;
  tab-size: 2;
  font:
    13px/1.65 'SFMono-Regular',
    Consolas,
    'Liberation Mono',
    monospace;
  text-align: left;
}
.code-lines {
  width: max-content;
  min-width: 100%;
  background: transparent;
  color: inherit;
}
code {
  font: inherit;
  color: inherit;
  background: transparent;
}
.code-row {
  display: flex;
  min-height: 1.65em;
}
.line-number {
  flex: none;
  width: 4ch;
  margin-right: 12px;
  padding-right: 7px;
  text-align: right;
  color: #71809b;
  user-select: none;
  border-right: 1px solid #e0e7f5;
}
.source-line {
  padding-right: 14px;
}
.keyword {
  color: #244bc0;
}
.string {
  color: #106952;
}
.comment {
  color: #6a758a;
}
textarea {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-height: 76px;
  height: 110px;
  resize: vertical;
  border: 0;
  background: transparent;
  color: inherit;
  padding: 8px 12px;
}
.reading-code {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 0;
  border-radius: 0;
  margin: 0;
}
.reading-code .code-scroll {
  flex: 1;
  max-height: none;
}
/* modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 */
.code-output .code-actions button[aria-pressed="true"] {
  background: #e0eaff;
  color: #2355b1;
}
.wrap-code .code-lines,
.wrap-code :deep(.diff-lines) {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
}
.wrap-code .source-line,
.wrap-code :deep(.diff-line code),
.wrap-code textarea {
  min-width: 0;
  flex: 1;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: normal;
}
.wrap-code :deep(.diff-line > span) { flex: none; }
/* end */
</style>
<!-- end -->
