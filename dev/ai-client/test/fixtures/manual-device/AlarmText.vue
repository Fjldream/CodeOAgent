<!-- modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力 -->
<script setup>
import { ref } from 'vue'
import { readAlarmConfig, updateAlarmField } from '@kf/client'

const source = '维修报警'
const tag = '检修温度'
const original = ref(null)
const next = ref('')
const status = ref('')
const busy = ref(false)

async function handle(action) {
  busy.value = true
  status.value = ''
  try {
    if (action === 'read') {
      const config = await readAlarmConfig(source, { tag, fields: ['HiString'] })
      original.value = config.datas.HiString
      next.value = original.value
      status.value = '已读取报警文本'
    } else {
      const changed = await updateAlarmField(source, tag, 'HiString', original.value, next.value, { apply: action === 'submit' })
      if (changed.simulated) status.value = '已演练'
      else {
        original.value = changed.value
        status.value = '已回读 ' + changed.value
      }
    }
  } catch (error) {
    status.value = error.message
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <section>
    <h1>检修温度报警文本</h1>
    <el-button :disabled="busy" @click="handle('read')">读取当前文本</el-button>
    <el-input v-model="next" aria-label="报警文本" maxlength="64" />
    <el-button :disabled="busy || original === null" @click="handle('check')">演练修改</el-button>
    <el-button :disabled="busy || original === null" @click="handle('submit')">保存报警文本</el-button>
    <p role="status">{{ status }}</p>
  </section>
</template>
<!-- end -->
