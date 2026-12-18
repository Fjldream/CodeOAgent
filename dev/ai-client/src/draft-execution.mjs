// modified by jinlong.feng at 2026-12-16 智能客户端通用任务执行与恢复
import {posix} from 'node:path';
import {newApplicationFile,validSourcePath} from './project-assets.mjs';
// modified by jinlong.feng at 2026-12-17 智能客户端Agent执行架构重构
import {dialogueReadOptions} from './dialogue-history.mjs';
import {copyCommandIssue,copyEditFields} from './workspace-command.mjs';
// end

// A rejection is emitted only before persistence. A failed save, cancellation
// or unknown transport outcome must never be converted to a retryable action.
export function rejectedDraft(code,file,message) {
  return Object.assign(Error(message),{draftFault:{code,file}});
}

// modified by jinlong.feng at 2026-12-17 智能客户端工具回执隔离与调用恢复
// Wire shape is shared by the provider and the execution boundary. Only
// validate the command itself. Source text, point values and user strings
// are opaque. Authorization, version and persistence checks stay in the draft.
const writeKeys=new Set(['file','version','oldText','newText','source']);
const segmentKeys=['part','chunk','final','restart'];
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
const planKeys=['tasks','completedTasks','completionEvidence','addedTasks','reopenTasks','taskMoves','supplementSteps','worklist'];
// end
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
const commandKeys=new Set([...writeKeys,...segmentKeys,...planKeys,'summary','discardPartial','bind','files','edits']);
// end
const objectValue=value=>value && typeof value==='object' && !Array.isArray(value);
// modified by jinlong.feng at 2026-12-17 智能客户端Agent执行架构重构
export function draftCommandIssue(args,working=false) {
  if (working) {
    const issue=copyCommandIssue(args);
    if (issue) return issue;
  }
// end
  const invalid=(item,hint)=>({file:typeof item?.file==='string' ? item.file : undefined,hint});
  const fields='只能使用当前工具声明的参数。历史回执不是待执行的请求，已保存的文件无需重发。';
  // modified by jinlong.feng at 2026-12-17 智能客户端Agent执行架构重构
  if (!objectValue(args) || Object.keys(args).some(key=>!commandKeys.has(key) &&
      !(working && Object.hasOwn(copyEditFields,key)))) return invalid(args,fields);
  // end
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
// modified by jinlong.feng at 2026-12-17 智能客户端候选稿校验与交付保护
  if (Object.hasOwn(args,'edits')) {
    if (Object.keys(args).some(key=>!['summary','file','version','edits'].includes(key)) ||
        typeof args.file!=='string' || typeof args.version!=='string' || !args.version.trim() ||
        !Array.isArray(args.edits) || !args.edits.length || args.edits.length>16 ||
        args.edits.some(row=>!objectValue(row) || Object.keys(row).some(key=>!['oldText','newText'].includes(key)) ||
          typeof row.oldText!=='string' || !row.oldText.trim() || typeof row.newText!=='string'))
      return invalid(args,'同一文件多处修正只传 file、当前 version 和 edits 数组，每项只传唯一原文 oldText 和替换文本 newText。');
  }
  if (Object.hasOwn(args,'completionEvidence')) {
// end
    const keys=['step','file','excerpt'];
    if (!Array.isArray(args.completedTasks) || !args.completedTasks.length ||
        Object.keys(args).some(key=>key!=='summary' && !planKeys.includes(key)) ||
        !Array.isArray(args.completionEvidence) || !args.completionEvidence.length ||
        args.completionEvidence.some(row=>!objectValue(row) || Object.keys(row).some(key=>!keys.includes(key)) ||
          keys.some(key=>typeof row[key]!=='string' || !row[key].trim())))
      return invalid(args,'completionEvidence 只随 completedTasks 报告。每项填写 step、file、excerpt，不要混入写入请求或历史回执。');
  }
// end
  if (Object.hasOwn(args,'files')) {
    if (!Array.isArray(args.files) || Object.keys(args).some(key=>!['summary','files','bind'].includes(key)))
      return invalid(args,'批量写入只能单独传 files、summary 和可选绑定。');
    for (const item of args.files) {
      // modified by jinlong.feng at 2026-12-17 智能客户端Agent执行架构重构
      if (!objectValue(item) || Object.keys(item).some(key=>!writeKeys.has(key) &&
          // modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
          !(working && (key==='rewrite' || key==='rangeId')))) return invalid(item,fields);
          // end
      // end
    }
  }
  if (segmentKeys.some(key=>Object.hasOwn(args,key))) {
    // Retain the two unambiguous legacy spellings accepted by commit().
    const {part,final,restart,source,oldText,newText}=args;
    const patch=final===true && typeof oldText==='string' && typeof newText==='string' &&
      !['source','part','chunk','restart','bind','files','worklist'].some(key=>Object.hasOwn(args,key));
    if (patch) return;
    const chunk=part!==undefined && !Object.hasOwn(args,'chunk') ? source : args.chunk;
    const seal=part>1 && final===true && chunk==='';
    if (typeof args.file!=='string' || !Number.isSafeInteger(part) || part<1 ||
        typeof final!=='boolean' || typeof chunk!=='string' || (!chunk && !seal) ||
        (restart!==undefined && (typeof restart!=='boolean' || (restart && part!==1))) ||
        (Object.hasOwn(args,'source') && Object.hasOwn(args,'chunk')) ||
        ['oldText','newText','bind','discardPartial',...planKeys].some(key=>Object.hasOwn(args,key)))
      return invalid(args,'分段必须单独传 file、完整 chunk、从 1 开始的整数 part 和布尔值 final。只接续回执指明的下一段。');
  }
}
// end

