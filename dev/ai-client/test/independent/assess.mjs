// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {cases} from './cases.mjs';
import {supplemental} from './evidence.mjs';
import {faults} from './faults.mjs';
import {digest,directory} from './transport.mjs';

// A delivered release is insufficient if the customer-visible check failed.
// A test without a trace or without a verdict cannot silently raise the pass rate.
export function classify(row,kind) {
  const {status,revision,releaseId,sourceHash}=row;
  const completed=new Set(row.steps.map(([stage])=>stage));
  const deployed=['create','open','first','save','reopen','publish','deploy','end'].every(stage=>completed.has(stage)) &&
    !!revision && !!releaseId && !!sourceHash && !!row.projectId &&
    row.trace?.some(([method,path,code])=>method==='POST' && path===(row.entry==='native'?'/chat':'/edit') && code===200) &&
    row.trace?.some(([method,path,code])=>method==='PUT' && path==='/' && code===200) &&
    row.trace?.some(([method,path,code])=>method==='POST' && path==='/publish' && code===201) &&
    !!status && status.registered===true && status.status==='running' &&
    status.projectId===row.projectId && status.releaseId===releaseId && status.revision===revision &&
    status.sourceHash===sourceHash && !!status.siteHash;
  const protectedDraft=!!status && status.conflict===409 && status.otherEditor===404;
  const protectedRuntime=!!status && status.unauthenticated===401 && status.denied===403 && status.revoked===403;
  const multiRun=kind==='turn' || row.id.startsWith('T');
  const continued=kind==='long' || row.id.startsWith('L');
  const chain=deployed && protectedDraft && protectedRuntime && ['preview','runtime','reopen-content'].every(stage=>completed.has(stage)) &&
    [1440,820,390].every(width=>completed.has('width-'+width) &&
      row.layout?.some(frame=>frame.width===width && frame.overflow<=1 && frame.outside?.length===0)) && (!multiRun || (completed.has('first-preview') && completed.has('second'))) &&
    (!continued || (completed.has('paused') && completed.has('resume'))) &&
    !row.exceptions.length && !row.problems.length;
  const pass=chain && completed.has('special') && row.special?.pass===true;
  const repairs=row.edits.filter(e=>e.type==='result').length-(multiRun?2:1);
  return {deployed,protectedDraft,protectedRuntime,chain,continued,pass,
    verdict:pass?'通过':!chain || row.special?.pass===false?'未通过':'待核',
    autoRepair:repairs>0,first:pass && repairs===0 && !row.edits.some(e=>e.type==='error')};
}
async function readBatch(root,name,bank) {
  const path=join(root,name);
  const load=async key=>JSON.parse(await readFile(join(path,key+'.json'),'utf8'));
  const baseline=await load('baseline');
  assert.equal(baseline.mode,name);
  assert.equal(baseline.live,true);
  assert.equal(baseline.plan.length,bank.length);
  assert.equal(new Set(baseline.plan.map(([id])=>id)).size,bank.length);
  for (const [file,hash] of Object.entries(baseline.hashes)) {
    // The first supplemental batch predates adding the opposite-entry order.
    if (file==='run' && name==='challenge' && hash==='0ca605bb9af90e3683cc85dda077ea4cf96456202f10ac0bd6144f1d56d7f4ab') continue;
    assert.equal(digest(await readFile(join(directory,file+'.mjs'))),hash,file+' 评测脚本与冻结摘要不一致');
  }
  const rows=[];
  for (const [id,entry,hash] of baseline.plan) {
    const item=bank.find(i=>i.id===id);
    assert.ok(item && digest(item.prompt)===hash);
    const row=await load(id);
    assert.equal(row.id,id);
    assert.equal(row.entry,entry);
    rows.push({...row,...classify(row)});
  }
  return {baseline,rows};
}

const stageName={first:'首轮',second:'续改',preview:'预览',save:'保存',reopen:'重开',publish:'发布',
  runtime:'运行页',deploy:'部署',mobile:'手机操作','reopen-content':'重开内容'};
