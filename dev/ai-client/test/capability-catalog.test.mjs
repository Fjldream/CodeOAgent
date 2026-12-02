// modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { capabilityExample, capabilityGuide, clientCapabilities } from '../src/capability-catalog.mjs';

const require = createRequire(new URL('../../../devFront/package.json', import.meta.url));
const {parse, compileScript, compileTemplate} = require('@vue/compiler-sfc');

test('公开的 Vue 示例在嵌套页面可编译，变量名按字面量传递，模型和手写共用示例', () => {
  const file = 'src/pages/tower/Status.vue';
  const alias = '01-冷却塔"</script>\u2028';
  const guide = capabilityGuide(file);
  for (const item of clientCapabilities) {
    assert(guide.includes(item.name + '（' + item.status + '）'));
    const example = capabilityExample(item.id,{alias,file});
    if (item.status === '未接入' || item.id === 'binding') {
      assert.equal(example, null);
      continue;
    }
    assert(guide.includes(capabilityExample(item.id,{alias:'工程变量名',file}).template));
    const {descriptor,errors} = parse('<script setup>\n'+example.script+'\n</script><template>'+example.template+'</template>', {filename:file});
    assert.deepEqual(errors,[]);
    const script = compileScript(descriptor,{id:item.id});
    const template = compileTemplate({id:item.id,filename:file,source:descriptor.template.content,compilerOptions:{bindingMetadata:script.bindings}});
    assert.deepEqual(template.errors,[]);
    if (item.variable) {
      assert.equal(capabilityExample(item.id,{file}),null);
      assert(example.script.includes('\\u003c/script>'));
      assert(!example.script.includes('</script>'));
    }
  }
  assert.match(capabilityExample('alarm',{file}).script,/\.\.\/\.\.\/client-data\.js/);
  assert.match(capabilityExample('alarm').script,/\.\/client-data\.js/);
  assert(!capabilityGuide(file,false).includes('<HistoryTrend'));
});
// end

// modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
import { generatePointEdit } from '../src/point-edit.mjs';
test('复合页面计划中的额外功能名不占用变量；客户指定的未知变量仍需提示', async () => {
  const file = 'src/pages/View.vue';
  const goal = '读取测温实时数据与原始历史，显示本工程的报警事件。';
  const project = {template:2, files:{[file]:''}, bindings:{variables:[{alias:'测温',tag:'T01',source:'S',history:true}]}};
  const request = {file, source:'', goal, message:'读取测温和报警来源', pointIntent:'history', pointNames:['测温','报警来源']};
  const source = '<script setup>import {queryHistory} from "@kf/client"; const load=async(a,b)=>await queryHistory("测温",a,b)</script><template><button @click="load"/></template>';
  const write = async metadata => {
    assert.deepEqual(metadata.historyAliases,['测温']);
    return {source,file,message:'完成'};
  };
  assert.equal((await generatePointEdit(write, request, project)).source,source);
  const missing = await generatePointEdit(write,{...request,goal:'查询测温和备用点的历史',pointNames:['测温','备用点']},project);
  assert.match(missing.message,/找不到「备用点」/);
});
// end
