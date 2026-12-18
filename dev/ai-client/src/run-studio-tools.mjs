// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
import {clientCapabilities,capabilityExample} from './capability-catalog.mjs';
import {sdkExports} from './runtime-capabilities.mjs';
import {discussionOnly,makeStudioQuestion} from './studio-question.mjs';
import {planPointBindings,mergePointBindings,verifiedPendingPoints} from './point-binding.mjs';
import {cancellable} from './run-engine.mjs';

const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const fields = (row,names) => object(row) && Object.keys(row).every(key => names.includes(key));
const text = (value,max = 300) => typeof value === 'string' && value.length <= max && !value.includes('\0');
const invalid = {error:'工具参数无效或本轮不可用。'};
const unavailable = {error:'无法核对当前授权点表或工程版本，请用户先核对数据源和编辑权限。'};

function capability({capability:id = 'list'}) {
  if (id === 'list') return {modules:Object.keys(sdkExports),
    capabilities:clientCapabilities.map(({id,name,status}) => ({id,name,status}))};
  if (Object.hasOwn(sdkExports,id)) return {module:id,exports:sdkExports[id]};
  const item = clientCapabilities.find(row => row.id === id);
  if (!item) return {error:'未登记的 KF 能力，请用 list 查看清单。'};
  return {id,status:item.status,usage:item.usage,
    ...(item.example && {example:capabilityExample(id,{alias:'工程变量名'})})};
}

// Never pass inventory objects, auth failures, source identifiers or values
// to the SDK. These fields describe the authorized directory only.
function metadata(row,names) {
  return Object.fromEntries(names.filter(key => text(row[key],1024) || typeof row[key] === 'boolean' ||
    Number.isFinite(row[key])).map(key => [key,row[key]]));
}

function directory(result) {
  const more = !!result.more;
  if (Array.isArray(result.sources)) return {more,sources:result.sources.slice(0,32)
    .map(row => metadata(row,['name','projectName','realtime','history']))};
  if (Array.isArray(result.points)) return {more,points:result.points.slice(0,24)
    .map(row => metadata(row,['source','tag','group','label','type','unit','ambiguous']))};
  return unavailable;
}

// This instance belongs to one server-owned run and one attempt. Only the
// Center can make a proposal. The worker never supplies a source ID or ref.
export function createStudioTools({scope,draftRevision,previous,prompt,access,signal}) {
  const marker = '\n\n【工作台上下文】\n';
  const start = prompt.indexOf(marker);
  const request = start < 0 ? prompt : prompt.slice(0,start);
  const login = start >= 0 && prompt.slice(start+marker.length)
    .includes('\n\n只处理运行登录页外观。不要直接写入任何文件或修改业务页面。');
  const discussion = login || discussionOnly({conversation:{text:request}});
  const points = !login && typeof scope.findPoints === 'function';
  const proposals = new Map((previous?.bindingPlan || []).map(row => [row.ref,row]));
  let clarification,bindings;

  async function lookup(requests) {
    // One bind can perform two reads. Finish both inside the existing
    // 35-second frame window, even if a directory ignores cancellation.
    const deadline = AbortSignal.any([signal,AbortSignal.timeout(12000)]);
    return cancellable(async () => {
      await access.recheck();
      deadline.throwIfAborted();
      const result = await scope.findPoints(draftRevision,requests);
      deadline.throwIfAborted();
      await access.recheck();
      deadline.throwIfAborted();
      return result;
    },deadline);
  }

  async function bind(spec) {
    if (!fields(spec,['name','source','type','unit','history']) || !text(spec.name) || !spec.name.trim() ||
        [spec.source,spec.type,spec.unit].some(value => value !== undefined && !text(value)) ||
        (spec.history !== undefined && typeof spec.history !== 'boolean')) return invalid;
    if (!bindings) {
      const project = await scope.readProject();
      if (project.revision !== draftRevision) return unavailable;
      const prior = [...proposals.values()];
      const checked = prior.length ? await verifiedPendingPoints(prior,lookup) : [];
      if (checked.some((row,index) => row.sourceId !== prior[index].sourceId || row.tag !== prior[index].tag))
        return unavailable;
      bindings = mergePointBindings(project.bindings,checked);
    }
    const task = {file:'src/App.vue',instruction:'',data:spec.history ? 'history' : 'point',pointSpecs:[spec]};
    const plan = await planPointBindings([task],() => true,{bindings,findPoints:lookup},[]);
    if (plan.stop) return {error:'未找到唯一匹配的点位，请用 find_points 核对来源、点名、类型与单位，必要时询问用户。'};
    const [selected] = plan.bindings;
    const prior = proposals.get(selected.ref);
    if (!prior && proposals.size >= 64) return {error:'一份工作稿最多核对 64 个点位。'};
    if (prior && (prior.sourceId !== selected.sourceId || prior.tag !== selected.tag || prior.alias !== selected.alias))
      return unavailable;
    const proposal = metadata(selected,['ref','sourceId','tag','alias','type','unit']);
    if (!proposal.ref || !proposal.sourceId || !proposal.tag || !proposal.alias) return unavailable;
    proposal.readHistory = !!(prior?.readHistory || selected.readHistory);
    bindings = mergePointBindings(bindings,[selected]);
    proposals.set(proposal.ref,proposal);
    return {status:'proposed',...metadata(proposal,['alias','type','unit','readHistory'])};
  }

  async function invoke(name,args) {
    if (clarification) return {status:'waiting',message:'已向用户提问，请结束本轮。'};
    if (name === 'read_project' && fields(args,['capability']) && text(args.capability === undefined ? '' : args.capability,128))
      return capability(args);
    if (name === 'ask_user' && fields(args,['kind','question','choices','operation'])) {
      try { clarification = makeStudioQuestion(args).clarification; }
      catch { return invalid; }
      return {status:'waiting',message:'问题已交给工作台，请停止修改并结束本轮。'};
    }
    if (!points) return invalid;
    try {
      if (name === 'find_points' && fields(args,['query','source','history'])) {
        const {query = '',source = '',history = false} = args;
        if (!text(query,120) || !text(source) || typeof history !== 'boolean') return invalid;
        return directory(await lookup({query,source,history}));
      }
      if (!discussion && name === 'edit_draft' && fields(args,['bind'])) return await bind(args.bind);
      return invalid;
    } catch {
      signal.throwIfAborted();
      return unavailable;
    }
  }

  return {
    policy:{discussion,points,...(login && {login:true})},
    canWrite:() => !discussion && !clarification,
    invoke,
    receipt:() => ({...(clarification && {clarification}),
      ...(proposals.size && {bindingPlan:[...proposals.values()]})}),
  };
}
// end
