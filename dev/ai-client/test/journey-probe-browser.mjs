// modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
const frontend=new URL('../../../devFront/',import.meta.url);
const probe=await readFile(new URL('src/ai-client/journey-probe.js',frontend),'utf8');

test('隔离模拟列表的主动业务操作',async t=>{
  const browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME});
  t.after(()=>browser.close());
  const context=await browser.newContext({offline:true});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const list={id:'list',file:'src/List.vue',title:'列表'};
  const detail={id:'detail',file:'src/Info.vue',title:'详情'};
  async function run(markup,multipage=false,element=false,goal='') {
    await page.goto('about:blank');
    if (element) {
      for (const path of ['vue/dist/vue.global.prod.js','element-plus/dist/index.full.min.js'])
        await page.addScriptTag({path:new URL('node_modules/'+path,frontend).pathname});
      await page.addStyleTag({path:new URL('node_modules/element-plus/dist/index.css',frontend).pathname});
    }
    await page.evaluate(()=>{document.body.innerHTML='<main id="app"></main>';});
    await page.addScriptTag({content:probe+'\n'+markup});
    const pages=multipage ? [list,detail] : [list];
    return page.evaluate(async ({pages,goal})=>{
      const rows=[], clicks=[];
      const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      const text=node=>(node.innerText || '').replace(/\s+/gu,' ').trim();
      const visible=node=>node.isConnected && node.getClientRects().length &&
        !node.closest('[hidden],[aria-hidden="true"]') && node.checkVisibility({opacityProperty:true,visibilityProperty:true});
      const report=state=>(key,message,node)=>rows.push({key,state,message,file:node?.closest('[data-kf-studio-file]')?.dataset.kfStudioFile});
      const wait=async(condition,timeout=680)=>{
        const end=performance.now()+timeout;
        do {
          const result=condition();
          if (result) return result;
          await pause(25);
        } while (performance.now()<end);
        return false;
      };
      const click=async node=>{
        clicks.push(text(node) || node.getAttribute('aria-label'));
        if (!visible(node) || node.matches(':disabled,[aria-disabled="true"]')) return false;
        node.click();
        await pause(55);
        return true;
      };
      await pause(70);
      await window.inspectJourney({pages,page:pages[0],goal,required:[],pass:report('pass'),manual:report('manual'),
        fail:report('fail'),wait,text,pause,click,visible});
      return {rows,clicks,events:window.events || []};
    },{pages,goal});
  }
  function check(result,keys) {
    assert.deepEqual(result.rows.filter(item=>item.state!=='pass'),[]);
    for (const key of keys) assert.ok(result.rows.some(item=>item.key===key),JSON.stringify(result));
  }
  function fixture(fault='') {
    return `
      const app=document.getElementById('app'), events=window.events=[], fault=${JSON.stringify(fault)};
      const items=['织机东一','织机东二','织机西一','织机西二','包装机'];
      let keyword='',current=1,selected='',round=0;
      function draw() {
        const filtered=items.filter(name=>fault==='search' || name.includes(keyword));
        const start=fault==='page'?0:(current-1)*2;
        const rows=filtered.slice(start,start+2);
        if (!selected) {
          app.innerHTML='<input type="search" aria-label="关键词">' +
            rows.map(name=>'<article><span>'+name+'</span><b>70 rpm</b><button>查看详情</button></article>').join('')+
            '<div class="pager"><button>上一页</button><span>第 '+current+' / '+Math.ceil(filtered.length/2)+' 页</span>'+
            '<button id="next">下一页</button></div>';
          app.querySelector('input').value=keyword;
          app.querySelector('input').oninput=e=>{keyword=e.target.value;current=1;draw();};
          app.querySelector('#next').disabled=current*2>=filtered.length;
          app.querySelector('#next').onclick=()=>{current++;if (fault==='turn') keyword='';draw();};
          app.querySelectorAll('article button').forEach((button,index)=>button.onclick=()=>{
            selected=rows[index];round++;events.push({selected,keyword,current});draw();
          });
        } else {
          const title=fault==='stale' && round===2?events[0].selected:selected;
          app.innerHTML='<h2>'+title+'</h2><button>返回列表</button>';
          app.querySelector('button').onclick=()=>{
            if (fault==='back') return;
            if (fault==='filter') keyword='';
            if (fault==='reset') current=1;
            if (fault==='rows') items[2]='不应出现的条目';
            selected='';draw();
          };
        }
      }
      draw();`;
  }
  const allKeys=['page','filter','detail','return','keepFilter','keepPage','reenter'];
  await t.test('无任何声明，使用真实搜索条件翻页并切换两条记录',async()=>{
    const result=await run(fixture());
    check(result,allKeys);
    assert.deepEqual(result.events,[
      {selected:'织机西一',keyword:'织机',current:2},{selected:'织机西二',keyword:'织机',current:2}
    ]);
  });
  for (const [fault,key] of Object.entries({search:'filter',page:'page',turn:'filter',back:'return',filter:'keepFilter',reset:'keepPage',rows:'keepPage',stale:'reenter'})) {
    await t.test('捕获 '+fault,async()=>{
      const result=await run(fixture(fault));
      assert.ok(result.rows.some(row=>row.state==='fail' && row.key===key),JSON.stringify(result));
    });
  }
  function navigation(fault='') {
    return `
      const app=document.getElementById('app'),fault=${JSON.stringify(fault)};
      function goto(detail=false) {
        app.innerHTML='<nav><button>列表</button><button>详情</button></nav>'+
          (detail ? '<section data-kf-studio-root data-kf-studio-file="src/Info.vue"><h2>详情内容</h2><button>返回列表</button></section>' :
            '<section data-kf-studio-root data-kf-studio-file="src/List.vue">列表内容</section>');
        const buttons=app.querySelectorAll('button');
        buttons[detail && fault!=='selection'?1:0].className='active';
        buttons[0].onclick=()=>goto();
        buttons[1].onclick=()=>goto(true);
        if (detail) buttons[2].onclick=()=>goto(fault==='back');
      }
      goto();`;
  }
  await t.test('只有导航详情时实点独立返回按钮，不能用导航替代',async()=>{
    const result=await run(navigation(),true);
    check(result,['detail','return','reenter']);
    assert.deepEqual(result.clicks,['详情','返回列表','详情','返回列表']);
    const broken=await run(navigation('back'),true);
    assert.ok(broken.rows.some(row=>row.state==='fail' && row.key==='return' && row.file===detail.file),JSON.stringify(broken));
    const wrong=await run(navigation('selection'),true);
    assert.ok(wrong.rows.some(row=>row.state==='fail' && row.key==='detail'),JSON.stringify(wrong));
    const missing=await run(navigation().replace('返回列表','其他功能'),true,false,'点「返回列表」回到首页');
    assert.ok(missing.rows.some(row=>row.state==='fail' && row.key==='return'),JSON.stringify(missing));
  });
  await t.test('详情弹窗仅按可见弹窗内容核对，A10 不能代替 A1',async()=>{
    const markup=`
      app.innerHTML='<ul><li>A1<button>详情</button></li><li>A10<button>详情</button></li></ul><dialog><h2></h2><button>关闭</button></dialog>';
      const modal=app.querySelector('dialog');
      modal.querySelector('button').onclick=()=>modal.close();
      app.querySelectorAll('li button').forEach(button=>button.onclick=()=>{
        modal.querySelector('h2').textContent=button.parentElement.firstChild.nodeValue;
        modal.showModal();
      });`;
    check(await run(markup),['detail','return','reenter']);
    const wrong=await run(markup.replace('button.parentElement.firstChild.nodeValue',"'A10'").replace('<h2>', '<span style="opacity:0">A1</span><h2>'));
    assert.ok(wrong.rows.some(row=>row.key==='detail' && row.state==='fail'),JSON.stringify(wrong));
  });
  await t.test('仅选择有可区分记录的分类条件，跳过危险控件',async()=>{
    const result=await run(`
      app.innerHTML='<select aria-label="类别"><option>全部</option><option>气动</option><option>液压</option></select>'+
        '<ul><li><span>设备甲</span><small>气动</small><button>详情</button></li><li><span>设备乙</span><small>液压</small><button>详情</button></li></ul>'+
        '<dialog><h3>设备甲</h3><button>关闭</button></dialog>';
      const select=app.querySelector('select');
      select.onchange=()=>app.querySelector('li:last-child').hidden=select.value!=='全部';
      app.querySelectorAll('li button').forEach(button=>button.onclick=()=>{
        app.querySelector('h3').textContent=button.parentElement.querySelector('span').innerText;
        app.querySelector('dialog').showModal();
      });
      app.querySelector('dialog button').onclick=()=>app.querySelector('dialog').close();`);
    check(result,['filter','keepFilter','detail','return']);
    const safe=await run(`
      app.innerHTML='<article>记录甲<button>删除详情</button></article><article>记录乙<button data-kf-write>查看详情</button></article>' +
      '<input placeholder="搜索并提交"><button>写入</button>';`);
    assert.deepEqual(safe.clicks,[]);
  });
  await t.test('按搜索条件与表头寻找姓名，不用同一行的工单编号搜索',async()=>{
    const result=await run(`
      const events=window.events=[];
      app.innerHTML='<input placeholder="搜索姓名"><table><thead><tr><th>工单编号</th><th>姓名</th></tr></thead><tbody>'+
        '<tr><td>D-105</td><td>张三</td></tr><tr><td>D-106</td><td>李四</td></tr></tbody></table>';
      app.querySelector('input').oninput=e=>{
        events.push(e.target.value);
        app.querySelectorAll('tbody tr').forEach(tr=>tr.hidden=!tr.cells[1].innerText.includes(e.target.value));
      };`);
    check(result,['filter']);
    assert.deepEqual(result.events,['张三']);
  });
  await t.test('真实 Element Plus 筛选项、分页、表格和弹窗',async()=>{
    const result=await run(`
      const application=Vue.createApp({
        data:()=>({choice:'全部',items:['机组甲','机组乙','机组丙','机组丁','机组戊'],page:1,current:'',modal:false}),
        computed:{
          filtered(){return this.items.filter(name=>this.choice==='全部'||this.type(name)===this.choice)},
          rows(){return this.filtered.slice((this.page-1)*2,this.page*2)}
        },
        methods:{type(name){return name==='机组乙'?'停工':'工作'}},
        template:\`
          <el-select v-model="choice" aria-label="状态" style="width:180px">
            <el-option v-for="item in ['全部','工作','停工']" :key="item" :value="item" :label="item"/>
          </el-select>
          <el-table :data="rows">
            <el-table-column label="名称"><template #default="scope">{{scope.row}}</template></el-table-column>
            <el-table-column label="状态"><template #default="scope">{{type(scope.row)}}</template></el-table-column>
            <el-table-column><template #default="scope"><el-button @click="current=scope.row;modal=true">查看详情</el-button></template></el-table-column>
          </el-table>
          <el-pagination :total="filtered.length" :page-size="2" v-model:current-page="page" layout="prev,pager,next"/>
          <el-dialog v-model="modal" title="详情"><h2>{{current}}</h2></el-dialog>
        \`
      });
      application.use(ElementPlus).mount('#app');`,false,true);
    check(result,allKeys);
  });
  assert.deepEqual(errors,[]);
});
// end
