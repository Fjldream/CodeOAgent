<!-- modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力 -->
<script setup>
import { ref } from 'vue'
import { isGoodQuality, queryHistory, usePoint, provideCurrentPage } from '@kf/client'
import MaintenancePage from './MaintenancePage.vue'

const section = ref('monitor')
provideCurrentPage(()=>section.value==='monitor'?'运行监测':'维修与计算')
const sample = usePoint('设备温度')
const history = ref([])
const error = ref('')
async function loadHistory() {
  error.value = ''
  const end = new Date()
  try {
    history.value = (await queryHistory('设备温度', new Date(end.getTime() - 3600000), end)).points
  } catch (reason) {
    history.value = []
    error.value = reason.message
  }
}
</script>
<template>
  <main>
    <h1>设备详情</h1>
    <el-radio-group v-model="section" aria-label="页面">
      <el-radio-button value="monitor">运行监测</el-radio-button>
      <el-radio-button value="records">维修与计算</el-radio-button>
    </el-radio-group>
    <section v-if="section === 'monitor'">
      <h2>设备温度</h2>
      <p>{{ sample?.error || (sample == null ? '等待样本' : !isGoodQuality(sample.quality) ? '质量异常' : sample.value ?? '缺值') }} {{ sample?.unit }}</p>
      <p>源时间 {{ sample?.sourceTime || '—' }}</p>
      <el-button @click="loadHistory">查询近一小时原始记录</el-button>
      <p v-if="error" role="alert">{{ error }}</p>
      <el-table :data="history" max-height="300" empty-text="暂无记录">
        <el-table-column prop="time" label="源时间" min-width="165" />
        <el-table-column prop="value" label="读数" />
        <el-table-column prop="quality" label="质量" />
      </el-table>
    </section>
    <MaintenancePage v-else />
  </main>
</template>
<style scoped>
main { max-width: 960px; margin: 0 auto; padding: clamp(8px, 2vw, 24px); }
section { min-width: 0; }
</style>
<!-- end -->
