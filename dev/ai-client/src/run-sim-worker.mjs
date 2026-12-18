// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
import {createInterface} from 'node:readline';
import {writeFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';

const app = 'src/App.vue';
const model = 'src/inspection-demo.js';

// Keep user input out of executable Vue source. The simulated transport edits
// a private workspace and emits provider events, never a prebuilt task result.
function example(engine,prompt,followup) {
  const label = engine === 'opencode' ? 'OpenCode' : 'WorkBuddy';
  const data = {label,request:prompt.trim().slice(0,120),followup,stations:['一号泵站','二号泵站','三号泵站']};
  return {
    [model]:'export default ' + JSON.stringify(data),
    [app]:[
      '<script setup>',
      'import { ref } from "vue"',
      'import demo from "./inspection-demo.js"',
      'const selected = ref("")',
      'const checked = ref([])',
      '</script>',
      '<template><main class="demo">',
      '<p>{{ demo.label }} · {{ demo.followup ? "模拟续改" : "模拟开发" }}</p>',
      '<h1>{{ selected || "设备巡检" }}</h1>',
      '<p>{{ demo.request }}</p>',
      '<template v-if="!selected">',
      '<strong>已巡检 {{ checked.length }} / {{ demo.stations.length }}</strong>',
      '<div v-for="item of demo.stations" :key="item"><span>{{ item }}</span>',
      '<el-button @click="selected=item">{{ checked.includes(item) ? "已完成" : "查看详情" }}</el-button></div>',
      '</template><template v-else>',
      '<el-button type="primary" :disabled="checked.includes(selected)" @click="checked.push(selected)">完成巡检</el-button>',
      '<el-button @click="selected=\'\'">返回列表</el-button></template></main></template>',
      '<style scoped>',
      '.demo{padding:clamp(16px,5vw,52px);max-width:760px;margin:auto;overflow-wrap:anywhere;color:#21314a}',
      '.demo p{color:#506482;line-height:1.7}.demo strong{display:block;margin:32px 0 8px}',
      '.demo div{display:flex;gap:8px;justify-content:space-between;align-items:center;padding:16px 0;border-bottom:1px solid #e4e9f0}',
      '</style>',
    ].join('\n'),
  };
}

const lines = createInterface({input:process.stdin,crlfDelay:Infinity});
const messages = lines[Symbol.asyncIterator]();
const {engine,prompt,resumed,sessionId} = JSON.parse((await messages.next()).value);
const send = event => process.stdout.write(JSON.stringify(event)+'\n');
const openCode = engine === 'opencode';
if (openCode) send({type:'step_start',sessionID:sessionId});
for (const [file,source] of Object.entries(example(engine,prompt,resumed))) await writeFile(file,source);
send(openCode
  ? {type:'tool_use',sessionID:sessionId,part:{tool:'write',state:{status:'completed'}}}
  : {type:'user',session_id:sessionId});
if ((await messages.next()).value !== 'next') throw Error('模拟任务已取消。');
const requestId = randomBytes(16).toString('hex');
if (openCode) {
  send({type:'step_finish',sessionID:sessionId,part:{id:'prt_'+requestId,reason:'stop',
    creditStatus:'known',credits:0,tokens:{input:0,output:0}}});
} else {
  send({type:'usage_update',scope:'turn',requestId,total:{creditStatus:'known',credits:0,totalTokens:0}});
  send({type:'result',session_id:sessionId,subtype:'success',is_error:false});
}
lines.close();
// end
