<template>
  <div class="ratings-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">RATINGS & REVIEWS</div>
        <h1>评分审核与评价管理</h1>
        <p>查看用户评分与评价，可隐藏、删除或恢复疑似恶意评分（必须填写原因并写入审计记录），不能直接修改用户评分分值。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新" icon="refresh" variant="ghost" :loading="loading || appealLoading" @click="reloadCurrent" />
      </div>
    </div>

    <div class="sub-tabs">
      <button type="button" class="sub-tab" :class="{ 'is-active': viewMode === 'ratings' }" @click="switchView('ratings')">
        评分列表
      </button>
      <button type="button" class="sub-tab" :class="{ 'is-active': viewMode === 'appeals' }" @click="switchView('appeals')">
        评分申诉
        <span v-if="appealCounts.pending > 0" class="sub-tab__badge num">{{ appealCounts.pending }}</span>
      </button>
    </div>

    <div v-if="viewMode === 'ratings'" class="stat-grid">
      <div class="stat-card"><span>评分总数</span><strong class="num">{{ stats.total }}</strong></div>
      <div class="stat-card"><span>正常展示</span><strong class="num">{{ stats.active }}</strong></div>
      <div class="stat-card"><span>已隐藏</span><strong class="num">{{ stats.hidden }}</strong></div>
      <div class="stat-card"><span>已删除</span><strong class="num">{{ stats.deleted }}</strong></div>
      <div class="stat-card"><span>平均分</span><strong class="num">{{ stats.averageScore === null || stats.averageScore === undefined ? '暂无评分' : Number(stats.averageScore).toFixed(2) }}</strong></div>
      <div class="stat-card"><span>平台测评</span><strong class="num">{{ stats.platformRatingTotal }}</strong></div>
      <div class="stat-card"><span>受限账号</span><strong class="num">{{ stats.restrictedUserTotal }}</strong></div>
    </div>

    <div v-if="viewMode === 'ratings'" class="panel">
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

    <div v-if="viewMode === 'appeals'" class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-select v-model="appealFilters.status" placeholder="全部申诉状态" clearable style="width: 160px" @change="searchAppeals">
              <el-option label="待处理" value="pending" />
              <el-option label="已通过" value="approved" />
              <el-option label="已驳回" value="rejected" />
            </el-select>
            <CfButton label="刷新" icon="refresh" variant="soft" size="sm" @click="loadAppeals" />
          </div>
          <span class="toolbar__count num">共 {{ appealTotal }} 条申诉 · 待处理 {{ appealCounts.pending }}</span>
        </div>

        <el-table v-loading="appealLoading" :data="appeals" row-key="id" style="width: 100%">
          <el-table-column prop="id" label="ID" width="64" />
          <el-table-column label="店铺" min-width="130">
            <template #default="{ row }">{{ row.shopName || `店铺 #${row.shopId}` }}</template>
          </el-table-column>
          <el-table-column label="用户" width="120">
            <template #default="{ row }">{{ row.userNickname }}</template>
          </el-table-column>
          <el-table-column label="评分" width="70">
            <template #default="{ row }"><span class="num">{{ Number(row.score).toFixed(1) }} 星</span></template>
          </el-table-column>
          <el-table-column label="评价内容" min-width="160">
            <template #default="{ row }">{{ row.review || '—' }}</template>
          </el-table-column>
          <el-table-column label="当前状态" width="90">
            <template #default="{ row }">
              <span class="status-tag" :class="row.ratingStatus === 'active' ? 'status-tag--published' : 'status-tag--offline'">
                {{ statusLabel(row.ratingStatus) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column prop="reason" label="申诉原因" min-width="180" show-overflow-tooltip />
          <el-table-column label="申诉状态" width="96">
            <template #default="{ row }">
              <span class="status-tag" :class="appealStatusClass(row.status)">{{ appealStatusLabel(row.status) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="处理说明" min-width="160">
            <template #default="{ row }">{{ row.reviewNote || '—' }}</template>
          </el-table-column>
          <el-table-column label="提交时间" width="150">
            <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
          </el-table-column>
          <el-table-column label="操作" width="190" fixed="right">
            <template #default="{ row }">
              <div v-if="row.status === 'pending'" class="row-actions">
                <button type="button" class="act act--ok" @click="handleAppeal(row, 'approved')">通过</button>
                <button type="button" class="act act--danger" @click="handleAppeal(row, 'rejected')">驳回</button>
              </div>
              <span v-else class="muted">{{ row.handlerNickname || '已处理' }}</span>
            </template>
          </el-table-column>
          <template #empty><div class="empty-tip">暂无评分申诉</div></template>
        </el-table>

        <el-pagination
          v-if="appealTotal > appealPageSize"
          background
          layout="total, prev, pager, next"
          :total="appealTotal"
          :page-size="appealPageSize"
          :current-page="appealPage"
          @current-change="(p) => { appealPage = p; loadAppeals() }"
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
  handleRatingAppeal,
  hideAdminRating,
  listAdminRatings,
  listRatingAppeals,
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
const viewMode = ref('ratings')
const appealLoading = ref(false)
const appeals = ref([])
const appealTotal = ref(0)
const appealPage = ref(1)
const appealPageSize = ref(10)
const appealFilters = reactive({ status: '' })
const appealCounts = reactive({ pending: 0, approved: 0, rejected: 0 })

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
  ElMessage.success('评分已隐藏并记录审计 · 已通过站内短信通知用户')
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
  ElMessage.success('评分已删除并记录审计 · 已通过站内短信通知用户')
  await load()
}

async function restoreRating(row) {
  const reason = await promptReason(`恢复评分 #${row.id}`, '恢复原因（必填）')
  if (!reason) return
  await restoreAdminRating(row.id, reason)
  ElMessage.success('评分已恢复 · 已通过站内短信通知用户')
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

function switchView(mode) {
  viewMode.value = mode
  if (mode === 'appeals') loadAppeals()
  else load()
}

function reloadCurrent() {
  if (viewMode.value === 'appeals') loadAppeals()
  else load()
}

function appealStatusLabel(status) {
  return { pending: '待处理', approved: '已通过', rejected: '已驳回' }[status] || status
}

function appealStatusClass(status) {
  if (status === 'approved') return 'status-tag--published'
  if (status === 'rejected') return 'status-tag--danger'
  return 'status-tag--pending'
}

async function loadAppeals() {
  appealLoading.value = true
  try {
    const params = { page: appealPage.value, pageSize: appealPageSize.value }
    if (appealFilters.status) params.status = appealFilters.status
    const data = await listRatingAppeals(params)
    appeals.value = data.list || []
    appealTotal.value = data.total || 0
    Object.assign(appealCounts, data.counts || {})
  } finally {
    appealLoading.value = false
  }
}

function searchAppeals() {
  appealPage.value = 1
  loadAppeals()
}

async function handleAppeal(row, status) {
  let reason = ''
  try {
    const result = await ElMessageBox.prompt(
      status === 'approved'
        ? `确认通过用户「${row.userNickname}」对评价 #${row.ratingId} 的申诉吗？通过后评价将恢复展示。可填写处理说明（选填）。`
        : `请填写驳回用户「${row.userNickname}」评价 #${row.ratingId} 申诉的原因，结果会通过站内短信通知用户。`,
      status === 'approved' ? '通过评分申诉' : '驳回评分申诉',
      {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        inputPlaceholder: status === 'approved' ? '处理说明（选填）' : '驳回原因（必填）',
        inputType: 'textarea',
        inputValidator: (value) => {
          const text = String(value || '').trim()
          if (status === 'rejected' && !text) return '驳回申诉必须填写原因'
          if (text.length > 500) return '处理说明最多 500 个字符'
          return true
        }
      }
    )
    reason = String(result.value || '').trim()
  } catch {
    return
  }
  await handleRatingAppeal(row.id, { status, reason })
  ElMessage.success(
    status === 'approved'
      ? '申诉已通过，评价已恢复展示 · 已通过站内短信通知用户'
      : '申诉已驳回 · 已通过站内短信通知用户'
  )
  await loadAppeals()
  await load()
}

onMounted(() => {
  load()
  loadAppeals()
})
</script>

<style scoped>
.sub-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 16px;
}
.sub-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1px solid var(--cf-line);
  background: var(--cf-surface);
  color: var(--cf-ink-2);
  font-size: 13px;
  cursor: pointer;
}
.sub-tab.is-active {
  background: var(--cf-ink);
  border-color: var(--cf-ink);
  color: #fffdf8;
}
.sub-tab__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: var(--cf-danger-soft);
  color: var(--cf-danger);
  font-size: 10px;
  font-weight: 600;
}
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
