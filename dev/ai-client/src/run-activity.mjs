// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
import {newApplicationFile,validSourcePath} from './project-assets.mjs';
// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
import {compileProblem,progressText} from './run-feedback.mjs';
// end

const maxEntries = 128;
// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
// A long series of builds should not evict the few words the assistant
// actually shared. Keep the overall bound and the original ordering.
function retain(rows) {
  if (rows.length<=maxEntries) return rows;
  const pinned = new Set(rows.filter(row=>row.kind==='progress').slice(-6));
  let discard = rows.length-maxEntries;
  return rows.filter(row=>{
    if (!discard || pinned.has(row)) return true;
    discard--;
    return false;
  });
}
// end
const tools = new Set(['read_project','find_points','edit_draft','ask_user','inspect_preview']);
const fileTools = new Set(['read','edit','write']);
const fileName = value => typeof value==='string' && value.length<=180 && validSourcePath(value);

// An observer never drives the engine, extends a deadline or writes to disk.
// Tool intent can be read between commits. Outcomes are visible only with
// the checkpoint that proves them. Discard all unrecognized fields.
export function createRunActivity() {
  let sequence = 0;
  // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
  let observations = [];
  let lastProgress = '';
  // end
  const event = entry => ({id:++sequence,at:Date.now(),...entry});
  function observe(input) {
    try {
      const {kind,file,tool} = input;
      let entry;
      if (kind==='search') entry = {kind};
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      else if (kind==='progress') {
        const text = progressText(input.text);
        if (!text || text===lastProgress) return;
        lastProgress = text;
        entry = {kind,text};
      }
      // end
      else if ((kind==='tool' || kind==='tool-error') && tools.has(tool)) entry = {kind,tool};
      else if (fileTools.has(kind) && fileName(file) && (kind==='read' || newApplicationFile(file)))
        entry = {kind,file};
      else return;
      observations.push(event(entry));
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      observations = retain(observations);
      // end
    } catch { /* Malformed optional telemetry has no effect on a tool call. */ }
  }
  function list(head) {
    const committed = head.activity || [];
    const cursor = committed.at(-1)?.id ?? 0;
    // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
    return retain(committed.concat(observations.filter(item => item.id>cursor)));
    // end
  }
  function checkpoint(head,patch,type,delta) {
    try {
      const rows = list(head);
      const add = (kind,file) => rows.push(event(fileName(file) ? {kind,file} : {kind}));
      if (type==='checkpoint') {
        const {before,after} = delta;
        for (const file of new Set([...Object.keys(before),...Object.keys(after)])) {
          if (before[file]!==after[file] && fileName(file) && newApplicationFile(file))
            add(!Object.hasOwn(after,file) ? 'delete' : Object.hasOwn(before,file) ? 'update' : 'create',file);
        }
        if (patch.build?.status==='pending') add('build');
      } else if (type==='preview' && patch.build?.revision===head.revision) {
        // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
        if (patch.build.status==='failed') {
          const first = patch.build.issues?.[0];
          add('compile-error',first?.file);
          if (first) Object.assign(rows.at(-1),{issue:compileProblem(first),count:patch.build.issues.length});
        }
        // end
        else {
          add('compiled');
          if (patch.runtime?.status==='passed') add('mounted');
          if (patch.runtime?.status==='failed') add('runtime-error');
        }
      } else if (type==='verification') {
        add(patch.verification?.status==='passed' ? 'verified' : 'verification-error');
      } else if (type==='dispatch' || type==='session') add(type);
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      return {...patch,activity:retain(rows)};
      // end
    } catch { return patch; }
  }
  return {observe,list,checkpoint};
}
// end
