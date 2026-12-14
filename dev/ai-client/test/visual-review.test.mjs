// modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import test from 'node:test';

const frontend = process.env.KF_WORKBENCH_URL;
const executablePath = process.env.KF_AI_CHROME;
const home = {id:'home',title:'首页',file:'src/views/home/HomePage.vue'};
const power = {id:'power',title:'能耗',file:'src/views/power/PowerPage.vue'};
const component = 'src/components/PowerCard.vue';
const registry = 'src/router/pages.js';
const dimensions = [[1440,900],[768,1024],[390,844]];

async function application() {
  const paths = ['App.vue','main.js','router/pages.js','layouts/AppLayout.vue','views/home/HomePage.vue',
    'composables/usePageNavigation.js','styles/base.css','styles/theme.css'];
  return Object.fromEntries(await Promise.all(paths.map(async path => [
    'src/'+path,await readFile(new URL('../blank/application/'+path,import.meta.url),'utf8')
  ])));
}

const cards = `<template><main class="meters">
  <article v-for="item in ['照明','空调','动力']" :key="item">{{item}} 120 kWh</article>
</main></template>
<style scoped>
.meters { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; padding:16px; }
article { background:white; padding:8px; height:110px; }
@media(min-width:700px) and (max-width:900px) { article:nth-child(2) { transform:translateY(36px); } }
</style>`;

const chart = `<script setup>
import {onMounted,onBeforeUnmount,ref} from 'vue';
import {init} from 'echarts';
const plot=ref(null);
let instance;
onMounted(()=>{
  instance=init(plot.value);
  instance.setOption({animation:false,xAxis:{type:'category',data:['一','二','三']},
    yAxis:{type:'value'},series:[{type:'bar',data:[12,0,18]}]});
});
onBeforeUnmount(()=>instance?.dispose());
</script>
<template><main><h1>近三日能耗</h1><div ref="plot" aria-label="能耗柱状图" class="plot"></div></main></template>
<style scoped>
.plot { width:100%; height:240px; }
@media(max-width:480px) { .plot { height:12px; } }
</style>`;

function expectProblem(report, page, kind, width, owner = page.file) {
  const problem = report.findings.find(issue=>issue.kind===kind);
  assert.ok(problem,JSON.stringify(report));
  assert.equal(problem.file,owner);
  assert.equal(problem.pageId,page.id);
  assert.ok(problem.signature.startsWith('visual/'+page.id+'/'+kind+'/'),problem.signature);
  assert.equal(problem.width,width);
  assert.equal(problem.height,dimensions.find(size=>size[0]===width)[1]);
  assert.ok(problem.message.includes(String(width)),problem.message);
  assert.ok(report.findings.every(issue=>issue.width===width),JSON.stringify(report.findings));
}

function expectPass(report, pages) {
  assert.deepEqual(report.findings,[]);
  const checked = report.receipt?.checked.map(({pageId,width,height})=>[pageId,width,height]);
  assert.deepEqual(checked?.sort(),pages.flatMap(page=>dimensions.map(size=>[page.id,...size])).sort());
  for (const [width] of dimensions) assert.ok(report.notes.join(' ').includes(String(width)),report.notes.join(' '));
}

