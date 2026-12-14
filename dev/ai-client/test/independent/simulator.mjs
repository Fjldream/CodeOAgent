// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
// Deterministic model protocol double. It never reads a verdict, a test assertion or a live model setting.
const home='src/views/home/HomePage.vue';
const registry='src/router/pages.js';
const pageFile=index=>'src/views/details/Detail'+(index+1)+'.vue';
const literal=value=>JSON.stringify(value).replaceAll('<','\\u003c');

function pages(item) {
  if (item.kind==='long') return item.items;
  if (item.kind==='multi') return ['详情'];
  return [];
}

function interactionChecks({items,keyword}) {
  return [
    {kind:'combined',region:'业务明细',expect:items[2],conditions:[
      {target:'关键词',value:keyword,exclude:items[1]},
      {target:'状态',value:'待核',reset:'全部',exclude:items[0]},
    ]},
    {kind:'dialog',target:'详情',row:items[2],expect:items[2],close:'关闭'},
  ];
}

function plan(item,message) {
  const tasks=[{kind:'patch',file:home,data:'none',instruction:message}];
  if (item.kind==='interaction') tasks[0].checks=interactionChecks(item);
  const titles=pages(item);
  for (const [index,title] of titles.entries())
    tasks.push({kind:'create',role:'page',file:pageFile(index),data:'none',instruction:'新增'+title+'详情视图，保留返回操作。'});
  if (titles.length) tasks.push({kind:'patch',file:registry,data:'none',instruction:'将详情登记到页面导航，保留首页。'});
  return {intent:'edit',message,tasks};
}

function register(item) {
  const labels=pages(item);
  const imports=labels.map((_,i)=>"import Detail"+(i+1)+" from '../"+pageFile(i).slice(4)+"';");
  const entries=labels.map((title,i)=>"  { id: 'detail"+(i+1)+"', title: "+literal(title)+", component: Detail"+(i+1)+" },");
  return {changes:[
    {before:'export const defaultPageId',after:imports.join('\n')+'\n\nexport const defaultPageId'},
    {before:'component: HomePage },',after:'component: HomePage },\n'+entries.join('\n')},
  ]};
}

const chartSetup=`
import {onMounted,onBeforeUnmount} from 'vue';
import * as echarts from 'echarts';
const graph=ref();
let chart,observer;
onMounted(()=>{
  chart=echarts.init(graph.value);
  chart.setOption({
    animation:false,
    grid:{left:10,right:18,bottom:8,top:20,containLabel:true},
    xAxis:{type:'category',data:times},
    yAxis:{type:'value',scale:true},
    series:[{name:metric,type:'line',data:readings,symbolSize:7,lineStyle:{width:3}}],
    tooltip:{trigger:'axis'}
  });
  observer=new ResizeObserver(()=>chart?.resize());
  observer.observe(graph.value);
});
onBeforeUnmount(()=>{
  observer?.disconnect();
  chart?.dispose();
  chart=undefined;
});`;
const trend=`
    <section class="history" aria-label="三时段趋势">
      <h2>{{ metric }}趋势 · {{ unit }}</h2>
      <div class="trend" ref="graph"></div>
      <div class="readings">
        <span v-for="(time,i) in times" :key="time">{{ time }}　{{ readings[i] }} {{ unit }}</span>
      </div>
    </section>`;

const filtering=`
const term=ref('');
const status=ref('全部');
const selected=ref(null);
const visible=computed(()=>rows.value.filter(row=>row.name.includes(term.value.trim()) &&
  (status.value==='全部' || row.state===status.value)));
function reset() {
  term.value='';
  status.value='全部';
}`;
const filters=`
    <div class="tools">
      <input type="search" v-model="term" aria-label="关键词" placeholder="关键词">
      <select aria-label="状态" v-model="status">
        <option>全部</option>
        <option>正常</option>
        <option>待核</option>
      </select>
      <el-button @click="reset">重置</el-button>
    </div>`;
const details=`
    <div class="shade" v-if="selected" @click.self="selected=null">
      <section class="modal" role="dialog" aria-modal="true" aria-label="记录详情">
        <h2>{{ selected.name }}</h2>
        <p>{{ selected.amount }} {{ unit }} · {{ selected.state }}</p>
        <el-button type="primary" @click="selected=null">关闭</el-button>
      </section>
    </div>`;

