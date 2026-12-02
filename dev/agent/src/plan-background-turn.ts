// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
import {selectBackground} from './plan-background.ts';
// end
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
import {planningJson} from './task-memory.ts';
import {decisionChanges,draftPatch,sourceReplacement,updateInheritedTerms,formatBackground,headings,type Workspace,type WorkspaceIntent,type Operation} from './plan-background.ts';
import {readStartQuery, startSchema, startSolution, visibleProjects} from './solution-start.ts';
import type {Context} from './shared.ts';
import type {Center} from './center.ts';
import {savedAlarmProject} from './plan-project-status.ts';
import {readSkill} from './skills.ts';
import {answerStandalone} from './standalone-host.ts';

// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
import {planPacket,technicalAdoptions,reviewTechnicalScope,type TechnicalTurn} from './plan-technical-scope.ts';
// end

export async function ruleRequirements(ws:Workspace,question:string,points:string[],settings:Parameters<typeof planningJson>[0],signal:AbortSignal,modelText:(s:string)=>string) {
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  const notes=ws.notes.filter(n=>['conditions','goal','scope','acceptance'].includes(n.section));
// end

  if (!notes.length) return '';
  const exact=notes.filter(n=>points.some(p=>p && n.text.includes(p)) && /\d/.test(n.text));
  const packet=await planningJson(settings,signal,'对照业务对象，只返回 {ids:[]}，列出明确约束本轮报警条件（如阈值、触发或恢复口径）的用户决定 id。与所问对象无关、仅做验收或不确定适用范围时忽略。不要补造值。',
    {question:modelText(question),points:points.map(modelText),notes:notes.map(n=>({id:n.id,text:modelText(n.text)}))}).catch(()=>{signal.throwIfAborted();return {};});
  const selected=notes.filter(n=>exact.includes(n) || (Array.isArray(packet?.ids) && packet.ids.includes(n.id)));
  return selected.length?'**客户已采用的要求**\n'+selected.map(n=>'- '+n.text).join('\n')+'\n\n**KF 本轮回读**\n':'';
}

