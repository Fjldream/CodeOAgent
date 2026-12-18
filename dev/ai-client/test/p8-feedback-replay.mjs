// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
// Invoke on a read-only, verified set of historical snapshots. The caller
// supplies the actual compiler. Never import a generated module, write back
// changes, query a provider, or export message contents and project sources.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createCompileFeedback,createNativeProgress} from '../src/run-feedback.mjs';
import {createRunActivity} from '../src/run-activity.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const chartImport = '../../composables/charts.js';
const chartPath = '../composables/charts.js';
const router = 'vue-router';
const problem = (issues,name)=>issues.filter(i=>i.message==='无法解析工程引用 '+name).length;

export function replayWorkBuddyFeedback({trees,blobs,events,publicEvents},compile) {
  const tracker = createRunActivity();
  const feedback = createCompileFeedback();
  const check = (files,revision)=>compile(files,revision,
    {schema:2,pressure:null,alarm:null,variables:[],dataSources:[]},undefined,true).issues;
  const result = {versions:0,failed:0,passed:0,hints:0,duplicateHints:0,routerFailures:0,
    routerHints:0,chartFailures:0,chartSuggestions:0,delivered:[],modelRequests:0};
  let last,head={},lastFiles;
  for (const {revision,build} of events) {
    const files = Object.fromEntries(trees[revision].map(([name,key])=>[name,blobs[key]]));
    assert.ok(hash(files)===revision);
    const issues=check(files,revision);
    assert.equal(build,issues.length ? 'failed' : 'compiled');
    const receipt={revision,status:build,issues};
    const version=++result.versions;
    result[issues.length?'failed':'passed']++;
    if (problem(issues,router)) result.routerFailures++;
    if (problem(issues,chartImport)) result.chartFailures++;
    feedback.observe({...receipt,issues:issues.slice(0,12)});
    const text=feedback.take(revision,files);
    if (feedback.take(revision,files)) result.duplicateHints++;
    if (text) {
      assert.ok(issues.length && text.includes(revision.slice(0,8)));
      result.hints++;
      const navigation=text.includes(router);
      const charts=text.includes('相对路径为 '+chartPath);
      if (navigation) result.routerHints++;
      if (charts) result.chartSuggestions++;
      result.delivered.push({version,navigation,charts});
    }
    head=tracker.checkpoint({...head,revision},{build:receipt},'preview');
    assert.equal(head.activity.at(-1).kind,issues.length ? 'compile-error' : 'compiled');
    if (issues.length) assert.equal(head.activity.at(-1).count,issues.length);
    last=issues;
    lastFiles=files;
  }
  assert.equal(result.duplicateHints,0);
  assert.ok(result.routerHints>0 && result.chartSuggestions>0);
  // The offline simulator may only change its own copy. Check that the
  // suggested import removes the error without claiming the app is fixed.
  const corrected={...lastFiles};
  for (const issue of last) {
    if (issue.message!=='无法解析工程引用 '+chartImport) continue;
    const {file}=issue;
    const hint=createCompileFeedback();
    hint.observe({status:'failed',revision:'copy',issues:[issue]});
    const target=/相对路径为 ([^。]+)。/.exec(hint.take('copy',lastFiles))?.[1];
    if (target===chartPath) corrected[file]=corrected[file].replaceAll(chartImport,target);
  }
  const after=check(corrected,hash(corrected));
  result.simulatedCopy={before:last.length,after:after.length,chartIssuesBefore:problem(last,chartImport),
    chartIssuesAfter:problem(after,chartImport),originalIntact:hash(lastFiles)===events.at(-1).revision};
  assert.equal(result.simulatedCopy.chartIssuesAfter,0);
  assert.ok(result.simulatedCopy.originalIntact);

  // The saved CLI history is not a wire trace. Map only output_text and
  // subsequent tool boundaries to documented SDK events, omitting all inputs.
  const rendered=[];
  const native=createNativeProgress({model:'offline',getSession:()=>'isolated',clean:t=>t.trim(),
    emit:item=>rendered.push(item.text)});
  const stats={tools:0,publicMessages:0,positions:[],lengths:[]};
  for (const item of publicEvents) {
    if (item==='tool') stats.tools++;
    else {
      stats.publicMessages++;
      stats.positions.push(stats.tools);
      stats.lengths.push([...item.text].length);
    }
    const block=item==='tool' ? {type:'tool_use'} : {type:'text',text:item.text};
    native.read({type:'assistant',session_id:'isolated',parent_tool_use_id:null,
      message:{role:'assistant',model:'offline',content:[block]}});
  }
  native.read({type:'result'});
  result.publicProjection={...stats,shown:rendered.length,unchanged:rendered.length>0 &&
    rendered.every(text=>publicEvents.some(item=>item.text?.trim()===text)),rawTextExported:false};
  return result;
}
// end