const alarmSetup=`
const role=ref('只读');
function acknowledge(row) {
  if (role.value==='可确认' && !row.acknowledged) row.acknowledged=true;
}`;
const roles=`
    <div class="tools">
      模拟角色
      <select v-model="role" aria-label="角色"><option>只读</option><option>可确认</option></select>
    </div>`;
const acknowledge=`
          <span class="state">{{ row.acknowledged ? '已确认' : '未确认' }}</span>
          <el-button :disabled="role!=='可确认' || row.acknowledged" @click="acknowledge(row)">确认</el-button>`;

const styles=`
main { max-width: 1120px; margin: auto; padding: clamp(12px,3vw,36px); overflow-wrap: anywhere }
header,.tools,.readings,.record,.measure { display:flex; align-items:center; gap:10px; flex-wrap: wrap }
header,.readings { justify-content:space-between }
header { margin-bottom:20px }
h1,h2 { margin:0; font-weight:600 }
h1 { font-size:clamp(20px,3vw,28px) }
h2 { font-size:18px }
.badge,.state { color:#245aa5; background:#eaf2fe; border-radius:5px; padding:3px 8px; font-size:14px }
.summary,.records,.history,.modal { background:white; padding:clamp(14px,2vw,24px); border-radius:12px }
.summary { display:flex; flex-direction:column; justify-content:center; background:var(--accent); color:var(--ink); gap:8px }
.metric-value { font-size:clamp(24px,4vw,40px); line-height:1.2 }
.value,.metric-value,.readings { font-variant-numeric:tabular-nums }
.panels { display:grid; grid-template-columns:minmax(0,1fr); gap:16px }
.records { padding-block:6px; border:1px solid var(--app-border) }
.record { padding-block:14px }
.record + .record { border-top:1px solid var(--app-border) }
.name { flex:1 1 120px }
.quantity { display:inline-flex; gap:6px; align-items:baseline }
.unit { font-size:14px }
.tools { margin-top:16px }
.tools input,.tools select { box-sizing:border-box; max-width:100%; height:34px; border:1px solid var(--app-border); border-radius:6px; background:white; padding:4px 10px; color:inherit; font:inherit }
.history { margin-top:16px }
.trend { width:100%; height:230px }
.readings { padding-top:8px; color:#40546c; font-size:14px }
.shade { position:fixed; inset:0; display:grid; place-items:center; z-index:30; background:rgba(20,39,58,.28) }
.modal { width:min(380px,92vw); box-shadow:0 12px 28px #1a31431f }
@media(min-width:550px) {
  .left { grid-template-columns:minmax(0,2fr) minmax(0,3fr) }
  .right { grid-template-columns:minmax(0,3fr) minmax(0,2fr) }
  .right .summary { grid-column:2; grid-row:1 }
}
@media(max-width:480px) {
  .name { flex-basis:100% }
  .record { gap:8px }
  .quantity { margin-right:auto }
}`;

function ink(accent) {
  const channels=accent.slice(1).match(/../g).map(hex=>Number.parseInt(hex,16)/255);
  const [r,g,b]=channels.map(c=>c<=0.04045 ? c/12.92 : ((c+0.055)/1.055)**2.4);
  return 0.2126*r+0.7152*g+0.0722*b>0.18 ? '#071426' : '#ffffff';
}

