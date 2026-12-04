<!-- modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力 -->
<script setup>
import { ref } from 'vue'
import { callCalculation, querySql, getCurrentUser, projectFiles, changeSqlRow, downloadTable, printTable, getLoginHistory, listIdentityDirectory, changeMyPassword, getProjectAccess } from '@kf/client'

import { readDocxParagraphs } from '@kf/documents'
import AlarmText from './AlarmText.vue'

const documentStatus = ref('')
async function openDocument(event) {
  const file=event.target.files[0]
  if (!file) return
  try {
    const saved=await projectFiles.stat('维修手册.docx')
    await projectFiles.upload('维修手册.docx',file,saved?.version)
    const uploaded=await projectFiles.readBlob('维修手册.docx')
    documentStatus.value=(await readDocxParagraphs(uploaded)).join('\n')
  } catch(error) {documentStatus.value=error.message}
}
const device = ref('P-01')
const records = ref([])
const columns = ref([])
const output = ref('')
const note = ref('')
const version = ref(null)
const noteStatus = ref('')
async function loadNote() {
  noteStatus.value = ''
  try {
    const user = await getCurrentUser()
    const file = await projectFiles.stat('交接.txt')
    const saved = file && await projectFiles.read(file.path)
    version.value = saved?.version ?? null
    note.value = saved?.text ?? ''
    noteStatus.value = (user.name || user.id) + (saved ? ' · 已读取交接记录' : ' · 暂无交接记录')
  } catch (error) { noteStatus.value = error.message }
}
async function saveNote() {
  try {
    const saved = await projectFiles.write('交接.txt', note.value, version.value)
    version.value = saved.version
    noteStatus.value = '交接记录已保存'
  } catch (error) { noteStatus.value = error.message }
}
const repairStatus = ref('')
async function updateHours() {
  try {
    const result = await changeSqlRow('维修台账','maintenance','update',{
      where:{device:device.value},values:{hours:1},apply:true
    })
    repairStatus.value = '已更新 ' + result.receipt.affectedRows + ' 条维修记录'
  } catch (error) {repairStatus.value = error.message}
}
const reportStatus = ref('')
async function report(action) {
  try {
    if (action === 'password') {
      const result=await changeMyPassword()
      reportStatus.value=result.completed ? '账号操作已完成' : '已取消账号操作'
      return
    }
    if (action === 'access') {
      const roles=await getProjectAccess()
      reportStatus.value='当前工程角色 '+roles.map(role=>role.name).join('、')
      return
    }
    if (action === 'directory') {
      const roles = await listIdentityDirectory('roles')
      reportStatus.value = 'KF 角色目录 ' + roles.length + ' 项'
      return
    }
    if (action === 'history') {
      const items = await getLoginHistory()
      reportStatus.value = '本账号登录记录 ' + items.length + ' 条'
      return
    }
    const rows = [['设备','交接记录'],[device.value,note.value]]
    if (action === 'print') {
      await printTable('维修交接记录',rows)
      reportStatus.value = '已打开打印窗口'
    } else {
      const result = await downloadTable('维修交接记录.xlsx',rows)
      reportStatus.value = '已导出 ' + result.filename
    }
  } catch (error) { reportStatus.value = error.message }
}
const failure = ref('')
const busy = ref(false)
async function run(action) {
  if (busy.value) return
  busy.value = true
  failure.value = ''
  try {
    if (action === 'lookup') {
      records.value = []
      columns.value = []
      const result = await querySql('维修台账', 'SELECT device, hours, note FROM maintenance WHERE device = ? ORDER BY hours ASC', [device.value])
      columns.value = result.columns
      records.value = result.rows
    } else {
      output.value = ''
      const result = await callCalculation('维修计算', 'estimate', {device: device.value})
      output.value = JSON.stringify(result)
    }
  } catch (reason) {
    failure.value = reason.message
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <section>
    <h2>维修记录</h2>
    <div class="actions">
      <el-input v-model="device" aria-label="设备编号" />
      <el-button :disabled="busy" @click="run('lookup')">查询维修记录</el-button>
      <el-button :disabled="busy" @click="run('calculate')">调用维修计算</el-button>
    </div>
    <p v-if="failure" role="alert">{{ failure }}</p>
    <el-table :data="records" empty-text="暂无维修记录" max-height="360">
      <el-table-column v-for="col in columns" :key="col" :label="col" min-width="90">
        <template #default="{row}">{{ row[col] ?? '—' }}</template>
      </el-table-column>
    </el-table>
    <output v-if="output">{{ output }}</output>
    <el-button @click="updateHours">登记一小时维修</el-button>
    <p role="status">{{ repairStatus }}</p>
    <h2>值班交接</h2>
    <el-input v-model="note" aria-label="交接记录" type="textarea" maxlength="600" />
    <el-button @click="loadNote">读取我的交接记录</el-button>
    <el-button @click="saveNote">保存交接记录</el-button>
    <p role="status">{{ noteStatus }}</p>
    <div class="actions">
      <el-button @click="report('xlsx')">导出交接记录</el-button>
      <el-button @click="report('print')">打印交接记录</el-button>
      <el-button @click="report('password')">修改我的密码</el-button>
      <el-button @click="report('access')">查看工程角色</el-button>
      <el-button @click="report('directory')">查询角色目录</el-button>
      <el-button @click="report('history')">查看本账号登录记录</el-button>
    </div>
    <p role="status">{{ reportStatus }}</p>
    <label>上传维修手册 <input type="file" accept=".docx" @change="openDocument"></label>
    <p role="status" style="white-space: pre-wrap">{{ documentStatus }}</p>
    <details><summary>报警字段核对</summary><AlarmText /></details>
  </section>
</template>
<style scoped>
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.actions .el-input { max-width: 260px; }
.actions :deep(.el-button) { margin: 0; }
output, [role=alert] { overflow-wrap: anywhere; }
</style>
<!-- end -->
