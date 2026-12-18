// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
// KF_AI_CHROME and KF_STUDIO_RUN_DIST select the browser and frozen build.
// node dev/ai-client/test/p7-unified-workbench.mjs <label> assistant|native p8
// Replace p8 with p8-vite to GET static modules from localhost:5176 instead.
// Use p8-limited with a static build to replay the unchanged P7 budget test.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const output = fileURLToPath(new URL('../../../outputs/ai-client-core-p8-20261218/workbench/',import.meta.url));
const repo = fileURLToPath(new URL('../../../',import.meta.url));
const digest = data => createHash('sha256').update(data).digest('hex');
const home = 'src/views/home/HomePage.vue';
const markers = ['InboundPanel.vue','TotalsPanel.vue','StockAgePanel.vue','AnotherTopic.vue'];
const files = Object.fromEntries(markers.map(name=>['src/'+name,'<template><aside/></template>']));
const budgetCopy = /预算\s*10\s*积分|9\s*积分预停|已到积分预停线|预算\s*(?:null|undefined)/;

// Only the named local Vite origin can supply static assets. Do not forward
// browser headers, cookies, methods, redirects, API traffic or HMR sockets.
function staticModules(report) {
  const cache = new Map();
  const allowedQuery = /^(?:v|t|vue|type|index|id|scoped|src|lang|lang\.[a-z]+|import|url|inline|worker|raw|direct|commonjs-proxy|used|html-proxy|module|\d+\.js)$/;
  const shared = ['src','center','blank','runtime'].map(area=>'/@fs'+repo+'dev/ai-client/'+area+'/');
  const vite = report.vite = {gets:0,modules:{}};
  async function getAsset(path,query) {
    const url = new URL('http://127.0.0.1:5176'+path+query);
    assert.equal(url.origin,'http://127.0.0.1:5176');
    const result = await fetch(url,{method:'GET',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20000)});
    assert.equal(result.status,200);
    const body = Buffer.from(await result.arrayBuffer());
    if (path==='/' || (path.startsWith('/src/') && !url.searchParams.has('type') &&
        /\/(?:ClientProjectStudio\.vue|StudioRunReceipt\.vue|StudioChatHistory\.vue|studio-(?:run-chat|run-activity|conversation)\.js|[^/]*Activity\.vue)$/.test(path)))
      vite.modules[path] = digest(body);
    vite.gets++;
    return {body,contentType:result.headers.get('content-type')};
  }
  return async (route,url) => {
    const path = url.pathname;
    const local = decodeURIComponent(path).replace('/@fs//','/@fs/');
    assert.equal(route.request().method(),'GET');
    assert.ok(!local.includes('..') && !/[\\%\x00]/.test(local));
    assert.ok(local==='/' || local==='/favicon.ico' || local.startsWith('/src/') ||
      local==='/kf-workbench/index.html' || /^\/kf-workbench\/assets\/[\w.-]+$/.test(local) ||
      local.startsWith('/node_modules/') || local.startsWith('/@id/') || local.startsWith('/@fs'+repo+'devFront/node_modules/') ||
      (shared.some(prefix=>local.startsWith(prefix)) && /\.(?:m?js|vue|css|json)$/.test(local)) || local==='/@vite/client');
    if (local==='/@vite/client') return route.fulfill({contentType:'text/javascript',body:[
      'export const createHotContext=()=>({accept(){},on(){},off(){},dispose(){},prune(){},invalidate(){},data:{}})',
      'export function updateStyle(id,css){const s=document.createElement("style");s.textContent=css;document.head.appendChild(s)}',
      'export function removeStyle(){}',
      'export const injectQuery=s=>s',
    ].join('\n')});
    for (const key of url.searchParams.keys()) assert.match(key,allowedQuery);
    const key = path+url.search;
    if (!cache.has(key)) cache.set(key,getAsset(path,url.search));
    await route.fulfill(await cache.get(key));
  };
}

// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
// p8b and p8b-vite include simulated public text and a real failed build.
// p8b-legacy replays the original p8 test without any assistant progress.
export function createActivityChecks({vite=false,feedback=false} = {}) {
  const firstNotice = '我先把仓储总览改成看板，再检查预览。';
  const repairNotice = '我在补齐标题标签，接着会重新检查页面。';
  const summary = live=>live.getByRole('status',{name:'开发进度'});
  const problem = live=>live.getByRole('status',{name:'编译反馈'});
  let allowBroken,allowRepair,issue;
  const brokenWrite = new Promise(resolve=>{allowBroken = resolve;});
  const repair = new Promise(resolve=>{allowRepair = resolve;});
  async function position(log) {
    return log.evaluate(element=>{
      const region = element.closest('.history-region');
      const history = region.querySelector('.history');
      const bounds = history.getBoundingClientRect();
      const jump = region.querySelector('.jump-latest')?.getBoundingClientRect();
      const last = element.querySelector('ol li:last-child').getBoundingClientRect();
      return {jump:!!jump,gap:history.scrollHeight-history.scrollTop-history.clientHeight,
        focusInActivity:element.contains(document.activeElement),lastVisible:last.bottom<=bounds.bottom,
        overflow:Math.max(...[element,...element.querySelectorAll('ol,li,[role=status],.progress-line')]
          .map(row=>row.scrollWidth-row.clientWidth)),
        overlap:!!jump && jump.top<bounds.bottom && jump.bottom>bounds.top,
        jumpInside:!jump || (jump.top>=bounds.bottom && jump.left>=bounds.left && jump.right<=bounds.right &&
          jump.bottom<=region.getBoundingClientRect().bottom)};
    });
  }
  async function jumpToEnd(log,snap,name) {
    const controller = log.locator('xpath=ancestor::div[contains(@class,"history-region")]').locator('.jump-latest');
    await controller.click();
    await expect(controller).toHaveCount(0);
    await expect.poll(async ()=>(await position(log)).gap).toBeLessThanOrEqual(1);
    await snap(name);
  }
// end
  let expect,report,serveModule,allowEdit,allowWrite;
  const firstEdit = new Promise(resolve=>{ allowEdit = resolve; });
  const firstWrite = new Promise(resolve=>{ allowWrite = resolve; });
  const activities = panel=>panel.getByRole('region',{name:'执行过程',exact:true});
  const toggle = (log,open)=>log.getByRole('button',{name:open ? '展开执行过程' : '收起执行过程',exact:true});
  const inspect = (status,round) => {
    assert.ok(Array.isArray(status.activity));
    const rows = status.activity;
    assert.ok(rows.every(item=>item.id != null && Number.isFinite(item.at)));
    assert.equal(new Set(rows.map(item=>item.id)).size,rows.length);
    assert.ok(rows.some(item=>item.kind==='search'));
    assert.ok(rows.some(item=>item.kind==='tool' && item.tool==='read_project'));
    assert.ok(!JSON.stringify(rows).includes('fixture-hidden'));
    assert.ok(rows.some(item=>item.kind==='read' && item.file==='src/'+markers[round]));
    assert.ok(!rows.some(item=>markers.some((file,index)=>round!==index && item.file==='src/'+file)));
    assert.equal(status.controls.limits.credits,undefined);
    assert.equal(status.controls.limits.requireCreditReceipt,true);
    assert.equal(status.billing.stopAtCredits,null);
    return rows;
  };
  async function expand(log,round) {
    await toggle(log,true).click();
    await expect(toggle(log,false)).toBeVisible();
    await expect.poll(()=>log.innerText()).toContain(markers[round]);
    const text = await log.innerText();
    for (const marker of markers) {
      assert.equal(text.split(marker).length-1,marker===markers[round] ? 1 : 0,'activity-round-isolation');
    }
    return text;
  }
  async function collapse(log) {
    await toggle(log,false).click();
    await expect(toggle(log,true)).toBeVisible();
  }
  return {
    // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
    output,files,release() { allowEdit(); allowWrite(); allowBroken(); allowRepair(); },
    // end
    publicPath:vite ? repo+'devFront/public' : null,
    async configure(settings) {
      ({expect,report} = settings);
      report.source = '// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程';
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      if (feedback) report.source = '// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度';
      // end
      report.activityScript = digest(await readFile(new URL(import.meta.url)));
      report.activity = {};
      if (vite) serveModule = staticModules(report);
      Object.assign(settings.capabilities,{credits:null,stopAtCredits:null});
      return {requireCreditReceipt:true};
    },
    async serveModule(route,url) {
      try { await serveModule(route,url); }
      catch (error) {
        const source = error.stack?.match(/p8-workbench\.mjs:\d+/)?.[0] || error.name;
        report.violations.push(source+'-'+route.request().resourceType()+'-'+url.pathname.split('/').slice(-2).join('/').slice(0,80));
        return route.abort().catch(()=>{});
      }
    },
    async verifyPricing(panel,confirm) {
      await expect(panel).toContainText('按实际用量计费');
      await expect(panel).not.toContainText(budgetCopy);
      await expect(confirm).not.toContainText(budgetCopy);
    },
    async emit(ctx,number) {
      if (number>4) return;
      ctx.activity({kind:'search',query:'fixture-hidden'});
      ctx.activity({kind:'read',file:'../fixture-hidden.js'});
      ctx.activity({kind:'tool',tool:'read_project'});
      ctx.activity({kind:'read',file:'src/'+markers[number-1]});
      if (number===1) await firstEdit;
      ctx.activity({kind:'edit',file:home});
      if (number===1) await firstWrite;
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      if (feedback && number===1) {
        ctx.activity({kind:'progress',text:firstNotice});
        await brokenWrite;
        await ctx.apply({[home]:'<template>\n  <main>\n    <h1>第一版仓储看板\n  </main>\n</template>'});
        await repair;
        ctx.activity({kind:'progress',text:repairNotice});
      }
      // end
    },
    async beforeWrite({panel,snap,status}) {
      const live = activities(panel).last();
      await expect(live).toContainText('最近活动');
      await expect.poll(()=>live.innerText()).toContain(markers[0]);
      await expect(live.getByRole('listitem')).toHaveCount(3);
      await expect(live).toContainText('查阅 KF 接口说明');
      await expect(live).not.toContainText('fixture-hidden');
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      if (feedback) {
        await expect(summary(live)).toContainText('KF 进度');
        await expect(summary(live)).toContainText(markers[0]);
        report.checked.push('kf-summary-without-public-text');
      }
      // end
      const current = await status();
      const rows = inspect(current,0);
      assert.equal(current.state,'running');
      assert.equal(current.changed,false);
      assert.ok(!rows.some(row=>['create','update'].includes(row.kind)));
      allowEdit();
      await expect.poll(()=>live.innerText()).toContain('HomePage.vue');
      const observed = await status();
      assert.equal(observed.seq,current.seq);
      assert.equal(observed.revision,current.revision);
      assert.deepEqual(observed.usage,current.usage);
      assert.deepEqual(inspect(observed,0).slice(0,-1),rows);
      assert.equal(observed.activity.at(-1).kind,'edit');
      report.activity.intent = {seq:observed.seq,changed:observed.changed,requests:observed.usage.requests};
      assert.equal(observed.changed,false);
      report.activity.beforeWrite = rows.map(row=>row.kind);
      await expect(live).toContainText('开始编辑');
      await expect(live).not.toContainText('已修改');
      await snap('before-write');
      report.checked.push('live-before-file-change');
      const page = live.page();
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      if (feedback || process.argv.includes('--observe-console')) {
        report.activity.console = {warnings:0,expected503:0,unexpected:[],samples:[],resize:[]};
        page.on('console',entry=>{
          const observed = report.activity.console;
          if (['warning','error'].includes(entry.type()) && observed.samples.length<10) {
            const sample = entry.text().split('\n')[0].slice(0,140)
              .replace(/(?:file:|https?:|\/Users\/|\/private\/)\S+/g,'<local>').replace(/[0-9a-f]{16,}/gi,'<id>');
            if (!observed.samples.includes(sample)) observed.samples.push(sample);
          }
          if (entry.type()==='warning') observed.warnings++;
          if (entry.type()!=='error') return;
          // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
          // ResizeObserver and expected 503 polls must not fall through into unexpected.
          if (entry.text()==='ResizeObserver loop completed with undelivered notifications.')
            observed.resize.push({stage:report.stage,after:report.screenshots.at(-1)});
          else if (/^Failed to load resource:.*\b503\b/.test(entry.text())) observed.expected503++;
          else observed.unexpected.push(digest(entry.text()).slice(0,12));
          // end
        });
      }
      // end
      const origin = new URL(page.url()).origin;
      await page.route(url=>url.origin===origin && url.pathname.endsWith('/runs') && url.searchParams.has('after'),
        async route=>{
          assert.equal(route.request().method(),'GET');
          report.activity.omittedPoll = true;
          await route.fulfill({status:503,json:{error:'模拟中断'}});
        },{times:1});
      await expect(live).toContainText('连接中断');
      await snap('disconnected');
      await expect(live).not.toContainText('连接中断',{timeout:8000});
      await expect(live).toContainText(/最近活动.*秒前/);
      assert.equal(report.activity.omittedPoll,true);
      assert.equal((await status()).seq,current.seq);
      assert.deepEqual(report.dispatches,['start']);
      report.checked.push('status-recovered-without-redispatch');
      // Simulate a 64-second delay on one poll. The engine stays on the
      // same in-memory attempt and its durable events and timers are real.
      await page.route(url=>url.origin===origin && url.pathname.endsWith('/runs') &&
          url.searchParams.get('runId')===current.runId && url.searchParams.has('after'),
        async route=>{
          const actual = await status();
          const after = Number(new URL(route.request().url()).searchParams.get('after'));
          report.activity.simulatedAgeMs = 64000;
          await route.fulfill({json:{...actual,events:actual.events.filter(row=>row.seq>after),
            activityAsOf:actual.activity.at(-1).at+report.activity.simulatedAgeMs}});
        },{times:1});
      await expect(live).toContainText('超过 1 分钟没有新操作');
      await snap('simulated-delay');
      await expect(live).not.toContainText('超过 1 分钟没有新操作');
      assert.deepEqual((await status()).activity,observed.activity);
      assert.deepEqual(report.dispatches,['start']);
      report.checked.push('simulated-delay-and-recovery');
      allowWrite();
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      if (!feedback) return;
      await expect(summary(live)).toContainText(firstNotice);
      await expect(summary(live)).toContainText('WorkBuddy');
      await expect(summary(live)).not.toContainText('KF 进度');
      await expect(summary(live).locator('time')).toHaveText(/\d{2}:\d{2}:\d{2}/);
      const announced = await status();
      assert.equal(announced.seq,current.seq);
      assert.deepEqual(announced.usage,current.usage);
      await snap('workbuddy-message');
      report.checked.push('workbuddy-message-without-new-checkpoint');
      const isPoll = url=>url.origin===origin && url.pathname.endsWith('/runs') &&
        url.searchParams.get('runId')===current.runId && url.searchParams.has('after');
      await page.route(isPoll,route=>route.fulfill({status:503,json:{error:'模拟中断'}}),{times:1});
      await expect(live).toContainText('连接中断');
      await expect(summary(live)).toContainText(firstNotice);
      await snap('message-disconnected');
      await expect(live).not.toContainText('连接中断',{timeout:8000});
      await expect(summary(live)).toContainText(firstNotice);
      assert.deepEqual(report.dispatches,['start']);
      report.checked.push('progress-preserved-through-disconnect');
      // Test display-only responses with a gap in retained IDs. No markup
      // reaches the server-side project store or the simulated engine.
      async function inspectEarlier() {
        const markup = '<img data-probe="activity">纯文本';
        const editedPoll = async route=>{
          const actual = await status();
          const injected = {id:actual.activity.at(-1).id+1,at:Date.now(),kind:'progress',text:markup};
          const kept = actual.activity.filter((row,index)=>index!==1);
          assert.equal(kept[0].id,1);
          await route.fulfill({json:{...actual,events:[],activity:[...kept,injected]}});
        };
        await page.route(isPoll,editedPoll);
        await expect(summary(live)).toContainText(markup);
        await expect(live.locator('img')).toHaveCount(0);
        await toggle(live,true).click();
        await expect(live).toContainText('本轮部分记录已省略');
        await expect(live).toContainText(firstNotice);
        await collapse(live);
        await page.unroute(isPoll,editedPoll);
        await expect(summary(live)).toContainText(firstNotice);
        report.checked.push('literal-progress-no-image-node','gap-in-retained-activity-ids');
      }
      const manual = process.argv.includes('--interact-first');
      if (manual) await inspectEarlier();
      allowBroken();
      await expect(problem(live)).toContainText(home);
      await expect(summary(live)).toContainText(firstNotice);
      const broken = await status();
      const failure = broken.activity.find(row=>row.kind==='compile-error');
      assert.equal(failure.file,home);
      assert.ok(failure.count>0);
      issue = failure.issue;
      assert.equal(issue.message,'模板中缺少结束标签。');
      assert.equal(issue.line,3);
      await expect(problem(live)).toContainText('第 '+issue.line+' 行');
      await expect(problem(live)).toContainText(failure.count+' 个问题');
      await expect(problem(live)).toContainText(issue.message);
      await expect(live).not.toContainText('第一版仓储看板');
      // Compare the initial auto-follow with an explicit request to inspect
      // older messages. Leave two complete status polls for layout to settle.
      for (let i=0;i<2;i++) await page.waitForResponse(response=>isPoll(new URL(response.url())));
      const layout = await position(live);
      report.activity.desktop = {manual,...layout};
      await snap('compiler-error');
      assert.ok(!layout.overlap && layout.jumpInside && layout.overflow<=1,'desktop-jump-overlap');
      if (!manual) {
        assert.ok(!layout.jump && !layout.overlap && layout.gap<=1 && layout.lastVisible,'compiler-auto-follow');
        report.checked.push('compiler-auto-follow-after-two-polls');
        await inspectEarlier();
      } else {
        assert.ok(layout.jump && layout.gap>0 && layout.focusInActivity,'manual-read-position');
        await jumpToEnd(live,snap,'compiler-jump-latest');
        report.checked.push('compiler-manual-follow-restored');
      }
      report.activity.diagnostic = {issue,count:failure.count,file:failure.file};
      report.checked.push('public-message-with-redacted-compiler-error');
      allowRepair();
      // end
    },
    async running({panel,snap,status},step) {
      const live = activities(panel).last();
      await expect(live).toContainText('最近活动');
      await expect.poll(()=>live.innerText()).toContain('HomePage.vue');
      const current = await status();
      const rows = inspect(current,0);
      assert.equal(current.state,'running');
      assert.equal(current.changed,true);
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      assert.equal(rows.filter(row=>row.kind==='update' && row.file===home).length,feedback ? 2 : 1);
      if (feedback) {
        await expect(summary(live)).toContainText(repairNotice);
        await expect(live).toContainText('编译通过');
        await expect(problem(live)).toHaveCount(0);
        await expect(live).not.toContainText(issue.message);
        await expect(live).not.toContainText(firstNotice);
        await snap(step+'-repaired');
      }
      // end
      const text = await expand(live,0);
      assert.ok(text.includes('HomePage.vue'));
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      if (feedback) {
        for (const earlier of [firstNotice,issue.message,repairNotice])
          assert.equal(text.split(earlier).length,2,'one-copy-of-progress-and-feedback');
        report.checked.push(step+'-repaired-and-expanded');
      }
      // end
      await snap(step);
      if (step==='restored-write') {
        const page = live.page();
        await page.setViewportSize({width:390,height:844});
        await page.getByRole('button',{name:'对话',exact:true}).click();
        await expect(live).toBeVisible();
        await live.scrollIntoViewIfNeeded();
        await snap('phone-expanded');
        const mobile = await live.evaluate(log=>{
          const root = log.closest('.history-region');
          const controller = root.querySelector('.jump-latest');
          const bounds = root.querySelector('.history').getBoundingClientRect();
          const jump = controller?.getBoundingClientRect();
          return {
            width:log.clientWidth,
            // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
            overflow:Math.max(...[log,...log.querySelectorAll('ol,li,[role=status],.progress-line')].map(row=>row.scrollWidth-row.clientWidth)),
            // end
            right:Math.ceil(log.getBoundingClientRect().right),
            jumpHeight:jump?.height ?? 0,
            overlapsHistory:!!jump?.height && jump.top<bounds.bottom && jump.bottom>bounds.top,
          };
        });
        report.activity.mobile = mobile;
        assert.ok(mobile.width>0 && mobile.right<=390 && mobile.overflow<=1,'mobile-activity-overflow');
        assert.equal(mobile.overlapsHistory,false,'mobile-jump-overlap');
        report.checked.push('phone-history-layout');
        // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
        if (feedback) {
          await collapse(live);
          await expect(live.getByRole('listitem')).toHaveCount(3);
          await page.waitForResponse(response=>new URL(response.url()).pathname.endsWith('/runs'));
          const compact = await position(live);
          report.activity.mobileCollapsed = compact;
          await snap('phone-three-rows');
          assert.ok(!compact.overlap && compact.jumpInside && compact.overflow<=1,'phone-three-rows-overlap');
          if (compact.jump) await jumpToEnd(live,snap,'phone-jump-latest');
          await expand(live,0);
          report.checked.push('phone-three-rows-after-collapse');
        }
        // end
        await page.setViewportSize({width:1440,height:940});
      }
      await collapse(live);
      await expect(live.getByRole('listitem')).toHaveCount(3);
      report.activity[step] = rows.map(row=>row.kind);
      report.checked.push(step);
    },
    async continuing({panel,snap,status}) {
      const live = activities(panel).last();
      await expect.poll(()=>live.innerText()).toContain('HomePage.vue');
      const current = await status();
      assert.equal(current.state,'running');
      inspect(current,1);
      await expand(live,1);
      await snap('second-round-live');
      await collapse(live);
      report.checked.push('live-round-isolation');
    },
    // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
    async restoredHistory({panel,snap,status,previousReply,history}) {
    // end
      await expect(panel).toContainText('累计 11.75 积分');
      await expect(panel).not.toContainText(budgetCopy);
      const current = await status();
      inspect(current,1);
      assert.equal(current.state,'completed');
      assert.equal(current.billing.status,'settled');
      assert.equal(current.controls.canContinue,true);
      const logs = activities(panel);
      const second = logs.last();
      await expect(toggle(second,true)).toBeVisible();
      const first = logs.nth((await logs.count())-2);
      assert.ok((await logs.count())>=2);
      await expect(second.getByRole('listitem')).toHaveCount(0);
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      const original = await expand(first,0);
      if (feedback) {
        const historyRows = (await history.page(null)).records;
        const record = historyRows.find(row=>row.answer?.developmentRun?.activity?.some(event=>event.text===firstNotice));
        assert.ok(record?.answer);
        for (const item of [firstNotice,repairNotice,issue.message]) {
          assert.ok(original.includes(item));
          assert.ok(!record.answer.text?.includes(item));
          assert.ok(!record.summary?.includes(item));
        }
        await expect(summary(first)).toHaveCount(0);
        await expect(problem(first)).toHaveCount(0);
        report.checked.push('messages-recovered-from-previous-turn-only');
      }
      // end
      await snap('first-round-history');
      await collapse(first);
      const details = await expand(second,1);
      assert.ok(details.includes('编译通过'));
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      if (feedback) {
        assert.equal(current.activity.filter(row=>row.text===previousReply).length,1);
        assert.equal((await panel.innerText()).split(previousReply).length,2);
        for (const text of [previousReply,firstNotice,repairNotice,issue.message]) assert.ok(!details.includes(text));
        await expect(summary(second)).toHaveCount(0);
        report.checked.push('final-reply-not-repeated-in-expanded-log');
      }
      // end
      await snap('restored-over-ten');
      await collapse(second);
      report.activity.previousAttempt = digest(current.attempt).slice(0,8);
      report.checked.push('restored-history-isolated-over-ten');
    },
    async completed({panel,snap,status},command) {
      await expect(panel).toContainText('累计 18 积分');
      await expect(panel).not.toContainText(budgetCopy);
      await expect.poll(async ()=>(await status()).state).toBe('completed');
      const current = await status();
      const rows = inspect(current,2);
      assert.equal(current.usage.credits,18);
      assert.equal(current.billing.status,'settled');
      assert.equal(current.controls.canContinue,true);
      assert.equal(command.action,'followup');
      assert.equal(digest(command.attempt).slice(0,8),report.activity.previousAttempt);
      assert.notEqual(current.attempt,command.attempt);
      const last = activities(panel).last();
      await expect(toggle(last,true)).toBeVisible();
      assert.ok((await expand(last,2)).includes('编译通过'));
      await snap('completed-third');
      await collapse(last);
      report.activity.third = rows.map(row=>row.kind);
      report.checked.push('continued-same-task-over-ten');
    },
    // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
    verifyReport(commands) {
      if (feedback) {
        const prompts = commands.map(command=>command.prompt).filter(Boolean);
        assert.ok(prompts.length>2);
        for (const text of [firstNotice,repairNotice,issue.message]) assert.ok(!prompts.some(prompt=>prompt.includes(text)));
        report.activity.checkedPrompts = prompts.length;
        report.checked.push('no-progress-text-in-followups');
      }
      if (report.activity.console) {
        assert.deepEqual(report.activity.console.unexpected,[]);
        report.checked.push('no-unexpected-console-errors');
      }
    // end
      assert.deepEqual(report.violations,[]);
      if (vite) assert.ok(report.vite.modules['/src/ai-client/ClientProjectStudio.vue'] &&
        report.vite.modules['/src/ai-client/studio-run-chat.js']);
    },
  };
}
// end