test('用工作台隔离预览实测三种视口的视觉质量', {skip:!frontend || !executablePath,timeout:120000},async t=>{
  const {chromium} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath});
  t.after(()=>browser.close());
  const page = await browser.newPage();
  const target = new URL('/visual-review-test',frontend);
  const outside = [];
  await page.route('**/*',route=>{
    const url = new URL(route.request().url());
    if (url.href===target.href) return route.fulfill({contentType:'text/html;charset=utf-8',body:'<main>工作稿</main>'});
    if (url.origin!==target.origin || url.pathname.startsWith('/api/') || route.request().method()!=='GET') {
      outside.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(target.href);
  const files = await application();
  await page.evaluate(async ({files,home})=>{
    const {reviewVisualLayout} = await import('/src/ai-client/visual-review.js');
    window.inspectDraft = (updates,pages=[home],signal=new AbortController().signal) =>
      reviewVisualLayout({...files,...updates},{schema:2},{pages,changed:Object.keys(updates)},signal);
  },{files,home});
  const inspect = (updates,pages=[home])=>page.evaluate(({updates,pages})=>window.inspectDraft(updates,pages),{updates,pages});

  await t.test('桌面按钮被上层元素挡住，平板同排等高卡片偏移，手机内容不可见',async()=>{
    const blocked = await inspect({[home.file]:`<template><main>
      <h1>审批</h1><div class="action"><button>提交申请</button><div class="mask"></div></div>
      </main></template><style scoped>
      .action { position:relative; display:inline-block; }
      button { width:160px; height:44px; }
      @media(min-width:1200px) { .mask { position:absolute; inset:0; z-index:2; background:white; } }
      </style>`});
    expectProblem(blocked,home,'occlusion',1440);
    expectProblem(await inspect({[home.file]:cards}),home,'alignment',768);
    const empty = await inspect({[home.file]:`<template><main><h1>运行概况</h1></main></template>
      <style scoped>@media(max-width:480px) { h1 { display:none; } }</style>`});
    expectProblem(empty,home,'blank',390);
  });

  await t.test('第二页的手机溢出指向责任组件，修复后复核两页六个页面尺寸组合',async()=>{
    const updates = {
      [registry]:files[registry].replace('export const defaultPageId',
        "import PowerPage from '../views/power/PowerPage.vue';\nexport const defaultPageId")
        .replace('\n];',"\n  {id:'power',title:'能耗',component:PowerPage},\n];"),
      [power.file]:`<script setup>import PowerCard from '../../components/PowerCard.vue';</script>
        <template><main><h1>能耗</h1><PowerCard/></main></template>`,
      [component]:`<template><article class="metric">本月用电 123 kWh</article></template>
        <style scoped>.metric { width:620px; padding:20px; background:white; }</style>`,
    };
    const pages = [home,power];
    expectProblem(await inspect(updates,pages),power,'overflow',390,component);
    updates[component]=updates[component].replace('width:620px','width:100%; max-width:620px');
    expectPass(await inspect(updates,pages),pages);
    const hidden = {...updates,[power.file]:updates[power.file]+
      '<style scoped>@media(max-width:480px) { main { display:none; } }</style>'};
    expectProblem(await inspect(hidden,[power]),power,'blank',390);
  });

  await t.test('实装 ECharts 容器过矮时报告异常，响应式图表通过复测',async()=>{
    expectProblem(await inspect({[home.file]:chart}),home,'chart',390);
    expectPass(await inspect({[home.file]:chart.replace('height:12px','height:220px')}),[home]);
    const cropped = chart.replace('.plot { height:12px; }', '.plot :deep(canvas) { width:90px !important; }');
    expectProblem(await inspect({[home.file]:cropped}),home,'chart',390);
  });

  await t.test('手机文字裁剪、平板错位同时报告，诊断不带业务正文',async()=>{
    const clipped = cards.replace('</main>', '<p>隔离测试数据_区域A_设备单号_123456</p></main>')
      .replace('</style>',`.meters p { grid-column:1/-1; }
      @media(max-width:480px) { p { overflow:hidden; white-space:nowrap; width:60px; } }
      </style>`);
    const report = await inspect({[home.file]:clipped});
    assert.ok(report.findings.some(issue=>issue.kind==='overflow' && issue.width===390));
    assert.ok(report.findings.some(issue=>issue.kind==='alignment' && issue.width===768));
    assert.ok(report.findings.every(issue=>issue.width!==1440),JSON.stringify(report));
    assert.doesNotMatch(JSON.stringify(report),/隔离测试数据|设备单号/);
  });

  await t.test('表格局部横向滚动、可查阅省略文本、Element Plus 表单及长页面不误报',async()=>{
    const healthy = `<template><main>
        <h1>仪表清单</h1>
        <el-form><el-form-item label="站点"><el-input placeholder="筛选站点"/></el-form-item></el-form>
        <el-table :data="[{site:'一号站',value:'110 kWh',period:'12 月'}]">
          <el-table-column prop="site" label="站点" width="260"/>
          <el-table-column prop="period" label="统计时间" width="260"/>
          <el-table-column prop="value" label="总用量" width="260"/>
        </el-table>
        <section class="scroll"><table><tbody><tr><td>一号站</td><td>二号站</td></tr></tbody></table></section>
        <p title="水泵长时间运行时的电机温度">水泵长时间运行时的电机温度</p>
        <el-button type="primary">查看明细</el-button>
      </main></template><style scoped>
        main { padding:16px; min-height:1800px; }
        .scroll { overflow-x:auto; }
        table { min-width:1800px; }
        p { width:100px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      </style>`;
    expectPass(await inspect({[home.file]:healthy}),[home]);
  });

  await t.test('修正手机溢出后若平板出现错位，继续修复并重新检查全部宽度',async()=>{
    const rounds = await page.evaluate(async ({file,cards})=>{
      const {verifyWithRepairs} = await import('/src/ai-client/candidate-repair.js');
      const queue = [
        cards.replace('translateY(36px)','none').replace('display:grid','width:610px; display:grid'),
        cards,
        cards.replace('translateY(36px)','none'),
      ];
      const inspections = [], fixes = [];
      await verifyWithRepairs({
        signal:new AbortController().signal,
        checkCurrent(){},
        canRepair:path=>path===file,
        sourceFor:()=>queue[0],
        async inspect() {
          const report = await window.inspectDraft({[file]:queue[0]});
          inspections.push(report);
          return report.findings;
        },
        async repair(path,diagnosis) {
          fixes.push({path,diagnosis});
          if (queue.length<2) throw Error(diagnosis);
          queue.shift();
        }
      });
      return {inspections,fixes};
    },{file:home.file,cards});
    assert.equal(rounds.inspections.length,3);
    expectProblem(rounds.inspections[0],home,'overflow',390);
    expectProblem(rounds.inspections[1],home,'alignment',768);
    expectPass(rounds.inspections[2],[home]);
    assert.deepEqual(rounds.fixes.map(item=>item.path),[home.file,home.file]);
    assert.match(rounds.fixes[0].diagnosis,/390/);
    assert.match(rounds.fixes[1].diagnosis,/768/);
  });

  await t.test('父页面样式引起子组件溢出时只修父页面，保留未改组件中的旧问题',async()=>{
    const result = await page.evaluate(async ({files,file,component})=>{
      const {createVisualAcceptance} = await import('/src/ai-client/visual-acceptance.js');
      const source = `<script setup>import PowerCard from '../../components/PowerCard.vue';</script>
        <template><main class="panel"><h1>读数</h1><PowerCard/></main></template>`;
      const original = {...files,[file]:source,[component]:'<template><article class="metric">42 kWh</article></template>'};
      const changed = source+'<style scoped>.panel :deep(.metric) { width:620px; }</style>';
      const steps = [];
      const run = (review,input)=>review.inspect(input,[file],{schema:2},new AbortController().signal,
        (...step)=>steps.push(step[0]));
      const review = createVisualAcceptance({original});
      const newIssue = await run(review,{...original,[file]:changed});
      const repaired = await run(review,{...original,[file]:changed.replace('width:620px','max-width:620px')});
      const legacy = {...original,[component]:original[component]+'<style scoped>.metric { width:620px; }</style>'};
      const followup = createVisualAcceptance({original:legacy});
      const inherited = await run(followup,{...legacy,[file]:source.replace('读数','实时读数')});
      return {newIssue,repaired,inherited,notes:followup.notes,steps};
    },{files,file:home.file,component});
    expectProblem({findings:result.newIssue},home,'overflow',390);
    assert.equal(result.newIssue[0].owner,component);
    assert.deepEqual(result.repaired,[]);
    assert.deepEqual(result.inherited,[]);
    assert.match(result.notes.join(''),/原稿已有/);
    assert.ok(result.steps.includes('视觉验收未通过'));
  });

  await t.test('接回修复仍保留原验收目标，不能删除图表来消除尺寸异常',async()=>{
    const result = await page.evaluate(async ({files,file,chart})=>{
      const {createVisualAcceptance} = await import('/src/ai-client/visual-acceptance.js');
      const run = (review,source)=>review.inspect({...files,[file]:source},[file],{schema:2},
        new AbortController().signal,()=>{});
      const review = createVisualAcceptance({original:files});
      const first = await run(review,chart);
      const previous = structuredClone(review.expected);
      const resumed = createVisualAcceptance({original:files,previous});
      const removed = await run(resumed,'<template><main><h1>近三日能耗</h1></main></template>');
      const repaired = await run(resumed,chart.replace('height:12px','height:220px'));
      return {first,removed,repaired,notes:resumed.notes};
    },{files,file:home.file,chart});
    expectProblem({findings:result.first},home,'chart',390);
    assert.equal(result.removed[0]?.signature,result.first[0].signature);
    assert.match(result.removed[0].message,/图表.*消失/);
    assert.deepEqual(result.repaired,[]);
    assert.match(result.notes.join(''),/自动修复/);
  });

  await t.test('修复遮挡不能删除被挡住的按钮后仅留下另一个操作',async()=>{
    const result=await page.evaluate(async ({files,home})=>{
      const {createVisualAcceptance}=await import('/src/ai-client/visual-acceptance.js');
      const review=createVisualAcceptance({original:files});
      const inspect=source=>review.inspect({...files,[home.file]:source},[home.file],{schema:2},new AbortController().signal,()=>{});
      const content='<template><main><button>返回</button><div style="position:relative;width:120px">'+
        '<button style="width:120px;height:40px">查询</button><span style="position:absolute;inset:0;background:white"></span>'+
        '</div></main></template>';
      const first=await inspect(content);
      const removed=await inspect('<template><main><button>返回</button></main></template>');
      const fixed=await inspect(content.replace('position:absolute','display:none'));
      return {first,removed,fixed};
    },{files,home});
    assert.ok(result.first.some(item=>item.kind==='occlusion'));
    assert.match(result.removed[0].message,/操作控件消失/);
    assert.deepEqual(result.fixed,[]);
  });

  await t.test('只改变超出像素数仍按同一处问题计次，避免反复修复',async()=>{
    const result = await page.evaluate(async file=>{
      const {verifyWithRepairs} = await import('/src/ai-client/candidate-repair.js');
      let repairs = 0;
      const source = ()=>'<template><main style="width:'+(620-repairs*8)+'px">能耗</main></template>';
      const signatures = [];
      try {
        await verifyWithRepairs({
          signal:new AbortController().signal,
          checkCurrent(){},
          canRepair:path=>path===file,
          sourceFor:source,
          async inspect() {
            const {findings} = await window.inspectDraft({[file]:source()});
            signatures.push(findings[0]?.signature);
            return findings;
          },
          async repair() {
            if (++repairs>3) throw Error('超出同一处问题的修复次数');
          },
        });
      } catch (error) { return {repairs,signatures,message:error.message}; }
      throw Error('超宽问题仍在，验收却已通过');
    },home.file);
    assert.equal(result.repairs,3);
    assert.equal(result.signatures.length,4);
    assert.equal(new Set(result.signatures).size,1);
    assert.match(result.message,/同一问题已尝试修复 3 次/);
  });

  await t.test('停止验收时回收隔离预览',async()=>{
    const stopped = await page.evaluate(async()=>{
      const stop = new AbortController();
      const pending = window.inspectDraft({},undefined,stop.signal);
      stop.abort();
      return pending.then(()=>false,error=>error.name==='AbortError');
    });
    assert.equal(stopped,true);
  });
  assert.equal(await page.locator('iframe').count(),0);
  assert.deepEqual(outside,[]);
});
// end
