<template>
  <div class="logs-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">ADMIN AUDIT LOGS</div>
        <h1>操作日志</h1>
        <p>汇总评分审计记录（隐藏 / 删除 / 恢复 / 平台测评）与榜单、帖子、账号权限等管理操作日志，记录操作人、对象、操作类型、原因与时间。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新" icon="refresh" variant="ghost" :loading="loading" @click="load" />
      </div>
    </div>

    <div class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-input v-model="filters.keyword" placeholder="搜索原因 / 操作人 / 操作类型" clearable style="width: 220px" @keyup.enter="search" @clear="search" />
            <el-select v-model="filters.action" placeholder="全部操作" clearable style="width: 170px" @change="search">
              <el-option v-for="a in actions" :key="a" :label="a" :value="a" />
            </el-select>
            <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="search" />
          </div>
          <span class="toolbar__count num">共 {{ total }} 条日志</span>
        </div>

        <el-table v-loading="loading" :data="list" row-key="id" style="width: 100%">
          <el-table-column prop="id" label="ID" width="64" />
          <el-table-column label="来源" width="110">
            <template #default="{ row }">{{ row.source === 'rating_audit' ? '评分审计' : '管理操作' }}</template>
          </el-table-column>
          <el-table-column label="操作类型" width="160">
            <template #default="{ row }"><span class="status-tag status-tag--offline">{{ row.action }}</span></template>
          </el-table-column>
          <el-table-column label="操作人" width="120">
            <template #default="{ row }">{{ row.operatorName }}（{{ row.operatorRole }}）</template>
          </el-table-column>
          <el-table-column label="对象" min-width="170">
            <template #default="{ row }">
              {{ entityLabel(row) }}
            </template>
          </el-table-column>
          <el-table-column label="分值变化" width="110">
            <template #default="{ row }">
              <span v-if="row.oldScore !== null || row.newScore !== null" class="num">{{ row.oldScore ?? '—' }} → {{ row.newScore ?? '—' }}</span>
              <span v-else>—</span>
            </template>
          </el-table-column>
          <el-table-column prop="reason" label="原因" min-width="200" />
          <el-table-column label="时间" width="150">
            <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
          </el-table-column>
          <template #empty><div class="empty-tip">暂无操作日志</div></template>
        </el-table>

        <el-pagination
          v-if="total > pageSize"
          background
          layout="total, prev, pager, next"
          :total="total"
          :page-size="pageSize"
          :current-page="page"
          @current-change="(p) => { page = p; load() }"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import CfButton from '../components/CfButton.vue'
import { listOperationLogs } from '../api/ratings.js'

const actions = ['create', 'update', 'hide', 'delete', 'restore', 'pin', 'unpin', 'feature', 'unfeature', 'publish', 'offline', 'admin_rating_create', 'admin_rating_update', 'admin_rating_delete', 'restrict_rating', 'unrestrict_rating', 'user_mute', 'user_unmute', 'user_ban', 'user_unban']
const loading = ref(false)
const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const filters = reactive({ keyword: '', action: '' })

function entityLabel(row) {
  if (row.shopName) return `店铺：${row.shopName}${row.entityId ? `（评分 #${row.entityId}）` : ''}`
  if (row.entityType === 'ranking') return `榜单 #${row.entityId ?? '—'}`
  if (row.entityType === 'post') return `帖子 #${row.entityId ?? '—'}`
  if (row.entityType === 'user') return `用户 #${row.entityId ? String(row.entityId).slice(0, 8) : '—'}`
  return `${row.entityType || '对象'} #${row.entityId ?? '—'}`
}

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function load() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize: pageSize.value }
    if (filters.keyword.trim()) params.keyword = filters.keyword.trim()
    if (filters.action) params.action = filters.action
    const data = await listOperationLogs(params)
    list.value = data.list || []
    total.value = data.total || 0
  } finally {
    loading.value = false
  }
}

function search() {
  page.value = 1
  load()
}

onMounted(load)
</script>

<style scoped>
.toolbar__count { font-size: 12px; color: var(--cf-ink-3); }
</style>
