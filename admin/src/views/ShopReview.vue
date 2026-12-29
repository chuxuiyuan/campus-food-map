<template>
  <div class="review-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">REVIEW</div>
        <h1>店铺审核</h1>
        <p>查看待审核与已驳回店铺的完整信息；用户端提交的店铺会排在待审核列表最前面，审核通过后才会公开展示，驳回必须填写原因。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="店铺管理" icon="shop" variant="soft" @click="router.push('/shops')" />
        <CfButton label="刷新审核列表" icon="refresh" variant="ghost" :loading="loading" @click="load" />
      </div>
    </div>

    <div class="review-tabs">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        class="review-tab"
        :class="{ 'is-active': activeTab === tab.value }"
        @click="switchTab(tab.value)"
      >
        <AppIcon :name="tab.icon" :size="15" />
        <span class="review-tab__label">{{ tab.label }}</span>
        <span class="review-tab__count num">{{ counts[tab.value] }}</span>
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
            <el-table-column label="店铺" min-width="200">
              <template #default="{ row }">
                <div class="shop-cell">
                  <strong>{{ row.name }}</strong>
                  <span>{{ row.location || '未填写位置' }}</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="分类" width="96">
              <template #default="{ row }">
                <span class="cat-chip">{{ row.category?.name || '未分类' }}</span>
              </template>
            </el-table-column>

            <el-table-column label="价格 / 评分" width="112">
              <template #default="{ row }">
                <div class="metrics num">
                  <span>¥{{ row.price }}</span>
                  <span class="rating"><AppIcon name="star" :size="13" /> {{ Number(row.rating).toFixed(1) }}</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="简介" min-width="150">
              <template #default="{ row }">
                <span class="desc-cell" :title="row.description">{{ row.description || '—' }}</span>
              </template>
            </el-table-column>

            <el-table-column label="来源" width="96">
              <template #default="{ row }">
                <span class="source-tag" :class="`source-tag--${row.source || 'admin'}`">
                  {{ row.source === 'user' ? '用户提交' : '管理员' }}
                </span>
              </template>
            </el-table-column>

            <el-table-column label="提交用户" width="112">
              <template #default="{ row }">
                <span class="submitter-cell">
                  {{ row.submitter?.nickname || (row.source === 'user' ? '普通用户' : '—') }}
                </span>
              </template>
            </el-table-column>

            <el-table-column label="状态" width="92">
              <template #default="{ row }">
                <span class="status-tag" :class="`status-tag--${row.status}`">{{ statusLabel(row.status) }}</span>
              </template>
            </el-table-column>

            <el-table-column label="驳回原因 / 提交时间" min-width="166">
              <template #default="{ row }">
                <div class="review-cell">
                  <template v-if="row.status === 'rejected'">
                    <span class="review-cell__reason" :title="row.reviewNote">{{ row.reviewNote || '未填写原因' }}</span>
                    <small class="num">{{ formatTime(row.reviewedAt) }}</small>
                  </template>
                  <template v-else>
                    <span class="num">{{ formatTime(row.createdAt) }}</span>
                    <small>提交审核</small>
                  </template>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="操作" width="232" fixed="right">
              <template #default="{ row }">
                <div class="row-actions row-actions--review">
                  <button type="button" class="act" @click="openDetail(row)">查看</button>
                  <button
                    v-if="row.status === 'pending' || row.status === 'rejected'"
                    type="button"
                    class="act act--ok"
                    @click="openApprove(row)"
                  >通过</button>
                  <button
                    v-if="row.status === 'pending' || row.status === 'rejected'"
                    type="button"
                    class="act act--danger"
                    @click="openReject(row)"
                  >驳回</button>
                  <button
                    v-if="row.status === 'offline'"
                    type="button"
                    class="act act--soft"
                    @click="resubmit(row)"
                  >重新提交</button>
                </div>
              </template>
            </el-table-column>

            <template #empty>
              <div class="empty-tip">
                {{ activeTab === 'pending' ? '当前没有待审核的店铺。' : '当前没有已驳回的店铺。' }}
              </div>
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

    <!-- 查看完整信息 -->
    <el-drawer v-model="detailVisible" title="店铺完整信息" size="min(620px, 94vw)" destroy-on-close>
      <div v-loading="detailLoading" class="review-drawer">
        <ShopDetailPanel :shop="detail" />
      </div>
      <template #footer>
        <div class="drawer-footer">
          <CfButton label="关闭" icon="close" variant="ghost" @click="detailVisible = false" />
          <template v-if="detail && (detail.status === 'pending' || detail.status === 'rejected')">
            <CfButton label="驳回" icon="close" variant="ghost" @click="openReject(detail)" />
            <CfButton label="审核通过" icon="check" variant="primary" @click="openApprove(detail)" />
          </template>
          <CfButton
            v-else-if="detail && detail.status === 'published'"
            label="下架"
            icon="arrowDown"
            variant="primary"
            @click="offline(detail)"
          />
          <CfButton
            v-else-if="detail && detail.status === 'offline'"
            label="重新提交审核"
            icon="refresh"
            variant="primary"
            @click="resubmit(detail)"
          />
        </div>
      </template>
    </el-drawer>

    <!-- 审核通过确认（先展示完整信息） -->
    <el-dialog
      v-model="approveVisible"
      title="审核通过确认"
      width="min(620px, 94vw)"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <div v-loading="detailLoading" class="approve-preview">
        <p class="approve-preview__lead">请确认以下店铺完整信息无误，通过后店铺将立即在用户端公开显示，并通过站内短信通知提交用户。</p>
        <ShopDetailPanel :shop="target" />
        <el-form label-position="top" style="margin-top: 14px">
          <el-form-item label="通过说明（选填，将随站内短信发送给提交用户）">
            <el-input
              v-model="approveNote"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              placeholder="例如：信息核对无误，欢迎在校内推广"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="drawer-footer">
          <CfButton label="取消" icon="close" variant="ghost" @click="approveVisible = false" />
          <CfButton label="确认通过" icon="check" variant="primary" :loading="acting" @click="confirmApprove" />
        </div>
      </template>
    </el-dialog>

    <!-- 驳回原因 -->
    <el-dialog
      v-model="rejectVisible"
      title="审核驳回"
      width="min(460px, 92vw)"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <p class="reject-dialog__shop">店铺：<strong>{{ rejectTarget?.name || '' }}</strong></p>
      <el-form label-position="top">
        <el-form-item label="驳回原因（必填）" required :error="rejectError">
          <el-input
            v-model="rejectNote"
            type="textarea"
            :rows="4"
            maxlength="500"
            show-word-limit
            placeholder="请说明驳回原因，便于店铺修改后重新提交"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="drawer-footer">
          <CfButton label="取消" icon="close" variant="ghost" @click="rejectVisible = false" />
          <CfButton label="确认驳回" icon="close" variant="primary" :loading="acting" @click="confirmReject" />
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import ShopDetailPanel from '../components/ShopDetailPanel.vue'
import {
  approveShop,
  getShop,
  listShops,
  offlineShop,
  rejectShop,
  resubmitShop
} from '../api/shops.js'

