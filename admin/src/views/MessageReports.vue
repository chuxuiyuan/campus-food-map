<template>
  <div class="message-reports-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">MESSAGE REPORTS</div>
        <h1>私信举报管理</h1>
        <p>管理员不能查看私信正文；此处仅展示举报记录、会话元信息与处理状态，管理员可处理举报或删除违规私信。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新列表" icon="refresh" variant="ghost" :loading="loading" @click="load" />
      </div>
    </div>

    <div class="report-tabs">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        class="report-tab"
        :class="{ 'is-active': activeTab === tab.value }"
        @click="switchTab(tab.value)"
      >
        <AppIcon :name="tab.icon" :size="15" />
        <span>{{ tab.label }}</span>
      </button>
    </div>

    <div class="panel">
      <div class="panel__inner">
        <div class="panel-body">
          <el-table
            v-loading="loading"
            :data="list"
            row-key="id"
            style="width: 100%"
            :header-cell-style="{ padding: '10px 0' }"
            :cell-style="{ padding: '12px 0' }"
          >
            <el-table-column prop="id" label="ID" width="66">
              <template #default="{ row }"><span class="num">{{ row.id }}</span></template>
            </el-table-column>
            <el-table-column label="举报原因" min-width="180">
              <template #default="{ row }">
                <div class="reason-text">{{ row.reason }}</div>
              </template>
            </el-table-column>
            <el-table-column label="被举报私信" min-width="300">
              <template #default="{ row }">
                <div class="message-cell">
                  <span class="message-cell__meta">
                    会话 #{{ row.target?.conversationId || '—' }} ·
                    {{ row.target?.senderNickname || '未设置昵称' }} → {{ row.target?.recipientNickname || '未设置昵称' }}
                    <span v-if="row.target?.status === 'deleted'" class="num muted">（已删除）</span>
                  </span>
                  <strong>（私信内容仅双方可见，管理员不可查看）</strong>
                  <span class="num muted">{{ formatTime(row.target?.createdAt) }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="举报人" width="120">
              <template #default="{ row }">{{ row.reporterNickname || '未设置昵称' }}</template>
            </el-table-column>
            <el-table-column label="状态" width="96">
              <template #default="{ row }">
                <span class="status-tag" :class="statusClass(row.status)">{{ statusLabel(row.status) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="举报时间" width="150">
              <template #default="{ row }"><span class="time-cell num">{{ formatTime(row.createdAt) }}</span></template>
            </el-table-column>
            <el-table-column label="操作" width="260" fixed="right">
              <template #default="{ row }">
                <div class="report-actions">
                  <button
                    v-if="row.target?.status === 'published'"
                    type="button"
                    class="report-act report-act--danger"
                    @click="removeMessage(row)"
                  >删除违规私信</button>
                  <button
                    v-if="row.status === 'pending'"
                    type="button"
                    class="report-act report-act--ok"
                    @click="handleReport(row, 'resolved')"
                  >标记已处理</button>
                  <button
                    v-if="row.status === 'pending'"
                    type="button"
                    class="report-act"
                    @click="handleReport(row, 'rejected')"
                  >驳回举报</button>
                  <span v-if="row.status !== 'pending'" class="num muted">{{ row.handlerNickname || '已处理' }}</span>
                </div>
              </template>
            </el-table-column>
            <template #empty>
              <div class="empty-tip">当前没有符合条件的私信举报。</div>
            </template>
          </el-table>

          <el-pagination
            v-if="total > pageSize"
            background
            layout="total, prev, pager, next"
            :total="total"
            :page-size="pageSize"
            :current-page="page"
            @current-change="onPageChange"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import { deleteAdminMessage, listAdminReports, updateAdminReport } from '../api/moderation.js'

const tabs = [
  { value: 'pending', label: '待处理', icon: 'clock' },
  { value: 'resolved', label: '已处理', icon: 'check' },
  { value: 'rejected', label: '已驳回', icon: 'close' },
  { value: '', label: '全部', icon: 'file' }
]

const activeTab = ref('pending')
const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = 10
const loading = ref(false)

function statusLabel(status) {
  if (status === 'pending') return '待处理'
  if (status === 'resolved') return '已处理'
  if (status === 'rejected') return '已驳回'
  return status || '—'
}

function statusClass(status) {
  if (status === 'pending') return 'status-tag--pending'
  if (status === 'resolved') return 'status-tag--published'
  return 'status-tag--rejected'
}

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function load() {
  loading.value = true
  try {
    const params = { targetType: 'message', page: page.value, pageSize }
    if (activeTab.value) params.status = activeTab.value
    const data = await listAdminReports(params)
    list.value = Array.isArray(data?.list) ? data.list : []
    total.value = Number(data?.total) || 0
  } finally {
    loading.value = false
  }
}

function switchTab(value) {
  activeTab.value = value
  page.value = 1
  load()
}

function onPageChange(value) {
  page.value = value
  load()
}

async function handleReport(row, status) {
  let reason = ''
  try {
    const result = await ElMessageBox.prompt(
      status === 'resolved'
        ? '确认将该私信举报标记为已处理吗？可填写处理说明（选填），结果会通过站内短信通知举报人。'
        : '请填写驳回私信举报的原因，结果会通过站内短信通知举报人。',
      status === 'resolved' ? '处理举报' : '驳回举报',
      {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        inputPlaceholder: status === 'resolved' ? '处理说明（选填）' : '驳回原因（必填）',
        inputType: 'textarea',
        inputValidator: (value) => {
          const text = String(value || '').trim()
          if (status === 'rejected' && !text) return '驳回举报必须填写原因'
          if (text.length > 500) return '处理说明最多 500 个字符'
          return true
        }
      }
    )
    reason = String(result.value || '').trim()
  } catch {
    return
  }
  await updateAdminReport(row.id, status, reason)
  ElMessage.success(
    status === 'resolved'
      ? '举报已标记为已处理 · 已通过站内短信通知用户'
      : '举报已驳回 · 已通过站内短信通知用户'
  )
  await load()
}

async function removeMessage(row) {
  try {
    await ElMessageBox.confirm(
      '确定删除该违规私信吗？删除后消息将从会话中移除，相关举报会一并标记为已处理。',
      '删除违规私信',
      { confirmButtonText: '确认删除', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  await deleteAdminMessage(row.targetId)
  ElMessage.success('违规私信已删除 · 已通过站内短信通知举报人')
  await load()
}

onMounted(load)
</script>

<style scoped>
.report-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 18px;
  flex-wrap: wrap;
}

.report-tab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1px solid var(--cf-line);
  background: var(--cf-surface);
  color: var(--cf-ink-2);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.report-tab.is-active {
  background: var(--cf-ink);
  border-color: var(--cf-ink);
  color: #fffdf8;
}

.reason-text {
  font-size: 13px;
  color: var(--cf-ink);
  line-height: 1.55;
}

.message-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.message-cell__meta {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.message-cell strong {
  font-size: 13px;
  color: var(--cf-ink);
  line-height: 1.5;
  word-break: break-word;
}

.report-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.report-act {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 12px;
  color: var(--cf-ink-2);
  cursor: pointer;
}

.report-act--ok {
  color: var(--cf-olive, #5b7439);
}

.report-act--danger {
  color: var(--cf-danger);
}
</style>
