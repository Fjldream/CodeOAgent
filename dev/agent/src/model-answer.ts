// modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
import { HttpError } from './shared.ts';
import { guideBasis, knownBasis, parseGuidance, renderGuidance, type Guidance } from './next-step.ts';
import type { QueryTool } from './query-tools.ts';
// modified by jinlong.feng at 2026-11-26 方案分支续问复核
import {planningExcerpt} from './authoring-intent.ts';
// end

// modified by jinlong.feng at 2026-12-12 开发助手上线准备
export type AnswerSource = {
  clientInventory?:import('./client-question.ts').InventoryScope;
// end
  // modified by jinlong.feng at 2026-11-30 工程对象续问与验证
  workset?: import('./engineering-view.ts').Workset;
  engineeringRead?: true;
  // end
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
  dialogueNote?:import('./dialogue-answer.ts').DialogueNote;
  queryState?:{tool:string;status:string;at:string};
// end

// modified by jinlong.feng at 2026-11-27 统一出口逐项交付复核
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
  collectionFact?: import('./collection-facts.ts').CollectionFact;
// end
  finalChecks?:{quote:string;format:string;status:string}[];
// end
  kind: 'model-text' | 'model-guide' | 'model-facts' | 'local' | 'system' | 'legacy' | 'legacy-composed';
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
  model?: string;
  planningContext?:string;
  workspaceAction?:import('./plan-background.ts').WorkspaceAction;
// end
  delivery?: import('./authoring-intent.ts').Delivery;
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
  question?:string;
  projectId?:string;
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  answerEntry?:import('./shared.ts').Context['kind'];
  guide?:import('./skills.ts').GuideTopic;
// end
  object?:string;
  parts?:AnswerSource[];
  trace?:{tool:string;outcome:string}[];
  // modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
  deliveryReview?:{items:string[];host:string;complete:boolean;corrections:string[][]};
  // end
  evidenceId?:string;
  contextTurns?:number[];
// end
  receipt?: import('./authoring-intent.ts').Receipt;
// end
  // modified by jinlong.feng at 2026-12-01 二维控件样式操作指导
  // modified by jinlong.feng at 2026-12-01 二维控件通用配置指导
  editorFields?: string[];
  // end
  editorStyle?: import('./editor-style-guide.ts').StyleTopic;
  // end
  tools?: string[];
  basis?: string[];
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
  pendingClarification?: boolean;
// end
  continuity?: string;
  // modified by jinlong.feng at 2026-11-26 方案分支续问复核
  planningHistory?: string[];
  // end
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
  variableSamples?:{value:unknown;response:unknown}[];
// end
  check?: 'model-review' | 'verified-reference' | 'review-correction' | 'retrospective';
  // modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
  roadmapReview?: 'approved' | 'incomplete' | 'unavailable';
  // end
};
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
type FactKey = QueryTool | `history:${QueryTool}` | 'task_memory';
// end

export type ToolText = Partial<Record<FactKey, string>>;
type Result = { answer: string; guidance?: Guidance; source: AnswerSource };

export function sourceTitle(source: AnswerSource) {
  const model = source.model;
  switch (source.kind) {
    case 'model-text':
      return model + ' · 模型撰写';
    case 'model-guide':
      return model + ' · 选用 KF 指引';
    case 'model-facts':
      // modified by jinlong.feng at 2026-11-23 KF通用JS宿主开发
      if (source.basis?.includes('check_script_drafts')) return model + ' · 模型编写 · KF 静态校验';
      // end
      return model + ' · 引用 KF 查询';
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    case 'local':
      // modified by jinlong.feng at 2026-12-01 二维选区属性问答
      // modified by jinlong.feng at 2026-12-01 二维控件样式操作指导
      // modified by jinlong.feng at 2026-12-01 二维控件通用配置指导
      if (source.tools?.includes('guide_editor_config')) return 'KF 二维编辑器 · 控件配置';
      // end
      if (source.tools?.includes('guide_editor_style')) return 'KF 二维编辑器 · 样式配置';
      // end
      if (source.tools?.includes('read_editor_properties')) return 'KF 二维编辑器 · 当前属性面板';
      // end
      if (source.workspaceAction && !['alarm-status','alarm-inventory','collection-guide'].includes(source.workspaceAction)) return 'KF 个人方案';
      return 'KF 本机 · 只读查询';
// end
    case 'system':
      return model ? 'KF 服务提示 · ' + model + ' 未交付答复' : 'KF 助手服务 · 状态提示';
    case 'legacy-composed':
      return 'KF 本机整理 · 已调用 ' + model;
    case 'legacy':
      return '历史回复 · 来源未记录';
  }
}

