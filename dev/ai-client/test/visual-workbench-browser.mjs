// modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {home,chart,goal,project,fixed,visualTask} from './visual-task-fixture.mjs';
const {chromium,expect}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');

export async function exerciseVisualWorkbench({url,executablePath,request=visualTask,asset,screenshot,expectedEntry}) {
  const browser=await chromium.launch({executablePath,args:['--no-proxy-server']});
  const calls=[],records=new Map(),errors=[],edited={};
  let page;
  try {
    const context=await browser.newContext({viewport:{width:1586,height:992}});
    await context.addInitScript(()=>{
      if (window===window.top) sessionStorage.setItem('userStore',JSON.stringify({
        loginInfo:{access_token:'isolated-browser',userId:'test-sample'},userInfo:{tenantId:'test-tenant',userType:'03'}
      }));
    });
    await context.routeWebSocket(/\/(ws|socket\.io)(\/|\?|$)/,ws=>ws.close());
    await context.route('**/*',async route=>{
      const req=route.request(),uri=new URL(req.url()),path=uri.pathname;
      if (uri.origin!==new URL(url).origin) return route.abort();
      if (!path.startsWith('/api/') && !(asset && path.includes('/api/'))) {
        if (!['GET','HEAD'].includes(req.method())) return route.abort();
        return asset ? asset(route,uri) : route.continue();
      }
      try {
        let data={errorCode:0,data:path.endsWith('oemConfig') ? {companyName:'KingFusion',subItemList:[]} : []};
        if (path.endsWith('/projects')) data=[project];
        if (path.endsWith('/projects/'+project.projectId)) data=project;
        if (path.endsWith('/conversation')) {
          if (req.method()==='PUT') {
            const item=req.postDataJSON();
            records.set(item.id,item);
            data={id:item.id};
          } else data={records:[...records.values()],before:null};
        }
        if (path.endsWith('/model-catalog')) data={models:[],defaultId:''};
        if (path.endsWith('/model-catalog/preference')) data={selection:null};
        if (path.endsWith('/version-status')) data={projectId:project.projectId,nodes:[],revision:project.revision};
        if (path.endsWith('/assistant/workspace')) data={owner:'test-sample',plans:[]};
        if (/\/(chat|edit)$/.test(path)) {
          if (expectedEntry) assert.ok(path.endsWith(expectedEntry==='native'?'/chat':'/edit'));
          const input=req.postDataJSON(),target=input.workspace?.repairFile;
          if (calls.length) {
            assert.ok(target && !calls.includes(target),'只修复本轮受影响的文件');
            assert.equal(edited[target],input.source);
          } else assert.equal(target,undefined);
          calls.push(target);
          console.log('visual mock',path,target || 'initial',target ? input.message.slice(0,520) : '');
          data={...await request(input),model:'fixture'};
          Object.assign(edited,data.updated,data.files,{[data.file]:data.source});
        }
        return route.fulfill({json:data});
      } catch (error) {
        errors.push(error.message);
        console.error(error);
        return route.fulfill({status:400,json:{error:'模拟任务失败'}});
      }
    });
    page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url+'#/main/client-ai-workbench?group=default&project='+project.projectId,
      {waitUntil:'domcontentloaded',timeout:60000});
    const studio=page.locator('.studio');
    await expect(page.getByLabel('页面修改要求')).toBeVisible({timeout:25000});
    const editor=page.getByRole('textbox',{name:'页面修改要求'});
    await editor.fill(goal);
    await page.getByRole('button',{name:'发送',exact:true}).click();
    await expect(studio).toContainText('布局已自动修复',{timeout:45000});
    const summary=await studio.innerText();
    for (const size of ['1440×900','768×1024','390×844']) assert.ok(summary.includes(size));
    assert.deepEqual(calls.slice(1).sort(),[home,chart].sort());
    assert.equal(edited[home],fixed[home]);
    assert.equal(edited[chart],fixed[chart]);
    const frame=studio.locator('.viewport iframe:not(.staged)').last().contentFrame();
    await frame.getByRole('button',{name:'按周查看'}).click({timeout:8000});
    await expect(frame.locator('article').first()).toContainText('840 kWh');
    await frame.getByRole('button',{name:'按日查看'}).click();
    await expect(frame.locator('article').first()).toContainText('120 kWh');
    const rect=await frame.locator('.plot canvas').first().boundingBox();
    assert.ok(rect && rect.width>200 && rect.height>=220);
    for (const [device,width] of [['平板',768],['手机',390]]) {
      await page.getByRole('button',{name:device+'预览',exact:true}).click();
      const inspect=()=>frame.locator('main').evaluate(main=>{
        const boxes=[...main.querySelectorAll('article')].map(node=>node.getBoundingClientRect());
        const plot=main.querySelector('.plot').getBoundingClientRect();
        const canvas=main.querySelector('canvas').getBoundingClientRect();
        return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,
          aligned:innerWidth<480 ? boxes[1].top>=boxes[0].bottom : boxes[1].top===boxes[0].top,
          sized:canvas.height>=220 && Math.abs(canvas.width-plot.width)<3 && Math.abs(canvas.height-plot.height)<3};
      });
      await expect.poll(inspect,{timeout:7500}).toEqual({width,overflow:false,aligned:true,sized:true});
      await frame.getByRole('button',{name:'按周查看'}).click({timeout:5000});
      await expect(frame.locator('article').first()).toContainText('840 kWh');
      await frame.getByRole('button',{name:'按日查看'}).click();
      console.log('device verified',device,await inspect());
    }
    await page.getByRole('button',{name:'桌面预览',exact:true}).click();
    assert.deepEqual(errors,[]);
    if (screenshot) await page.screenshot({path:screenshot});
    console.log('PASS desktop / tablet / mobile, local repairs, switch, chart',calls,rect.width,rect.height);
  } catch (error) {
    console.error(errors,await page?.locator('body').innerText().then(v=>v.slice(-900)).catch(()=>{}));
    throw error;
  } finally {await browser.close();}
}
// end
