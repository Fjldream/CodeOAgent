// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
import {babelParse, parse, walkIdentifiers, extractIdentifiers} from '@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js';

const readsByMethod = new Map(Object.entries({
  usePoint:'realtime', queryHistory:'history', useAlarms:'liveAlarm', queryAlarmHistory:'alarmHistory'
}));
const modeFields = new Map(Object.entries({
  point:'realtime', pointError:'realtime', events:'liveAlarm', alarmError:'liveAlarm', alarmSourceErrors:'liveAlarm'
}));
const parser = {sourceType:'module', plugins:['typescript','jsx']};
const isCall = tree => tree?.type === 'CallExpression' || tree?.type === 'OptionalCallExpression';
const isMember = tree => tree?.type === 'MemberExpression' || tree?.type === 'OptionalMemberExpression';
const nameOf = node => node?.name ?? node?.value;

function visit(node, callback) {
  if (!node?.type) return;
  callback(node);
  children(node,child=>visit(child,callback));
}

function lexicalScope(parent, boundary = false) {
  const scope = {parent, names:new Map()};
  scope.varScope = boundary || !parent ? scope : parent.varScope;
  return scope;
}

function declare(scope,name) {
  if (!scope.names.has(name)) scope.names.set(name,{name,kinds:new Set(),consumers:new Set()});
  return scope.names.get(name);
}

function resolveName(scope,name) {
  for (let current=scope;current;current=current.parent) {
    if (current.names.has(name)) return current.names.get(name);
  }
}

function children(node,action) {
  for (const [key,value] of Object.entries(node)) {
    if (key==='scopeIds') continue; // compiler-sfc attaches declaration metadata to the AST.
    if (Array.isArray(value)) { for (const child of value) if (child?.type) action(child); }
    else if (value?.type) action(value);
  }
}

