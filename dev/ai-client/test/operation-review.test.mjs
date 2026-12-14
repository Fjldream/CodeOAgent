// modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {operationIntent} from '../../../devFront/src/ai-client/operation-intent.mjs';
import {verifyWithRepairs} from '../../../devFront/src/ai-client/candidate-repair.js';

test('读取客户和补充要求，保留按钮名称里的动词，不把普通点位或删除要求当成点击',()=>{
  const result=operationIntent('点位显示温度。查看详情后返回保留搜索和页码。点击「打开汇总」后显示「完成」。',
    ['客户答复：按下“打开汇总”按钮后改为显示“本日已结算”。','删除「昨日概览」按钮。']);
  assert.deepEqual(result.buttons,[{name:'打开汇总',expected:'本日已结算'}]);
  assert.deepEqual(result.required,['detail','return','filter','page','keepFilter','keepPage']);
  assert.deepEqual(operationIntent('点击查看统计后提示已完成').buttons,[{name:'查看统计',expected:'已完成'}]);
  assert.deepEqual(operationIntent('点位显示温度。按区域展示。按钮改成蓝色。').buttons,[]);
});

test('具名按钮与结果跨逗号仍关联，省略要求不进入操作清单',()=>{
  const result=operationIntent('省去查询、过滤和分页。增加“查阅依据”按钮，点击后显示“请核对日期”，再点“打开周报”提示“数据就绪”。');
  assert.deepEqual(result.buttons,[{name:'查阅依据',expected:'请核对日期'},{name:'打开周报',expected:'数据就绪'}]);
  assert.deepEqual(result.required,[]);
  assert.deepEqual(operationIntent('这里不用搜索、分页和明细。点“查看排班”按钮，按下显示“本日轮休”。').buttons,
    [{name:'查看排班',expected:'本日轮休'}]);
  assert.deepEqual(operationIntent('保留详情，返回时不要重置筛选和页码。').required,
    ['detail','return','filter','page','keepFilter','keepPage']);
});

test('带标点和动作词的按钮仍按整段文案识别，两句相邻操作各自核对结果',()=>{
  const result=operationIntent('提供“查看换乘地点”按钮，按下后提示“从站台，向左走”，再点一下“查阅站点说明”，请在屏幕写出“已到站，欢迎乘车”。');
  assert.deepEqual(result.buttons,[{name:'查看换乘地点',expected:'从站台，向左走'},{name:'查阅站点说明',expected:'已到站，欢迎乘车'}]);
  assert.deepEqual(operationIntent('点击「打开记录」后，底部应有「无新记录」。').buttons,[{name:'打开记录',expected:'无新记录'}]);
  assert.deepEqual(operationIntent('点击「打开记录」跳到「明细列表」。').buttons,[]);
  assert.deepEqual(operationIntent('点击「关闭」后不要显示「已确认」。').buttons,[]);
});

test('按钮名在动作之前也能查到指定文案，渲染控件可补充没有命令动词的要求',()=>{
  for (const goal of ['另加“查看场次”，点开显示“每周五晚”。','“查看场次”点开后显示“每周五晚”。','“查看场次”旁的结果应为“每周五晚”。']) {
    assert.deepEqual(operationIntent(goal).forControl('查看场次'),{name:'查看场次',expected:'每周五晚'});
  }
  assert.deepEqual(operationIntent('“查看场次”导航前往“日历”。').forControl('查看场次'),{name:'查看场次',expected:''});
});

test('同一项的证据变化最多修三次，下一项有自己的修复次数',async()=>{
  let attempts=0;
  await assert.rejects(verifyWithRepairs({signal:new AbortController().signal,checkCurrent(){},canRepair:()=>true,
    inspect:()=>[{file:'src/App.vue',message:'实际第 '+attempts+' 项不符',signature:'operation/home/'+(attempts<2?'detail':'return')}],
    repair:()=>{attempts++;}}),/已尝试修复 3 次/u);
  assert.equal(attempts,5);
});

