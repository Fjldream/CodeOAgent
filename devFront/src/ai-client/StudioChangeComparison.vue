<!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
<script setup>
import {computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';

const props = defineProps({
  edit:{type:Object,required:true},
  device:{type:String,required:true},
  file:String,
  target:Object,
});
const emit = defineEmits(['close']);
const LoginAppearancePreview = defineAsyncComponent(() => import('./LoginAppearancePreview.vue'));
const dialog = ref(null);
const stage = ref(null);
const panes = [
  {key:'before',label:'修改前'},
  {key:'after',label:'修改后'},
];
const views = [panes[0],{key:'both',label:'左右对比'},panes[1]];
const compact = ref(window.innerWidth < 760);
const mode = ref(compact.value ? 'after' : 'both');
const linked = ref(true);
const sizes = shallowRef([]);
const size = ref({desktop:0,tablet:1,phone:2}[props.device] ?? 0);
const viewport = computed(() => sizes.value[size.value] || {width:1440,height:900,label:'桌面'});
const documents = shallowRef({});
const errors = ref({});
const ready = ref({});
const pages = shallowRef([]);
const page = ref('');
const frames = {};
const scale = ref(1);
const frameStyle = computed(() => ({
  width:viewport.value.width+'px', height:viewport.value.height+'px',
  transform:'scale('+scale.value+')',
}));
const sizeStyle = computed(() => ({
  width:viewport.value.width*scale.value+'px', height:viewport.value.height*scale.value+'px',
}));
const samples = {time:new Date().toISOString(),samples:new Map()};
let generation = 0;
let timer;
let disposed = false;
let observer;

function measure() {
  compact.value = window.innerWidth < 760;
  const canvas = stage.value?.querySelector('.comparison-pane:not(.hidden-pane) .canvas');
  if (!canvas?.clientWidth || !canvas.clientHeight) return;
  scale.value = Math.min(canvas.clientWidth / viewport.value.width, canvas.clientHeight / viewport.value.height, 1);
}
watch([mode,size], () => nextTick(measure));

function receive(event) {
  const message = event.data;
  if (message?.channel !== 'kf-vue-preview' || !event.source) return;
  const key = panes.find(pane => frames[pane.key]?.contentWindow === event.source)?.key;
  if (!key || documents.value[key]?.id !== message.buildId) return;
  if (message.event === 'escape') emit('close');
  if (message.event === 'error') errors.value[key] = message.data?.message || '预览启动失败';
  if (message.event === 'ready') {
    ready.value[key] = true;
    const file = props.file;
    if (file && Object.hasOwn(props.edit[key],file)) {
      const target = props.target?.file === file ? props.target : undefined;
      event.source.postMessage({channel:'kf-preview-inspect',action:'locate',files:[file],target},'*');
    }
  }
  if (message.event !== 'comparison-scroll' || !linked.value || mode.value !== 'both') return;
  const {path,x,y} = message.data || {};
  if (!Array.isArray(path) || path.length > 40 || !path.every(Number.isSafeInteger) ||
      !Number.isFinite(x) || !Number.isFinite(y)) return;
  const other = key === 'before' ? 'after' : 'before';
  if (ready.value[other]) frames[other]?.contentWindow?.postMessage({channel:'kf-comparison-scroll',path,x,y},'*');
}

async function prepare() {
  const build = ++generation;
  clearTimeout(timer);
  documents.value = {};
  errors.value = {};
  ready.value = {};
  try {
    const [{buildPreviewDocument},{pageCopy,visualViewports},{projectPageLayout,mountedVueFiles}] = await Promise.all([
      import('./preview-build.js'), import('./visual-review.js'), import('./variable-usage.js'),
    ]);
    if (disposed || build !== generation) return;
    sizes.value = visualViewports;
    measure();
    if (props.edit.loginPage) return;
    const layout = projectPageLayout(props.edit.after);
    pages.value = layout.pages || [];
    if (!page.value && pages.value.length) {
      const match = pages.value.find(item => item.file === props.file) ||
        (props.file && pages.value.find(item => mountedVueFiles(props.edit.after,item.file).has(props.file)));
      page.value = match?.id || layout.defaultId;
    }
    for (const {key} of panes) {
      // Give the modal a paint between the two independent, CPU-only builds.
      await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve,0)));
      if (disposed || build !== generation) return;
      try {
        const files = props.edit[key];
        const current = key === 'after' ? layout : projectPageLayout(files);
        const entry = current.pages?.find(item => item.id === page.value);
        const selected = pages.value.find(item => item.id === page.value);
        if (selected && !entry && (current.pages || current.home !== selected.file)) {
          errors.value[key] = '此版本中没有这个页面';
          continue;
        }
        const source = entry ? pageCopy(files,current,entry) : files;
        const binding = key === 'before' ? props.edit.comparisonBindings || props.edit.bindings : props.edit.bindings;
        const id = 'compare-' + build + '-' + key;
        const result = buildPreviewDocument(source,id,JSON.parse(binding),undefined,false,undefined,samples);
        if (result.issues.length) errors.value[key] = result.issues[0].message || '此版本无法构建';
        else documents.value = {...documents.value,[key]:{id,html:result.html}};
      } catch (error) { errors.value[key] = error.message || '此版本无法预览'; }
    }
    timer = setTimeout(() => {
      for (const {key} of panes) {
        if (!ready.value[key] && !errors.value[key]) errors.value[key] = '预览启动超时';
      }
    },15000);
  } catch {
    errors.value = {before:'对比资源加载失败',after:'对比资源加载失败'};
  }
}
onMounted(() => {
  dialog.value.showModal();
  window.addEventListener('message',receive);
  observer = new ResizeObserver(measure);
  observer.observe(stage.value);
  prepare();
});
onBeforeUnmount(() => {
  disposed = true;
  clearTimeout(timer);
  observer?.disconnect();
  window.removeEventListener('message',receive);
  dialog.value?.close();
});
</script>
<template>
  <dialog ref="dialog" class="turn-comparison" aria-label="改稿前后对比"
    @cancel.prevent="emit('close')" @click.self="emit('close')">
    <div class="comparison-body">
      <header>
        <div class="heading">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M9 5H4v14h5m6 0h5V5h-5"/></svg>
          <strong>前后对比</strong>
          <select v-if="pages.length > 1" v-model="page" aria-label="对比页面" @change="prepare">
            <option v-for="item of pages" :key="item.id" :value="item.id">{{ item.title }}</option>
          </select>
        </div>
        <div class="view-switch" role="group" aria-label="对比方式">
          <button v-for="view of views" :key="view.key" type="button" :aria-pressed="mode===view.key"
            @click="mode=view.key">{{ compact && view.key==='both' ? '上下对比' : view.label }}</button>
        </div>
        <div class="comparison-actions">
          <button v-if="mode==='both' && !edit.loginPage" type="button" class="sync" role="switch"
            :aria-checked="linked" @click="linked=!linked"><span aria-hidden="true"></span>同步滚动</button>
          <button class="close" type="button" aria-label="关闭对比" title="关闭对比 (Esc)" autofocus @click="emit('close')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
          </button>
        </div>
      </header>
      <div ref="stage" class="stage" :class="{split:mode==='both'}">
        <section v-for="{key,label} of panes" :key="key" class="comparison-pane"
          :class="{'hidden-pane':mode!=='both' && mode!==key}" :aria-label="label">
          <div class="pane-title" :class="key">{{ label }}</div>
          <div class="canvas">
            <div v-if="errors[key]" class="message" role="alert">{{ errors[key] }}
              <button type="button" @click="prepare">重试</button>
            </div>
            <template v-else>
              <div class="scaled" :style="sizeStyle">
                <LoginAppearancePreview v-if="edit.loginPage" :style="frameStyle" :files="edit[key]" comparison/>
                <iframe v-else-if="documents[key]" :key="documents[key].id" :ref="el=>frames[key]=el"
                  sandbox="allow-scripts" referrerpolicy="no-referrer" :style="frameStyle"
                  :srcdoc="documents[key].html" :title="label+'预览'"></iframe>
              </div>
              <div v-if="!edit.loginPage && !ready[key]" role="status" class="message">正在生成预览…</div>
            </template>
          </div>
        </section>
      </div>
      <footer>
        <span>{{ edit.loginPage ? '登录页模拟预览' : '模拟数据 · 独立预览' }}</span>
        <span>
          <select v-model.number="size" aria-label="对比尺寸">
            <option v-for="(item,index) of sizes" :key="item.width" :value="index">
              {{ item.label }} {{ item.width }} × {{ item.height }}
            </option>
          </select>
          · {{ Math.round(scale*100) }}%
        </span>
      </footer>
    </div>
  </dialog>