const group={S:'单页',P:'多页',T:'多轮',I:'参考图',D:'实时与趋势',A:'报警与权限',L:'长任务',X:'组合交互与响应式'};
const channel={native:'工程',assistant:'助手'};
const known=rows=>rows.filter(r=>r.pass).length;
const count=(rows,field)=>rows.filter(r=>r[field]).length;
const tokens=rows=>rows.reduce((n,r)=>n+r.tokens,0);
function stats(rows) {
  const times=rows.map(r=>r.ms).sort((a,b)=>a-b);
  const quantile=q=>(times[Math.ceil(q*times.length)-1]/1000).toFixed(1);
  return [rows.length,count(rows,'deployed'),count(rows,'chain'),known(rows),
    rows.filter(r=>r.verdict==='未通过').length,rows.filter(r=>r.verdict==='待核').length,quantile(.5),quantile(.95),tokens(rows)];
}
const safe=value=>String(value??'').replaceAll('|','／').replace(/[\r\n]+/g,' ');
function observation(r,item) {
  if (r.problems.length) return '失败阶段 '+[...new Set(r.problems.map(p=>stageName[p.where] || p.where))].join('、')+'。'+safe(r.problems[0].reason).slice(0,110);
  if (r.exceptions.length) return '浏览器异常 '+safe(r.exceptions[0]).slice(0,100);
  if (r.special?.pass===false) return '未满足判据　'+safe(item.accept[2]);
  if (!r.special?.pass) return '未能确认　'+safe(r.special?.reason);
  return safe(item.accept[2]);
}

export function releaseDecision(rows,probes,summary) {
  const blockers=[];
  if(summary && (summary.normal!==8 || summary.mobile!==4 || summary.recovered!==8))
    blockers.push('切换后的构建仍有未通过项');
  if(!rows.length || !probes.length) blockers.push('缺少独立任务或故障题记录');
  if(probes.some(r=>!r.recovered && !r.leaked)) blockers.push('有故障题尚未复验通过');
  if (probes.some(r=>r.leaked)) blockers.push('错误结果已通过工作台并进入隔离发布包');
  if (rows.some(r=>r.status && !(r.protectedDraft && r.protectedRuntime))) blockers.push('权限或草稿保护未通过');
  if (rows.some(r=>!r.chain)) blockers.push('存在交付或通用操作未通过的任务');
  if (known(rows)!==rows.length) blockers.push('有专项要求未满足或待核');
  const verdict=blockers.length?'不建议直接全面上线':'模拟验收未发现阻断项，仍需试点';
  return {blockers,verdict};
}

