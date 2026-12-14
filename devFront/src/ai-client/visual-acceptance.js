// modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
import {projectPageLayout,mountedVueFiles} from './variable-usage.js';
import {reviewVisualLayout,visualViewports} from './visual-review.js';

function reviewScope(files,changed) {
  const layout=projectPageLayout(files);
  const all=layout.pages || [{id:'home',title:'首页',file:layout.home}];
  const affected=new Set(), local=new Set();
  for (const page of all) {
    const owners=mountedVueFiles(files,page.file);
    for (const path of changed) {
      if (!owners.has(path)) continue;
      local.add(path);
      affected.add(page);
    }
  }
  const global=changed.filter(path=>!local.has(path) || path===layout.registry || path===layout.entry ||
    /^src\/(?:layouts|styles)\//.test(path));
  const pages=global.length || !affected.size ? all : [...affected];
  return {pages,changed,global};
}

const remedies={
  occlusion:'调整遮挡层、控件间距及固定栏占位，确保原操作可见可点。',
  overflow:'按容器重排，长文本可换行，宽表格使用局部滚动。不可隐藏页面溢出来掩盖问题。',
  alignment:'核对同组网格、基线、间距和位移，按可用宽度换行。',
  chart:'为图表容器保留有效宽高，容器变化后调用 resize 并保留图表及数据。',
  blank:'检查首屏挂载、响应式隐藏条件和有效高度，恢复原页面内容。'
};

function guardInventory(expected,receipt,findings) {
  for (const previous of expected.guards) {
    const current=receipt.inventory.find(item=>item.pageId===previous.pageId && item.width===previous.width);
    if (!current || (current.charts>=previous.charts && current.controls>=previous.controls)) continue;
    const view=visualViewports.find(item=>item.width===previous.width);
    const page=expected.pages.find(item=>item.id===previous.pageId);
    findings.push({...previous,message:'「'+page.title+'」'+view.label+' '+view.width+'×'+view.height+
      '，修复后原有图表或操作控件消失，请恢复内容并修正布局。'});
  }
  for (const issue of findings) {
    if (!['chart','occlusion'].includes(issue.kind)) continue;
    const current=receipt.inventory.find(item=>item.pageId===issue.pageId && item.width===issue.width);
    if (!current || expected.guards.some(item=>item.signature===issue.signature && item.width===issue.width)) continue;
    expected.guards.push({signature:issue.signature,pageId:issue.pageId,file:issue.file,kind:issue.kind,
      width:issue.width,charts:issue.kind==='chart'?Math.max(current.charts,1):0,
      controls:issue.kind==='occlusion' ? current.controls : 0});
  }
}

export function createVisualAcceptance({original,previous}) {
  let expected=previous, notes=[];
  const prior=new Map();
  async function inspect(files,changed,bindings,signal,step) {
    signal.throwIfAborted();
    notes=[];
    const scope=reviewScope(files,changed);
    if (expected) {
      for (const page of scope.pages) {
        if (!expected.pages.some(previous=>previous.id===page.id)) expected.pages.push(page);
      }
      scope.pages=expected.pages;
    }
    const title=scope.pages.map(page=>page.title).join('、');
    step('检查桌面、平板和手机布局',title+' · '+visualViewports.map(view=>view.width+'×'+view.height).join(' / '),'running','preview');
    const report=await reviewVisualLayout(files,bindings,scope,signal);
    signal.throwIfAborted();
    const findings=[],inherited=[];
    const incomplete=report.receipt.checked.length!==scope.pages.length*visualViewports.length;
    if (incomplete && !report.findings.length) {
      step('视觉验收未完成',report.notes.join('\n'),'failed','preview');
      return [{message:report.notes.join('\n') || '未取得全部预览尺寸的测量结果，请重新验收。'}];
    }
    for (const issue of report.findings) {
      // Check unchanged owners against the pre-edit draft before asking to alter a shared style or parent.
      if (issue.owner && !changed.includes(issue.owner) && original[issue.owner]===files[issue.owner]) {
        if (!prior.has(issue.pageId)) {
          const before=reviewScope(original,[]);
          const page=before.pages.find(page=>page.id===issue.pageId);
          const baseline=page && await reviewVisualLayout(original,bindings,{pages:[page]},signal);
          prior.set(issue.pageId,baseline?.findings || []);
        }
        if (prior.get(issue.pageId).some(old=>old.signature===issue.signature && old.width===issue.width &&
            old.description===issue.description)) {
          inherited.push(issue);
          continue;
        }
      }
      findings.push(issue);
    }
    if (findings.length && !expected) {
      expected={pages:scope.pages.map(({id,title,file})=>({id,title,file})),guards:[]};
    }
    if (expected) guardInventory(expected,report.receipt,findings);
    if (findings.length) {
      const details=findings.slice(0,8).map(issue=>(issue.file ? issue.file+' · ' : '')+issue.message);
      step('视觉验收未通过',details.join('\n'),'failed','preview');
      for (const issue of findings) {
        if (remedies[issue.kind]) issue.message+=' '+remedies[issue.kind]+' 仅调整布局，保留内容、绑定和交互。';
      }
    } else {
      notes=report.notes;
      if (inherited.length) notes.push('原稿已有布局问题，本轮保留未改区域。'+inherited[0].message);
      if (expected && !inherited.length) notes=notes.map(note=>'布局已自动修复。'+note);
      step('视觉验收结果',notes.join('\n'),'done','preview');
    }
    return findings;
  }
  return {inspect,get notes(){return notes;},get expected(){return expected;}};
}
// end
