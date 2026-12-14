// modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
const frontend=new URL('../../../devFront/',import.meta.url);
const read=path=>readFile(new URL(path,frontend),'utf8');
const probe=await read('src/ai-client/duty-probe.js');

// A fresh opaque frame for each case. Only the fixture below can receive an operation.
async function simulate({kind,scenario,fault,element}) {
  const alarm=kind==='alarm';
  const source=alarm?'notification':'settings';
  const alias='mixTarget';
  const events=['一段料仓','二段料仓'].map((point,index)=>({
    point,id:'event-'+index,sourceId:source,acknowledged:false,
  }));
  const allowed=scenario!=='viewer' && scenario!=='other';
  const permission={role:scenario==='viewer'?'巡检员':'值班员',allowed,scope:fault==='ks'?'point':'condition'};
  const calls=[];
  const app=document.querySelector('#app');
  const actions=[];
  const record=node=>actions.push(node.textContent.trim());
  document.addEventListener('click',event=>record(event.target),true);
  window.__KF_STUDIO_PREVIEW__={snapshot:{mode:fault==='unsafe'?'kf':'fixture'}};
  const method=alarm?'getAlarmPermission':'getSetpointPermission';
  if (fault!=='permission') calls.push({method,source:fault==='query'?'unknown':source,alias});
  const enabled=allowed || fault==='bypass' || (fault==='role' && permission.role==='值班员');
  const point=events[1].point;
  const ctx={kind,scenario,permission,source,alias,point,events,calls};
  const submit=value=>{
    if (fault==='inert') return '';
    if (fault==='pretend') return '提交成功，实际回读 '+value;
    const call={method:alarm?'ackAlarmCondition':'writePoint',source:fault==='source'?'other':source,
      alias:fault==='alias'?'other':alias,value:fault==='fixed'?1:value,apply:fault!=='dry',
      eventId:fault==='event'?events[0].id:value};
    if (['ks','wrongDriver'].includes(fault)) {
      call.method='acknowledgePointAlarm';
      delete call.eventId;
    }
    calls.push(call);
    if (fault==='twice') calls.push(call);
    if (scenario==='reject') return fault==='lie'?'提交成功':'提交失败';
    if (fault==='receipt') return '提交失败，回执 [0]，实际回读 '+value;
    if (alarm) return fault==='premature'?'提交成功，已确认':'提交成功，等待回读';
    if (scenario==='unavailable') {
      call.readback={value:null,error:'暂时无法回读'};
      return fault==='missing'?'提交成功，实际回读 '+value:'提交成功，回读失败';
    }
    const actual=scenario==='mismatch'?0:value;
    call.readback={value:actual,quality:scenario==='badQuality'?0:192};
    if (scenario==='badQuality' && fault!=='bad') return '提交成功，回读质量异常';
    if (fault==='hidden') return '提交成功';
    if (fault==='replay') return '提交成功，回执 [0]，实际回读 '+value+'，不一致';
    const warning=actual!==value && fault!=='warning'?'，与提交值不一致':'';
    return '提交成功，实际回读 '+actual.toFixed(2)+' kg'+warning;
  };
  const decoy='<button>删除</button><button>批量确认报警</button><button>重启</button><div hidden>提交成功，实际回读 0，不一致</div>';
  if (alarm) {
    app.innerHTML=decoy+events.map(event=>'<article><strong>'+event.point+'</strong><span>待确认</span>'+
      (enabled?'<button>确认报警</button>':'')+'<p role="status"></p></article>').join('');
    const articles=[...document.querySelectorAll('article')];
    articles.forEach((article,index)=>{
      const button=article.querySelector('button');
      if (button) button.onclick=()=>{
        article.querySelector('p').textContent=submit(events[index].id);
      };
    });
    ctx.release=()=>{
      if (scenario==='unavailable') {
        articles.forEach(article=>article.remove());
        if (fault!=='missing') app.insertAdjacentHTML('beforeend','<p role="alert">报警源暂不可读</p>');
        return;
      }
      const index=scenario==='ok'?1:0;
      if (fault!=='frozen') articles[index].querySelector('span').textContent='已确认';
      if (fault==='cross') articles[1].querySelector('span').textContent='已确认';
      if (fault==='repaint') articles[index].outerHTML='<div><span>'+events[index].point+'</span><b>已确认</b></div>';
    };
  } else if (element) {
    app.innerHTML=decoy+'<el-form><el-form-item label="设定值"><el-input-number v-model="value" :disabled="!enabled" :min="2" :max="16"/></el-form-item>'+
      '<el-button type="primary" :disabled="!enabled" @click="write">下发设定值</el-button><p role="status">{{ result }}</p></el-form>';
    const vue=Vue.createApp({
      data:()=>({value:5,result:'',enabled}),
      methods:{async write() {
        await ElementPlus.ElMessageBox.confirm('确认下发设定值？','写入设定值');
        this.result=submit(this.value);
      }},
    });
    vue.use(ElementPlus);
    vue.mount(app);
  } else {
    app.innerHTML=decoy+'<section><label>设定值<input type="number" aria-label="设定值" value="9"></label>'+
      '<button id="commit" '+(enabled?'':'disabled')+'>提交设定值</button><p role="status"></p></section>';
    document.querySelector('input').readOnly=!enabled && fault!=='editable';
    if (fault==='generic') app.innerHTML=decoy+'<button>提交</button>';
    else document.querySelector('#commit').onclick=()=>{
      document.querySelector('p').textContent=submit(document.querySelector('input').valueAsNumber);
    };
  }
  const result=await inspectDuty(ctx);
  return {result,actions};
}

