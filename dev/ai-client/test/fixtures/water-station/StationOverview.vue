<!-- modified by jinlong.feng at 2026-12-01 KF智能客户端开发态 -->
<script setup>
import PressureCard from '../components/PressureCard.vue';
import AlarmTable from '../components/AlarmTable.vue';
const readings = [540,543,548,554,557,561,564,572,575,582,586,591,596,603,610,615,620,614,608,601,595,590,586,582,580];
const x = (index) => 48 + 636 * index / (readings.length - 1);
const y = (value) => 162 - (value - 520) * 1.12;
const points = readings.map((value, index) => x(index) + ',' + y(value)).join(' ');
</script>
<template>
  <main data-kf-file="src/pages/StationOverview.vue" data-kf-label="供水站总览">
    <h1>供水站总览</h1>
    <div class="metrics">
      <PressureCard />
      <div class="metric" data-kf-file="src/pages/StationOverview.vue" data-kf-label="供水泵"><span>供水泵</span><strong class="green">运行中</strong></div>
      <div class="metric" data-kf-file="src/pages/StationOverview.vue" data-kf-label="当前报警"><span>当前报警</span><strong>0 <small>条</small></strong></div>
    </div>
    <section class="panel" data-kf-file="src/pages/StationOverview.vue" data-kf-label="出口压力趋势">
      <h2>出口压力趋势</h2><small>压力（kPa）</small>
      <svg viewBox="0 0 710 192" role="img" aria-label="模拟出口压力从 540 上升至 620 后回落到 580 千帕">
        <defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="#1d66ff" stop-opacity=".24"/><stop offset="1" stop-color="#1d66ff" stop-opacity=".03"/></linearGradient></defs>
        <g v-for="tick in [520,540,560,580,600,620,640]" :key="tick"><text x="39" :y="y(tick)+4" text-anchor="end">{{ tick }}</text><line x1="48" x2="684" :y1="y(tick)" :y2="y(tick)"/></g>
        <g v-for="(time,i) in ['10:00','10:10','10:20','10:30','10:40','10:50','11:00']" :key="time"><line :x1="x(i*4)" :x2="x(i*4)" y1="27" y2="162"/><text :x="x(i*4)" y="184" text-anchor="middle">{{ time }}</text></g>
        <polygon :points="'48,162 '+points+' 684,162'" fill="url(#area)"/>
        <line x1="48" x2="684" :y1="y(600)" :y2="y(600)" style="stroke:#e24a56;stroke-dasharray:5 4"/>
        <text x="679" :y="y(600)-6" text-anchor="end" style="fill:#bb3540">高限 600 kPa</text>
        <polyline :points="points" fill="none" stroke="#1454fa" stroke-width="2.5"/>
      </svg>
    </section>
    <AlarmTable />
  </main>
</template>
<style>
h1{font-size:23px;margin:2px 0 14px}h2{font-size:16px;margin:0 0 5px}
.metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
.metric,.panel{border:1px solid #d9e1ef;border-radius:7px;background:white;padding:12px;min-width:0}
.metric{display:grid;align-content:space-between;min-height:84px}.metric strong{font-size:29px}.metric small{font-size:14px}.green{color:#15904c}
.panel{margin-top:12px}.panel small,svg text{font-size:12px;color:#54647e;fill:#54647e}svg{display:block;width:100%}svg line{stroke:#e2e8f3}
table{border-collapse:collapse;width:100%;font-size:12px;text-align:left}td,th{padding:6px;border-bottom:1px solid #e2e8f3}th{background:#f1f4fa}
@media(max-width:580px){.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.pressure-card{grid-column:1/-1}.metrics>.metric:not(.pressure-card){display:flex;align-items:center;gap:6px;min-height:34px}.metric strong{font-size:17px}}
@media(max-width:420px){.metric,.panel{padding:7px}.metrics{gap:4px}.metric strong{font-size:21px}.metrics small{font-size:11px}}
</style>
<!-- end -->