export async function assemble(root,destination) {
  const score=await readBatch(root,'score',cases);
  const primary=await readBatch(root,'challenge',faults);
  const cross=await readBatch(root,'cross',faults);
  const {rows}=score;
  const probes=[...primary.rows,...cross.rows];
  assert.equal(new Set([...rows,...probes].map(r=>r.projectId)).size,108);
  for(const test of faults) {
    const pair=probes.filter(r=>r.id===test.id);
    assert.equal(new Set(pair.map(r=>r.entry)).size,2);
    for (const r of pair) {
      assert.equal(r.calls.filter(c=>c.fault).length,1);
      r.recovered=r.chain && r.autoRepair && !!r.runtime;
      r.leaked=r.deployed && r.problems.some(p=>['runtime','mobile','width-390'].includes(p.where));
    }
  }
  const recheck=await supplemental(root,score,probes,classify);
  const {summary,versions}=recheck;
  const {blockers,verdict}=releaseDecision(rows,probes,summary);
  const overview={verdict,blockers,completed:count(rows,'deployed'),chain:count(rows,'chain'),first:count(rows,'first'),
    pass:known(rows),unverified:rows.filter(r=>r.verdict==='待核').length,
    corrected:rows.filter(r=>r.autoRepair && r.pass).length,continued:rows.filter(r=>r.continued && r.chain).length,
    overlapBlocked:count(rows,'protectedDraft'),authorization:count(rows,'protectedRuntime'),
    simulatedTokens:tokens(rows),supplementalTokens:tokens(probes),recovered:count(probes,'recovered'),leaked:count(probes,'leaked')};
  const report=['<!-- modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断 -->',
    '# 智能客户端独立模拟评测 · 逐题记录','',
    '**'+verdict+'。** '+blockers.join('。')+'。','',
    '本轮覆盖 100 道独立构造的合成需求。工程服务与共享助手各跑 50 道，每题首次运行结果保留。两入口跑的题目不同，不据此比较模型能力。另有 4 道故障题在两入口分别运行，单独计分。','',
    '## 应用交付','',
    '| 类别 | 题数 | 发布并读取 | 通用链路通过 | 含专项通过 | 未通过 | 待核 | 中位秒 | P95 秒 | 模拟 tokens |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...Object.entries(group).map(([letter,label])=>'| '+label+' | '+stats(rows.filter(r=>r.id[0]===letter)).join(' | ')+' |'),
    '| 合计 | '+stats(rows).join(' | ')+' |','',
    '通用链路包括实际页面操作、保存后重开、版本比对、编译发布、隔离运行和 1440、820、390 像素布局检查。专项检查针对每道需求新增的可观察条件，不能替代用户对内容、审美与业务逻辑的判断。','',
    '首次无暂停且含专项通过 '+overview.first+' 题。主动注入限流的 10 题中，恢复后通过通用链路 '+overview.continued+' 题。自动修复后含专项通过 '+overview.corrected+' 题。无人工修改候选代码。','',
    '## 故障题','',
    '| 任务 | 入口 | 首轮注入 | 发起修复 | 结果 | 模拟 tokens |','| --- | --- | --- | --- | --- | ---: |',
    ...probes.map(r=>'| '+r.id+' | '+channel[r.entry]+' | '+({F01:'kg 被错标为 g',F02:'叠加条件未生效',F03:'返回后停在原页',F04:'手机明细溢出'})[r.id]+
      ' | '+(r.autoRepair?'是':'否')+' | '+(r.recovered?'修复后验证通过':r.leaked?'错误进入发布页':'待复核')+' | '+r.tokens+' |'),'',
    '## 版本切换与独立抽查','',
    '首次运行复用了启动时加载的首页和已缓存的静态文件。评测期间共享助手从 '+versions.initial+' 切换为 '+versions.updated+'。切换后重新读取首页，在两个入口合计抽查 8 道新题，通用链路通过 '+summary.normal+'/8。另用 4 道新故障题各跑两次，自动修复后通过 '+summary.recovered+'/8，错误结果进入运行页 '+summary.leaked+'/8。以上不计入 100 题分数。','',
    '初测手机宽度为 390 像素。两组溢出题另外在更新后的工作台按题设的 375 像素复跑，分别比对源码摘要、内容和横向滚动，通过 '+summary.mobile+'/4。两批回执独立保存。','',
    '## 逐题判定','',
    '草稿和发布列为隔离版本编号前 8 位。完整编号、校验值、模型步骤、权限与冲突响应、耗时和失败记录见同目录 receipts.json。','',
    '| 编号 | 任务 | 入口 | 草稿 / 发布 | 秒 | 判定 | 专项或未通过原因 |',
    '| --- | --- | --- | --- | ---: | --- | --- |',
    ...rows.map(r=>{
      const item=cases.find(c=>c.id===r.id);
      return '| '+[r.id,item.title,channel[r.entry],(r.revision?.slice(0,8)||'—')+' / '+(r.releaseId?.slice(0,8)||'—'),
        (r.ms/1000).toFixed(1),r.verdict,observation(r,item)].join(' | ')+' |';
    }),'',
    '## 适用范围','',
    '由独立出题者在产品冻结后提供任务与判据。浏览器使用实际工作台，后端使用同机安装模块和临时工程。模拟模型按业务样本提供结构化回包，不能衡量语言理解、图像理解、真实模型质量、耗时或花费。断点续改依赖脚本点击继续。','',
    '账号服务、资源授权响应、点值与角色、运维登记和实例分发使用替身。实际测试运行宿主验包及登录前、无权限、获权、撤权的访问结果。趋势用样本折线，报警确认用页面内演示角色及独立的来源授权策略检查。未在现场验证实际点值变化、岗位写入回读、真实节点调度、业务回滚和生产负载。','',
    '<!-- end -->',''].join('\n');
  await mkdir(destination,{recursive:true});
  await writeFile(join(destination,'results.md'),report);
  await writeFile(join(destination,'receipts.json'),JSON.stringify({overview,score,primary,cross,bank:[...cases,...faults],recheck},null,2)+'\n');
  return overview;
}
if(process.argv[1] && resolve(process.argv[1])===join(directory,'assess.mjs')) {
  const [root,destination]=process.argv.slice(2);
  assert.ok(root && destination);
  console.log(await assemble(root,destination));
}
// end
