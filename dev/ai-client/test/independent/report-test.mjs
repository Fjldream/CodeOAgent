// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const {chromium}=createRequire(new URL('../../../../agent-app/package.json',import.meta.url))('@playwright/test');
const browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME});
try {
  const page=await browser.newPage({viewport:{width:1440,height:1000},offline:true});
  page.setDefaultTimeout(4000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,180));});
  await page.goto(pathToFileURL(resolve(process.argv[2],'index.html')).href);
  assert.deepEqual(errors,[]);
  const size=async (width)=>{
    await page.setViewportSize({width,height:1000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'页面宽度 '+width);
  };
  const count=(selector='#list')=>page.locator(selector+'>details').count();
  assert.equal(await count(),100);
  assert.equal(await count('#probes'),4);
  assert.equal(await count('#latest'),12);
  if(process.argv[3])await page.screenshot({path:process.argv[3]});
  await page.selectOption('#verdict',{label:'未通过'});
  assert.equal(await count(),38);
  await page.click('[data-group="D"]');
  assert.equal(await count(),9);
  await page.click('#clear');
  await page.selectOption('#entry','native');
  assert.equal(await count(),50);
  await page.fill('#query','S01');
  assert.equal(await count(),1);
  await page.click('#clear');
  await page.click('#probes>details:first-child>summary');
  await page.locator('#probes details[open] .info details summary').first().click();
  await page.waitForFunction(()=>document.querySelector('#probes img')?.naturalWidth>0);
  await page.click('.supplement>summary');
  await page.click('#latest>details:last-child>summary');
  const exact=page.locator('#latest details[open] .info details summary',{hasText:'375'}).first();
  await exact.click();
  await page.waitForFunction(()=>document.querySelector('#latest img')?.naturalWidth===375);
  for (const width of [1440,1024,860,820,390,360]) await size(width);
  assert.deepEqual(errors,[]);
  console.log('离线打开、分组筛选、双入口回执、故障截图和 375 像素证据检查通过');
} finally {await browser.close();}
// end
