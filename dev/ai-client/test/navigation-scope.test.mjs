// modified by jinlong.feng at 2026-12-12 智能客户端导航交互验收
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {navigationReviewScope} from '../../../devFront/src/ai-client/navigation-scope.js';

const layout = 'src/layouts/AppLayout.vue';
const registry = 'src/router/pages.js';
const home = 'src/views/home/HomePage.vue';
const device = 'src/views/device/DevicePage.vue';
const alarm = 'src/views/alarm/AlarmPage.vue';

function project(which = [], navigation) {
  const files = Object.fromEntries(['src/App.vue','src/main.js',registry,home,layout].map(file=>[file,
    readFileSync(new URL('../blank/application/'+file.slice(4),import.meta.url),'utf8')]));
  if (navigation !== undefined) files[layout] = navigation;
  for (const [id,title,path] of which) {
    const component = path.split('/').pop().slice(0,-4);
    files[path] = '<template><h1>'+title+'</h1></template>';
    files[registry] = "import "+component+" from '../"+path.slice(4)+"';\n"+
      files[registry].replace('\n];',"\n  { id: '"+id+"', title: '"+title+"', component: "+component+" },\n];");
  }
  return files;
}

const deviceRow = ['device','设备',device], alarmRow = ['alarm','告警',alarm];
function inspect(original,files,goal,supplements = [],tasks = []) {
  const changed = [...new Set([...Object.keys(original),...Object.keys(files)])].filter(file=>original[file] !== files[file]);
  return navigationReviewScope({files,original,changed,goal,supplements,tasks});
}

test('采用实际新增页面和最新底栏要求，对已登记菜单完整核对',()=>{
  const original = project(), files = project([deviceRow,alarmRow]);
  const review = inspect(original,files,'新增设备和告警页并接入顶部导航',['底部导航保留']);
  assert.equal(review.ownerFile,layout);
  assert.deepEqual(review.targets.map(page=>page.file),[device,alarm]);
  assert.equal(review.home.file,home);
  assert.equal(review.bottom,true);
  assert.equal(review.pages.length,3);
  assert.deepEqual(review.findings,[]);
  assert.equal(inspect(original,files,'保留底部导航',[{text:'改为顶部导航，底栏不需要'}]).bottom,false);
  assert.equal(inspect(original,files,'保留底部导航',['改成侧边导航']).bottom,false);
});

test('普通文案和 CSS 更改跳过导航验收，不因提到保留底栏而检查全工程',()=>{
  const original = project([deviceRow,alarmRow]);
  assert.equal(inspect(original,{...original,[home]:original[home].replace('首页','能源首页')},'调整标题，保持底部导航'),null);
  assert.equal(inspect(original,{...original,[layout]:original[layout].replace('8px','6px')},'底部导航按钮改颜色'),null);
  const existing = {'src/App.vue':'<template><h1>分类</h1></template>'};
  assert.equal(inspect(existing,{'src/App.vue':'<template><h1>所有分类</h1></template>'},'改标题'),null);
});

test('过滤的导航只核对公共入口，不强制详情路由出现在菜单',()=>{
  const nav = '<template><nav><button @click="$emit(\'navigate\', \'home\')">首页</button><button @click="$emit(\'navigate\', \'device\')">设备</button></nav></template>';
  const original = project([deviceRow],nav), files = project([deviceRow,alarmRow],nav);
  assert.equal(inspect(original,files,'新增告警页，只从设备详情进入'),null);
  const scope = inspect(original,files,'告警页也添加导航入口');
  assert.deepEqual(scope.targets.map(p=>p.id),['alarm']);
  assert.equal(scope.ownerFile,layout);
  const filtered = '<template><nav><button v-for="p in pages"><span v-if="p.menu">{{p.title}}</span></button></nav></template>';
  assert.equal(inspect(project([deviceRow],filtered),project([deviceRow,alarmRow],filtered),'新增详情页'),null);
});

test('原有公共控件消失时仍从旧稿取得应点的入口，错误登记归回登记文件',()=>{
  const original = project([deviceRow,alarmRow]);
  const candidate = {...original,[layout]:'<template><main><slot/></main></template>'};
  const stripped = inspect(original,candidate,'调整导航位置');
  assert.deepEqual(stripped.targets.map(p=>p.id),['device','alarm']);
  assert.equal(stripped.ownerFile,layout);
  const broken = {...original,[registry]:original[registry].replace("id: 'alarm'","id: 'device'")};
  assert.equal(inspect(original,broken,'调整导航').findings[0].file,registry);
  const missingPage = {...original,'src/views/user/UserPage.vue':'<template><h1>用户</h1></template>'};
  assert.equal(inspect(original,missingPage,'补齐用户页',[],[{role:'page',file:'src/views/user/UserPage.vue'}]).findings[0].file,registry);
});

test('只有新增加的公共页面进入默认范围，改共享导航处理器时覆盖已有入口',()=>{
  const original = project([deviceRow]), files=project([deviceRow,alarmRow]);
  assert.deepEqual(inspect(original,files,'增加告警页').targets.map(p=>p.id),['alarm']);
  const changedNav={...files,[layout]:files[layout].replace("item.id)","'home')")};
  assert.deepEqual(inspect(files,changedNav,'修复点击错跳').targets.map(p=>p.id),['device','alarm']);
});

test('模板未改时实际绑定的处理函数或调度器变化也要实点，卡片函数无关',()=>{
  const nav = `<script setup>
function openDevice(){ navigate('device') }
function changeCard(){ return 1 }
</script><template><nav><button @click="openDevice">设备</button><button>告警</button></nav></template>`;
  const original=project([deviceRow,alarmRow],nav);
  const handler={...original,[layout]:nav.replace("navigate('device')","navigate('alarm')")};
  assert.equal(inspect(original,handler,'分析按钮点了去错页').handlerFile,layout);
  assert.equal(inspect(original,{...original,[layout]:nav.replace('return 1','return 2')},'更新统计数字'),null);
  const dispatch='src/composables/usePageNavigation.js';
  original[dispatch]=readFileSync(new URL('../blank/application/composables/usePageNavigation.js',import.meta.url),'utf8');
  const changed={...original,[dispatch]:original[dispatch].replace('route.value = { id,',"route.value = { id:'alarm',")};
  const review=inspect(original,changed,'修复设备按钮');
  assert.equal(review.ownerFile,layout);
  assert.equal(review.handlerFile,dispatch);
  assert.equal(review.targets.length,2);
});

test('纯 CSS 删除顶部而要求保留底栏，修复恢复旧稿后仍能按冻结范围验收',()=>{
  const original=project([deviceRow,alarmRow]);
  const files={...original,[layout]:original[layout].replace('8px','6px')};
  assert.equal(inspect(original,files,'去掉顶部导航，底部导航保留').bottom,true);
  const review=navigationReviewScope({files:original, original, changed:[], goal:'修复点错页', force:true});
  assert.equal(review.ownerFile,layout);
  assert.deepEqual(review.targets.map(page=>page.id),['device','alarm']);
});
// end
