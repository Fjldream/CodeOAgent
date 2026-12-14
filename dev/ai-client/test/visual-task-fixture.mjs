// modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';

export const home='src/views/home/HomePage.vue', chart='src/components/LoadChart.vue';
export const goal='更新能耗首页的三张卡片、用电趋势图和切换按钮，保留按日和按周切换。';
export const project={
  projectId:'visual-check',name:'视觉验收模拟工程',groupId:'default',defaultMode:'chat',template:2,revision:'a'.repeat(32),
  hasProjectPermission:true,lifecycle:'native',releases:[],bindings:{schema:2,variables:[],dataSources:[]},
  capabilities:{chat:true,assets:true,conversationHistory:true,workspaceEdit:true},
  files:{
    'src/main.js':"import {createApp} from 'vue';import App from './App.vue'; createApp(App).mount('#app')",
    'src/App.vue':"<script setup>import HomePage from './views/home/HomePage.vue'</script><template><HomePage/></template>",
    [home]:"<script setup>import LoadChart from '../../components/LoadChart.vue'</script><template><main><h1>能耗</h1><LoadChart/></main></template>",
    [chart]:'<template><section>用电趋势</section></template>'
  }
};

export const broken={
  [home]:`<script setup>
    import {ref} from 'vue'
    import LoadChart from '../../components/LoadChart.vue'
    const week=ref(false)
  </script>
  <template>
    <main><h1>能耗概览</h1>
      <div class="toolbar"><button @click="week=!week">{{ week ? '按日查看':'按周查看' }}</button><span class="cover"></span></div>
      <div class="meters"><article v-for="item in ['生产','照明','动力']" :key="item">{{item}} {{week ? 840:120}} kWh</article></div>
      <LoadChart/>
    </main>
  </template>
  <style scoped>
    main {padding:16px} .toolbar {position:relative;display:inline-block}
    button {width:148px;height:42px}
    .meters {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding:12px 0}
    article {height:100px;background:#eff5ff;padding:10px}
    @media(min-width:1200px){.cover{position:absolute;inset:0;background:white;z-index:3}}
    @media(min-width:700px) and (max-width:900px){article:nth-child(2){transform:translateY(34px)}}
    @media(max-width:480px){.meters{width:660px}}
  </style>`,
  [chart]:`<script setup>
    import {ref,onMounted,onBeforeUnmount} from 'vue'
    import {init} from 'echarts'
    const plot=ref(null)
    let instance
    onMounted(()=>{
      instance=init(plot.value)
      instance.setOption({animation:false,xAxis:{type:'category',data:['周一','周二','周三']},
        yAxis:{type:'value'},series:[{type:'bar',data:[120,0,158]}]})
    })
    onBeforeUnmount(()=>instance?.dispose())
  </script>
  <template><section><h2>用电趋势</h2><div class="plot" ref="plot"></div></section></template>
  <style scoped>.plot{width:100%;height:240px}@media(max-width:480px){.plot{height:12px}}</style>`
};
export const fixed={
  [home]:broken[home].replace('position:absolute;inset:0;background:white;z-index:3','display:none')
    .replace('transform:translateY(34px)','transform:none').replace('width:660px','width:100%;grid-template-columns:1fr'),
  [chart]:broken[chart].replace('height:12px','height:220px')
};

// Resolve only the simulated engine from the supplied installation, never load a model configuration.
export async function visualTask(input,src=fileURLToPath(new URL('../src/',import.meta.url))) {
  const {runProjectEdit}=await import(pathToFileURL(join(src,'edit-engine.mjs')));
  const root=await mkdtemp(join(tmpdir(),'kf-visual-check-'));
  const repair=input.workspace?.repairFile;
  const generate=async request=>{
    if (request.stage==='dialogue') return request.dialogue.edit(input.message,request.dialogue.signal,goal);
    if (request.stage==='plan') return {intent:'edit',message:goal,
      tasks:[home,chart].map(file=>({file,kind:'patch',data:'none',points:[],instruction:'更新能耗展示'}))};
    assert.equal(request.stage,'patch');
    const file=request.file;
    assert.ok(Object.hasOwn(broken,file));
    if (repair) {
      assert.equal(file,repair);
      assert.equal(input.source,broken[file]);
      assert.ok(input.message.includes('保留原需求'));
      for (const hint of file===home ? ['1440','遮挡','768','错位','390','溢出'] : ['390','图表尺寸异常'])
        assert.ok(input.message.includes(hint),hint+' 应出现在测量反馈中，实际为 '+input.message);
    }
    return {changes:[{before:repair?broken[file]:project.files[file],after:repair?fixed[file]:broken[file]}]};
  };
  try {
    return await runProjectEdit({projectId:project.projectId,input,readProject:()=>project,directory:root,
      scope:['fixture',project.projectId],getGenerator:()=>generate,onDelta:()=>{},signal:new AbortController().signal});
  } finally {await rm(root,{recursive:true,force:true});}
}
// end