const functionNodes=new Set(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression','ObjectMethod','ClassMethod','ClassPrivateMethod']);
const blockNodes=new Set(['BlockStatement','ForStatement','ForInStatement','ForOfStatement','CatchClause','SwitchStatement','ClassExpression','ClassDeclaration']);
function indexProgram(program,root,scopes,referenced) {
  if (program.body.length) walkIdentifiers(program,(id,_parent,_stack,isReference)=>{
    if (isReference) referenced.add(id);
  },true);
  function register(pattern,scope) {
    if (pattern) for (const id of extractIdentifiers(pattern)) declare(scope,id.name);
  }
  function index(node,parentScope) {
    let scope=parentScope;
    if (node.type==='ClassDeclaration'||node.type==='FunctionDeclaration') register(node.id,parentScope);
    if (functionNodes.has(node.type)) {
      scope=lexicalScope(parentScope,true);
      if (node.type==='FunctionExpression') register(node.id,scope);
      for (const parameter of node.params) register(parameter,scope);
    } else if (blockNodes.has(node.type)) {
      scope=lexicalScope(parentScope);
      if (node.type==='CatchClause') register(node.param,scope);
      if (node.type==='ClassExpression') register(node.id,scope);
    }
    scopes.set(node,scope);
    if (node.type==='VariableDeclaration') {
      for (const decl of node.declarations) register(decl.id,node.kind==='var'?scope.varScope:scope);
    }
    if (node.type==='ImportDeclaration') {
      for (const spec of node.specifiers) {
        const binding=declare(scope,spec.local.name), module=node.source.value;
        if (module==='@kf/client') {
          binding.namespace=spec.type==='ImportNamespaceSpecifier';
          if (spec.type==='ImportSpecifier') binding.method=readsByMethod.get(nameOf(spec.imported));
        }
        if (/(^|\/)client-data(?:\.js)?$/.test(module)&&nameOf(spec.imported)==='useClientData') binding.snapshot=true;
      }
    }
    children(node,child=>index(child,scope));
    if (node.type==='FunctionDeclaration'||node.type==='ClassDeclaration') {
      if (node.id) scopes.set(node.id,parentScope);
    }
  }
  index(program,root);
}

function capabilityEvidence(script, setup, extra, element) {
  const moduleScope=lexicalScope(null,true), setupScope=lexicalScope(moduleScope,true);
  const scopes=new WeakMap(), referenced=new WeakSet(), queue=[], assignments=[];
  const before=setup+'\n';
  const blocks=[
    {program:babelParse(script,parser).program,scope:moduleScope,insertion:Infinity},
    {program:babelParse(before+extra,parser).program,scope:setupScope,insertion:before.length},
  ];
  const evidence=new Map();
  function add(kind,key) {
    if (!kind) return;
    const signature=kind+':'+key;
    evidence.set(signature,(evidence.get(signature)||0)+1);
  }
  function binding(id) {
    if (id?.type==='Identifier') return resolveName(scopes.get(id),id.name);
  }
  function property(node) {
    return !node.computed || node.property.type==='StringLiteral' ? nameOf(node.property) : undefined;
  }
  function calledKind(node) {
    if (!isCall(node)) return;
    if (node.callee.type==='Identifier') return binding(node.callee)?.method;
    if (isMember(node.callee)&&binding(node.callee.object)?.namespace) return readsByMethod.get(property(node.callee));
  }
  function snapshotCall(value) {return isCall(value)&&binding(value.callee)?.snapshot;}
  function addKind(target,kind) {
    if (target&&kind&&!target.kinds.has(kind)) {target.kinds.add(kind);queue.push([target,kind]);}
  }
  function remember(target,value) {if(target&&value)assignments.push({target,value});}
  for (const {program,scope} of blocks) indexProgram(program,scope,scopes,referenced);
  for (const {program,insertion} of blocks) visit(program,node=>{
    const inserted=node.start>=insertion;
    if (inserted) add(calledKind(node),'call');
    if (node.type==='VariableDeclarator') {
      if (node.id.type==='ObjectPattern'&&snapshotCall(node.init)) {
        for (const prop of node.id.properties) {
          const field=nameOf(prop.key), kind=modeFields.get(field);
          if (prop.value) for (const id of extractIdentifiers(prop.value)) addKind(binding(id),kind);
          if (inserted) add(kind,'snapshot:'+field);
        }
      } else {
        for(const id of extractIdentifiers(node.id)) remember(binding(id),node.init);
      }
    }
    if (node.type==='FunctionDeclaration') {
      const handler=binding(node.id);
      remember(handler,node.body);
      for (const param of node.params) remember(handler,param);
    }
    if (node.type==='AssignmentExpression') {
      const receiver=isMember(node.left)?node.left.object:node.left;
      remember(binding(receiver),node.right);
    }
    if (inserted&&isMember(node)&&snapshotCall(node.object)) add(modeFields.get(property(node)),'snapshot:'+property(node));
  });
  // Build dependencies between declarations, not between spellings. A template expression
  // then sees only setup/module bindings that its own slot, loop or handler did not shadow.
  for (const {target,value} of assignments) {
    function dependencies(node) {
      if (node.type==='FunctionDeclaration') return;
      addKind(target,calledKind(node));
      if (isMember(node)&&snapshotCall(node.object)) addKind(target,modeFields.get(property(node)));
      if (referenced.has(node)) binding(node)?.consumers.add(target);
      children(node,dependencies);
    }
    dependencies(value);
  }
  for (let index=0;index<queue.length;index++) {
    const [target,kind]=queue[index];
    for (const consumer of target.consumers) addKind(consumer,kind);
  }
  const descriptor=parse('<template>'+element+'</template>').descriptor;
  function examineExpression(expression,scope) {
    let program;
    try {program=babelParse('('+expression+')',parser).program;} catch {
      try {program=babelParse(expression,parser).program;} catch {return;}
    }
    indexProgram(program,lexicalScope(scope),scopes,referenced);
    visit(program,node=>{
      add(calledKind(node),'template-call');
      if (referenced.has(node)) for (const kind of binding(node)?.kinds||[]) add(kind,'template:'+node.name);
    });
  }
  function templateParameters(scope,patterns) {
    const params=patterns.filter(Boolean);
    if (!params.length) return scope;
    const nested=lexicalScope(scope);
    const signature='('+params.join(',')+')=>0';
    examineExpression(signature,scope);
    const arrow=babelParse(signature,parser).program.body[0].expression;
    for (const param of arrow.params) for (const id of extractIdentifiers(param)) declare(nested,id.name);
    return nested;
  }
  function template(node,scope) {
    if (!node) return;
    let contentScope=scope;
    // A newly titled alarm pane is visible functionality even if its table still contains only sample rows.
    // Check structural headings and explicit panel labels rather than arbitrary alarm-related prose.
    if (node.type===1) {
      const attr=name=>node.props.find(prop=>prop.type===6 && prop.name===name)?.value?.content || '';
      const heading = /^h[1-6]$|^caption$/u.test(node.tag) || attr('role')==='heading' ||
        /(?:^|[-_ ])(?:title|heading|caption)(?:$|[-_ ])/iu.test(attr('class'));
      const text = heading ? node.children.filter(child=>child.type===2).map(child=>child.content).join('') :
        /^(?:el-tab-pane|ElTabPane|table|section)$/u.test(node.tag) ? attr('label') || attr('aria-label') : '';
      const name = text.trim().replace(/\s+/gu,'');
      if (/^(?:实时|当前|活动)(?:报警|告警|警报)(?:事件|明细|列表|中心|表格?|摘要|查询)?$/u.test(name)) add('liveAlarm','panel');
      if (/^(?:历史|归档)(?:报警|告警|警报)(?:事件|明细|列表|中心|表格?|摘要|查询)?$/u.test(name)) add('alarmHistory','panel');
    }
    const directives=node.props||[], loop=directives.find(prop=>prop.name==='for'), slot=directives.find(prop=>prop.name==='slot');
    if (loop?.forParseResult) {
      const {source,value,key,index}=loop.forParseResult;
      if (source?.content) examineExpression(source.content,scope);
      contentScope=templateParameters(scope,[value?.content,key?.content,index?.content]);
    }
    if (node.type===4 && !node.isStatic && node.content) examineExpression(node.content,contentScope);
    if (node.type===5) template(node.content,contentScope);
    for (const prop of directives) {
      if(prop!==loop&&prop!==slot) template(prop.exp,prop.name==='if'?scope:contentScope);
      template(prop.arg,contentScope);
    }
    if(slot?.exp?.content)contentScope=templateParameters(contentScope,[slot.exp.content]);
    for (const child of node.children||[]) template(child,contentScope);
  }
  template(descriptor.template?.ast,setupScope);
  return evidence;
}

export function unexpectedSelectedReads(context, originalElement, editedElement, extraSetup, allowed) {
  const before=capabilityEvidence(context.script,context.setup,'',originalElement);
  const after=capabilityEvidence(context.script,context.setup,extraSetup,editedElement);
  const unexpected=new Set();
  for (const [key,count] of after) {
    const kind=key.split(':',1)[0];
    if (!allowed.includes(kind) && count>(before.get(key)||0)) unexpected.add(kind);
  }
  return [...unexpected];
}
// end
