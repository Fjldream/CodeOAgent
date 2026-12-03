// modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
import assert from 'node:assert/strict';
import test from 'node:test';
import {summarizeAppliedVue} from '../../../devFront/src/ai-client/studio-edit-summary.js';

const file = 'src/App.vue';
function summary(before, after, variables = []) {
  return summarizeAppliedVue({[file]:before}, {[file]:after}, [file], variables);
}

test('交稿说明采用实际标题和新增的工程变量引用', () => {
  const result = summary('<template><h1>旧标题</h1></template>',
    `<script setup>import {usePoint} from '@kf/client'; const point = usePoint('出口'); const unknown = usePoint('未登记');</script>
    <template><h1>压力读数</h1><p>{{point}}</p></template>`, [{alias:'出口'}]);
  assert.equal(result, '页面现在显示标题「压力读数」。已在改动的组件中引用工程变量「出口」。');
});

test('仅调整样式、替换按钮文案和脚本改动有各自的完成说明', () => {
  const source = '<template><button>新增</button></template>';
  assert.equal(summary(source, source + '<style scoped>button { color: blue; }</style>'), '已更新页面样式。');
  assert.equal(summary(source, source.replace('新增','保存')), '页面现在显示「保存」。');
  assert.equal(summary(source, source + '<script setup>const count = 2</script>'), '已更新 App.vue 的内容。');
});
// end