function pageSource(item,{followup=false,detail}={}) {
  const secondary=detail!==undefined;
  const single=secondary && item.kind==='long';
  const interaction=item.kind==='interaction';
  const alarm=item.kind==='alarm';
  const history=item.kind==='trend';
  const title=single ? item.items[detail] : item.title+(secondary?'详情':'');
  const amounts=followup ? item.afterValues : item.values;
  const rows=item.items.map((name,i)=>({name,amount:amounts[i],
    ...(interaction && {state:i===2?'待核':'正常'}),...(alarm && {acknowledged:false}),
  })).filter((_,i)=>!single || i===detail);
  const total=single ? amounts[detail] : followup ? item.after : item.value;
  const accent=item.accent || '#1851a9';
  const layout=item.layout || ((interaction || alarm) ? 'stack' : 'left');
  return `<script setup>
import {ref${interaction?',computed':''}} from 'vue';
${secondary ? "import {usePageNavigation} from '../../composables/usePageNavigation.js';\nconst {navigate}=usePageNavigation();" : ''}
defineProps({filters:Object});
const title=${literal(title)};
const metric=${literal(item.metric)};
const unit=${literal(item.unit)};
const total=${total};
const rows=ref(${literal(rows)});
${history ? "const times=['08:00','12:00','16:00'];\nconst readings="+literal(item.series)+";"+chartSetup : ''}
${interaction ? filtering : alarm ? alarmSetup : ''}
</script>

<template>
  <main style="--accent:${accent};--ink:${ink(accent)}">
    <header>
      <h1>{{ title }}</h1>
      <span class="badge">模拟数据</span>
    </header>
    <div class="panels ${layout}">
      <section class="summary">
        <span class="metric-label">{{ metric }}</span>
        <div class="measure"><strong class="metric-value">{{ total }}</strong><span class="unit">{{ unit }}</span></div>
      </section>${interaction ? filters : alarm ? roles : ''}
      <section class="records" aria-label="业务明细">
        <article class="record" v-for="row in ${interaction?'visible':'rows'}" :key="row.name">
          <span class="name">{{ row.name }}</span>
          <span class="quantity"><strong class="value">{{ row.amount }}</strong><span class="unit">{{ unit }}</span></span>${alarm ? acknowledge : interaction ? `
          <span class="state">{{ row.state }}</span>
          <el-button @click="selected=row">详情</el-button>` : ''}
        </article>${interaction ? '\n        <p v-if="!visible.length">没有匹配的记录</p>' : ''}
      </section>
    </div>${interaction ? details : history ? trend : secondary ? `
    <div class="tools"><el-button @click="navigate('home')">返回</el-button></div>` : ''}
  </main>
</template>

<style scoped>${styles}
</style>
`;
}

export function modelFor(item) {
  const calls=[];
  let limited=false;
  let followup=false;
  const summary=()=>followup ? '我会更新'+item.metric+'和明细，保留原页面布局。' :
    '我会制作'+item.title+'页面，显示'+item.metric+'和明细'+(pages(item).length?'，并接入详情导航。':'。');
  const generate=async request=>{
    const {stage,file,source,dialogue,referenceImage}=request;
    const call={stage,file,reference:Boolean(referenceImage)};
    calls.push(call);
    if (item.kind==='long' && file===pageFile(1) && stage==='create' && !limited) {
      limited=true;
      call.limited=true;
      throw Object.assign(Error('模拟任务限流'),{status:429,taskPause:'rate-limit',retryAfterSeconds:1});
    }
    call.receipt=item.id+'-'+calls.length;
    call.tokens=100;
    await request.onUsage?.({id:call.receipt,tokens:{input:50,output:20,reasoning:10,cache:{read:15,write:5}},reason:'stop'});
    if (stage==='dialogue') {
      const message=dialogue.input.message;
      if (item.kind==='turn') followup=message.includes(item.followup);
      if (item.kind==='image' && !referenceImage) throw Error('模拟模型未收到参考图');
      return dialogue.edit(message,dialogue.signal,summary());
    }
    if (stage==='plan') return plan(item,summary());
    if (stage==='patch' && file===registry) return register(item);
    if (stage==='patch' && file===home) {
      if (followup) {
        const previous=pageSource(item);
        if (!source.includes(previous.trim())) throw Error('未收到首轮页面内容');
        return {changes:[
          {before:'const total='+item.value+';',after:'const total='+item.after+';'},
          {before:'const rows=ref('+literal(item.items.map((name,i)=>({name,amount:item.values[i]})))+');',
            after:'const rows=ref('+literal(item.items.map((name,i)=>({name,amount:item.afterValues[i]})))+');'},
        ]};
      }
      return {changes:[{before:source,after:pageSource(item)}]};
    }
    const detail=pages(item).findIndex((_,index)=>pageFile(index)===file);
    if (stage==='create' && detail>=0) return {source:pageSource(item,{detail})};
    throw Error('脚本模拟模型没有适用的回包 '+[stage,file].join(' '));
  };
  generate.calls=calls;
  return generate;
}
// end
