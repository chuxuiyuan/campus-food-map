<template>
  <div class="data-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">BACKUP</div>
        <h1>数据与备份</h1>
        <p>导出 JSON 备份、批量导入店铺数据。导入与导出字段与 v0.1 本地 JSON 兼容，修改密码请前往「修改密码」页面。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新数据" icon="refresh" variant="ghost" :loading="loading" @click="loadStats" />
      </div>
    </div>

    <div class="data-grid">
      <!-- 备份与恢复 -->
      <section class="panel backup-card">
        <div class="backup-card__inner panel__inner">
          <div class="card-head">
            <div>
              <span class="eyebrow">BACKUP</span>
              <h2>数据备份与恢复</h2>
            </div>
            <span class="stat-pill num">{{ stats.shopTotal }} 家店铺 · {{ stats.categoryTotal }} 个分类</span>
          </div>

          <div class="backup-block">
            <div class="backup-block__text">
              <h3>导出全部店铺</h3>
              <p>下载包含分类、菜品、状态与时间字段的 JSON 备份，可用于迁移或跨环境恢复。</p>
            </div>
            <CfButton label="导出 JSON" icon="download" variant="dark" :loading="exporting" @click="onExport" />
          </div>

          <div class="divider" />

          <div class="backup-block backup-block--column">
            <div class="backup-block__text">
              <h3>导入 JSON</h3>
              <p>支持 v0.1 字段（category、recommendedDishes）与 v0.2 字段（categoryId、dishes）。按 <code>id</code> 更新，无 <code>id</code> 时按同名覆盖。</p>
            </div>

            <div class="import-area">
              <div class="import-tools">
                <input ref="fileInputRef" type="file" accept=".json,application/json" hidden @change="onPickFile" />
                <CfButton label="选择 JSON 文件" icon="file" variant="soft" size="sm" @click="fileInputRef?.click()" />
                <span v-if="importFileName" class="import-file">
                  <AppIcon name="file" :size="14" />
                  {{ importFileName }}
                </span>
                <label class="overwrite-switch">
                  <el-switch v-model="overwrite" size="small" />
                  <span>覆盖已存在店铺（关闭则跳过）</span>
                </label>
              </div>

              <el-input
                v-model="importText"
                type="textarea"
                :rows="7"
                resize="vertical"
                placeholder='[{"name":"一食堂黄焖鸡","category":"快餐","price":12,"rating":4.5,"status":"published","recommendedDishes":["黄焖鸡"]}]'
              />

              <div class="import-actions">
                <span class="import-hint">导入的店铺默认保留 JSON 中的状态；未提供状态时为 pending（待审核）。</span>
                <CfButton label="开始导入" icon="upload" variant="primary" :loading="importing" @click="onImport" />
              </div>

              <div v-if="importResult" class="import-result">
                <AppIcon name="check" :size="15" />
                <span>
                  导入完成：新增 <strong class="num">{{ importResult.created }}</strong> 家，更新
                  <strong class="num">{{ importResult.updated }}</strong> 家，跳过
                  <strong class="num">{{ importResult.skipped }}</strong> 家（共 {{ importResult.total }} 条）。
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 系统信息 -->
      <div class="side-column">
        <section class="panel">
          <div class="panel__inner side-card">
            <div class="card-head card-head--compact">
              <div>
                <span class="eyebrow">SYSTEM</span>
                <h2>系统信息</h2>
              </div>
              <span class="side-card__icon side-card__icon--olive"><AppIcon name="database" :size="18" /></span>
            </div>

            <dl class="sys-list">
              <div class="sys-row">
                <dt>管理后台版本</dt>
                <dd class="num">v0.2.0-test</dd>
              </div>
              <div class="sys-row">
                <dt>当前账号</dt>
                <dd>{{ auth.admin?.nickname || auth.admin?.email || '—' }}</dd>
              </div>
              <div class="sys-row">
                <dt>账号角色</dt>
                <dd>{{ auth.admin?.role === 'super_admin' ? '超级管理员' : '管理员' }}</dd>
              </div>
              <div class="sys-row">
                <dt>接口前缀</dt>
                <dd><code>{{ apiBaseLabel }}</code></dd>
              </div>
              <div class="sys-row">
                <dt>内容分区</dt>
                <dd>店铺管理 · 分类管理 · 数据备份</dd>
              </div>
            </dl>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import { exportData, fetchDashboard, importData } from '../api/data.js'
import { useAuthStore } from '../store/auth.js'

const auth = useAuthStore()

const apiBaseLabel = import.meta.env.VITE_API_BASE_URL || '/api（开发代理）'

const loading = ref(false)
const stats = reactive({ shopTotal: 0, categoryTotal: 0 })