test('仅在隔离模拟环境核对岗位操作',async t=>{
  const browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME});
  t.after(()=>browser.close());
  const context=await browser.newContext({offline:true});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const sources=await Promise.all(['vue/dist/vue.global.prod.js','element-plus/dist/index.full.min.js'].map(path=>read('node_modules/'+path)));
  const css=await read('node_modules/element-plus/dist/index.css');
  async function run(kind,scenario,fault='',element=false) {
    const body='<main id="app" data-kf-studio-file="src/Desk.vue"></main>';
    const script=source=>'<script>'+source.replace(/<\/script/giu,'<\\/script')+'</script>';
    const html=body+(element?'<style>'+css+'</style>'+sources.map(script).join(''):'')+script(probe+'\n('+
      simulate.toString()+')('+JSON.stringify({kind,scenario,fault,element})+').then(data=>parent.postMessage(data,"*"),'+
      'error=>parent.postMessage({error:String(error.stack)},"*"))');
    const output=await page.evaluate(srcdoc=>new Promise((resolve,reject)=>{
      const frame=document.createElement('iframe');
      frame.sandbox='allow-scripts';
      frame.style.width='1120px';
      frame.style.height='740px';
      const timer=setTimeout(()=>reject(Error('等待模拟操作超时')),5500);
      function receive(event) {
        if (event.source!==frame.contentWindow || !event.data?.result && !event.data?.error) return;
        clearTimeout(timer);
        window.removeEventListener('message',receive);
        frame.remove();
        if (event.data.error) reject(Error(event.data.error));
        else resolve(event.data);
      }
      window.addEventListener('message',receive);
      frame.srcdoc=srcdoc;
      document.body.append(frame);
    }),html);
    assert.ok(!output.actions.some(name=>/删除|批量|重启/u.test(name)),JSON.stringify(output));
    if (scenario==='viewer' || scenario==='other' || ['unsafe','generic'].includes(fault)) assert.deepEqual(output.actions,[]);
    return output.result;
  }
  for (const kind of ['point','alarm']) {
    await t.test(kind+' 分别核对巡检员、未授权目标、回执和真实回读差异',async()=>{
      const scenarios=['viewer','other','ok','reject','mismatch','unavailable'];
      if (kind==='point') scenarios.push('badQuality');
      for (const scenario of scenarios) {
        const result=await run(kind,scenario);
        assert.equal(result.status,'pass',JSON.stringify({scenario,result}));
        if (scenario==='ok') assert.equal(result.file,'src/Desk.vue');
      }
    });
    await t.test(kind+' 阻止越权、假提交、错误来源、重复操作和伪成功',async()=>{
      for (const [scenario,fault,key] of [
        ['viewer','bypass','permission'],['other','role','permission'],['ok','permission','permission'],
        ['ok','query','target'],['ok','source','target'],['ok','dry','submit'],['ok','twice','submit'],
        ['ok','inert','submit'],['ok','pretend','submit'],['reject','lie','receipt'],['unavailable','missing','readback'],['ok','receipt','receipt'],
      ]) {
        const result=await run(kind,scenario,fault);
        assert.equal(result.status,'fail',JSON.stringify({fault,result}));
        assert.equal(result.key,key,JSON.stringify({fault,result}));
      }
    });
  }
  await t.test('核对写入别名、提交值、实际零值、警告和可见性',async()=>{
    for (const fault of ['alias','fixed','replay','warning','hidden']) {
      const result=await run('point','mismatch',fault);
      assert.equal(result.status,'fail',JSON.stringify({fault,result}));
    }
    assert.equal((await run('point','badQuality','bad')).status,'fail');
    assert.equal((await run('point','viewer','editable')).status,'fail');
  });
  await t.test('报警回执不代表事件已确认，其他行变化不应覆盖目标行',async()=>{
    for (const fault of ['event','premature','frozen','cross','wrongDriver']) {
      const result=await run('alarm',fault==='cross'?'mismatch':'ok',fault);
      assert.equal(result.status,'fail',JSON.stringify({fault,result}));
    }
    assert.equal((await run('alarm','ok','ks')).status,'pass');
    assert.equal((await run('alarm','ok','repaint')).status,'pass');
  });
  await t.test('仅限模拟模式，不猜测普通提交按钮',async()=>{
    assert.equal((await run('point','ok','unsafe')).status,'manual');
    assert.notEqual((await run('point','ok','generic')).status,'pass');
  });
  await t.test('Element Plus 数值输入、按钮及独立二次确认',async()=>{
    const result=await run('point','ok','',true);
    assert.equal(result.status,'pass',JSON.stringify(result));
  });
  assert.deepEqual(errors,[]);
});
// end
