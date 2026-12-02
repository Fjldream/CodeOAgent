// modified by jinlong.feng at 2026-11-23 KF脚本引用与修订验收
import { getQuickJS } from 'quickjs-emscripten';
import { HttpError } from './shared.ts';

type Sample = {ref: string; normal: number; recovered: number};
type Binding = {kind: string; read?: boolean; write?: boolean; sourceRef?: string};
export const qualitySchema = {type: 'array', minItems: 1, maxItems: 8,
  description: '仅在周期实时点业务要求坏质量停写时提供全部必需输入，使用自选合成正常值及恢复值，两组均应触发正常写入。逐点模拟坏质量后检查停写和恢复。',
  items: {type:'object',additionalProperties:false,required:['ref','normal','recovered'],
    properties:{ref:{type:'string',description:'填 bindings 内 kind=point、read=true 的 ref 原串，例如 @point:abcdef。题面显示名仅用于定位。'},normal:{type:'number'},recovered:{type:'number'}}}};
export function qualityInputs(value: unknown, host: string): Sample[] {
  // modified by jinlong.feng at 2026-11-24 KF周期点样本与入口脱敏
  if (host !== 'period' || !Array.isArray(value) || !value.length || value.length > 8)
    throw new HttpError(400,'qualitySamples 仅用于周期宿主，需要 1 至 8 个不同的必需输入点。');
  const first = new Map<string,number>();
  for (const [index,sample] of value.entries()) {
    const path = 'qualitySamples['+index+']';
    if (!sample || typeof sample !== 'object' || Array.isArray(sample))
      throw new HttpError(400,path+' 应为包含 ref、normal、recovered 的对象。');
    if (typeof sample.ref !== 'string' || !sample.ref.length || sample.ref.length > 160)
      throw new HttpError(400,path+'.ref 应填写可读点的匿名引用。');
    for (const field of ['normal','recovered']) {
      if (!Number.isFinite(sample[field])) throw new HttpError(400,path+'.'+field+' 应填写有限数值。');
    }
    if (first.has(sample.ref)) throw new HttpError(400,'qualitySamples['+index+'].ref 与 qualitySamples['+
      first.get(sample.ref)+'].ref 重复。每个必需点只保留一项，正常值和恢复值写入同一项。');
    first.set(sample.ref,index);
  }
  // end
  return value.map(({ref,normal,recovered})=>({ref,normal,recovered}));
}
export function qualityBindingErrors(samples: Sample[], bindings: Map<string,Binding>) {
  const available=[...bindings].filter(([,b])=>b.kind==='point' && b.read).map(([ref])=>ref);
  return samples.flatMap((s,i)=>available.includes(s.ref) ? [] : [
    'qualitySamples['+i+'].ref 未匹配到可读点。按工程取材给出的 offset 匹配问题中的输入，把 ref 字段换成对应匿名字符串。可读引用 '+available.slice(0,12).join('、')
  ]);
}
// modified by jinlong.feng at 2026-11-24 KF周期点样本与入口脱敏
export async function qualityProbe(code: string, samples: Sample[], bindings: Map<string,Binding>,
    projectNames?: ReadonlyMap<string,{name:string}>) {
  const displayName = (ref: string) => projectNames?.get(ref)?.name ?? ref;
  function resolvePoint(source: string, name: string, access: 'read'|'write') {
    const matches = [...bindings].filter(([ref, binding]) => binding.kind === 'point' &&
      binding[access] && binding.sourceRef && displayName(binding.sourceRef) === source && displayName(ref) === name);
    return matches.length === 1 ? matches[0][0] : undefined;
  }
  // end
  const issues: string[] = [];
  const invalid = qualityBindingErrors(samples,bindings);
  if (invalid.length) return invalid;
  const engine = await getQuickJS();
  const vm = engine.newContext();
  const deadline = Date.now()+750;
  vm.runtime.setMemoryLimit(12*1024*1024);
  vm.runtime.setMaxStackSize(256*1024);
  vm.runtime.setInterruptHandler(()=>Date.now()>deadline);
  let bad = '', recovered = false, writes = 0;
  const read = new Set<string>();
  function install(name: string, fn: Parameters<typeof vm.newFunction>[1]) {
    const handle = vm.newFunction(name, fn);
    vm.setProp(vm.global,name,handle);
    handle.dispose();
  }
  function evaluate(source: string) {
    return vm.unwrapResult(vm.evalCode(source));
  }
  try {
    install('__read', (source,point) => {
// modified by jinlong.feng at 2026-11-24 KF周期点样本与入口脱敏
      const name = vm.getString(point);
      const ref = resolvePoint(vm.getString(source), name, 'read');
      const sample = samples.find(s=>s.ref===ref);
      if (!ref || !sample) throw Error('合成样本缺失或连接错配');
      read.add(ref);
      return vm.newString(JSON.stringify({N:name,Q:ref===bad?0:192,V:recovered?sample.recovered:sample.normal,T:new Date().toISOString()}));
      // end
    });
    install('__write',(source,point)=>{
// modified by jinlong.feng at 2026-11-24 KF周期点样本与入口脱敏
      if (!resolvePoint(vm.getString(source), vm.getString(point), 'write')) throw Error('模型尝试写未获授权的目标点');
      // end
      writes++;
      return vm.newNumber(0);
    });
// modified by jinlong.feng at 2026-11-24 KF周期点样本与入口脱敏
    const memoryOutputs=[...bindings].filter(([,role])=>role.kind==='variable' && role.write!==false).map(([ref])=>displayName(ref));
    install('__memoryWrite',()=>{writes++;return vm.undefined;});
    evaluate(`((notify,keys)=>{
      for(const key of keys){
        let stored;
        Object.defineProperty(globalThis,key,{get(){return stored},set(value){notify();stored=value}});
      }
    })(__memoryWrite,${JSON.stringify(memoryOutputs)});delete globalThis.__memoryWrite;`).dispose();
    // end
    evaluate(`globalThis.global=globalThis;
      ((read,write)=>{
        globalThis.KIOQueryDatas=async (source,points,rows)=>{for(const p of points)rows.push(JSON.parse(read(source,p)));return 0};
        globalThis.KIOUpdateDatas=async (source,changes,codes)=>{codes.length=0;for(const p of changes)write(source,p.N);return 0};
        globalThis.Trace=()=>{};globalThis.console={log:Trace,error:Trace,warn:Trace};
      })(__read,__write);delete globalThis.__read;delete globalThis.__write;`).dispose();
    const cycle = evaluate('(async function(){\n'+code+'\n})');
    try {
      function runCycle(label: string) {
        writes=0;read.clear();
        const promise=vm.unwrapResult(vm.callFunction(cycle,vm.undefined));
        try {
          for(let n=0;vm.runtime.hasPendingJob();n++){
            if(n>=64 || Date.now()>deadline)throw Error('超出合成验证执行上限');
            vm.unwrapResult(vm.runtime.executePendingJobs(32));
          }
          vm.unwrapResult(vm.getPromiseState(promise)).dispose();
        } finally {promise.dispose();}
        if (bad && writes) issues.push(label+'：坏质量期间调用了写接口，请在所有写入前检查每个必需点的 Q。');
        if (!bad && !writes) issues.push(label+'：未写入。核对合成输入是否满足业务条件；恢复周期须重新取样。');
        if (!bad && samples.some(s=>!read.has(s.ref))) issues.push(label+'：仍有必需点未经本周期取样。');
      }
      runCycle('正常周期');
      for(const sample of samples) {
        bad=sample.ref;runCycle('输入 '+bad+' 的 Q=0');
        bad='';recovered=true;runCycle('恢复 Q=192');
      }
    } finally {cycle.dispose();}
  } catch (error) {
// modified by jinlong.feng at 2026-11-24 KF周期点样本与入口脱敏
    issues.push('合成周期未完成。检查模拟输入及调用的宿主接口。'+(projectNames ? '' : String(error).slice(0,200)));
    // end
  } finally {vm.dispose();}
  return [...new Set(issues)];
}
// end
