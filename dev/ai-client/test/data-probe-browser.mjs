// modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
const probe=await readFile(new URL('../../../devFront/src/ai-client/data-probe.js',import.meta.url),'utf8');

test('在隔离预览中读取可见数据',async t=>{
  const browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME});
  t.after(()=>browser.close());
  const context=await browser.newContext({offline:true});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  async function read(labels,markup) {
    const html='<script>'+probe+'</script><main id="app" data-kf-studio-file="src/App.vue">'+markup+'</main>';
    return page.evaluate(async ({html,labels})=>{
      const frame=document.createElement('iframe');
      frame.setAttribute('sandbox','allow-scripts');
      frame.style.cssText='width:1024px;height:768px;opacity:.001';
      const {port1,port2}=new MessageChannel();
      const received=new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('数据探针超时')),5000);
        port1.onmessage=({data})=>{clearTimeout(timer);resolve(data);};
      });
      frame.onload=()=>frame.contentWindow.postMessage({channel:'kf-data-review',labels},'*',[port2]);
      frame.srcdoc=html;
      document.body.appendChild(frame);
      try {return await received;}
      finally {port1.close();frame.remove();}
    },{html,labels});
  }
  await t.test('多层文本、负数、尾零、显式零值和每行独立的提示',async()=>{
    const {rows}=await read(['蒸汽流量','回水温度','余量'],`
      <div data-kf-studio-file="src/Steam.vue"><div><span>蒸汽</span><b>流量</b></div>
        <strong>1,205.60</strong><small>kg/h</small><em>超过计划</em></div>
      <ul><li><span>回水温度</span><b>−4.00</b><small>℃</small></li>
      <li><span>余量</span><span>0.00</span><span>t</span><span>补充</span></li></ul>`);
    assert.deepEqual(rows,[
      {label:'蒸汽流量',text:'蒸汽流量 1,205.60 kg/h 超过计划',file:'src/Steam.vue'},
      {label:'回水温度',text:'回水温度 −4.00 ℃',file:'src/App.vue'},
      {label:'余量',text:'余量 0.00 t 补充',file:'src/App.vue'},
    ]);
  });
  await t.test('按可见表头读取对应列单位，保留重复标签，区分其他名称',async()=>{
    const {rows}=await read(['耗电','总耗电','夜班'],`
      <div>总耗电 120.00 kWh</div><div>午间耗电 38 kWh</div>
      <table><thead><tr><th>班次</th><th>电量（kWh）</th><th>状态</th></tr></thead>
      <tbody><tr><td>夜班</td><td><span>64</span></td><td>到限</td></tr>
        <tr><td>夜班</td><td>56</td><td>正常</td></tr></tbody></table>`);
    assert.deepEqual(rows.map(row=>row.text),['总耗电 120.00 kWh','夜班 64 kWh 到限','夜班 56 kWh 正常']);
  });
  await t.test('不读取隐藏文本、图表、导航、不可见提示或后续项',async()=>{
    const {rows}=await read(['发货量'],`
      <nav>发货量 9</nav><div hidden>发货量 8</div><div style="opacity:0">发货量 7</div>
      <section style="display:none">发货量 6</section><div style="visibility:hidden">发货量 5</div>
      <div style="overflow:hidden;height:0">发货量 4</div><div _echarts_instance_="chart">发货量 3</div>
      <article>发货量（件）<span>2</span><i style="display:none">不足</i></article>
      <article>其他数量 22 件 需要补充</article>`);
    assert.deepEqual(rows.map(row=>row.text),['发货量 2 件']);
  });
  await t.test('普通行内文本、含符号标签与后续更新',async()=>{
    const {rows}=await read(['A+区','B(1)区'],`
      <p id="stats">A+区 9.99 kg，B(1)区 3.00 kg</p>
      <script>setTimeout(()=>document.getElementById('stats').textContent='A+区 2.50 kg，B(1)区 3.00 kg',185)</script>`);
    assert.deepEqual(rows.map(row=>row.text),['A+区 2.50 kg','B(1)区 3.00 kg']);
  });
  await t.test('不借用邻项读数，识别定义列表和被拆分的负数',async()=>{
    const {rows}=await read(['室温','余料','净重'],`
      <section><h2>室温</h2><p>相对湿度 65 %</p></section>
      <dl><dt>余料</dt><dd>暂无数据</dd><dt>原料</dt><dd>10 t</dd></dl>
      <div>净重 <span>-</span><b>10</b><em>.50</em> kg</div>`);
    assert.deepEqual(rows.map(row=>row.text),['余料 暂无数据','净重 -10.50 kg']);
  });
  await t.test('持续变化和超限时返回待核对，不提交不稳定值',async()=>{
    const moving=await read(['线速'],'<p>线速 <b id="v">1</b> m/s</p><script>setInterval(()=>document.getElementById("v").textContent=Date.now(),20)</script>');
    assert.deepEqual(moving.rows,[]);
    assert.match(moving.manual,/变化/u);
    const oversized=await read(['名称'.repeat(60)],'<p>名称 1</p>');
    assert.match(oversized.manual,/过多/u);
  });
  assert.deepEqual(errors,[]);
});
// end
