// modified by jinlong.feng at 2026-12-12 智能客户端导航交互验收
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';

const frontend = process.env.KF_WORKBENCH_URL;
const executablePath = process.env.KF_AI_CHROME;
test('导航实点验证目标页面、选中态、底栏与回程，报告实际负责导航的文件', {skip:!frontend || !executablePath}, async t => {
  const {chromium} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('**/navigation-test',route => route.fulfill({contentType:'text/html',body:'<main>工作稿</main>'}));
  await page.goto(new URL('/navigation-test',frontend).href);
  const outside = [];
  await page.route('https://navigation-unreachable.invalid/**',route => {
    outside.push(route.request().url()); return route.abort();
  });
  const results = await page.evaluate(async () => {
    const {reviewNavigation} = await import('/src/ai-client/navigation-review.js');
    const ownerFile = 'src/layouts/Navigation.vue';
    const pages = ['home','power','meter'].map((id,i) => ({id,file:'src/views/'+id+'.vue',title:['首页','能耗','仪表'][i]}));
    const [home,...targets] = pages;
    const template = `<script setup>
      import { ref } from 'vue';import Home from '../views/home.vue';import Power from '../views/power.vue';import Meter from '../views/meter.vue';
      const active=ref('home'),pages={home:Home,power:Power,meter:Meter};
      const items=[{id:'home',title:'首页'},{id:'power',title:'能耗'},{id:'meter',title:'仪表'}];
      function visit(id){setTimeout(()=>active.value=id,20)}
      </script><template><section>
        <button @click="active='meter'">能耗</button>
        <nav style="position:fixed;bottom:0;left:0;right:0;z-index:10">
        <button v-for="item in items" :key="item.id" :aria-current="active===item.id?'page':undefined"
          @click="visit(item.id)">{{ item.title }}</button></nav>
        <component :is="pages[active]"/>
      </section></template>`;
    const files={'src/main.js':"import App from './App.vue';import {createApp} from 'vue';createApp(App).mount('#app')",
      'src/App.vue':"<script setup>import Navigation from './layouts/Navigation.vue'</script><template><Navigation/></template>",
      ...Object.fromEntries(pages.map(p=>[p.file,'<template><main><h1>相同业务标题</h1></main></template>']))};
    const spec={home,targets,pages,bottom:true,ownerFile:'src/App.vue',registryFile:'src/router/pages.js',findings:[],notes:[]};
    const run=(source=template,options=spec,signal=new AbortController().signal)=>
      reviewNavigation({...files,[ownerFile]:source},{schema:2},options,signal);
    const valid=await run();
    const dual=await run(template.replace('<nav style=', '<nav><button v-for="item in items" @click="visit(items[0].id)">{{item.title}}</button></nav><nav style='));
    const icon=await run(template.replace('>{{ item.title }}</button></nav>', ' :title="item.title"><svg aria-hidden="true" width="18" height="18"></svg></button></nav>').replace('<section>', '<section style="min-height:1600px">'));
    const slash=await run(template.replace('<button v-for="item','<a :href="String.fromCharCode(47)+item.id" v-for="item').replace('{{ item.title }}</button>','{{ item.title }}</a>'));
    const onlyHome=await run(template,{...spec,targets:[]});
    const external=await run(template.replace('<button v-for="item', '<a href="https://navigation-unreachable.invalid/test" v-for="item').replace('{{ item.title }}</button>','{{ item.title }}</a>'));
    const handlerPath='src/composables/navigation.js';
    const wrongPage=await run(template.replace('visit(item.id)',"visit(item.id==='power'?'meter':item.id)"));
    const wrongHandler=await reviewNavigation({...files,[handlerPath]:'export {}',[ownerFile]:template.replace('visit(item.id)',"visit(item.id==='power'?'meter':item.id)")},{schema:2},{...spec,handlerFile:handlerPath},new AbortController().signal);
    const wrongCurrent=await run(template.replace("active===item.id","item.id==='home'"));
    const top=await run(template.replace('bottom:0','top:0'));
    const failedReturn=await run(template.replace('visit(item.id)',"visit(item.id==='home'?'power':item.id)"));
    const hidden=await run(template.replace(':key="item.id"',':key="item.id" v-show="item.id!==\'power\'"'));
    const overlay=await run(template.replace('</nav>','</nav><div style="position:fixed;inset:0;z-index:100"></div>'));
    const abort=new AbortController();
    const trial=run(template,spec,abort.signal);
    abort.abort();
    return {valid,dual,icon,slash,onlyHome,external,wrongPage,wrongHandler,wrongCurrent,top,failedReturn,hidden,overlay,stopped:await trial.then(()=>false,e=>e.name==='AbortError'),
      activePreview:document.querySelectorAll('iframe').length};
  });
  assert.deepEqual(results.valid.findings,[]);
  assert.deepEqual(results.dual.findings,[]);
  assert.deepEqual(results.icon.findings,[]);
  assert.deepEqual(results.slash.findings,[]);
  assert.deepEqual(results.onlyHome.findings,[]);
  assert.equal(results.onlyHome.receipt.returnedHome,false);
  assert.equal(results.wrongHandler.findings[0].file,'src/composables/navigation.js');
  assert.equal(results.wrongHandler.findings[0].signature,'navigation/power/destination');
  assert.equal(results.external.findings[0].signature,'navigation/power/action');
  assert.deepEqual(outside,[]);
  assert.deepEqual(results.valid.receipt.pages.map(p=>p.id),['power','meter']);
  assert.match(results.valid.notes.join(''),/「能耗」、?「仪表」.*选中态.*返回.*底部导航/);
  for(const name of ['wrongPage','wrongCurrent','top','failedReturn','hidden','overlay']) {
    assert.equal(results[name].findings[0]?.file,'src/layouts/Navigation.vue',JSON.stringify(results[name]));
    assert.equal(results[name].receipt,undefined);
  }
  assert.match(results.wrongPage.findings[0].message,/点击「能耗」.*实际显示「仪表」/);
  assert.match(results.failedReturn.findings[0].message,/点击「首页」.*实际显示「能耗」/);
  assert.match(results.wrongCurrent.findings[0].message,/选中/);
  assert.match(results.top.findings[0].message,/底部/);
  assert.match(results.hidden.findings[0].message,/找不到/);
  assert.match(results.overlay.findings[0].message,/不可点击/);
  assert.equal(results.activePreview,0);
  assert(results.stopped);
});