const exporting = ref(false)
const importing = ref(false)
const importText = ref('')
const importFileName = ref('')
const importResult = ref(null)
const overwrite = ref(true)
const fileInputRef = ref()

function pad(n) {
  return String(n).padStart(2, '0')
}

function todayStamp() {
  const d = new Date()
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
}

async function loadStats() {
  loading.value = true
  try {
    const data = await fetchDashboard()
    stats.shopTotal = data.shopTotal
    stats.categoryTotal = data.categoryTotal
  } catch {
    // 拦截器已提示
  } finally {
    loading.value = false
  }
}

async function onExport() {
  exporting.value = true
  try {
    const data = await exportData()
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json;charset=utf-8'
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `campus-food-shops-${todayStamp()}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    ElMessage.success(`已导出 ${data.length} 家店铺`)
  } catch {
    // 拦截器已提示
  } finally {
    exporting.value = false
  }
}

function onPickFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    importText.value = String(reader.result || '')
    importFileName.value = file.name
    importResult.value = null
  }
  reader.onerror = () => ElMessage.error('文件读取失败，请重试')
  reader.readAsText(file, 'utf-8')
}

function parseImportText(text) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('JSON 格式不正确，请检查括号、引号与逗号')
  }
  if (Array.isArray(parsed)) return parsed
  if (parsed && Array.isArray(parsed.shops)) return parsed.shops
  throw new Error('JSON 需为店铺数组（或包含 shops 数组的对象）')
}

async function onImport() {
  if (importing.value) return
  if (!importText.value.trim()) {
    ElMessage.warning('请先选择 JSON 文件或粘贴 JSON 内容')
    return
  }
  let shops
  try {
    shops = parseImportText(importText.value)
  } catch (e) {
    ElMessage.error(e.message)
    return
  }
  if (shops.length === 0) {
    ElMessage.warning('JSON 中的店铺数组为空')
    return
  }
  importing.value = true
  importResult.value = null
  try {
    const result = await importData({ shops, overwrite: overwrite.value })
    importResult.value = result
    ElMessage.success(`导入完成：新增 ${result.created}，更新 ${result.updated}，跳过 ${result.skipped}`)
    await loadStats()
  } catch {
    // 拦截器已提示
  } finally {
    importing.value = false
  }
}

onMounted(loadStats)
</script>

<style scoped>
.data-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.32fr) minmax(0, 0.88fr);
  gap: 20px;
  align-items: start;
}

.backup-card__inner {
  padding: 26px 28px;
}

.side-column {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.side-card {
  padding: 24px 26px;
}

.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 20px;
}

.card-head h2 {
  font-size: 24px;
  margin-top: 8px;
}

.card-head--compact {
  align-items: center;
  margin-bottom: 16px;
}

.card-head--compact h2 {
  font-size: 20px;
}

.stat-pill {
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid var(--cf-line);
  background: var(--cf-paper);
  font-size: 12px;
  color: var(--cf-ink-2);
  white-space: nowrap;
}

.backup-block {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.backup-block--column {
  flex-direction: column;
  align-items: stretch;
}

.backup-block__text h3 {
  font-size: 16px;
  margin-bottom: 6px;
}

.backup-block__text p {
  margin: 0;
  color: var(--cf-ink-2);
  font-size: 13px;
  line-height: 1.75;
  max-width: 520px;
}

.backup-block__text code,
.sys-list code {
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 12px;
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--cf-paper-2);
  color: var(--cf-ink-2);
}

.divider {
  height: 1px;
  background: var(--cf-line);
  margin: 22px 0;
}

.import-area {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 14px;
}

.import-tools {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.import-file {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--cf-olive);
}

.overwrite-switch {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--cf-ink-2);
  margin-left: auto;
  cursor: pointer;
}

.import-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.import-hint {
  font-size: 12px;
  color: var(--cf-ink-3);
  line-height: 1.6;
}

.import-result {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--cf-olive-soft);
  color: var(--cf-olive);
  font-size: 13px;
}

.side-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: var(--cf-clay-soft);
  color: var(--cf-clay);
}

.side-card__icon--olive {
  background: var(--cf-olive-soft);
  color: var(--cf-olive);
}

.sys-list {
  margin: 0;
}

.sys-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding: 11px 0;
  border-top: 1px solid var(--cf-line);
  font-size: 13px;
}

.sys-row dt {
  color: var(--cf-ink-3);
  flex-shrink: 0;
}

.sys-row dd {
  margin: 0;
  color: var(--cf-ink);
  text-align: right;
  word-break: break-all;
}

@media (max-width: 960px) {
  .data-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .backup-card__inner,
  .side-card {
    padding: 20px;
  }

  .backup-block {
    flex-direction: column;
    align-items: flex-start;
  }

  .overwrite-switch {
    margin-left: 0;
  }
}
</style>
