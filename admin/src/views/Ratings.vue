<template>
  <div class="ratings-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">RATINGS & REVIEWS</div>
        <h1>评分审核与评价管理</h1>
        <p>查看用户评分与评价，可隐藏、删除或恢复疑似恶意评分（必须填写原因并写入审计记录），不能直接修改用户评分分值。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新" icon="refresh" variant="ghost" :loading="loading" @click="load" />
      </div>
    </div>

    <div class="stat-grid">
      <div class="stat-card"><span>评分总数</span><strong class="num">{{ stats.total }}</strong></div>
      <div class="stat-card"><span>正常展示</span><strong class="num">{{ stats.active }}</strong></div>
      <div class="stat-card"><span>已隐藏</span><strong class="num">{{ stats.hidden }}</strong></div>
      <div class="stat-card"><span>已删除</span><strong class="num">{{ stats.deleted }}</strong></div>
      <div class="stat-card"><span>平均分</span><strong class="num">{{ stats.averageScore === null || stats.averageScore === undefined ? '暂无评分' : Number(stats.averageScore).toFixed(2) }}</strong></div>
      <div class="stat-card"><span>平台测评</span><strong class="num">{{ stats.platformRatingTotal }}</strong></div>
      <div class="stat-card"><span>受限账号</span><strong class="num">{{ stats.restrictedUserTotal }}</strong></div>
    </div>

    <div class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-input v-model="filters.keyword" placeholder="搜索评价 / 用户 / 店铺" clearable style="width: 220px" @keyup.enter="search" @clear="search" />
            <el-select v-model="filters.status" placeholder="全部状态" clearable style="width: 140px" @change="search">
              <el-option label="正常展示" value="active" />
              <el-option label="已隐藏" value="hidden" />
              <el-option label="已删除" value="deleted" />
            </el-select>
            <el-input v-model="filters.shopId" placeholder="店铺 ID" clearable style="width: 110px" @keyup.enter="search" @clear="search" />
            <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="search" />
          </div>
          <span class="toolbar__count num">共 {{ total }} 条评分</span>
        </div>

        <el-table v-loading="loading" :data="list" row-key="id" style="width: 100%">
          <el-table-column prop="id" label="ID" width="64" />
          <el-table-column label="店铺" min-width="140">
            <template #default="{ row }">{{ row.shopName || `店铺 #${row.shopId}` }}</template>
          </el-table-column>
          <el-table-column label="用户" width="120">
            <template #default="{ row }">{{ row.userNickname }}</template>
          </el-table-column>
          <el-table-column label="评分" width="80">
            <template #default="{ row }"><span class="num">{{ Number(row.score).toFixed(1) }} 星</span></template>
          </el-table-column>
          <el-table-column label="评价内容" min-width="220">
            <template #default="{ row }"><span>{{ row.review || '—' }}</span></template>
          </el-table-column>
          <el-table-column label="状态" width="96">
            <template #default="{ row }">
              <span class="status-tag" :class="row.status === 'active' ? 'status-tag--published' : 'status-tag--offline'">
                {{ statusLabel(row.status) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="处理原因" min-width="160">
            <template #default="{ row }">{{ row.hiddenReason || '—' }}</template>
          </el-table-column>
          <el-table-column label="举报" width="96">
            <template #default="{ row }">
              <span v-if="row.pendingReports" class="report-badge num">{{ row.pendingReports }} 待处理</span>
              <span v-else class="muted">—</span>
            </template>
          </el-table-column>
          <el-table-column label="提交时间" width="150">
            <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
          </el-table-column>
          <el-table-column label="操作" width="280" fixed="right">
            <template #default="{ row }">
              <div class="row-actions">
                <button v-if="row.status === 'active'" type="button" class="act act--soft" @click="hideRating(row)">隐藏</button>
                <button v-if="row.status !== 'deleted'" type="button" class="act act--danger" @click="deleteRating(row)">删除</button>
                <button v-if="row.status !== 'active'" type="button" class="act act--ok" @click="restoreRating(row)">恢复</button>
                <button type="button" class="act" @click="openDetail(row)">详情 / 审计</button>
              </div>
            </template>
          </el-table-column>
          <template #empty><div class="empty-tip">暂无评分记录</div></template>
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

    <el-drawer v-model="drawerVisible" title="评分详情与审计记录" size="480px">
      <div v-if="detail" class="drawer-body">
        <p><strong>店铺：</strong>{{ detail.shopName }}（#{{ detail.shopId }}）</p>
        <p><strong>用户：</strong>{{ detail.userNickname }}（{{ detail.userId }}）</p>
        <p><strong>评分：</strong>{{ Number(detail.score).toFixed(1) }} 星 · {{ statusLabel(detail.status) }}</p>
        <p><strong>评价：</strong>{{ detail.review || '—' }}</p>
        <p><strong>处理原因：</strong>{{ detail.hiddenReason || '—' }}</p>
        <p><strong>处理人：</strong>{{ detail.handlerName || '—' }}</p>
        <p><strong>待处理举报：</strong>{{ detail.pendingReports || 0 }} 条</p>
        <div class="drawer-actions">
          <CfButton
            v-if="detail.status === 'active'"
            label="限制该用户评分权限"
            icon="lock"
            variant="soft"
            size="sm"
            @click="restrictUser(detail, false)"
          />
          <CfButton
            v-else-if="detail.status === 'hidden'"
            label="限制该用户评分权限"
            icon="lock"
            variant="ghost"
            size="sm"
            @click="restrictUser(detail, false)"
          />
          <CfButton label="恢复该用户评分权限" icon="check" variant="ghost" size="sm" @click="restrictUser(detail, true)" />
        </div>
        <h3>举报记录</h3>
        <el-table v-if="(detail.reports || []).length" :data="detail.reports" size="small" style="width: 100%">
          <el-table-column prop="reporterNickname" label="举报人" width="100" />
          <el-table-column prop="reason" label="举报原因" min-width="140" />
          <el-table-column label="状态" width="80">
            <template #default="{ row }">
              {{ row.status === 'pending' ? '待处理' : row.status === 'resolved' ? '已处理' : '已驳回' }}
            </template>
          </el-table-column>
          <el-table-column label="时间" width="130">
            <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
          </el-table-column>
        </el-table>
        <div v-else class="empty-tip">暂无举报记录</div>
        <h3>审计记录</h3>
        <el-table :data="detail.audit || []" size="small" style="width: 100%">
          <el-table-column prop="action" label="操作" width="100" />
          <el-table-column prop="operatorName" label="操作人" width="100" />
          <el-table-column label="分值变化" width="120">
            <template #default="{ row }">{{ row.oldScore ?? '—' }} → {{ row.newScore ?? '—' }}</template>
          </el-table-column>
          <el-table-column prop="reason" label="原因" min-width="140" />
          <el-table-column label="时间" width="140">
            <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
          </el-table-column>
        </el-table>
      </div>
    </el-drawer>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import CfButton from '../components/CfButton.vue'
import {
  deleteAdminRating,
  getAdminRating,
  getRatingStats,
  hideAdminRating,
  listAdminRatings,
  restoreAdminRating,
  updateUserRatingPermission
} from '../api/ratings.js'

const loading = ref(false)
const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const stats = reactive({
  total: 0, active: 0, hidden: 0, deleted: 0,
  averageScore: null, platformRatingTotal: 0, platformShopTotal: 0, restrictedUserTotal: 0
})
const filters = reactive({ keyword: '', status: '', shopId: '' })
const drawerVisible = ref(false)
const detail = ref(null)

function statusLabel(status) {
  return { active: '正常展示', hidden: '已隐藏', deleted: '已删除' }[status] || status
}

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function applyStats(summary) {
  if (!summary) return
  Object.assign(stats, summary)
}

async function load() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize: pageSize.value }
    if (filters.keyword.trim()) params.keyword = filters.keyword.trim()
    if (filters.status) params.status = filters.status
    if (filters.shopId.trim()) params.shopId = Number(filters.shopId.trim())
    const data = await listAdminRatings(params)
    list.value = data.list || []
    total.value = data.total || 0
    applyStats(data.summary)
    const statData = await getRatingStats()
    applyStats(statData)
  } finally {
    loading.value = false
  }
}