function decode(text: string) {
  try {
    return JSON.parse(
      text
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, ''),
    );
  } catch {
    return null;
  }
}

// modified by jinlong.feng at 2026-11-23 KF意图澄清与续问
export function clarificationQuestion(draft: string): string | undefined {
  const value = decode(draft);
  if (value?.kind !== 'clarify_goal' || typeof value.question !== 'string') return;
  const question = value.question.trim();
  if (!question || question.length > 300 || /[\r\n\x00-\x1f]|\[\[|\]\]/.test(question)) return;
  return question;
}
// end
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
import {allowsTool,primaryEvidence,primaryTool} from './turn-policy.ts';
import type {Delivery} from './authoring-intent.ts';
// end
export async function resolveModelAnswer(
  draft: string,
  facts: ToolText,
  model: string,
  tools: string[],
  hasHistory: boolean,
  review: (draft: string, options: string[], repair: boolean) => Promise<string>,
// modified by jinlong.feng at 2026-11-23 KF计算菜单对话依据
  requiredFact?: FactKey,
// end

// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  // modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
  // modified by jinlong.feng at 2026-11-26 方案分支续问复核
  // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
  contract?: {kind:Delivery;entry:string;referenceOnly?:boolean;systemRoadmap?:boolean;planContinuation?:boolean;referenceBasis?:FactKey},
  // end
  // end
  // end
// end
): Promise<Result> {
  // modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
  // modified by jinlong.feng at 2026-11-26 方案分支续问复核
  if (contract?.kind === 'plan-design' && (contract.systemRoadmap || contract.planContinuation)) {
  // end
    const material = facts.plan_solution;
    if (!tools.includes('plan_solution') || !material)
      throw new HttpError(422, '本轮尚未取得有权使用的 KF 方案规划资料。');
    // The chat already renders the verified tool attribution alongside the answer.
    // modified by jinlong.feng at 2026-11-26 方案分支续问复核
    const customerText = (text:string) => text.replace(
      /^(?:[ \t]*(?:#{1,6}[ \t]+|\*\*)?(?:资料来源|依据来源|参考资料)(?:\*\*)?[：:]?[ \t]*\r?\n(?:[ \t]*\r?\n)*)?[ \t]*\[\[(?:kf_)?plan_solution\]\][ \t]*\r?$/gm, ''
    ).trim();
    // end
    let candidate = customerText(draft);
    let fallbackReason: 'incomplete' | 'unavailable' = 'incomplete';
    for (const repair of [false, true]) {
      let verdict;
      try {
        verdict = decode(await review(candidate, ['plan_solution'], repair));
      } catch (error) {
        if (!(error instanceof HttpError) || error.status !== 502) throw error;
        fallbackReason = 'unavailable';
        break;
      }
      const paragraphCount = candidate.split(/\n\s*\n/).length;
      // modified by jinlong.feng at 2026-11-26 方案分支续问复核
      const coverage = contract.planContinuation ? ['choice','input','goal','next'] : ['purpose','input','implementation','acceptance'];
      const references = coverage.map(key => verdict?.coverage?.[key]);
      // end
      if (verdict?.kind === 'approve' && candidate.length <= 14000 && !/^\s*[\[{]/.test(candidate) &&
          !/\[\[|\]\]|<\||<｜|\b(?:step|ask):[a-z]/i.test(candidate) &&
          candidate.length > 0 && references.every(index => Number.isInteger(index) && index >= 0 && index < paragraphCount)) {
        // modified by jinlong.feng at 2026-11-26 方案分支续问复核
        return {answer:candidate, source:{kind:'model-text', model, tools, basis:contract.planContinuation && hasHistory ? ['user','history','plan_solution'] : ['user','plan_solution'],
          check:repair ? 'review-correction' : 'model-review', roadmapReview:'approved', continuity:planningExcerpt(candidate,1600)}};
        // end
      }
      if (repair || verdict?.kind !== 'revise_plan' || typeof verdict.text !== 'string' ||
          !verdict.text.trim() || verdict.text.length > 14000) break;
      candidate = customerText(verdict.text);
    }
    return {answer:material, source:{kind:'local', tools, basis:['plan_solution'],roadmapReview:fallbackReason}};
  }
  // end
  if (contract) {
    const main=primaryTool(contract.kind,contract.entry);
    if (main) {
      if (!tools.includes(main) || !facts[main]) throw new HttpError(422,'本轮未取得目标对象的授权查询结果。');
      return {answer:facts[main]!,source:{kind:'model-facts',model,tools,basis:[main],check:'verified-reference'}};
    }
    facts=Object.fromEntries(Object.entries(facts).filter(([key])=>
      key==='task_memory' || (!key.startsWith('history:') || contract.kind==='focused') &&
      allowsTool(contract.kind,contract.entry,key.replace(/^history:/,'') as QueryTool)));
  }
// end

// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
  if (contract && ['saved-config','runtime'].includes(contract.kind)) {
    const candidates=tools.filter((tool):tool is QueryTool=>
      primaryEvidence(contract.kind,tool as QueryTool) && Boolean(facts[tool as QueryTool]));
    if (!candidates.length) {
      const missing=contract.kind==='runtime' ? '目标 App 对应对象的运行回执' : '目标工程对应对象的已保存配置';
      return {answer:'本轮没有读到'+missing+'。请核对目标工程、对象及当前账号的读取权限。',source:{kind:'local',tools,basis:[]}};
    }
    // Choose only among current authorized observations. An auxiliary prompt or unsupported assertion
    // must never replace or contradict a verified answer.
    let selected=candidates;
    if (candidates.length>1) {
      const verdict=decode(await review(draft,candidates,true));
      const choice=verdict?.select;
      if (!Array.isArray(choice) || !choice.length || choice.some(k=>!candidates.includes(k)))
        throw new HttpError(422,'本轮回读涉及多个对象，尚未核实哪一项对应当前问题。');
      selected=[...new Set<QueryTool>(choice)];
    }
    return {answer:selected.map(tool=>facts[tool]).join('\n\n'),source:{kind:'model-facts',model,tools,basis:selected,check:'verified-reference'}};
  }
// end
  // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
  if (draft.trim() === '[[clarify_calculation_contract]]' && tools.includes('clarify_calculation_contract') && facts.clarify_calculation_contract) {
    const question = facts.clarify_calculation_contract;
    return {answer: question, source: {kind: 'model-guide', model, tools, basis: ['clarify_calculation_contract'],
      check: 'verified-reference', pendingClarification: true, continuity: question}};
  }
  // end
  // modified by jinlong.feng at 2026-11-23 KF通用JS宿主开发
  // Only the current run's successful check creates this material. Historical materials
  // have distinct keys. Keep the model-authored deliverable intact through answer review.
// modified by jinlong.feng at 2026-11-23 KF方案计算脚本衔接
  if (facts.review_solution_script && tools.includes('review_solution_script') && draft.trim()==='[[review_solution_script]]') {
    return {answer:facts.review_solution_script,source:{kind:'model-facts',model,tools,basis:['review_solution_script'],check:'verified-reference',continuity:'已核对本轮计算需求，待开发人员补充或确认口径。'}};
  }
// end
// modified by jinlong.feng at 2026-11-24 KF自定义报警脚本与对话收尾
  if (facts.clarify_script_purpose && tools.includes('clarify_script_purpose')) {
    return {answer:facts.clarify_script_purpose,source:{kind:'model-guide',model,tools,basis:['clarify_script_purpose'],
      check:'verified-reference',pendingClarification:true,continuity:facts.clarify_script_purpose}};
  }
  if (facts.prepare_custom_alarm && tools.includes('prepare_custom_alarm')) {
    return {answer:facts.prepare_custom_alarm,source:{kind:'model-facts',model,tools,basis:['prepare_custom_alarm'],
      check:'verified-reference',continuity:'此轮已在本机核对自定义报警。沿用用户已说明的点位和业务条件。'}};
  }
// end
  const checkedScript = facts.check_script_drafts;
  if (tools.includes('check_script_drafts') && checkedScript) {
    return {
      answer: checkedScript,
      source: {kind:'model-facts', model, tools, basis:['check_script_drafts'], check:'verified-reference',
        continuity:'已生成本轮通过 KF 静态检查的完整脚本。部署与执行结果另行核对。'},
    };
  }
  // end
  // modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
  // Business decisions may support authored guidance. They are never a tool response
  // to paste into the conversation when the model cannot deliver a grounded answer.
  const references = (Object.keys(facts) as FactKey[]).filter(key => key !== 'task_memory');
  // end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  const options = contract?.referenceOnly ? references : [...guideBasis, ...references];
// end
  function decision(value: any, corrected: boolean): Result | undefined {
    const check = corrected ? 'review-correction' : 'verified-reference';
    // modified by jinlong.feng at 2026-11-21 KF助手模型统一答复
    if (corrected && (Array.isArray(value?.select) || Array.isArray(value?.choices))) {
      const ids = Array.isArray(value.select)
        ? value.select.map((key: unknown) => (typeof key === 'string' ? options.indexOf(key) : -1))
        : value.choices.map((choice: unknown) =>
            choice && typeof choice === 'object' && 'index' in choice ? choice.index : choice,
          );
      if (
        !ids.length ||
        ids.length > 3 ||
        !ids.every((id: number) => Number.isInteger(id) && id >= 0 && id < options.length)
      )
        return;
      const basis = [...new Set<string>(ids.map((id: number) => options[id]))];
      // end
      const guides: Guidance[] = [];
      const paragraphs = basis.map((key) => {
        if (Object.hasOwn(facts, key)) return facts[key as FactKey];
        const [kind, name] = key.split(':');
        const item = parseGuidance(
          kind === 'step' ? { kind, step: name } : { kind: 'clarify', fields: [name] },
        )!;
        guides.push(item);
        return renderGuidance(item);
      });
      return {
        answer: paragraphs.join('\n\n'),
        guidance: guides[0],
        source: { kind: guides.length ? 'model-guide' : 'model-facts', model, tools, basis, check },
      };
    }
    const guidance = parseGuidance(value);
    if (guidance) {
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
      if (contract?.referenceOnly) return;
// end
      const basis =
        guidance.kind === 'step' ? ['step:' + guidance.step] : guidance.fields.map((f) => 'ask:' + f);
      return {
        answer: renderGuidance(guidance),
        guidance,
        source: { kind: 'model-guide', model, tools, basis, check },
      };
    }
    if (value?.kind !== 'facts') return;
    const selected = value.tools ?? references.filter((key) => !key.startsWith('history:'));
    if (
      !Array.isArray(selected) ||
      !selected.length ||
      // modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
      !selected.every((k) => references.includes(k))
      // end
    )
      return;
    const basis = Array.from(new Set<FactKey>(selected));
    return {
      answer: basis.map((k) => facts[k]).join('\n\n'),
      source: { kind: 'model-facts', model, tools, basis, check },
    };
  }
  const structured = decode(draft);
  const selected = decision(structured, false);
// modified by jinlong.feng at 2026-11-23 KF计算菜单对话依据
  // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
  const referenceBasis = contract?.referenceBasis;
  // end
  function grounded(result: Result | undefined) {
    // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
    if (referenceBasis && !result?.source.basis.includes(referenceBasis)) return;
    // end
    if (!result || !requiredFact) return result;
    const value = facts[requiredFact];
    return value && result.answer.includes(value) ? result : undefined;
  }
  if (grounded(selected)) return selected!;
// end

  const rawText = draft.trim();
  function approved(verdict: any): Result | undefined {
    if (
      verdict?.kind !== 'approve' ||
      !Array.isArray(verdict.basis) ||
      !verdict.basis.length ||
      structured ||
      !rawText ||
      draft.length > 14000 ||
      /^\s*(?:```(?:json)?\s*[{[]|\{|\[(?!\[))|<\|\||<｜｜/.test(draft)
    )
      return;
    let verifiedText = rawText;
    if (verdict.keep !== undefined) {
      const paragraphs = rawText.split(/\n\s*\n/);
      if (
        !Array.isArray(verdict.keep) ||
        !verdict.keep.length ||
        !verdict.keep.every(
          (index: number, i: number) =>
            Number.isInteger(index) &&
            index >= 0 &&
            index < paragraphs.length &&
            (i === 0 || index > verdict.keep[i - 1]),
        )
      )
        return;
      verifiedText = verdict.keep.map((index: number) => paragraphs[index]).join('\n\n');
    }
    // Keep catalog identifiers out of customer prose. Longer walkthroughs require an explicit
    // review decision, so a brief follow-up does not silently expand into a full project plan.
    if (
      /\b(?:step|ask):[A-Za-z][\w-]*/.test(verifiedText) ||
      (verifiedText.length > 400 && verdict.scope !== 'detailed')
    )
      return;
    const basis = [...new Set<string>(verdict.basis)];
    if (
      !basis.every(
        (key) =>
          typeof key === 'string' &&
          (key === 'user' ||
            (key === 'history' && hasHistory) ||
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
            (!contract?.referenceOnly && knownBasis(key)) ||
// end
            Object.hasOwn(facts, key)),
      )
    )
      return;
    const slots = /\[\[([^\]]+)\]\]/g;
    const keys = [...verifiedText.matchAll(slots)].map((match) => match[1]);
    if (
      verifiedText.split('\n').some((line) => line.includes('[[') && !/^\[\[[^\]]+\]\]$/.test(line.trim())) ||
      /\[\[|\]\]/.test(verifiedText.replace(slots, '')) ||
      // modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
      keys.some((key) => !references.includes(key as FactKey) || !basis.includes(key))
      // end
    )
      return;
    const answer = verifiedText.replace(slots, (_match, key: FactKey) => facts[key]!);
    const guidance = parseGuidance(verdict.guidance) ?? undefined;
    return {
      answer,
      guidance,
      source: {
        kind: 'model-text',
        model,
        tools,
        basis,
        check: 'model-review',
        continuity: verifiedText.slice(0, 1200),
      },
    };
  }
  for (const repair of [false, true]) {
    const verdict = decode(await review(draft, options, repair));
    if (verdict?.kind === 'unverified') break;
    // modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
    // A reviewer can recover a missing business question. Verify the new wording
    // through the same review contract used for questions authored on the first pass.
    if (!repair && !requiredFact && verdict?.kind === 'clarify_goal' && !clarificationQuestion(draft)) {
      const proposed = JSON.stringify(verdict);
      const question = clarificationQuestion(proposed);
      if (question && decode(await review(proposed, options, false))?.kind === 'approve_clarification') {
        return {answer:question, source:{kind:'model-text',model,tools,basis:['user'],
          check:'review-correction',pendingClarification:true,continuity:question}};
      }
    }
    // end
// modified by jinlong.feng at 2026-11-23 KF意图澄清与续问
    const clarification = clarificationQuestion(draft);
    if (!repair && clarification && verdict?.kind === 'approve_clarification') {
      return { answer: clarification, source: {kind:'model-text', model, tools,
        basis:['user', ...(hasHistory ? ['history'] : [])], check:'model-review',
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
        pendingClarification:true, continuity: clarification} };
// end

    }
// end
    const checked = decision(verdict, true) ?? (!repair ? approved(verdict) : undefined);
// modified by jinlong.feng at 2026-11-23 KF计算菜单对话依据
    if (grounded(checked)) return checked!;
// end

  }
// modified by jinlong.feng at 2026-11-23 KF计算菜单对话依据
  if (requiredFact && facts[requiredFact]) return {
    answer: facts[requiredFact]!, source: {kind:'local', tools:[requiredFact], basis:[requiredFact]},
  };
  // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
  if (referenceBasis && facts[referenceBasis]) return {
    answer: facts[referenceBasis]!, source: {kind:'local', tools:[referenceBasis], basis:[referenceBasis]},
  };
  // end
// end
  throw new HttpError(422, '本轮答复缺少可核验的依据。请补充实际配置或操作结果后重试。');
}
// end
