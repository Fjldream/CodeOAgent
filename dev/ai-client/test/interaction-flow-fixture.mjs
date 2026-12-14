// modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
// Development fixture. No KF connection, credentials, model endpoint or live commands.
export const list='src/views/devices/DevicesPage.vue',detail='src/views/detail/DetailPage.vue';
export const filters='src/components/FilterPanel.vue',summary='src/components/EnergySummary.vue';
export const goal='设备列表加分页，支持选择两台设备跨页传参看详情。支持区域和类型组合筛选，按本日、本周、本月联动显示电量和摘要。';
const checks=[
  {kind:'pagination',target:'下一页',back:'上一页',region:'设备清单',before:'北泵',expect:'西泵'},
  {kind:'drilldown',source:'devices',destination:'detail',key:'deviceId',target:'查看详情',back:'返回列表',region:'设备参数',
    samples:[{row:'北泵',value:'A1',expect:'北泵转速'},{row:'南泵',value:'B2',expect:'南泵转速'}]},
  {kind:'combined',region:'匹配设备',expect:'东区水泵',conditions:[
    {target:'所在区域',value:'东区',exclude:'西区水泵'},{target:'设备类型',value:'水泵',reset:'全部',exclude:'东区风机'}]},
  {kind:'linkage',regions:['电量','统计摘要'],states:[
    {target:'本日',expect:['12 kWh','今日汇总']},{target:'本周',expect:['80 kWh','周度汇总']},{target:'本月',expect:['360 kWh','月度汇总']}]},
];
export const review=[{file:list,checks:checks.slice(0,2)},{file:detail},{file:filters,checks:[checks[2]]},{file:summary,checks:[checks[3]]}]
  .map(item=>({...item,data:'none'}));
export const original={
  'src/main.js':"import {createApp} from 'vue';import App from './App.vue';createApp(App).mount('#app');",
  'src/App.vue':`<script setup>
    import {provide,ref} from 'vue'
    import {pages,defaultPageId} from './router/pages.js'
    const active=ref(defaultPageId), filters=ref({})
    provide('visit',(id,params={})=>{filters.value=params;active.value=id})
    </script><template><div><component :is="pages.find(page=>page.id===active).component" :filters="filters"/></div></template>`,
  'src/router/pages.js':`import Devices from '../views/devices/DevicesPage.vue'
    import Detail from '../views/detail/DetailPage.vue'
    export const defaultPageId='devices'
    export const pages=[{id:'devices',title:'设备清单',component:Devices},{id:'detail',title:'设备详情',component:Detail}]`,
  [list]:`<script setup>
    import FilterPanel from '../../components/FilterPanel.vue'
    import EnergySummary from '../../components/EnergySummary.vue'
    </script><template><main><h1>设备清单</h1><FilterPanel/><EnergySummary/></main></template>`,
  [detail]:'<template><main>详情</main></template>',
  [filters]:'<template><section>区域筛选</section></template>',
  [summary]:'<template><section>能耗统计</section></template>',
};
export const valid={
  [list]:`<script setup>
    import {ref,inject} from 'vue'
    import FilterPanel from '../../components/FilterPanel.vue'
    import EnergySummary from '../../components/EnergySummary.vue'
    const visit=inject('visit'), page=ref(1)
    const rows=[{id:'A1',name:'北泵'},{id:'B2',name:'南泵'},{id:'C3',name:'西泵'}]
    </script><template><main><h1>设备清单</h1>
      <ul aria-label="设备清单"><li v-for="row in rows.slice((page-1)*2,page*2)" :key="row.id">
        {{row.name}} <button @click="visit('detail',{deviceId:row.id})">查看详情</button></li></ul>
      <button :disabled="page===1" @click="page=1">上一页</button>
      <span aria-current="page">{{page}}</span>
      <button :disabled="page===2" @click="page=2">下一页</button>
      <FilterPanel/><EnergySummary/></main></template>`,
  [detail]:`<script setup>
    import {inject} from 'vue'
    const visit=inject('visit')
    defineProps({filters:Object})
    </script><template><main><h1>设备详情</h1>
      <section aria-label="设备参数">{{ filters.deviceId==='B2' ? '南泵转速' : '北泵转速' }}</section>
      <button @click="visit('devices')">返回列表</button></main></template>`,
  [filters]:`<script setup>
    import {ref} from 'vue'
    const area=ref(''),type=ref('全部'), items=['东区水泵','西区水泵','东区风机']
    </script><template><section><h2>组合筛选</h2>
      <input aria-label="所在区域" v-model="area">
      <select aria-label="设备类型" v-model="type"><option>全部</option><option>水泵</option></select>
      <p aria-label="匹配设备">{{items.filter(name=>name.includes(area) && (type==='全部' || name.includes(type))).join(' · ')}}</p>
    </section></template>`,
  [summary]:`<script setup>
    import {ref} from 'vue'
    const period=ref(0)
    </script><template><section><h2>能耗</h2>
      <button v-for="(name,i) in ['本日','本周','本月']" :key="i" @click="period=i">{{name}}</button>
      <p aria-label="电量">{{[12,80,360][period]}} kWh</p>
      <p aria-label="统计摘要">{{['今日汇总','周度汇总','月度汇总'][period]}}</p>
    </section></template>`,
};
export const faults=[
  {file:list,correct:'rows.slice((page-1)*2,page*2)',wrong:'rows.slice(0,2)',signature:'pagination/0/next',hint:'西泵'},
  {file:list,correct:'deviceId:row.id',wrong:"deviceId:'A1'",signature:'drilldown/1/parameter',hint:'filters.deviceId'},
  {file:detail,correct:"filters.deviceId==='B2'",wrong:'false',signature:'drilldown/1/detail',hint:'南泵转速'},
  {file:filters,correct:'name.includes(type)',wrong:'true',signature:'combined/2/add1',hint:'东区风机'},
  {file:summary,correct:"'月度汇总'][period]",wrong:"'月度汇总'][Math.min(1,period)]",signature:'linkage/3/state2-1',hint:'统计摘要'},
];
export const broken={...valid};
for (const {file,correct,wrong} of faults) broken[file]=broken[file].replace(correct,wrong);
export function fixOne(code,fault) {
  return code.replace(fault.wrong,fault.correct);
}
export async function generateFixture(generateWorkspaceEdit) {
  const paths=Object.keys(original);
  const input={file:list,source:original[list],paths,message:goal,history:[],
    workspace:{outline:paths.filter(file=>file!=='src/main.js').map(file=>({file,labels:[],uses:[],points:[]})),overrides:{}}};
  const project={template:2,name:'设备管理',files:original,bindings:{schema:2,variables:[],dataSources:[]}};
  return generateWorkspaceEdit(async request=>{
    if (request.stage==='plan') return {intent:'edit',message:'更新设备清单、详情、筛选和能耗统计。',
      tasks:review.map(task=>({...task,kind:'patch',instruction:'补齐指定交互',points:[]}))};
    if (!broken[request.file]) throw Error('改稿超出模拟任务范围');
    return {changes:[{before:original[request.file],after:broken[request.file]}]};
  },input,project);
}
// end