const router = useRouter()
const loading = ref(false)
const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const activeTab = ref('pending')
const counts = reactive({ pending: 0, rejected: 0 })

const tabs = [
  { value: 'pending', label: '待审核', icon: 'clock' },
  { value: 'rejected', label: '已驳回', icon: 'shield' }
]

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref(null)
const target = ref(null)
const approveVisible = ref(false)
const approveNote = ref('')
const rejectVisible = ref(false)
const rejectTarget = ref(null)
const rejectNote = ref('')
const rejectError = ref('')
const acting = ref(false)

function statusLabel(status) {
  return { published: '已通过', pending: '待审核', rejected: '已驳回', offline: '已下架' }[status] || status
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
    const [activeData, pendingData, rejectedData] = await Promise.all([
      listShops({ status: activeTab.value, page: page.value, pageSize: pageSize.value }),
      listShops({ status: 'pending', page: 1, pageSize: 1 }),
      listShops({ status: 'rejected', page: 1, pageSize: 1 })
    ])
    list.value = activeData.list || []
    total.value = activeData.total || 0
    counts.pending = pendingData.total || 0
    counts.rejected = rejectedData.total || 0
  } catch {
    list.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function switchTab(value) {
  if (activeTab.value === value) return
  activeTab.value = value
  page.value = 1
  load()
}

function onPageChange(next) {
  page.value = next
  load()
}

async function openDetail(row) {
  detail.value = row
  detailVisible.value = true
  detailLoading.value = true
  try {
    detail.value = await getShop(row.id)
  } catch {
    // 保留列表行数据
  } finally {
    detailLoading.value = false
  }
}

async function openApprove(row) {
  target.value = row
  approveNote.value = ''
  approveVisible.value = true
  detailLoading.value = true
  try {
    target.value = await getShop(row.id)
  } catch {
    // 保留行数据
  } finally {
    detailLoading.value = false
  }
}

async function confirmApprove() {
  if (acting.value || !target.value) return
  acting.value = true
  try {
    await approveShop(target.value.id, approveNote.value.trim())
    ElMessage.success('审核已通过，店铺已公开展示 · 已通过站内短信通知用户')
    approveVisible.value = false
    detailVisible.value = false
    await load()
  } catch {
    // 拦截器已提示
  } finally {
    acting.value = false
  }
}

function openReject(row) {
  rejectTarget.value = row
  rejectNote.value = ''
  rejectError.value = ''
  rejectVisible.value = true
}

async function confirmReject() {
  if (acting.value || !rejectTarget.value) return
  const note = rejectNote.value.trim()
  if (!note) {
    rejectError.value = '请填写驳回原因'
    return
  }
  rejectError.value = ''
  acting.value = true
  try {
    await rejectShop(rejectTarget.value.id, note)
    ElMessage.success('已驳回该店铺 · 已通过站内短信通知用户')
    rejectVisible.value = false
    detailVisible.value = false
    await load()
  } catch {
    // 拦截器已提示
  } finally {
    acting.value = false
  }
}

async function offline(row) {
  try {
    await ElMessageBox.confirm(
      `下架「${row.name}」后，用户端将立即不可见。确定下架吗？`,
      '下架店铺',
      { confirmButtonText: '确认下架', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  try {
    await offlineShop(row.id)
    ElMessage.success('店铺已下架')
    detailVisible.value = false
    await load()
  } catch {
    // 拦截器已提示
  }
}

async function resubmit(row) {
  try {
    await ElMessageBox.confirm(
      `将「${row.name}」重新提交审核？状态会变为「待审核」。`,
      '重新提交审核',
      { confirmButtonText: '确认提交', cancelButtonText: '取消', type: 'info' }
    )
  } catch {
    return
  }
  try {
    await resubmitShop(row.id)
    ElMessage.success('已重新提交审核')
    detailVisible.value = false
    await load()
  } catch {
    // 拦截器已提示
  }
}

onMounted(load)
</script>

<style scoped>
.review-tabs {
  display: flex;
  gap: 10px;
  margin-bottom: 18px;
}

.review-tab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 18px;
  border-radius: 999px;
  border: 1px solid var(--cf-line-strong);
  background: var(--cf-card);
  color: var(--cf-ink-2);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.review-tab:hover {
  border-color: var(--cf-ink-3);
  color: var(--cf-ink);
}

.review-tab.is-active {
  background: var(--cf-ink);
  border-color: var(--cf-ink);
  color: #fffdf8;
}

.review-tab__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--cf-paper-2);
  color: var(--cf-ink-2);
  font-size: 11px;
}

.review-tab.is-active .review-tab__count {
  background: rgba(255, 253, 248, 0.18);
  color: #fffdf8;
}

.shop-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.shop-cell strong {
  font-weight: 600;
  color: var(--cf-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shop-cell span {
  font-size: 12px;
  color: var(--cf-ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cat-chip {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--cf-paper-2);
  color: var(--cf-ink-2);
  font-size: 12px;
  white-space: nowrap;
}

.metrics {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: var(--cf-ink-2);
}

.rating {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--cf-amber);
}

.desc-cell {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--cf-ink-2);
}

.review-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  font-size: 12px;
  color: var(--cf-ink-2);
}

.review-cell__reason {
  color: var(--cf-danger);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 210px;
}

.review-cell small {
  font-size: 11px;
  color: var(--cf-ink-3);
}

.row-actions--review {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.act {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--cf-line-strong);
  background: transparent;
  color: var(--cf-ink-2);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;
}

.act:hover {
  border-color: var(--cf-ink);
  color: var(--cf-ink);
}

.act--ok {
  border-color: var(--cf-olive);
  color: var(--cf-olive);
  background: var(--cf-olive-soft);
}

.act--ok:hover {
  color: #fffdf8;
  background: var(--cf-olive);
}

.act--danger {
  border-color: var(--cf-danger);
  color: var(--cf-danger);
  background: var(--cf-danger-soft);
}

.act--danger:hover {
  color: #fffdf8;
  background: var(--cf-danger);
}

.act--soft {
  border-color: var(--cf-amber);
  color: var(--cf-amber);
  background: var(--cf-amber-soft);
}

.act--soft:hover {
  color: #fffdf8;
  background: var(--cf-amber);
}

.review-drawer {
  min-height: 180px;
}

.approve-preview__lead {
  margin: 0 0 14px;
  font-size: 13px;
  color: var(--cf-ink-2);
  line-height: 1.7;
}

.reject-dialog__shop {
  margin: 0 0 14px;
  font-size: 13px;
  color: var(--cf-ink-2);
}

.reject-dialog__shop strong {
  color: var(--cf-ink);
}

.drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 8px;
}
.submitter-cell {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--cf-ink-2);
  font-size: 13px;
}
</style>
