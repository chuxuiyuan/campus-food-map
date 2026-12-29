<template>
  <div class="claims-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">MERCHANT CLAIMS</div>
        <h1>商家认领审核</h1>
        <p>审核用户的店铺认领申请，管理已认证商家并查看商家与店铺信息。认领通过后店铺显示「已认证商家」标识，商家仅能维护基础信息，公开状态仍由管理员控制。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新列表" icon="refresh" variant="ghost" :loading="loading" @click="load" />
      </div>
    </div>

    <div class="claim-tabs">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        class="claim-tab"
        :class="{ 'is-active': activeTab === tab.value }"
        @click="switchTab(tab.value)"
      >
        <AppIcon :name="tab.icon" :size="15" />
        <span>{{ tab.label }}</span>
        <span class="claim-tab__count num">{{ tabCount(tab.value) }}</span>
      </button>
    </div>

    <div class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-input
              v-model="filters.keyword"
              class="toolbar__search"
              placeholder="搜索店铺名 / 申请人昵称 / 联系方式"
              clearable
              @keyup.enter="search"
              @clear="search"
            >
              <template #prefix><AppIcon name="search" :size="16" /></template>
            </el-input>
            <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="search" />
            <button v-if="filters.keyword" type="button" class="claim-link" @click="reset">重置筛选</button>
          </div>
          <span class="toolbar__count num">共 {{ total }} 条申请</span>
        </div>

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

            <el-table-column label="店铺" min-width="210">
              <template #default="{ row }">
                <div class="cell-stack">
                  <strong>
                    {{ row.shop?.name || '店铺已删除' }}
                    <span v-if="row.isVerifiedMerchant" class="verified-badge">已认证商家</span>
                  </strong>
                  <span>{{ row.shop?.categoryName || '未分类' }} · {{ row.shop?.location || '未填写位置' }}</span>
                  <span class="num">公开状态：{{ shopStatusLabel(row.shop?.status) }}</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="申请人" width="150">
              <template #default="{ row }">
                <div class="cell-stack">
                  <strong>{{ row.applicant?.nickname || '未设置昵称' }}</strong>
                  <span class="num uuid-cell">{{ shortId(row.applicantId) }}</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="联系方式 / 申请人说明" min-width="230">
              <template #default="{ row }">
                <div class="cell-stack">
                  <strong class="num">{{ row.contact }}</strong>
                  <span class="clamp-2" :title="row.reason">{{ row.reason }}</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="状态" width="108">
              <template #default="{ row }">
                <span class="status-tag" :class="statusClass(row.status)">{{ statusLabel(row.status) }}</span>
              </template>
            </el-table-column>

            <el-table-column label="审核信息" min-width="170">
              <template #default="{ row }">
                <div class="cell-stack">
                  <span>{{ row.reviewerNickname || '—' }}</span>
                  <span v-if="row.reviewNote" class="clamp-2" :title="row.reviewNote">{{ row.reviewNote }}</span>
                  <span class="num">{{ formatTime(row.reviewedAt) }}</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="操作" width="220" fixed="right">
              <template #default="{ row }">
                <div class="claim-actions">
                  <button type="button" class="claim-act" @click="openDetail(row)">查看</button>
                  <button
                    v-if="row.status === 'pending'"
                    type="button"
                    class="claim-act claim-act--ok"
                    @click="onApprove(row)"
                  >通过</button>
                  <button
                    v-if="row.status === 'pending'"
                    type="button"
                    class="claim-act claim-act--danger"
                    @click="onReject(row)"
                  >驳回</button>
                  <button
                    v-if="row.status === 'approved'"
                    type="button"
                    class="claim-act claim-act--danger"
                    @click="onRevoke(row)"
                  >解除认领</button>
                </div>
              </template>
            </el-table-column>

            <template #empty>
              <div class="empty-tip">{{ filters.keyword ? '没有符合条件的认领申请。' : '当前分类下没有商家认领记录。' }}</div>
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

    <el-drawer v-model="detailVisible" title="商家认领详情" size="min(600px, 94vw)" destroy-on-close>
      <div v-if="detail" class="claim-detail">
        <div class="detail-section">
          <h3>店铺信息</h3>
          <div class="detail-grid">
            <span class="detail-label">店铺名称</span>
            <span>{{ detail.shop?.name || '—' }} <span v-if="detail.isVerifiedMerchant" class="verified-badge">已认证商家</span></span>
            <span class="detail-label">分类 / 位置</span>
            <span>{{ detail.shop?.categoryName || '未分类' }} · {{ detail.shop?.location || '—' }}</span>
            <span class="detail-label">价格 / 评分</span>
            <span class="num">¥{{ detail.shop?.price }} · {{ Number(detail.shop?.rating || 0).toFixed(1) }} 分</span>
            <span class="detail-label">营业时间</span>
            <span>{{ detail.shop?.businessHours || '—' }}</span>
            <span class="detail-label">公开状态</span>
            <span>{{ shopStatusLabel(detail.shop?.status) }}</span>
            <span class="detail-label">标签</span>
            <span>{{ (detail.shop?.tags || []).join('、') || '—' }}</span>
            <span class="detail-label">店铺简介</span>
            <span>{{ detail.shop?.description || '—' }}</span>
          </div>
        </div>
        <div class="detail-section">
          <h3>申请人信息</h3>
          <div class="detail-grid">
            <span class="detail-label">申请人</span>
            <span>{{ detail.applicant?.nickname || '未设置昵称' }}（<span class="num">{{ shortId(detail.applicantId) }}</span>）</span>
            <span class="detail-label">联系方式</span>
            <span class="num">{{ detail.contact }}</span>
            <span class="detail-label">申请人说明</span>
            <span>{{ detail.reason }}</span>
          </div>
        </div>
        <div class="detail-section">
          <h3>审核记录</h3>
          <div class="detail-grid">
            <span class="detail-label">当前状态</span>
            <span><span class="status-tag" :class="statusClass(detail.status)">{{ statusLabel(detail.status) }}</span></span>
            <span class="detail-label">审核人</span>
            <span>{{ detail.reviewerNickname || '—' }}</span>
            <span class="detail-label">审核时间</span>
            <span class="num">{{ formatTime(detail.reviewedAt) }}</span>
            <span class="detail-label">审核备注</span>
            <span>{{ detail.reviewNote || '—' }}</span>
            <span class="detail-label">申请时间</span>
            <span class="num">{{ formatTime(detail.createdAt) }}</span>
          </div>
        </div>
      </div>
      <template #footer>
        <div class="claim-drawer-footer">
          <CfButton label="关闭" icon="close" variant="ghost" @click="detailVisible = false" />
          <template v-if="detail && detail.status === 'pending'">
            <CfButton label="驳回申请" icon="close" variant="ghost" @click="onReject(detail)" />
            <CfButton label="审核通过" icon="check" variant="primary" @click="onApprove(detail)" />
          </template>
          <CfButton
            v-if="detail && detail.status === 'approved'"
            label="解除认领"
            icon="shield"
            variant="danger"
            @click="onRevoke(detail)"
          />
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import {
  approveAdminShopClaim,
  listAdminShopClaims,
  rejectAdminShopClaim,
  revokeAdminShopClaim
} from '../api/social.js'

