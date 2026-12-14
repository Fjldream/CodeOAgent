// modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
import test from 'node:test';
import assert from 'node:assert/strict';
import {cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ClientError,createStore,publish,publishedRelease,verifiedRelease} from '../src/project-store.mjs';
import {createInstanceHost,loadInstance} from '../runtime/host.mjs';
import {listen} from '../src/http.mjs';
import {loginAppearancePath,parseLoginAppearance,renderLoginDocument,resolveLoginAppearance} from '../src/login-appearance.mjs';

const logo = 'src/assets/company.svg';
const background = 'src/assets/park.png';
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF1kAAAAASUVORK5CYII=';
const svg = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="10"/></svg>').toString('base64');
const source = {brandName:'测试 & 品牌',title:'<测试门户>',subtitle:'使用 KF 账号',logo,background,layout:'form-left',primaryColor:'#174083'};
const files = {[loginAppearancePath]:JSON.stringify(source),[logo]:svg,[background]:png};
const template = readFileSync(new URL('../runtime/index.html',import.meta.url),'utf8');

test('登录外观只接受声明式字段和本工程图片，文案按文本渲染',()=>{
  assert.deepEqual(parseLoginAppearance(files[loginAppearancePath],new Set([logo,background])),source);
  const existing = renderLoginDocument(template);
  assert.match(existing,/<title>KingFusion<\/title>/);
  assert.match(existing,/id="login-heading">登录<\/h1>/);
  assert.equal(resolveLoginAppearance({}),undefined);
  assert.equal(resolveLoginAppearance({[loginAppearancePath]:'{}'}),undefined);
  const rendered = renderLoginDocument(template,resolveLoginAppearance(files));
  assert.match(rendered,/data-layout="form-left"/);
  assert.match(rendered,/id="login-heading">&lt;测试门户&gt;<\/h1>/);
  assert.match(rendered,/<title>测试 &amp; 品牌<\/title>/);
  assert.ok(rendered.includes(svg) && rendered.includes(png));
  for (const bad of [{logo:'https://other.example/logo.svg'},{background:'src/assets/missing.png'},{loginUrl:'/other'},
    {primaryColor:'var(--var)'},{layout:'<b>left</b>'},{logo:'src/App.vue'}])
    assert.throws(()=>resolveLoginAppearance({...files,[loginAppearancePath]:JSON.stringify(bad)}),/登录页/);
  assert.throws(()=>renderLoginDocument(template,{logo:'data:text/html;base64,AA=='}),/有效图片/);
});

test('保存验证引用，发布时只冻结选用的公开登录资源，并保持历史版本',async t=>{
  const dir = mkdtempSync(join(tmpdir(),'kf-login-appearance-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const store = createStore(dir);
  const tenant='tenant', id='company';
  const base = store.create(tenant,id,'项目',{schema:2,pressure:null,alarm:null},'default','18',2);
  const build = (_draft,site) => {mkdirSync(site);writeFileSync(join(site,'index.html'),'业务内容');};
  const initial = await publish(store,tenant,id,base.revision,build);
  assert(!initial.files.some(([path])=>path==='login-appearance.json'));
  assert.throws(()=>store.save(tenant,id,base.revision,{files:{[loginAppearancePath]:files[loginAppearancePath]}}),/已添加的图片/);
  const saved = store.save(tenant,id,base.revision,{files:{...files,'src/assets/private.png':png}});
  const branded = await publish(store,tenant,id,saved.revision,build);
  const rel = publishedRelease(store,tenant,id,branded.releaseId).directory;
  assert(branded.files.some(([path])=>path==='login-appearance.json'));
  const publicAppearance = JSON.parse(readFileSync(join(rel,'login-appearance.json'),'utf8'));
  assert.deepEqual(publicAppearance,{...source,logo:svg,background:png});

  const appRoot = join(dir,'kingaiclient',id,'app');
  const app = join(appRoot,'project');
  mkdirSync(app,{recursive:true});
  writeFileSync(join(appRoot,'project.json'),JSON.stringify({guid:id}));
  writeFileSync(join(app,'externalconfig.json'),JSON.stringify({tenant:{tenantId:tenant}}));
  const runtimeRelease = await publish(store,tenant,id,saved.revision,build,stage=>{
    writeFileSync(join(stage,'runtime-sources.json'),'{"schema":1,"variables":[]}');
    writeFileSync(join(stage,'authManager.json'),'{"currentAuth":1,"roleResourceList":[]}');
  });
  cpSync(publishedRelease(store,tenant,id,runtimeRelease.releaseId).directory,join(app,'release'),{recursive:true});
  const host = createInstanceHost(loadInstance(app),{authorize:()=>{throw new ClientError(401,'请登录');}},{});
  const origin = await listen(host,0);
  t.after(()=>new Promise(done=>{host.close(done);host.closeAllConnections();}));
  const screen = await (await fetch(origin)).text();
  assert.ok(screen.includes(svg) && screen.includes(png));
  assert.match(screen,/<title>测试 &amp; 品牌<\/title>/);
  assert.ok(!screen.includes('业务内容'));
  assert.equal((await fetch(origin+'/installed')).status,401);
  const reset = store.save(tenant,id,saved.revision,{files:{[loginAppearancePath]:'{}'}});
  const restored = await publish(store,tenant,id,reset.revision,build);
  assert(!restored.files.some(([path])=>path==='login-appearance.json'));
  assert.equal(verifiedRelease(rel).releaseId,branded.releaseId);
  writeFileSync(join(rel,'login-appearance.json'),'{}');
  assert.throws(()=>verifiedRelease(rel),/校验失败/);
});
// end