function search() {
  page.value = 1
  load()
}

async function promptReason(title, label = '操作原因（必填）') {
  const res = await ElMessageBox.prompt(label, title, {
    confirmButtonText: '确认',
    cancelButtonText: '取消',
    inputValidator: (v) => (v && v.trim() ? true : '必须填写操作原因'),
    inputErrorMessage: '必须填写操作原因'
  }).catch(() => null)
  if (!res || res.value === null || res.value === undefined) return null
  const value = String(res.value).trim()
  return value || null
}

async function hideRating(row) {
  const reason = await promptReason(`隐藏评分 #${row.id}`, '隐藏原因（必填，将通知用户）')
  if (!reason) return
  await hideAdminRating(row.id, reason)
  ElMessage.success('评分已隐藏并记录审计')
  await load()
}

async function deleteRating(row) {
  try {
    await ElMessageBox.confirm(
      `删除评分 #${row.id}（${row.userNickname} · ${row.shopName}）后将从平均分与榜单中移除，且必须填写原因。确定删除吗？`,
      '二次确认：删除评分',
      { confirmButtonText: '确认删除', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  const reason = await promptReason(`删除评分 #${row.id}`, '删除原因（必填，将通知用户）')
  if (!reason) return
  await deleteAdminRating(row.id, reason)
  ElMessage.success('评分已删除并记录审计')
  await load()
}

async function restoreRating(row) {
  const reason = await promptReason(`恢复评分 #${row.id}`, '恢复原因（必填）')
  if (!reason) return
  await restoreAdminRating(row.id, reason)
  ElMessage.success('评分已恢复')
  await load()
}

async function openDetail(row) {
  detail.value = await getAdminRating(row.id)
  drawerVisible.value = true
}

async function restrictUser(row, canRate) {
  const reason = await promptReason(
    canRate ? '恢复评分权限' : '限制评分权限',
    canRate ? '恢复原因（必填）' : '限制原因（必填，如多次恶意刷分）'
  )
  if (!reason) return
  await updateUserRatingPermission(row.userId, { canRate, reason })
  ElMessage.success(canRate ? '已恢复该用户评分权限' : '已限制该用户评分权限')
  detail.value = await getAdminRating(row.id)
  await load()
}

onMounted(load)
</script>

<style scoped>
.stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}
.stat-card {
  background: var(--cf-paper);
  border: 1px solid var(--cf-line);
  border-radius: var(--cf-radius-sm);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.stat-card span { font-size: 12px; color: var(--cf-ink-3); }
.stat-card strong { font-size: 20px; color: var(--cf-ink); }
.toolbar__count { font-size: 12px; color: var(--cf-ink-3); }
.report-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--cf-danger-soft);
  color: var(--cf-danger);
  font-size: 12px;
  font-weight: 600;
}
.muted { color: var(--cf-ink-3); }
.empty-tip { padding: 10px 0; font-size: 12px; color: var(--cf-ink-3); }
.drawer-body p { margin: 0 0 10px; font-size: 13px; color: var(--cf-ink-2); line-height: 1.6; }
.drawer-actions { display: flex; gap: 8px; flex-wrap: wrap; margin: 14px 0; }
.drawer-body h3 { margin: 18px 0 8px; font-size: 14px; color: var(--cf-ink); }
</style>