export function readOnlyRoute(file,paths,contracts=[]) {
  const consumers=contracts.find(item=>item.file===file)?.consumers.filter(newApplicationFile) || [];
  const result={file,editable:false,consumers};
  if (!file.endsWith('.js') || !consumers.length) return result;
  const occupied=new Set(paths.map(path=>path.normalize('NFC').toLowerCase()));
  const stem='src/services/'+posix.basename(file,'.js');
  for (let i=0;i<=occupied.size;i++) {
    const path=stem+(i?'-'+i:'')+'.js';
    if (!newApplicationFile(path)) break;
    if (!occupied.has(path.normalize('NFC').toLowerCase())) {
      result.suggestedFile=path;
      break;
    }
  }
  return result;
}

// Resolve the same immutable view before slicing either a single or a batch
// request. Different files never share an expected digest or a read cursor.
export function readDraftSources(draft,reader,args,notify) {
  const batch=args.files!==undefined;
  const paths=batch ? args.files : [args.file];
  if (!Array.isArray(paths) || !paths.length || paths.length>8 ||
      paths.some(file=>typeof file!=='string' || !validSourcePath(file) || !/\.(vue|js|css)$/i.test(file)) ||
      (batch && args.file!==undefined && !paths.includes(args.file)))
    throw Error('请指定 1 至 8 个工程内源码路径。');
  const unique=[...new Set(paths)];
  if (unique.length>1 && args.version!==undefined)
    throw Error('version 仅用于单文件，批量请按路径传 versions。');
  if (args.versions!==undefined && (!batch || !args.versions || typeof args.versions!=='object' ||
      Array.isArray(args.versions) || Object.entries(args.versions).some(([k,v])=>!unique.includes(k) || typeof v!=='string')))
    throw Error('versions 请按 files 中的路径提供版本。');
  if (args.limit!==undefined && (!Number.isSafeInteger(args.limit) || args.limit<1 || args.limit>12000))
    throw Error('读取长度为 1–12000 字符。');
  const requests=unique.map(file=>{
    const expected=args.versions?.[file] ?? args.version;
    if (args.version!==undefined && args.version!==expected) throw Error(file+' 读取版本冲突。');
    const options={...args,file,version:expected};
    if (batch) options.limit=Math.min(args.limit??1500,Math.floor(12000/unique.length));
    try {
      return {file,options,...draft.currentSource(file,options)};
    } catch (error) {
      if (!batch) throw error;
      return {file,error:error.message};
    }
  });
  const results=requests.map(({file,options,source,pending,state,error})=>{
    const editable=newApplicationFile(file);
    if (error) return {file,editable,status:'unavailable',hint:error};
    if (typeof source!=='string') {
      if (state && !batch) throw Error('该文件尚无完整稿，请用 pending:true 读取未完成片段。');
      if (!editable && batch) return {file,editable,status:'unavailable'};
      return {...draft.missing(file),editable};
    }
// modified by jinlong.feng at 2026-12-17 智能客户端源码读取与空转判定修复
    if (!batch && !options.query && !options.offset && options.limit===undefined && source.length<=3200)
      options.limit=3200;
// modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
    const result=reader.read(file,source,{...dialogueReadOptions(source,options),
      draftWindow:true,includeSource:draft.executionVersion===2});
// end
// end
    result.editable=editable;
    if (state) Object.assign(result,{pending,nextPart:state.nextPart,
      pendingVersion:state.pendingVersion,baseVersion:state.baseVersion});
    // modified by jinlong.feng at 2026-12-17 智能客户端Agent执行架构重构
    if (draft.executionVersion===2 && editable && !pending && typeof result.source==='string') {
      const window=draft.range(file,result.offset,result.end,!batch && !!options.query);
      if (window) Object.assign(result,window);
    }
    draft.rememberRead(result);
    // end
    notify?.(file,result.alreadyRead?'cached':typeof result.source==='string'?'source':'search');
    return result;
  });
  return batch ? {files:results} : results[0];
}

// A position depends only on accepted content. Read counters, prompt text,
// goal descriptions, segment numbers and failed attempts cannot advance it.
export function executionPosition(completed,partial,bound,digest) {
  const hashes=entries=>entries.sort(([a],[b])=>a.localeCompare(b));
  return digest(JSON.stringify([
    hashes(Object.entries(completed).map(([file,source])=>[file,digest(source)])),
    hashes([...partial].map(([file,chunks])=>[file,digest(chunks.join(''))])),
    hashes([...bound])
  ]));
}
// end