test('四页工程从规划范围实点到仅修导航，接回后仍保留全部验收目标', {skip:!frontend || !executablePath}, async t => {
  const paths = ['App.vue','main.js','router/pages.js','layouts/AppLayout.vue','views/home/HomePage.vue',
    'composables/usePageNavigation.js','styles/base.css','styles/theme.css'];
  const original = Object.fromEntries(await Promise.all(paths.map(async path => [
    'src/' + path, await readFile(new URL('../blank/application/' + path,import.meta.url),'utf8')
  ])));
  const {chromium} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('**/navigation-test',route => route.fulfill({contentType:'text/html',body:'<main>四页工程</main>'}));
  await page.goto(new URL('/navigation-test',frontend).href);
  const result = await page.evaluate(async original => {
    const {createNavigationAcceptance} = await import('/src/ai-client/navigation-acceptance.js');
    const registry = 'src/router/pages.js', layout = 'src/layouts/AppLayout.vue';
    const entries = [['device','设备'],['alarm','告警'],['analysis','分析'],['profile','用户']].map(([id,title]) => {
      const component = id[0].toUpperCase()+id.slice(1)+'Page';
      return {id,title,component,file:'src/views/'+id+'/'+component+'.vue'};
    });
    const pageFiles = Object.fromEntries(entries.map(({file,title}) => [file,'<template><main><h1>'+title+'</h1></main></template>']));
    const addedImports = entries.map(({file,component}) => 'import '+component+" from '../"+file.slice(4)+"';").join('\n');
    const addedRows = entries.map(({id,title,component}) => "  { id: '"+id+"', title: '"+title+"', component: "+component+" },").join('\n');
    const bottomLayout = original[layout].replace('.app-nav { display:', '.app-nav { position:fixed; left:0; right:0; bottom:0; z-index:5; display:');
    const broken = {...original,...pageFiles,
      [registry]:original[registry].replace('export const defaultPageId',addedImports+'\nexport const defaultPageId').replace('\n];','\n'+addedRows+'\n];'),
      [layout]:bottomLayout.replace("$emit('navigate', item.id)","$emit('navigate', item.id === 'analysis' ? 'alarm' : item.id)")
    };
    const repaired = {...broken,[layout]:bottomLayout};
    const goal = '新增设备、告警、分析、用户四个页面，都接入首页导航。';
    const supplements = ['保留底部导航栏'];
    const tasks = entries.map(({file}) => ({file,role:'page'}));
    const acceptance = createNavigationAcceptance({original,goal,supplements,tasks});
    const changed = [layout,registry,...Object.keys(pageFiles)];
    const steps = [];
    const inspect = (review,files) => review.inspect(files,changed,{schema:2},new AbortController().signal,(...step) => steps.push(step));
    const error = await inspect(acceptance,broken);
    const repairable = Object.keys(broken).filter(path => acceptance.canRepair(path));
    const checkpoint = structuredClone(acceptance.expected);
    const fixed = await inspect(acceptance,repaired);
    const fixedNotes = acceptance.notes;
    const resumed = createNavigationAcceptance({original,goal:'接回任务',previous:checkpoint});
    const removed = {...repaired,[registry]:repaired[registry].replace(/^.*\{ id: 'profile'.*\n/m,'')};
    const missing = await inspect(resumed,removed);
    const restored = await inspect(resumed,repaired);
    return {error,repairable,fixed,fixedNotes,missing,restored,resumedNotes:resumed.notes,
      actualChanges:Object.keys(repaired).filter(key=>repaired[key]!==broken[key]),steps:steps.map(step=>step[0]),layout,registry};
  },original);
  assert.equal(result.error[0]?.signature,'navigation/analysis/destination',JSON.stringify(result.error));
  assert.match(result.error[0].message,/实际显示「告警」/);
  assert.deepEqual(result.repairable,[result.layout]);
  assert.deepEqual(result.actualChanges,[result.layout]);
  assert.deepEqual(result.fixed,[]);
  assert.match(result.fixedNotes.join(''),/「设备」、「告警」、「分析」、「用户」.*选中态.*返回.*底部导航/);
  assert.ok(result.missing.some(issue => issue.signature==='navigation/profile/registry' && issue.file===result.registry),JSON.stringify(result.missing));
  assert.deepEqual(result.restored,[]);
  assert.deepEqual(result.resumedNotes,result.fixedNotes);
  assert.equal(result.steps.filter(label=>label==='导航验收结果').length,2);
});
// end