</template>
<style scoped>
.turn-comparison {
  width: min(96vw, 2160px);
  height: 92vh;
  max-width: none;
  max-height: none;
  margin: auto;
  padding: 0;
  border: 1px solid #cfd8e7;
  border-radius: 14px;
  box-shadow: 0 18px 70px #0d1d3d42;
  color: #202e45;
  font-family: inherit; line-height: 1.5;
  overflow: hidden;
}
.turn-comparison::backdrop { background: rgb(16 29 53 / 40%); }
.comparison-body { display: grid; grid-template-rows: auto 1fr auto; height: 100%; font-size: 14px; }
header { display: grid; grid-template-columns: minmax(0,1fr) auto minmax(0,1fr); gap: 14px; align-items: center; padding: 12px 18px; }
.heading, .comparison-actions, .sync, .view-switch, footer, .pane-title { display: flex; align-items: center; }
.heading { gap: 8px; min-width: 0; }
.heading svg { color: #285aca; }
strong { white-space: nowrap; font-size: 16px; font-weight: 600; }
svg { flex: none; width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
button, select { font: inherit; color: inherit; cursor: pointer; background: transparent; border: 0; border-radius: 6px; }
select { padding: 4px 6px; min-width: 0; max-width: 200px; text-overflow: ellipsis; color: #4a5d77; }
.view-switch { background: #eff2f7; color: #526078; padding: 3px; border-radius: 8px; gap: 2px; }
.view-switch button { padding: 5px 16px; font-weight: 500; line-height: 20px; }
button:hover, select:hover { color: #124ac8; background: #f2f6fe; }
button:focus-visible, select:focus-visible { outline: 2px solid #376be0; outline-offset: 1px; }
.view-switch button[aria-pressed="true"] { background: white; box-shadow: 0 1px 3px #22376427; color: #1b50c9; }
.comparison-actions { gap: 18px; justify-content: flex-end; color: #485970; }
.sync { gap: 7px; padding: 5px; white-space: nowrap; }
.sync span { display: flex; width: 28px; padding: 2px; box-sizing: border-box; border-radius: 12px; background: #8b9ab1; }
.sync span::before { content: ''; display: block; width: 12px; height: 12px; background: white; border-radius: 50%; }
.sync[aria-checked=true] span { justify-content: flex-end; background: #255cdc; }
.close { width: 30px; height: 30px; display: grid; place-items: center; padding: 0; }
.stage { position: relative; min-height: 0; display: grid; gap: 12px; padding: 0 14px; grid-template-columns: minmax(0,1fr); grid-template-rows: minmax(0,1fr); }
.stage.split { grid-template-columns: repeat(2,minmax(0,1fr)); }
.comparison-pane { display: grid; grid-template-rows: auto minmax(0,1fr); border: 1px solid #dce2ec; border-radius: 9px; overflow: hidden; background: #f2f5f9; }
.hidden-pane { position: absolute; inset: 0; visibility: hidden; pointer-events: none; }
.pane-title { padding: 8px 14px; gap: 7px; font-size: 13px; font-weight: 550; background: #fafbfd; color: #56657a; border-bottom: 1px solid #dee4ed; }
.pane-title.after { color: #2156c4; background: #f1f6ff; }
.pane-title::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: #99a4b6; }
.after::before { background: #3675eb; }
.canvas { min-width: 0; min-height: 0; display: grid; place-items: center; overflow: hidden; position: relative; }
.scaled { overflow: hidden; position: relative; background: #fff; box-shadow: 0 1px 10px #1a355013; }
.scaled > * { position: absolute; top: 0; left: 0; transform-origin: 0 0; border: 0; max-width: none; max-height: none; }
.message { position: absolute; inset: 0; background: #fafbfe; padding: 16px; color: #53647f; overflow-wrap: anywhere; display: flex; flex-direction: column; gap: 10px; align-items: center; justify-content: center; }
.message button { color: #1b50c9; padding: 6px 12px; }
footer { justify-content: space-between; padding: 6px 18px; color: #667790; font-size: 12px; font-variant-numeric: tabular-nums; }
@media(max-width: 900px) {
  .turn-comparison { width: 98vw; height: 96dvh; }
  header { grid-template-columns: minmax(0,1fr) auto; gap: 8px; padding: 10px 12px; }
  .heading { gap: 5px; }
  .comparison-actions { grid-row: 1; grid-column: 2; gap: 8px; font-size: 13px; }
  .view-switch { grid-column: 1/-1; }
  .view-switch button { flex: 1; padding: 5px 4px; }
  .stage { padding: 0 8px; gap: 6px; }
  .pane-title { padding: 4px 10px; }
  footer { padding: 5px 9px; }
}
@media(max-width: 759px) {
  .stage.split { grid-template-columns: minmax(0,1fr); grid-template-rows: repeat(2,minmax(0,1fr)); }
}
</style>
<!-- end -->
