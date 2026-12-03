// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
const url=process.env.KF_WORKBENCH_URL, executablePath=process.env.KF_AI_CHROME;

test('粘贴、拖入、上传和历史恢复使用同一张图，普通文字进入下一轮时不附带图片', {skip:!url||!executablePath},async t=>{
  const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser=await chromium.launch({executablePath});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('**/reference-test',r=>r.fulfill({contentType:'text/html',body:'<main id="app"></main>'}));
  await page.goto(new URL('/reference-test',url).href);
  const result=await page.evaluate(async()=>{
    const {useReferencePicture}=await import('/src/ai-client/use-reference-picture.js');
    const {default:History}=await import('/src/components/StudioChatHistory.vue');
    const {default:Chip}=await import('/src/ai-client/ReferencePicture.vue');
    const module=await fetch('/src/components/StudioChatHistory.vue').then(r=>r.text());
    const {createApp,h,ref,nextTick}=await import(module.match(/from\s*["']([^"']*\/vue\.js[^"']*)["']/)[1]);
    const canvas=document.createElement('canvas');canvas.width=900;canvas.height=320;
    const blob=await new Promise(r=>canvas.toBlob(r,'image/png')), file=new File([blob],'交接看板.png',{type:'image/png'});
    let store, encoded, prevented=false; const turns=ref([]), calls=[];
    const app=createApp({setup(){
      store=useReferencePicture(async(action,method,data)=>{
        calls.push(method);if(method==='POST'){encoded=data.encoded;return {id:'a'.repeat(64)};}return {encoded};
      });
      return ()=>h('div',[store.picture.value&&h(Chip,{picture:store.picture.value,draft:true,onRemove:()=>{store.picture.value=null}}),
        h(History,{turns:turns.value,onOpenPicture:store.open})]);
    }});app.mount('#app');
    async function ready(){for(let i=0;i<200&&store.busy.value;i++)await new Promise(r=>setTimeout(r,10));await nextTick();}
    store.paste({clipboardData:{files:[file]},preventDefault(){prevented=true}});await ready();
    const pasted=document.querySelector('button[aria-label="放大参考图 交接看板.png"]')!==null;
    document.querySelector('[aria-label="移除参考图"]').click();await nextTick();
    const removed=!store.picture.value;
    store.drag({dataTransfer:{types:['Files'],files:[file]},preventDefault(){}},'drop');await ready();
    const reference=await store.upload();store.picture.value=null;
    turns.value=[{role:'user',roundId:'1',text:'按图做',reference},{role:'user',roundId:'2',text:'改标题'}];await nextTick();
    const images=document.querySelectorAll('.question img');images[0].parentElement.click();await nextTick();await nextTick();
    const viewed=store.viewer.value?.url==='data:image/jpeg;base64,'+encoded;
    app.unmount();
    return {pasted,removed,prevented,viewed,calls,count:images.length,width:reference.width,originalInRecord:'url' in reference};
  });
  assert.deepEqual(result,{pasted:true,removed:true,prevented:true,viewed:true,calls:['POST','GET'],count:1,width:900,originalInRecord:false});
});
// end