const tabs = [
  { value: 'pending', label: '待审核', icon: 'clock' },
  { value: 'approved', label: '已认证商家', icon: 'shield' },
  { value: 'rejected', label: '已驳回', icon: 'close' },
  { value: 'revoked', label: '已解除', icon: 'user' },
  { value: '', label: '全部', icon: 'file' }
]

const activeTab = ref('pending')
const filters = reactive({ keyword: '' })
const list = ref([])
const counts = reactive({ pending: 0, approved: 0, rejected: 0, revoked: 0 })
const total = ref(0)
const page = ref(1)
const pageSize = 10
const loading = ref(false)
const detailVisible = ref(false)
const detail = ref(null)

function tabCount(value) {
  if (!value) return counts.pending + counts.approved + counts.rejected + counts.revoked
  return Number(counts[value] || 0)
}

function statusLabel(status) {
  if (status === 'pending') return '待审核'
  if (status === 'approved') return '已通过'
  if (status === 'rejected') return '已驳回'
  if (status === 'revoked') return '已解除'
  return status || '—'
}

function statusClass(status) {
  if (status === 'pending') return 'status-tag--pending'
  if (status === 'approved') return 'status-tag--published'
  return 'status-tag--rejected'
}

function shopStatusLabel(status) {
  if (status === 'published') return '已上架'
  if (status === 'pending') return '待审核'
  if (status === 'rejected') return '已驳回'
  if (status === 'offline') return '已下架'
  return status || '—'
}