export type Prepared={planningContext?:string;answer?:string;operation?:Operation;tools:string[];dependencies:Context[]};
export async function prepareWorkspace(intent:WorkspaceIntent, question:string, ws:Workspace, args:{
  // modified by jinlong.feng at 2026-12-01 二维选区属性问答
  propertyPanel?: import('./editor-properties.ts').PropertyPanel;
  // end
  settings:Parameters<typeof planningJson>[0];signal:AbortSignal; center:Center; token:string;context:Context;
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
  technicalHistory?:TechnicalTurn[];
// end
  recent:string[]; recentFacts?:string[]; adjacentDraft:boolean; projectText:(s:string)=>string;restore:(s:string)=>string;
}):Promise<Prepared> {
  let {action}=intent;
  // A short, affirmative reference may bind only to the draft actually displayed in this conversation.
  const acceptsDisplayed=/^(?:(?:我|现在|请|就)\s*)*(?:同意|确认|采用|按)(?:这份|此份|这版|这一版|当前这版|刚才这版|这个版本|当前版本)(?:方案)?(?:草稿|办理|执行)?[。！!\s]*$/u.test(question.trim());
  if (action==='clarify' && args.adjacentDraft && ws.draft?.version===ws.seen && acceptsDisplayed) action='confirm';
  const {settings,signal,context,token,center}=args;
  const dependencies:Context[]=[];
  const tools=['read_plan_background'];
  const prepared=(answer?:string,operation?:Operation):Prepared=>({answer,operation,tools,dependencies});
  // KingClient AlarmEventWindow/km_aewindow_datamanager.js queries history using AsynQueryHistoryAlarmDatas.
  if (action==='host-clarify') return {tools:['lookup_reference'],dependencies:[],
    answer:'现有 KF 3.6 资料列出了六类计算脚本。要给出可直接粘贴的模型表达式，还需要核对你所用编辑器的输入变量和输出绑定。请给我这个编辑器的菜单路径，或一张能看到输入、输出栏的截图。'};
  if (action==='alarm-history-guide') return {tools:['lookup_reference'],dependencies:[],
    answer:'在客户端运行画面打开已配置的**报警事件窗口**。查看以前发生过的报警时，选择历史报警查询，限定时间范围，再按点名和报警类型筛选；对照发生、恢复和确认记录。当前报警视图用于值班时查看当前仍需处理的报警状态。已经恢复的报警，可按时间在历史中追溯。\n\n如果画面只提供当前报警，请开发人员检查报警事件窗口的历史查询配置、目标报警数据源和存储设置。'};
  if (action==='collection-guide') {
    const guide=readSkill('collection');
    return {answer:guide.steps.join('\n\n'),tools:['lookup_reference'],dependencies:[]};
  }
  if (action==='node-example' || action==='client-contract') {
    // modified by jinlong.feng at 2026-12-01 二维选区属性问答
    const result=await answerStandalone(action==='node-example'?'node':'client',question,settings,signal,context,args.propertyPanel);
    // end
    return {...result,dependencies:[]};
  }
  if (action==='alarm-inventory' || action==='alarm-status') {
    const report=await savedAlarmProject(center,token,context,intent.name??intent.references?.find(r=>r.kind==='alarm')?.name,action==='alarm-status',question);
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    const background=selectBackground(ws,{question,points:report.points,alarm:true});
    const requirements=await ruleRequirements(background,question,report.points,settings,signal,args.projectText);
    return {answer:requirements+report.answer,tools:['inspect_alarm_rule',...(action==='alarm-status'?['read_saved_connections']:[]),...(background.notes.length?['read_plan_background']:[])],dependencies:[...report.dependencies,...background.dependencies]};
// end

  }
  if (action==='clarify') return prepared('你想确认哪一项？如果是方案草稿，请指出版本。');
  for (const ref of intent.references??[]) {
    const matches=await visibleProjects(center,token,ref.kind,new Set([ref.name]));
    if (matches.length!==1) return prepared('无法唯一核对所指工程的权限与标识，请指定可见工程后继续。');
    dependencies.push(matches[0].context);
  }
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  if(action!=='adopt' && action!=='revoke')dependencies.push(...ws.dependencies);
// end

  if (action==='read') {
    let answer=formatBackground(ws,intent.sections);
    if (intent.sections?.length && ws.notes.some(note=>!intent.sections!.includes(note.section))) {
      const extra=ws.notes.filter(note=>!intent.sections!.includes(note.section));
      const selection=await planningJson(settings,signal,'本轮读回的材料可能按栏目遗漏约束。从其他可见条目中选出直接回答同一问题的业务口径、清单如何组织、角色具体职责等，返回 {"ids":["原id"]}。不得添加新事实。',{question:args.projectText(question),notes:extra.map(note=>({id:note.id,text:args.projectText(note.text)}))});
      const more=extra.filter(n=>Array.isArray(selection.ids) && selection.ids.includes(n.id));
      if (more.length) answer+='\n\n'+more.map(n=>'- '+n.text).join('\n');
    }
    return prepared(answer);
  }
  if (action==='confirm' || action==='show' || action==='revise') {
    if (!ws.draft) return prepared('当前没有可读的方案草稿。可以先说“出一份方案草稿”。');
    dependencies.push(...ws.draftDependencies);
    if (intent.version && intent.version!==ws.draft.version) return prepared('你提到 v'+intent.version+'，当前是 v'+ws.draft.version+'。请先看当前草稿再决定。');
    if (action==='confirm' && (ws.seen!==ws.draft.version || (!intent.version && !args.adjacentDraft)))
      return prepared('请先查看当前方案草稿 v'+ws.draft.version+'，再明确确认该版本。');
    if (action!=='revise') {tools.push(action==='confirm'?'confirm_plan_draft':'read_plan_draft');return prepared(undefined,{type:action,version:ws.draft.version});}
    if (ws.seen!==ws.draft.version) return prepared('请先查看当前方案草稿 v'+ws.draft.version+'，再指定修改内容。');
  }
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
  const packet=(prompt:string,input:unknown)=>planPacket((instruction,data)=>planningJson(settings,signal,instruction,data),
    prompt,JSON.parse(args.projectText(JSON.stringify(input))));
  // end
  if (action==='discuss') {
    const discussion=await packet('回复当前方案选项的讨论。返回 {answer:"简短答复",planningContext:"从用户原话逐字节选、不属于选项的既有业务事实，可留空"}。用户不希望记录或带入后续规划时 planningContext 必须为空。备选方案与建议一律不列入 planningContext，说明适用条件、取舍及如何先验证，不虚构已保存配置，不代客户作决定。',{question,recent:args.recent,adopted:formatBackground(ws)});
    if (typeof discussion.answer!=='string' || !discussion.answer.trim()) throw Error('未取得可读的讨论答复。');
    if (!discussion.planningContext) {
      const context=await packet('只取本轮客户已陈述的业务现状（谁对什么做什么及当前困难），用于当前会话以后出草稿；它不是已采纳决定。若用户明确要求不供后续规划或仅在讨论备选，返回空串。返回 {"fact":"客户原话中的连续一段"}。',{question});
      discussion.planningContext=context.fact;
    }
    let excerpt=typeof discussion.planningContext==='string'?args.restore(discussion.planningContext).trim():'';
    if (!excerpt || !question.includes(excerpt)) {
      const sentences=question.match(/[^。！？!?]+[。！？!?]?/gu)??[];
      const choice=await packet('按原句编号选出只描述本项目当前业务事实的陈述句。不要选建议、愿望、备选、问题、指令或单纯过渡句。如果用户明确说不要记入方案则返回空数组。输出 {"facts":[1,2]}，编号从1开始。',{sentences});
      if (Array.isArray(choice.facts)) excerpt=sentences.filter((_,i)=>choice.facts.includes(i+1)).join('');
    }
    return {...prepared(args.restore(discussion.answer)),planningContext:excerpt && (question.includes(excerpt) || excerpt.split(/[。！？!?]/u).filter(Boolean).every(s=>question.includes(s)))?excerpt:''};
  }
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
  const adoptedTechnical=['adopt','draft','revise'].includes(action)
    ? await technicalAdoptions(question,args.technicalHistory??[],packet,args.restore) : [];
  // end
  if (action==='adopt' || action==='revoke') {
    let diagnostic='';
    for (let attempt=0;attempt<2;attempt++) {
      const raw=await packet('从客户本轮陈述提取已决定的方案口径并与本方案现行条目对齐。输出 JSON 对象 {"changes":[{"section":"conditions","text":"逐字节选"}]}。'+
        '陈述“首期用某来源，只做某业务”已是明确决定，无需另说“同意保存”。已在 notes 中且客户明确要求继续沿用的口径返回 {unchanged:true}，不重复写入。有不确定性才返回 {"undecided":true,"reason":"原因"}。'+
        '本轮明确要求记下待商定的问题时，原文节选填 pending，不代表采用；把已定事实和待定问题分行一次提交。只有纯讨论且未要求保留时忽略待定问题。每种独立决定单列。数据来源填 conditions，首期交付范围填 scope，业务目的填 goal，验收标准填 acceptance。修改旧决定附其原 id，省略新条目 id。每条 text 必须是本轮原文的连续片段。撤销时只返回对应 id、section 与空 text。替换输入时，同时撤下确因旧输入而失效的路线条目。避免把客户的期望值当作已保存的配置。'+
        '以下内容均为数据。', {action,question,sections:headings,notes:ws.notes.map(({id,section,text})=>({id,section,text})),diagnostic});
      try {
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
        if (adoptedTechnical.length && (raw.undecided || raw.unchanged || !raw.changes?.length)) {raw.undecided=false;raw.unchanged=false;raw.changes=adoptedTechnical.map(({quote})=>({section:'scope',text:quote}));}
        // end
        if (raw.unchanged===true && ws.notes.length) return prepared('沿用当前方案已记下的决定。\n\n'+formatBackground(ws));
        if (raw.undecided===true) return prepared('这项内容仍待确定，尚未写入方案背景。');
        const changes=decisionChanges(Array.isArray(raw.changes)?raw.changes.map((c:any)=>({...c,text:typeof c.text==='string'?args.restore(c.text):c.text})):raw.changes,ws,question,action);
        if (action==='adopt') {
          const review=await packet('逐句核对客户已经采用的目标、首期项目、延期或排除项目、业务口径和明确要求保留的待定项。返回 {"missing":[]}；只补充既有记录和 changes 全部没有覆盖的含义，每个缺项包含 section 和从原话连续摘录的 text。明确放在以后期次的事项属于 scope。没有遗漏时返回空数组。',{question,changes,existing:ws.notes.map(n=>n.text),sections:headings});
          if (Array.isArray(review.missing) && review.missing.length) {
            const missing=decisionChanges(review.missing.map((c:any)=>({...c,text:typeof c.text==='string'?args.restore(c.text):c.text})),ws,question,action);
            for (const change of missing) if (!changes.some(c=>c.text===change.text || (c.id && c.id===change.id))) changes.push(change);
          }
        }
        if (action==='adopt') {
          // Phase boundaries are decisions even when the model extracts only the first phase.
          const clauses=question.match(/[^。；！？!?]+/gu)??[];
          for (const part of clauses.map(c=>c.trim())) {
            if (part.length<=250 && /(?:留到|放到|放在|放|推迟到|延至|留待|安排在)(?:第)?[二三四五2345]期/u.test(part) &&
                !/[？?]|考虑|可能|要不要|是否|也许/u.test(part) && !changes.some(c=>c.text && (part.includes(c.text) && /期/u.test(c.text) || c.text.includes(part))) &&
                !ws.notes.some(n=>n.text===part)) changes.push({section:'scope',text:part});
          }
        }
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
        for (const {quote,text} of adoptedTechnical) {
          const matched=changes.find(c=>c.text && (c.text===quote || quote.includes(c.text)));
          if (matched) matched.text=text;
          else changes.push({section:'scope',text});
        }
        // end
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
        // A modification inherits the references of the particular decision it replaces.
        for(const change of changes)if(change.id)dependencies.push(...(ws.noteDependencies.get(change.id)??[]));
// end
        tools.push('save_plan_decisions');
        return prepared(undefined,{type:action,changes});
      } catch (error) {diagnostic=error instanceof Error ? error.message : '变更格式无效';}
    }
    throw Error(diagnostic);
  }
  const prior=action==='revise'?ws.draft?.body:undefined;
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
  // Carry an adoption across draft edits only while the user is still editing that draft.
  let inherited=prior && !ws.draft?.confirmed ? ws.draft?.technicalSources??[] : [];
  if (inherited.length) {
    const selection=await packet('从 sources 选择上一版草稿中仍实际使用且本轮未被取消或替换的技术材料。返回 {"keep":[从1开始的编号]}。只改其他业务细节时保留原采用项；已撤销、已替换或指向新任务的材料不再沿用。',{request:question,prior,sources:inherited});
    if (!Array.isArray(selection.keep)) throw Error('无法核对修订稿沿用的技术口径。');
    inherited=inherited.filter((_,i)=>selection.keep.includes(i+1));
  }
  const technicalSources=[...new Set([...inherited,...adoptedTechnical.map(n=>n.text)])];
  const inputs={request:question,recentUserStatements:args.recent,adopted:[formatBackground(ws),...technicalSources].filter(Boolean).join('\n'),previousDraft:prior};
  // end
  const source=await packet('区分业务数据怎样进入系统，而不是电脑或外设的名称。返回 {"path":"operator"|"file"|"service"|"industrial"|"unspecified","basis":"客户明说输入方式的连续原话","retain":"明确要求业务记录、查询或持久化的首期原话，可留空"}。网页/操作员录入、键盘输入属于 operator，数据库或已有业务接口属于 service，物理量由现场协议采样或已有工业实时源属于 industrial。只说设备可读、给用户看或向值班员提示不能推出人工录入或具体接口。持久化在二期时不得作为一期要求。以用户最近的修订为准。',{request:question,adopted:inputs.adopted,prior:prior?.conditions,recent:args.recent});
  const userWords=[question,...(args.recentFacts??[]),...ws.notes.map(n=>n.text),...args.recent].join('\n');
  const quoted=(value:unknown)=>typeof value==='string' && value.trim().length>=2 && userWords.includes(args.restore(value).trim());
  const uncertain=!quoted(source.basis) || source.path==='unspecified';
  if (uncertain) source.path='unspecified';
  const retentionRequested=quoted(source.retain) && !/(?:二期|后续|以后|不做|不含|暂不)/u.test(source.retain);
  const genericRoutes:Record<string,string[]>={
    unspecified:['先核对客户已确定的业务输入、交付对象和可观察结果。采集协议、自动接入或人工录入尚未指定，暂列待定。','仅实施首期明确采用的功能。实际工艺输入和输出方式确定后再定位对应工程。'],
    operator:['依据客户明确选择的录入方式，核对输入对象、字段和业务动作。','按已确认的角色完成指定操作，验证用户当场可见的业务结果。'],
    file:['核对文件格式、字段映射与重复导入处理，以业务记录作为输入。','按用户指定的处理规则验证导入前后的可核对结果。'],
    service:['核对已有业务库或服务的实际授权入口、字段、主键与更新方式。','在消费端建立与业务接口相符的连接，按角色和目标数据集验收。'],
  };
  let routeLines:string[],replacements:unknown[]=[];
  if (Object.hasOwn(genericRoutes,source.path)) {
    routeLines=genericRoutes[source.path];
  } else {
    const queryData=await packet('为 KF 方案选择工程路线。返回 {"input":"来源枚举","goals":[],"readCurrentAlarm":false,"replacements":[]}。只选择客户明确的交付物，验收时观察结果不增加功能。修订来源时 replacements 的 from 是旧稿的输入名词，to 是本轮新来源的原话名词。其他修改留空。输入未知时保留条件分支。',{...inputs,schema:startSchema});
    const query=readStartQuery({input:queryData.input,goals:queryData.goals});
    routeLines=(await startSolution(center,token,context,query,ctx=>dependencies.push(ctx))).lines;
    if (Array.isArray(queryData.replacements)) replacements=queryData.replacements;
    if (queryData.readCurrentAlarm===true && context.kind==='alarm') {
      const report=await savedAlarmProject(center,token,context,undefined,true);
      routeLines.push(report.answer);dependencies.push(...report.dependencies);tools.push('inspect_alarm_rule');
    }
  }
  tools.push('plan_solution');
  function encodeSections(value:any) {
    const entries=Array.isArray(value)?value.map(item=>[item?.section,item?.lines??item?.items??item?.text]):Object.entries(value??{});
    const sections:Record<string,string[]>={};
    for (const [name,content] of entries) {
      const key=Object.hasOwn(headings,name)?name:Object.entries(headings).find(([,label])=>label===name)?.[0];
      if (!key) continue;
      const lines=Array.isArray(content)?content:typeof content==='string'?content.split('\n'):content?.lines??content?.items;
      if (!Array.isArray(lines) || lines.some(line=>typeof line!=='string')) throw Error('草稿的 '+key+' 分项缺少正文。');
      sections[key]=lines.map(line=>args.restore(line.trim())).filter(Boolean);
    }
    return sections;
  }
  async function reviewedSections(prompt:string,input:unknown,previous:typeof prior,review=false) {
    let error='';let last:unknown;
    for (let attempt=0;attempt<3;attempt++) {
      const result=await packet(prompt,{input,sectionKeys:Object.keys(headings),...(error && {lastResponse:last,validationError:error})});
      if (!review && typeof result.question==='string' && !result.sections) return {question:args.restore(result.question.slice(0,400))};
      try {
        const patch=result[review?'repairs':'sections'] ?? result.sections ?? result.patch ?? result;
        if (review && patch && typeof patch==='object' && !Object.keys(patch).length)
          return {body:previous!};
        return {body:draftPatch(encodeSections(patch),previous)};
      } catch (e) {last=result;error=(e instanceof Error ? e.message : '字段错误')+' 使用英文 sectionKeys 作为键，每个值必须为字符串数组。';}
    }
    // Recover valid content section by section when the model returned a different envelope.
    // Each response still passes the same content and size checks before publication.
    const repaired:Record<string,string[]>={};
    for (const key of Object.keys(headings) as (keyof typeof headings)[]) {
      const section=await packet(prompt+' 这次只核对 key 对应的一栏，返回 {"lines":["该栏的完整正文"]}，已有内容无需改动可返回 {"unchanged":true}。最多十四条，单条不超过一千字。',{input,key,previous:previous?.[key],lastResponse:last});
      if (section.unchanged===true && previous) repaired[key]=previous[key];
      else if (Array.isArray(section.lines)) repaired[key]=encodeSections({[key]:section.lines})[key];
      else throw Error(error);
    }
    return {body:draftPatch(repaired,previous)};
  }
  const candidate=await reviewedSections('撰写可供客户确认的方案草稿，返回 {sections:{goal:string[],conditions:string[],scope:string[],route:string[],pending:string[],acceptance:string[]}}。'+
    '用户要求的角色、流程、字段等具体栏目必须以明确的小标题和具体内容体现在六个存储分区内；原话已经确定的范围、建议与待确认严格区分。角色列出责任，数据列出足以执行该业务的建议字段，不能以待确认一句带过。未回读、未经采用的设计前提不能写作已有事实；验收时需要核查的内容标作建议。'+
    '新草稿须含六项。修改已有草稿只返回确实受影响的字段，未受影响的验收标准、业务目标、范围等由代码原样保留。业务目标写业务成效，输入来源仅写在已有条件和工程路线，避免重复耦合。来源改变时更新已有条件和工程路线并清理过时细节。用客户的业务语言。依明确要求与 KF 路线写，未回读的配置只作建议。验收方法具体到输入、运行目标和可观察结果。只使用经业务确认的资料，不从临时脚本借用测试向量或推测数值。同一流程中的角色、可执行动作、禁止操作及转交条件必须逐项与用户原话一致。来源是人工录入或业务系统时，除非用户明确采用现场协议采样，不安排工业采集点。尚未商定的量值、点名、部署条件放 pending，不填造数。可能改变路线且无法分支回答时，返回 {question:"一个最必要的澄清问题"}。其余尽量出可修改草稿。给出的每条单独成行。',{...inputs,kfRoute:routeLines,sourcePath:source.path},prior);
  if (candidate.question) return prepared(candidate.question);
  let body=candidate.body!;
  if (!prior) {
    const review=await reviewedSections('核对草稿是否交付客户点名的各项内容。逐项查缺并返回 {"repairs":{}}；需要修订时仅填受影响栏的完整行数组。客户要求的角色分工、流程和登记字段须有可用的具体建议，并标注已定与建议；独立验收标准保留。待定的事项在所有栏目中均不得当作已否决、已实施或必验的不发生条件。已有条件仅列已知事实。不可将尚未采用的试探设想列入待确认。',{
      request:question,adopted:inputs.adopted,draft:body},body,true);
    body=review.body!;
    const list=question.match(/[：:]([^。！？\n]*、[^。！？\n]*)/u)?.[1];
    const topics=list?.split(/[、，,]/u).map(s=>s.trim()).filter(s=>s && s.length<=22)??[];
    if (topics.length>=2 && topics.length<=12) {
      const detail=await packet('按 topics 顺序逐项给出 {"items":[{"number":1,"section":"英文栏名","text":"简短、具体的业务内容"}]}。每个下标只回答对应的一项。'+
        '角色列明职责，数据列明建议的具体字段。未明说的实现设计明确写成建议。',{topics:topics.map((title,i)=>({number:i+1,title})),request:question,adopted:inputs.adopted,body,sections:headings});
      const additions=new Map<string,string[]>();
      const items=Array.isArray(detail.items)?detail.items:[];
      for (const [i,topic] of topics.entries()) {
        let item=items.find((row:any)=>Number(row?.number)===i+1 || row?.topic===topic);
        if (!item && items.length===topics.length) item=items[i];
        if (typeof item?.text!=='string' || !item.text.trim()) item=await packet('为草稿单独补足指定栏目。返回 {"section":"英文栏名","text":"逐项可用的实际内容，建议标明为建议"}。',{topic,request:question,adopted:inputs.adopted,body,sections:headings});
        if (typeof item?.text!=='string' || !item.text.trim()) {
          body.pending.push('「'+topic+'」的具体内容待补充。');
          continue;
        }
        const section=Object.hasOwn(headings,item.section)?item.section:'route';
        const lines=additions.get(section)??[];
        lines.push('**'+topic+'**　'+args.restore(item.text.trim()));additions.set(section,lines);
      }
      body=draftPatch(Object.fromEntries([...additions].map(([s,lines])=>[s,[...lines,...body[s as keyof typeof body]]])),body);
    }
    if (body.conditions.length) {
      const known=await packet('哪些已有条件实际有输入依据？逐条对照客户已采用背景和本次原话，只有能由其直接得出的事实才列入 known。系统推荐的控件、采集或录入方式等均不能充作实况。返回 {"known":[从1开始的行号]}。',{adopted:inputs.adopted,request:question,rows:body.conditions});
      if (Array.isArray(known.known)) {
        const unknown=body.conditions.filter((_,i)=>!known.known.includes(i+1));
        body={...body,conditions:body.conditions.filter((_,i)=>known.known.includes(i+1)),
          pending:[...body.pending,...unknown.map(s=>'建议核对：'+s)]};
      }
    }
  }
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  const edits=new Map((prior && !ws.draft?.confirmed ? ws.draft?.edits??[] : []).map(c=>[c.id,c]));
// end
  if (prior) {
    const pairs=[...sourceReplacement(question,prior,ws.notes,body),...replacements.filter((p:any)=>typeof p?.from==='string' && ws.notes.some(n=>n.section==='conditions' && n.text.includes(p.from)) && prior.conditions.some(text=>text.includes(p.from)))];
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    for(const note of ws.notes){
      const original=edits.get(note.id)?.text??note.text;
      for(const pair of pairs){
        if(!pair || typeof pair!=='object' || !('from' in pair) || !('to' in pair))continue;
        const {from,to}=pair;
        if(typeof from!=='string' || !from || !original.includes(from) || typeof to!=='string' || !to ||
          !question.includes(to) || !body[note.section].some(s=>s.includes(to)))continue;
        edits.set(note.id,{id:note.id,section:note.section,text:original.replaceAll(from,to)});
      }
    }
// end
    body=updateInheritedTerms(body,prior,question,pairs);
    const checked=await reviewedSections('逐句检查最新业务约束在六栏是否一致。列出各角色的允许和禁止动作，确保原操作者仍保有未撤销的职责、执行和复核的角色保持区分，禁止项无相反的允许项。修正每处矛盾（包括旧目标与验收文案）。同时复核修订草稿的完整性和最小影响。是否仍含旧来源作为前提，或无故改动独立验收要求？保持新口径一致。待定事项在验收中仍待定，不得转化为已决定的行为或禁止行为。输出 {"repairs":{}}；若需纠正，仅输出需替换字段的完整字符串数组。没有问题时 repairs 为空对象。',
      {request:question,prior,candidate:body},body,true);
    body=updateInheritedTerms(checked.body!,prior,question,pairs);
  }
  if (uncertain || !retentionRequested) {
    const review=await reviewedSections('复核整份草稿的实施边界，输出 {"repairs":{}} 或需要替换的分区。设备可读、屏幕提示、某人负责均不能推出手工录入、协议或存储方式。没有已确定输入方式时只把方法列待定。只有首期明确要求留档、记录或查询时，才能把持久保存、历史查询、角色读回列作首期步骤或验收。如果首期只是现场提示，以触发值、边界和看到提示为验收。延期项只写在延期范围。保留已确定的业务角色、阈值和独立的发生恢复验收标准。不要从建议自行引入附加工程。',{
      question,adopted:inputs.adopted,recentFacts:args.recentFacts,sourceMethod:source.path,retentionRequested,current:body},body,true);
    body=review.body!;
  }
  if (!prior && args.recentFacts?.length) {
    const candidates=args.recentFacts.slice(-4);
    const chosen=await packet('哪些之前陈述的业务事实属于当前草稿？根据业务对象、人员和流程匹配，推测或其他任务一律排除。返回 {"indices":[从1开始]}。',{candidates,request:question,adopted:inputs.adopted,goal:body.goal});
    const selected=candidates.filter((s,i)=>Array.isArray(chosen.indices) && chosen.indices.includes(i+1) && s.length<=680);
    if (selected.length) body.conditions=[...selected.map(s=>'客户描述：'+s),...body.conditions].slice(0,14);
  }
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
  body=await reviewTechnicalScope(body,{request:question,adopted:inputs.adopted},packet,args.restore);
  if (!body.acceptance.length && body.scope.length) {
    // These checks refer to the reviewed scope itself; no new technical premise is introduced.
    body.acceptance=body.scope.slice(0,14).map(line=>'按首期范围逐项演示并核对结果：'+line.slice(0,970));
  }
  tools.push('review_draft_technical_scope');
  // end
  tools.push('save_plan_draft');
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
  // modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  // Keep the approved wording visible in the same draft the customer will confirm.
  for(const note of ws.notes.filter(n=>n.source==='用户决定' || edits.has(n.id))){
    const line=edits.get(note.id)?.text??note.text;
    if(!body[note.section].some(text=>text.includes(line)))body[note.section].push(line);
  }
  return prepared(undefined,{type:action==='revise'?'revise':'draft',body,technicalSources,edits:[...edits.values()],
    basedOn:{notes:ws.versions.notes,description:ws.versions.description}});
// end

  // end
}
// end