const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
const url=process.env.KF_WORKBENCH_URL;
test('工作台候选稿验收与断点保护',{skip:!url || !process.env.KF_AI_CHROME,timeout:100000},async t=>{
  const browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('**/operation-test',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<main>原工程</main>'}));
  await page.goto(new URL('/operation-test',url).href);
  async function inspect(source,goal='',previous,abort=false) {
    return page.evaluate(async ({source,goal,previous,abort})=>{
      const {createOperationAcceptance}=await import('/src/ai-client/operation-review.js');
      const files={'src/main.js':"import {createApp} from 'vue';import App from './App.vue';createApp(App).mount('#app');",
        'src/App.vue':source};
      const acceptance=createOperationAcceptance({goal,previous});
      const control=new AbortController();
      const result=acceptance.inspect(files,['src/App.vue'],{},control.signal,()=>{});
      if (abort) control.abort();
      const findings=await result.catch(e=>{if(e.name==='AbortError') return ['stopped'];throw e;});
      return {findings,notes:acceptance.notes,expected:acceptance.expected,frames:document.querySelectorAll('iframe').length};
    },{source,goal,previous,abort});
  }
  const source='<script setup>import {ref} from "vue";const label=ref("")</script>'+
    '<template><main><button @click="label=\'合格\'">查看结论</button><p role="status">{{label}}</p></main></template>';
  const goal='点击「查看结论」后显示「合格」。';
  await t.test('漏报动作由真实控件触发，默认不点写入、外链和提交',async()=>{
    const result=await inspect(source.replace('</main>',
      '<button @click="label=\'操作\'">写入点位</button><a href="https://invalid.test/">查看手册</a><form><button>查看提交</button></form></main>'));
    assert.deepEqual(result.findings,[]);
    assert.equal(result.frames,0);
    assert.match(result.notes[0],/实测.*查看结论/u);
    assert.match(result.notes[1],/手动核对.*写入点位.*查看手册.*查看提交/u);
  });
  await t.test('只给结果文案时也按实际渲染出的控件核对，错文案必须修复',async()=>{
    const result=await inspect(source,'“查看结论”对应的结果应是“需进一步检查”。');
    assert.match(result.findings[0].message,/查看结论.*需进一步检查/u);
  });
  await t.test('不能把不合格视作合格，接回后删除失败按钮不能通过',async()=>{
    const failed=await inspect(source.replace("'合格'","'不合格'"),goal);
    assert.match(failed.findings[0].message,/查看结论.*未显示预期/u);
    const missing=await inspect('<template><main>无操作</main></template>','',failed.expected);
    assert.equal(missing.findings[0].signature,failed.findings[0].signature);
    const ok=await inspect(source,goal,failed.expected);
    assert.deepEqual(ok.findings,[]);
    assert.match(ok.notes[0],/显示「合格」/u);
  });
  await t.test('静态旧值、同名按钮不能冒充实际点击结果',async()=>{
    const old=await inspect(source.replace('ref("")','ref("合格")'),goal);
    assert.deepEqual(old.findings,[]);
    assert.match(old.notes.join(''),/手动核对.*已经存在/u);
    assert.doesNotMatch(old.notes.join(''),/已在模拟预览实测/u);
    const duplicate=await inspect(source.replace('</main>','<button>查看结论</button></main>'),goal);
    assert.match(duplicate.notes.join(''),/手动核对.*同名/u);
  });
  await t.test('停止核对清理临时窗口，原工程不变',async()=>{
    const result=await inspect(source,goal,undefined,true);
    assert.equal(result.frames,0);
    assert.deepEqual(result.findings,['stopped']);
    assert.equal(await page.locator('body').innerText(),'原工程');
  });
});
// end

// modified by jinlong.feng at 2026-12-14 智能客户端点选样式精确改稿
test('按钮文字可见性描述不生成点击目标，同句中真正的按钮仍须验收',()=>{
  const text='按钮字体看不到，鼠标放上去才能看到';
  assert.deepEqual(operationIntent(text).buttons,[]);
  assert.deepEqual(operationIntent('按钮的文字颜色与背景同色，只有悬停时显示').buttons,[]);
  assert.deepEqual(operationIntent(text+'，再点击「提交」按钮后显示「已保存」。').buttons,
    [{name:'提交',expected:'已保存'}]);
});
// end
