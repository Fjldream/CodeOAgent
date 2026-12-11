// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createStore, verifiedRelease} from '../src/project-store.mjs';
import {createNativePublication} from '../center/native-publication.mjs';
import {glbPrefix, modelSummary, readGlb} from '../src/glb-model.mjs';
import {generateWorkspaceEdit} from '../src/workspace-edit.mjs';
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
import {changeSourceTree,projectModelReferences} from '../../../devFront/src/ai-client/source-tree.js';
import {sceneContext} from '../src/scene-context.mjs';
// end

const modelPath = 'src/assets/循环泵 V1.glb';
const home = 'src/views/home/HomePage.vue';
function pumpFile(mutate = () => {}) {
  const positions = new Float32Array([-1,-1,-1,1,-1,-1,1,1,-1,-1,1,-1,-1,-1,1,1,-1,1,1,1,1,-1,1,1]);
  const indices = new Uint16Array([0,2,1,0,3,2,4,5,6,4,6,7,4,7,3,4,3,0,1,2,6,1,6,5,3,7,6,3,6,2,0,1,5,0,5,4]);
  const texture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC','base64');
  const textureOffset = positions.byteLength + indices.byteLength;
  const binary = Buffer.alloc(Math.ceil((textureOffset + texture.length)/4)*4);
  Buffer.from(positions.buffer).copy(binary);
  Buffer.from(indices.buffer).copy(binary,positions.byteLength);
  texture.copy(binary,textureOffset);
  const doc = {asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'电机',mesh:0}],
    buffers:[{byteLength:binary.length}],bufferViews:[{buffer:0,byteLength:positions.byteLength},{buffer:0,byteOffset:positions.byteLength,byteLength:indices.byteLength}],
    accessors:[{bufferView:0,componentType:5126,count:8,type:'VEC3',min:[-1,-1,-1],max:[1,1,1]},
      {bufferView:1,componentType:5123,count:indices.length,type:'SCALAR'}], meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}]};
  doc.bufferViews.push({buffer:0,byteOffset:textureOffset,byteLength:texture.length});
  doc.images = [{bufferView:2,mimeType:'image/png'}];
  doc.textures = [{source:0}];
  doc.materials = [{pbrMetallicRoughness:{baseColorTexture:{index:0}}}];
  doc.meshes[0].primitives[0].material = 0;
  mutate(doc);
  const json = Buffer.from(JSON.stringify(doc));
  const length = Math.ceil(json.length/4)*4;
  const bytes = Buffer.alloc(28+length+binary.length,32);
  for (const [offset,value] of [[0,0x46546c67],[4,2],[8,bytes.length],[12,length],[16,0x4e4f534a],[20+length,binary.length],[24+length,0x004e4942]])
    bytes.writeUInt32LE(value,offset);
  json.copy(bytes,20);
  binary.copy(bytes,28+length);
  return bytes;
}
const source = `<script setup>
import {ref,computed} from 'vue'
import {Scene3D} from '@kf/scene3d'
import {usePoint,isGoodQuality} from '@kf/client'
import pump from '../../assets/循环泵 V1.glb'
const picked = ref(null)
const reading = usePoint('液位')
const level = computed(() => reading.value && isGoodQuality(reading.value.quality) ? reading.value.value / 100 : null)
const objects = computed(()=>[
  {id:'left',type:'cylinder',label:'左水箱',position:[-2,0,0],size:[1.4,2,1.4],fill:level.value,color:'#126bbb'},
  {id:'pump',type:'model',label:'循环泵',src:pump,size:[.65,.65,.65],parts:{0:{color:'#bb2525'}}},
  {id:'right',type:'box',label:'右水箱',position:[2,0,0],size:[1.4,2,1.4],color:'#548561'}
])
</script>
<template><Scene3D :objects="objects" @select="picked=$event" label="工艺场景" />
<output>{{picked?.name || picked?.label}}</output><span id="level">{{level ?? '未知'}}</span></template>`;
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
test('三维模型按路径追踪多个页面、区分直接引用并保留本轮选择', () => {
  const device = 'src/components/Pump.vue';
  const second = 'src/pages/Monitor.vue';
  const files = {
    [home]: '<script setup>import Pump from "@/components/Pump.vue"</script><template><Pump/></template>',
    [second]: '<script setup>import Pump from "../components/Pump.vue"</script><template><Pump/></template>',
    [device]: '<script setup>import pump from "../assets/循环泵 V1.glb"</script><template><div/></template>',
    [modelPath]: 'binary'
  };
  const references = projectModelReferences(files)(modelPath);
  assert.deepEqual(references.pages,[second,home]);
  assert.deepEqual(references.direct,[device]);
  assert.deepEqual(references.unreadable,[]);
  const conversation = {modelPath, sceneSelection:{id:'pump-2',node:0,name:'电机'}};
  const context = sceneContext({conversation,paths:Object.keys(files)});
  assert.equal(context.modelPath, modelPath);
  assert.equal(context.selected.id,'pump-2');
  assert.equal(sceneContext({conversation:{modelPath},paths:[home]}),undefined);
});
test('GLB 读入草稿、自然语言改稿、三维预览和正式发布构建',async t => {
// end
  const root = await mkdtemp(join(tmpdir(),'kf-scene-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const model = pumpFile(), encoded = glbPrefix + model.toString('base64');
  const summary = modelSummary(modelPath,encoded);
  assert.deepEqual(summary.parts,[{index:0,name:'电机'}]);
  assert.throws(()=>readGlb(model.subarray(0,32)),/有效/);
  assert.throws(()=>readGlb(pumpFile(doc=>doc.images=[{uri:'external.png'}])),/外部/);
  assert.throws(()=>readGlb(pumpFile(doc=>doc.extensionsRequired=['KHR_draco_mesh_compression'])),/解码/);
  const actor = {tenant:'tenant',userId:'18'}, id = 'test-project', sdbRoot = join(root,'sdb');
  const native = join(sdbRoot,actor.tenant,'kingaiclient',id);
  await mkdir(native,{recursive:true});
  await writeFile(join(native,'project.json'),JSON.stringify({guid:id,createBy:18}));
  const store = createStore(join(root,'drafts'));
  const draft = store.create(actor.tenant,id,'三维验收',{schema:2,pressure:null,alarm:null},'default','18',2,'',true);
  const original = store.read(actor.tenant,id);
  const basePage = original.files[home];
  const withModel = {...original, files:{...original.files,[modelPath]:encoded}};
  const request = {message:'搭两个水箱，中间放我上传的循环泵，点电机看详情', file:home,source:basePage,paths:Object.keys(withModel.files),selection:'',history:[],
    workspace:{outline:[{file:home,labels:[],uses:[],points:[]}],overrides:{},sceneModels:[summary]}};
  const response = await generateWorkspaceEdit(async req=>{
    assert.deepEqual(req.sceneContext.models,[{path:modelPath,parts:summary.parts}]);
    assert(!JSON.stringify(req).includes(encoded));
    if (req.stage==='plan') return {intent:'edit',message:'放置两个水箱和泵模型。',tasks:[{file:home,kind:'patch',instruction:'搭建三维工艺场景',data:'none',points:[]}]};
    return {message:'已创建场景',changes:[{before:basePage,after:source}]};
  },request,withModel);
  assert.equal(response.updated[home],source);
  const files = {...withModel.files,...response.updated};
  const saved = store.save(actor.tenant,id,draft.revision,{files});
  assert.deepEqual(await readFile(join(store.open(actor.tenant,id).draftPath,modelPath)),model);
  assert.equal(store.read(actor.tenant,id).files[modelPath],encoded);
  const contextOnly = store.read(actor.tenant,id,{sourceOnly:true});
  assert.equal(contextOnly.files[modelPath],null);
  assert.equal(contextOnly.files[home],source);
  const moved = changeSourceTree(files,[],'rename',modelPath,'泵.glb');
  assert.match(moved.files[home],/assets\/泵\.glb/);
  assert.equal(moved.files['src/assets/泵.glb'],encoded);
  const installed = join(root,'exe');
  execFileSync(process.execPath,[fileURLToPath(new URL('../center/install-development.mjs',import.meta.url)),installed]);
  const compiler = createRequire(import.meta.url)(join(installed,'center/compiler.cjs'));
  assert(!compiler.buildPreviewDocument(original.files,0,original.bindings).html.includes('GLTFLoader'));
  const preview = compiler.buildPreviewDocument(files,1,original.bindings);
  assert.deepEqual(preview.issues,[]);
  assert(preview.html.includes(encoded));
  const {buildCenterClient} = await import(pathToFileURL(join(installed,'center/build.mjs')));
  const publication = createNativePublication({sdbRoot,solution:{GUID:'test',solutionName:'验收'},sources:async()=>({schema:1,variables:[]}), register:async()=>{}});
  const released = await publication.publish(store,actor,id,saved.revision,buildCenterClient,()=>{});
  const releaseDir = join(native,released.releaseId,'project/release');
  assert.equal(verifiedRelease(releaseDir).releaseId,released.releaseId);
  const html = await readFile(join(releaseDir,'site/index.html'),'utf8');
  assert(html.includes(encoded));
  const {buildClient} = await import('../src/build.mjs');
  await buildClient(store.open(actor.tenant,id).draftPath,join(root,'local-site'));
  await t.test('浏览器离线渲染、拾取 GLB 部件、液位更新、缩放复位和窄屏', {skip:!process.env.KF_AI_CHROME}, async () => {
    const {chromium} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
    const browser = await chromium.launch({executablePath:process.env.KF_AI_CHROME,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    try {
      const page = await browser.newPage({viewport:{width:760,height:540}});
      // modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
      page.setDefaultTimeout(15000);
      // end
      const errors = [], requests = [];
      page.on('pageerror',cause=>errors.push(cause.message));
      page.on('console',msg=>{ if (msg.type()==='error') errors.push(msg.text()); });
      // Exercise the production file-input handler with a real browser File.
      const frontend = createRequire(new URL('../../../devFront/package.json',import.meta.url));
      const vite = await import(pathToFileURL(frontend.resolve('vite')).href.replace('/index.cjs','/dist/node/index.js'));
      const vue = frontend('@vitejs/plugin-vue');
      const uploader = fileURLToPath(new URL('../../../devFront/src/components/StudioFileTree.vue',import.meta.url));
      const uploaderEntry = join(root,'upload-entry.js');
      await writeFile(uploaderEntry, `import {createApp,h} from 'vue';import Tree from ${JSON.stringify(uploader)};
        createApp({render:()=>h(Tree,{allowImport:true,files:{},initialFolders:[],bindings:{},onImport:batch=>window.uploaded=batch})}).mount('#uploader')`);
      const bundle = await vite.build({configFile:false,root,envFile:false,logLevel:'silent',plugins:[vue()],define:{'process.env.NODE_ENV':'"production"'},
        resolve:{alias:{vue:frontend.resolve('vue/dist/vue.runtime.esm-bundler.js')}},
        build:{write:false,lib:{entry:uploaderEntry,name:'upload',formats:['iife']},rollupOptions:{output:{inlineDynamicImports:true}}}});
      await page.setContent('<div id="uploader"></div>');
      await page.addScriptTag({content:bundle[0].output.find(asset=>asset.type==='chunk').code});
      const upload = page.getByLabel('选择工程资源');
      assert.match(await upload.getAttribute('accept'),/\.glb/);
      await upload.setInputFiles({name:'循环泵 V1.GLB',mimeType:'model/gltf-binary',buffer:model});
      await page.waitForFunction(()=>window.uploaded);
      assert.deepEqual(await page.evaluate(()=>window.uploaded),{[modelPath]:encoded});
      await page.route('**/*',route=>{
        if (route.request().url()==='https://scene.test/') return route.fulfill({contentType:'text/html',
          headers:{'Content-Security-Policy':"default-src 'none'; script-src 'self' 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; frame-src 'self' blob:; connect-src 'self' blob: data:; base-uri 'none'"},
          body:'<style>*{margin:0}iframe{width:100vw;height:100vh;border:0}</style><iframe sandbox="allow-scripts"></iframe>'});
        requests.push(route.request().url());
        return route.abort();
      });
      await page.goto('https://scene.test/');
      for (const document of [preview.html,html]) {
        await page.evaluate(content=>document.querySelector('iframe').srcdoc=content,document);
        const frame = page.frameLocator('iframe');
        const canvas = frame.locator('canvas');
        await canvas.waitFor({timeout:12000});
        await frame.getByRole('status').filter({hasText:'正在加载模型'}).waitFor({state:'hidden'});
        const box = await canvas.boundingBox();
        await canvas.click({position:{x:box.width/2,y:box.height/2}});
        await frame.locator('output').filter({hasText:'电机'}).waitFor({timeout:5000});
        const part = await frame.locator('[data-kf-scene-selection]').getAttribute('data-kf-scene-selection');
        assert.deepEqual(JSON.parse(part),{id:'pump',label:'循环泵',node:0,name:'电机'});
        const selected = await page.evaluate(()=>new Promise(resolve=>{
          const channel = new MessageChannel();
          channel.port1.onmessage = ({data})=>{ channel.port1.close(); resolve(data.sceneSelection); };
          document.querySelector('iframe').contentWindow.postMessage({channel:'kf-preview-inspect',action:'conversation-snapshot'},'*',[channel.port2]);
        }));
        assert.equal(selected.id,'pump');
        assert.equal(selected.node,0);
        assert.equal(selected.file,home);
        const scenePixels = async () => {
          await canvas.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
          return page.screenshot({clip:{x:box.x+box.width*.15,y:box.y+box.height*.22,width:box.width*.7,height:box.height*.55}});
        };
        await frame.getByRole('button',{name:'复位视角'}).click();
        const original = await scenePixels();
        await page.mouse.move(box.x + box.width/2,box.y + box.height/2);
        await page.mouse.wheel(0,-180);
        await canvas.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
        assert(!original.equals(await scenePixels()),'滚轮应改变视角');
        await frame.getByRole('button',{name:'复位视角'}).click();
        assert(original.equals(await scenePixels()),'复位应恢复整个场景');
        assert.equal(await frame.getByRole('alert').count(),0);
      }
      const frame = page.frameLocator('iframe');
      const canvas = frame.locator('canvas');
      async function update(value,quality) {
        await page.evaluate(([value,quality,id])=>document.querySelector('iframe').contentWindow.postMessage({
          channel:'kf-live-snapshot',buildId:id,snapshot:{appId:'test-project',releaseId:id,mode:'kf',variables:{液位:{value,quality}}}
        },'*'),[value,quality,released.releaseId]);
        await frame.locator('#level').filter({hasText:quality === 192 ? String(value/100) : '未知'}).waitFor();
        await canvas.evaluate(el=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      }
      await update(0,192);
      const empty = await canvas.screenshot();
      await update(100,192);
      assert(!empty.equals(await canvas.screenshot()),'液位变化应改变实际画面');
      await update(65,0);
      assert(empty.equals(await canvas.screenshot()),'坏质量隐藏填充');
      await page.setViewportSize({width:375,height:650});
      assert((await canvas.boundingBox()).width <= 375);
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
      await page.setViewportSize({width:800,height:600});
      const fields = [{alias:'液位',label:'罐内液位',unit:'%',tag:true,detail:true},
        {alias:'温度',label:'罐内温度',unit:'°C',detail:true}];
      const annotations = [{id:'pump',node:0,name:'电机',title:'设备 A',fields}];
      const {sceneBindingSource} = await import('../../../devFront/src/ai-client/element-locations.js');
      const target = sceneBindingSource(home,source,'vue.0');
      const annotated = target.replace(annotations);
      assert.deepEqual(sceneBindingSource(home,annotated,'vue.0').rows,annotations);
      const selectedContext = sceneContext({paths:[home], conversation:{sceneSelection:{id:'pump',node:0,file:home,elementId:'vue.0',fields}}});
      assert.equal(selectedContext.selected.fields[0].alias,'液位');
      const buildId=77;
      const initialSnapshot={mode:'kf',appId:'test-project',releaseId:buildId,
        variables:{液位:{value:0,quality:192},温度:{value:24.6,quality:192}}};
      const annotatedPreview = compiler.buildPreviewDocument({...files,[home]:annotated},buildId,original.bindings,initialSnapshot);
      assert.deepEqual(annotatedPreview.issues,[]);
      await page.evaluate(content=>document.querySelector('iframe').srcdoc=content,annotatedPreview.html);
      const tag = frame.getByRole('button',{name:'设备 A · 0%'});
      await tag.click();
      const card = frame.getByLabel('设备 A详情');
      await card.getByText('24.6°C',{exact:true}).waitFor();
      const beforeZoom = await tag.boundingBox(), beforeCard = await card.boundingBox();
      const area = await canvas.boundingBox();
      await page.mouse.move(area.x+area.width/2,area.y+area.height/2);
      await page.mouse.wheel(0,-150);
      await tag.evaluate(el=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      const afterZoom = await tag.boundingBox(), afterCard = await card.boundingBox();
      assert(Math.abs(afterZoom.y-beforeZoom.y)>1);
      assert(Math.abs(afterCard.y-beforeCard.y)>1);
      await page.evaluate(snapshot=>document.querySelector('iframe').contentWindow.postMessage({
        channel:'kf-live-snapshot',buildId:77,snapshot},'*'),{...initialSnapshot,variables:{液位:{value:65,quality:0}}});
      await frame.getByRole('button',{name:'设备 A · 质量异常'}).waitFor();
      await card.getByText('无数据',{exact:true}).waitFor();
      await frame.getByRole('button',{name:'关闭部件详情'}).click();
      await card.waitFor({state:'detached'});
// end
      assert.deepEqual(errors,[]);
      assert.deepEqual(requests,[]);
    } finally { await browser.close(); }
  });
});
// end