function shortId(id) {
  return String(id || '').slice(0, 8)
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
    const params = { page: page.value, pageSize }
    if (activeTab.value) params.status = activeTab.value
    if (filters.keyword.trim()) params.keyword = filters.keyword.trim()
    const data = await listAdminShopClaims(params)
    list.value = Array.isArray(data?.list) ? data.list : []
    total.value = Number(data?.total) || 0
    Object.assign(counts, data?.counts || {})
  } finally {
    loading.value = false
  }
}

function switchTab(value) {
  activeTab.value = value
  page.value = 1
  load()
}

function search() {
  page.value = 1
  load()
}

function reset() {
  filters.keyword = ''
  search()
}

function onPageChange(value) {
  page.value = value
  load()
}

function openDetail(row) {
  detail.value = row
  detailVisible.value = true
}

async function onApprove(row) {
  let note = ''
  try {
    const result = await ElMessageBox.prompt(
      `确认通过「${row.applicant?.nickname || '该用户'}」对店铺「${row.shop?.name || row.shopId}」的认领申请吗？通过后店铺将显示已认证商家标识，并通过站内短信通知申请人。可填写通过说明（选填）。`,
      '通过商家认领',
      {
        confirmButtonText: '确认通过',
        cancelButtonText: '取消',
        inputPlaceholder: '通过说明（选填）',
        inputType: 'textarea',
        inputValidator: (value) => (String(value || '').length <= 500 ? true : '通过说明最多 500 个字符')
      }
    )
    note = String(result.value || '').trim()
  } catch {
    return
  }
  await approveAdminShopClaim(row.id, note)
  ElMessage.success('已通过认领申请 · 已通过站内短信通知用户')
  detailVisible.value = false
  await load()
}

async function onReject(row) {
  let note = ''
  try {
    const result = await ElMessageBox.prompt('请填写驳回原因，审核结果会通过站内通知发送给申请人。', '驳回商家认领', {
      confirmButtonText: '确认驳回',
      cancelButtonText: '取消',
      inputPlaceholder: '例如：联系方式无法核实，请补充经营证明',
      inputValidator: (value) => (String(value || '').trim() ? true : '请填写驳回原因')
    })
    note = String(result.value || '').trim()
  } catch {
    return
  }
  await rejectAdminShopClaim(row.id, note)
  ElMessage.success('已驳回认领申请 · 已通过站内短信通知用户')
  detailVisible.value = false
  await load()
}

async function onRevoke(row) {
  try {
    await ElMessageBox.confirm(
      `确认解除「${row.applicant?.nickname || '该商家'}」对店铺「${row.shop?.name || row.shopId}」的认领关系吗？解除后将移除已认证商家标识并通知申请人。`,
      '解除商家认领',
      { confirmButtonText: '确认解除', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  await revokeAdminShopClaim(row.id)
  ElMessage.success('已解除认领关系 · 已通过站内短信通知用户')
  detailVisible.value = false
  await load()
}

onMounted(load)
</script>

<style scoped>
.claim-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 18px;
  flex-wrap: wrap;
}

.claim-tab {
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
  transition: all 0.2s ease;
}

.claim-tab.is-active {
  background: var(--cf-ink);
  border-color: var(--cf-ink);
  color: #fffdf8;
}

.claim-tab__count {
  font-size: 11px;
  opacity: 0.72;
}

.cell-stack {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.cell-stack strong {
  font-size: 13px;
  color: var(--cf-ink);
}

.cell-stack span {
  font-size: 12px;
  color: var(--cf-ink-3);
  line-height: 1.5;
}

.clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.uuid-cell {
  font-size: 11px;
}

.verified-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  margin-left: 4px;
  border-radius: 999px;
  background: var(--cf-olive-soft, #eef3e2);
  color: var(--cf-olive, #5b7439);
  font-size: 11px;
  font-weight: 500;
  vertical-align: middle;
}

.claim-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.claim-act {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 12px;
  color: var(--cf-clay);
  cursor: pointer;
}

.claim-act--ok {
  color: var(--cf-olive, #5b7439);
}

.claim-act--danger {
  color: var(--cf-danger);
}

.claim-link {
  border: none;
  background: transparent;
  color: var(--cf-ink-3);
  font-size: 12px;
  cursor: pointer;
  text-decoration: underline;
}

.claim-detail {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.detail-section h3 {
  font-size: 15px;
  margin-bottom: 10px;
}

.detail-grid {
  display: grid;
  grid-template-columns: 92px 1fr;
  gap: 8px 12px;
  font-size: 13px;
  color: var(--cf-ink-2);
}

.detail-label {
  color: var(--cf-ink-3);
}

.claim-drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
