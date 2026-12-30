<template>
  <div class="review-center">
    <div class="page-head">
      <div>
        <div class="eyebrow">REVIEW WORKBENCH</div>
        <h1>统一审核中心</h1>
        <p>
          聚合新店铺、推荐菜、人均建议、店铺修改、举报、评价申诉与投票举报。审核结果在同一事务内更新状态、正式数据、操作日志与站内短信。
        </p>
      </div>
      <div class="page-head__actions">
        <CfButton label="读取草稿" icon="file" variant="ghost" size="sm" @click="loadDraft" />
        <CfButton label="保存草稿" icon="check" variant="soft" size="sm" @click="saveDraft" />
        <CfButton label="刷新" icon="refresh" variant="primary" :loading="loading" @click="reloadAll" />
      </div>
    </div>

    <div v-if="isMobile" class="mobile-hint">
      手机端仅支持查看与单条审核；复杂筛选、批量操作与完整日志请在电脑端打开。
    </div>

    <section class="workbench">
      <article class="workbench__card panel" :class="{ 'is-hot': overview.pending > 0 }" @click="focusStatus('pending')">
        <div class="panel__inner">
          <span class="eyebrow">PENDING</span>
          <strong class="num">{{ overview.pending }}</strong>
          <small>待审核总量</small>
        </div>
      </article>
      <article class="workbench__card panel" @click="focusStatus('pending')">
        <div class="panel__inner">
          <span class="eyebrow">TODAY</span>
          <strong class="num">{{ overview.todayNew }}</strong>
          <small>今日新增</small>
        </div>
      </article>
      <article class="workbench__card panel" @click="focusStatus('pending')">
        <div class="panel__inner">
          <span class="eyebrow">HIGH PRIORITY</span>
          <strong class="num">{{ overview.highPriority }}</strong>
          <small>举报 / 申诉 / 超过 24 小时</small>
        </div>
      </article>
      <article class="workbench__card panel" :class="{ 'is-warn': overview.overdue > 0 }" @click="focusStatus('pending')">
        <div class="panel__inner">
          <span class="eyebrow">OVERDUE</span>
          <strong class="num">{{ overview.overdue }}</strong>
          <small>待审核超过 48 小时</small>
        </div>
      </article>
    </section>

    <div class="type-tabs">
      <button
        v-for="tab in typeTabs"
        :key="tab.value"
        type="button"
        class="type-tab"
        :class="{ 'is-active': filters.type === tab.value }"
        @click="selectType(tab.value)"
      >
        <span>{{ tab.label }}</span>
        <span class="type-tab__count num">{{ tab.count }}</span>
      </button>
    </div>

    <div class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-input
              v-model="filters.keyword"
              class="toolbar__search"
              placeholder="搜索店铺名 / 菜品名 / 提交人 / 举报原因"
              clearable
              @keyup.enter="search"
              @clear="search"
            >
              <template #prefix><AppIcon name="search" :size="16" /></template>
            </el-input>
            <el-select v-model="filters.status" style="width: 130px" @change="search">
              <el-option label="待审核" value="pending" />
              <el-option label="已通过" value="approved" />
              <el-option label="已驳回" value="rejected" />
              <el-option label="已隐藏" value="hidden" />
              <el-option label="已删除" value="deleted" />
              <el-option label="已标记重复" value="duplicate" />
              <el-option label="已合并" value="merged" />
              <el-option label="全部状态" value="all" />
            </el-select>
            <el-input v-model="filters.submitter" placeholder="提交人昵称 / ID" clearable style="width: 160px" @keyup.enter="search" @clear="search" />
            <el-input v-model="filters.shopId" placeholder="店铺 ID" clearable style="width: 110px" @keyup.enter="search" @clear="search" />
            <el-date-picker
              v-model="dateRange"
              type="daterange"
              value-format="YYYY-MM-DD"
              start-placeholder="提交起"
              end-placeholder="提交止"
              style="width: 240px"
              @change="search"
            />
            <CfButton label="筛选" icon="search" variant="soft" size="sm" @click="search" />
            <button type="button" class="link-reset" @click="resetFilters">重置</button>
          </div>
          <span class="toolbar__count num">共 {{ total }} 条 · 第 {{ page }} / {{ totalPages }} 页</span>
        </div>

        <div v-if="selection.length" class="batch-bar">
          <span class="batch-bar__count">已选 {{ selection.length }} 条</span>
          <button type="button" class="batch-bar__btn is-ok" @click="batchAct('approve')">批量通过</button>
          <button type="button" class="batch-bar__btn" @click="openBatchReject">批量驳回</button>
          <button type="button" class="batch-bar__btn" @click="batchAct('hide')">批量隐藏</button>
          <button type="button" class="batch-bar__btn" @click="batchAct('duplicate')">批量标记重复</button>
          <button type="button" class="batch-bar__btn is-ghost" @click="clearSelection">取消选择</button>
        </div>

        <el-table
          ref="tableRef"
          v-loading="loading"
          :data="list"
          row-key="key"
          style="width: 100%"
          :header-cell-style="{ padding: '10px 0' }"
          :cell-style="{ padding: '12px 0' }"
          @selection-change="onSelectionChange"
          @row-click="onRowClick"
        >
          <el-table-column v-if="!isMobile" type="selection" width="44" reserve-selection />
          <el-table-column label="类型" width="104">
            <template #default="{ row }">
              <span class="type-pill" :class="`type-pill--${row.type}`">{{ row.typeLabel }}</span>
            </template>
          </el-table-column>
          <el-table-column label="审核对象" min-width="260">
            <template #default="{ row }">
              <div class="object-cell">
                <strong>{{ row.title }}</strong>
                <span>{{ row.summary }}</span>
                <button v-if="row.shopId" type="button" class="link-reset" @click.stop="openShop(row.shopId)">
                  店铺聚合页 #{{ row.shopId }} · {{ row.shopName }}
                </button>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="提交人" width="140" class-name="col-optional">
            <template #default="{ row }">
              <span class="muted">{{ row.submitterName }}</span>
            </template>
          </el-table-column>
          <el-table-column label="状态 / 原因" min-width="190">
            <template #default="{ row }">
              <div class="status-cell">
                <span class="status-tag" :class="`status-tag--${row.status}`">{{ row.statusLabel }}</span>
                <span v-if="row.reason" class="status-cell__reason">{{ row.reason }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="提交时间" width="150" class-name="col-optional">
            <template #default="{ row }">
              <div class="time-cell">
                <span class="num">{{ formatTime(row.createdAt) }}</span>
                <span v-if="row.overdue" class="time-cell__flag is-overdue">已超时</span>
                <span v-else-if="row.priority === 'high'" class="time-cell__flag">高优先级</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="系统提示" min-width="170" class-name="col-optional">
            <template #default="{ row }">
              <div v-if="row.duplicateHints.length" class="hint-list">
                <span v-for="hint in row.duplicateHints" :key="hint" class="hint-chip">{{ hint }}</span>
              </div>
              <span v-else class="muted">—</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="230" fixed="right">
            <template #default="{ row }">
              <div v-if="row.status === 'pending'" class="row-actions">
                <button type="button" class="row-btn is-ok" @click.stop="quickAct(row, 'approve')">通过</button>
                <button type="button" class="row-btn" @click.stop="openReject(row)">驳回</button>
                <el-dropdown trigger="click" @command="(command) => handleCommand(row, command)">
                  <button type="button" class="row-btn is-ghost" @click.stop>更多</button>
                  <template #dropdown>
                    <el-dropdown-menu>
                      <el-dropdown-item command="approve_with_changes">修改后通过</el-dropdown-item>
                      <el-dropdown-item command="hide">隐藏</el-dropdown-item>
                      <el-dropdown-item command="duplicate">标记重复</el-dropdown-item>
                      <el-dropdown-item command="delete" divided>删除</el-dropdown-item>
                    </el-dropdown-menu>
                  </template>
                </el-dropdown>
              </div>
              <span v-else class="muted">已处理</span>
            </template>
          </el-table-column>
          <template #empty>
            <div class="table-empty">
              <AppIcon name="shield" :size="22" />
              <p>当前筛选条件下没有待处理记录</p>
              <small>可以切换类型或状态，也可以先保存草稿再继续</small>
            </div>
          </template>
        </el-table>

        <div class="pager">
          <el-pagination
            v-model:current-page="page"
            :page-size="pageSize"
            :total="total"
            layout="prev, pager, next, jumper"
            background
            @current-change="loadQueue"
          />
          <span class="pager__hint">快捷键：A 通过 · R 驳回 · N 下一条 · Ctrl+S 保存草稿</span>
        </div>
      </div>
    </div>

    <el-dialog v-model="rejectVisible" title="填写驳回原因" width="480px" align-center>
      <div class="reason-panel">
        <span class="reason-panel__label">常用原因</span>
        <div class="reason-chips">
          <button
            v-for="item in rejectReasons"
            :key="item.id"
            type="button"
            class="reason-chip"
            :class="{ 'is-active': rejectReason === item.reason }"
            @click="rejectReason = item.reason"
          >
            {{ item.reason }}
          </button>
        </div>
        <el-input v-model="rejectReason" type="textarea" :rows="3" maxlength="300" show-word-limit placeholder="驳回原因会通过站内短信发送给提交人" />
      </div>
      <template #footer>
        <CfButton label="取消" variant="ghost" size="sm" @click="rejectVisible = false" />
        <CfButton label="确认驳回" variant="primary" size="sm" :loading="acting" @click="submitReject" />
      </template>
    </el-dialog>

    <el-dialog v-model="editVisible" title="修改后通过" width="520px" align-center>
      <div class="reason-panel">
        <span class="reason-panel__label">可修正字段（仅影响本条记录与正式数据）</span>
        <el-input v-if="editForm.name !== undefined" v-model="editForm.name" placeholder="名称" maxlength="100" />
        <el-input v-if="editForm.price !== undefined" v-model="editForm.price" placeholder="参考价（元）" />
        <el-input v-if="editForm.amount !== undefined" v-model="editForm.amount" placeholder="正式人均（元）" />
        <el-input v-model="editReason" type="textarea" :rows="2" maxlength="300" placeholder="审核说明（选填，会随站内短信发送）" />
      </div>
      <template #footer>
        <CfButton label="取消" variant="ghost" size="sm" @click="editVisible = false" />
        <CfButton label="保存并通过" variant="primary" size="sm" :loading="acting" @click="submitEditApprove" />
      </template>
    </el-dialog>

    <el-dialog v-model="batchRejectVisible" title="批量驳回" width="480px" align-center>
      <div class="reason-panel">
        <span class="reason-panel__label">统一原因（{{ selection.length }} 条记录）</span>
        <div class="reason-chips">
          <button
            v-for="item in rejectReasons"
            :key="item.id"
            type="button"
            class="reason-chip"
            :class="{ 'is-active': batchReason === item.reason }"
            @click="batchReason = item.reason"
          >
            {{ item.reason }}
          </button>
        </div>
        <el-input v-model="batchReason" type="textarea" :rows="3" maxlength="300" show-word-limit placeholder="批量驳回必须填写统一原因" />
      </div>
      <template #footer>
        <CfButton label="取消" variant="ghost" size="sm" @click="batchRejectVisible = false" />
        <CfButton label="确认批量驳回" variant="primary" size="sm" :loading="acting" @click="submitBatchReject" />
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import {
  actReviewItem,
  batchReviewItems,
  fetchNextReviewItem,
  fetchRejectReasons,
  fetchReviewDraft,
  fetchReviewOverview,
  fetchReviewQueue,
  saveReviewDraft
} from '../api/review.js'

const router = useRouter()
const route = useRoute()
const loading = ref(false)
const acting = ref(false)
const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = 20
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))
const selection = ref([])
const tableRef = ref(null)
const isMobile = ref(false)
function syncViewport() {
  if (typeof window === 'undefined') return
  isMobile.value = window.innerWidth < 900
}

const overview = reactive({ pending: 0, todayNew: 0, highPriority: 0, overdue: 0, byType: [] })
const filters = reactive({ type: 'all', status: 'pending', keyword: '', submitter: '', shopId: '' })
const dateRange = ref([])

const typeTabs = computed(() => {
  const base = [{ value: 'all', label: '全部', count: overview.pending }]
  const order = ['shop', 'dish', 'price', 'shop_edit', 'report', 'appeal', 'poll_report']
  const labelMap = {
    shop: '新店铺',
    dish: '推荐菜',
    price: '人均建议',
    shop_edit: '店铺修改',
    report: '举报',
    appeal: '评价申诉',
    poll_report: '投票举报'
  }
  const counts = new Map((overview.byType || []).map((item) => [item.type, item.pending]))
  return base.concat(order.map((type) => ({ value: type, label: labelMap[type], count: counts.get(type) || 0 })))
})

const rejectReasons = ref([])
const rejectVisible = ref(false)
const rejectReason = ref('')
const rejectTarget = ref(null)
const editVisible = ref(false)
const editReason = ref('')
const editForm = reactive({ name: undefined, price: undefined, amount: undefined })
const editTarget = ref(null)
const batchRejectVisible = ref(false)
const batchReason = ref('')

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function loadOverview() {
  try {
    const data = await fetchReviewOverview()
    Object.assign(overview, data || {})
  } catch (error) {
    // 概览失败不阻塞列表
  }
}

async function loadQueue() {
  loading.value = true
  try {
    const params = {
      type: filters.type,
      status: filters.status,
      page: page.value,
      pageSize
    }
    if (filters.keyword.trim()) params.keyword = filters.keyword.trim()
    if (filters.submitter.trim()) params.submitter = filters.submitter.trim()
    if (filters.shopId.trim()) params.shopId = Number(filters.shopId)
    if (dateRange.value && dateRange.value.length === 2) {
      params.from = dateRange.value[0]
      params.to = dateRange.value[1]
    }
    const data = await fetchReviewQueue(params)
    list.value = data.list || []
    total.value = Number(data.total || 0)
  } catch (error) {
    list.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function reloadAll() {
  loadOverview()
  loadQueue()
}

function search() {
  page.value = 1
  loadQueue()
}

function resetFilters() {
  filters.type = 'all'
  filters.status = 'pending'
  filters.keyword = ''
  filters.submitter = ''
  filters.shopId = ''
  dateRange.value = []
  search()
}

function selectType(type) {
  filters.type = type
  page.value = 1
  loadQueue()
}

function focusStatus(status) {
  filters.status = status
  search()
}

function onSelectionChange(rows) {
  selection.value = rows
}

function clearSelection() {
  selection.value = []
  if (tableRef.value) tableRef.value.clearSelection()
}

function onRowClick(row) {
  if (row.shopId) openShop(row.shopId)
}

function openShop(shopId) {
  router.push(`/review/shops/${shopId}`)
}

async function loadRejectReasons() {
  try {
    rejectReasons.value = await fetchRejectReasons()
  } catch (error) {
    rejectReasons.value = []
  }
}

async function quickAct(row, action, payload = {}) {
  if (acting.value) return
  acting.value = true
  try {
    await actReviewItem(row.type, row.recordId, { action, ...payload })
    ElMessage.success(action === 'approve' ? '已通过' : '已处理')
    await reloadAll()
    selection.value = []
  } catch (error) {
    // 错误提示由 request 拦截器统一处理
  } finally {
    acting.value = false
  }
}

function openReject(row) {
  rejectTarget.value = row
  rejectReason.value = ''
  rejectVisible.value = true
}

async function submitReject() {
  if (!rejectTarget.value) return
  const reason = rejectReason.value.trim()
  if (!reason) {
    ElMessage.warning('请填写驳回原因')
    return
  }
  acting.value = true
  try {
    await actReviewItem(rejectTarget.value.type, rejectTarget.value.recordId, {
      action: 'reject',
      reason
    })
    ElMessage.success('已驳回，并已通知提交人')
    rejectVisible.value = false
    await reloadAll()
  } catch (error) {
    // ignore
  } finally {
    acting.value = false
  }
}

function handleCommand(row, command) {
  if (command === 'approve_with_changes') {
    editTarget.value = row
    editReason.value = ''
    editForm.name = row.type === 'dish' ? row.title.replace(/^推荐菜：/, '') : undefined
    editForm.price = row.type === 'dish' ? '' : undefined
    editForm.amount = row.type === 'price' ? row.summary.replace(/[^\d.]/g, '') : undefined
    editVisible.value = true
    return
  }
  if (command === 'delete') {
    ElMessageBox.confirm(
      `删除后该记录将从审核队列移除（保留原始数据，不物理删除），影响范围：1 条${row.typeLabel}记录。`,
      '确认删除',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    )
      .then(() => quickAct(row, 'delete'))
      .catch(() => {})
    return
  }
  if (command === 'duplicate') {
    quickAct(row, 'duplicate')
    return
  }
  quickAct(row, command)
}

async function submitEditApprove() {
  if (!editTarget.value) return
  const payload = {}
  if (editForm.name !== undefined && String(editForm.name).trim()) payload.name = String(editForm.name).trim()
  if (editForm.price !== undefined && String(editForm.price).trim()) payload.price = Number(editForm.price)
  if (editForm.amount !== undefined && String(editForm.amount).trim()) payload.amount = Number(editForm.amount)
  acting.value = true
  try {
    await actReviewItem(editTarget.value.type, editTarget.value.recordId, {
      action: 'approve_with_changes',
      reason: editReason.value.trim(),
      payload
    })
    ElMessage.success('已修改后通过')
    editVisible.value = false
    await reloadAll()
  } catch (error) {
    // ignore
  } finally {
    acting.value = false
  }
}

function batchAct(action) {
  if (!selection.value.length) return
  if (filters.type === 'all') {
    ElMessage.warning('请先切换到具体审核类型再批量操作')
    return
  }
  const ids = selection.value.map((row) => row.recordId)
  ElMessageBox.confirm(`将对 ${ids.length} 条${selection.value[0].typeLabel}记录执行批量操作，是否继续？`, '批量确认', {
    confirmButtonText: '继续',
    cancelButtonText: '取消'
  })
    .then(async () => {
      acting.value = true
      try {
        const result = await batchReviewItems({ type: filters.type, ids, action })
        ElMessage.success(`成功 ${result.success} 条，失败 ${result.failed} 条`)
        clearSelection()
        await reloadAll()
      } catch (error) {
        // ignore
      } finally {
        acting.value = false
      }
    })
    .catch(() => {})
}

function openBatchReject() {
  if (!selection.value.length) return
  if (filters.type === 'all') {
    ElMessage.warning('请先切换到具体审核类型再批量驳回')
    return
  }
  batchReason.value = ''
  batchRejectVisible.value = true
}

async function submitBatchReject() {
  const reason = batchReason.value.trim()
  if (!reason) {
    ElMessage.warning('批量驳回必须填写统一原因')
    return
  }
  acting.value = true
  try {
    const result = await batchReviewItems({
      type: filters.type,
      ids: selection.value.map((row) => row.recordId),
      action: 'reject',
      reason
    })
    ElMessage.success(`成功 ${result.success} 条，失败 ${result.failed} 条`)
    batchRejectVisible.value = false
    clearSelection()
    await reloadAll()
  } catch (error) {
    // ignore
  } finally {
    acting.value = false
  }
}

async function jumpNext() {
  const current = list.value[0]
  try {
    const data = await fetchNextReviewItem({
      type: filters.type,
      ...(current ? { currentKey: current.key } : {})
    })
    if (!data || !data.item) {
      ElMessage.info('当前筛选下没有更多待审核记录')
      return
    }
    if (data.item.shopId) {
      router.push(`/review/shops/${data.item.shopId}`)
    } else {
      ElMessage.success(`下一条：${data.item.title}`)
    }
  } catch (error) {
    // ignore
  }
}

function draftPayload() {
  return {
    filters: { ...filters },
    dateRange: dateRange.value,
    page: page.value
  }
}

async function saveDraft() {
  try {
    await saveReviewDraft(draftPayload())
    ElMessage.success('审核草稿已保存')
  } catch (error) {
    // ignore
  }
}

async function loadDraft() {
  try {
    const data = await fetchReviewDraft()
    if (!data || !data.payload) {
      ElMessage.info('暂无已保存的草稿')
      return
    }
    const payload = data.payload
    if (payload.filters) Object.assign(filters, payload.filters)
    if (Array.isArray(payload.dateRange)) dateRange.value = payload.dateRange
    page.value = Number(payload.page || 1)
    await loadQueue()
    ElMessage.success('已恢复审核草稿')
  } catch (error) {
    // ignore
  }
}

function onKeydown(event) {
  const tag = String((event.target && event.target.tagName) || '').toLowerCase()
  if (['input', 'textarea'].includes(tag)) return
  if (event.ctrlKey && event.key.toLowerCase() === 's') {
    event.preventDefault()
    saveDraft()
    return
  }
  const key = event.key.toLowerCase()
  if (key === 'n') {
    event.preventDefault()
    jumpNext()
    return
  }
  const row = list.value[0]
  if (!row) return
  if (key === 'a') quickAct(row, 'approve')
  if (key === 'r') openReject(row)
}

onMounted(async () => {
  syncViewport()
  window.addEventListener('resize', syncViewport)
  if (route.query.status) filters.status = String(route.query.status)
  if (route.query.type) filters.type = String(route.query.type)
  await Promise.all([loadOverview(), loadQueue(), loadRejectReasons()])
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', syncViewport)
})
</script>

<style scoped>
.review-center {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.mobile-hint {
  padding: 10px 14px;
  border-radius: 12px;
  background: rgba(176, 123, 34, 0.1);
  border: 1px solid rgba(176, 123, 34, 0.22);
  font-size: 12px;
  line-height: 1.6;
  color: #8a5c12;
}

.workbench {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.workbench__card {
  cursor: pointer;
  transition: transform 0.24s ease, border-color 0.24s ease;
}

.workbench__card:hover {
  transform: translateY(-2px);
}

.workbench__card.is-hot {
  border-color: rgba(181, 70, 44, 0.28);
}

.workbench__card.is-warn {
  border-color: rgba(176, 123, 34, 0.32);
}

.workbench__card .panel__inner {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.workbench__card strong {
  font-family: var(--cf-font-serif, 'Noto Serif SC', serif);
  font-size: 32px;
  line-height: 1;
  color: var(--cf-ink);
}

.workbench__card small {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.type-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.type-tab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1px solid rgba(42, 36, 32, 0.1);
  background: transparent;
  color: var(--cf-ink-2);
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.2s ease, color 0.2s ease, border-color 0.2s ease;
}

.type-tab.is-active {
  background: rgba(181, 70, 44, 0.1);
  border-color: rgba(181, 70, 44, 0.28);
  color: var(--cf-terracotta, #b5462c);
}

.type-tab__count {
  font-size: 12px;
  color: inherit;
  opacity: 0.75;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.toolbar__filters {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.toolbar__search {
  width: 260px;
}

.toolbar__count {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.link-reset {
  border: none;
  background: none;
  color: var(--cf-terracotta, #b5462c);
  font-size: 12px;
  cursor: pointer;
  padding: 0;
}

.batch-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  margin-bottom: 12px;
  border-radius: 14px;
  background: rgba(181, 70, 44, 0.07);
  border: 1px solid rgba(181, 70, 44, 0.18);
}

.batch-bar__count {
  font-size: 12px;
  color: var(--cf-ink-2);
}

.batch-bar__btn {
  height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid rgba(42, 36, 32, 0.14);
  background: transparent;
  font-size: 12px;
  color: var(--cf-ink);
  cursor: pointer;
  white-space: nowrap;
}

.batch-bar__btn.is-ok {
  border-color: rgba(95, 107, 58, 0.3);
  color: var(--cf-olive, #5f6b3a);
}

.batch-bar__btn.is-ghost {
  border-style: dashed;
}

.type-pill {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  white-space: nowrap;
  background: rgba(42, 36, 32, 0.06);
  color: var(--cf-ink-2);
}

.type-pill--report,
.type-pill--appeal,
.type-pill--poll_report {
  background: rgba(181, 70, 44, 0.1);
  color: var(--cf-terracotta, #b5462c);
}

.object-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.object-cell strong {
  font-size: 13px;
  color: var(--cf-ink);
}

.object-cell span {
  font-size: 12px;
  color: var(--cf-ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.object-cell .link-reset {
  text-align: left;
  font-size: 12px;
}

.muted {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.status-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.status-cell__reason {
  font-size: 12px;
  color: var(--cf-ink-3);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.status-tag {
  display: inline-flex;
  width: fit-content;
  align-items: center;
  height: 22px;
  padding: 0 9px;
  border-radius: 999px;
  font-size: 12px;
  background: rgba(42, 36, 32, 0.06);
  color: var(--cf-ink-2);
}

.status-tag--pending {
  background: rgba(176, 123, 34, 0.12);
  color: #8a5c12;
}

.status-tag--approved {
  background: rgba(95, 107, 58, 0.14);
  color: var(--cf-olive, #5f6b3a);
}

.status-tag--rejected,
.status-tag--deleted {
  background: rgba(142, 42, 32, 0.12);
  color: #8e2a20;
}

.time-cell {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: var(--cf-ink-2);
}

.time-cell__flag {
  width: fit-content;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  background: rgba(176, 123, 34, 0.14);
  color: #8a5c12;
}

.time-cell__flag.is-overdue {
  background: rgba(142, 42, 32, 0.14);
  color: #8e2a20;
}

.hint-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.hint-chip {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  background: rgba(42, 36, 32, 0.06);
  color: var(--cf-ink-2);
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.row-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(42, 36, 32, 0.14);
  background: transparent;
  font-size: 12px;
  color: var(--cf-ink);
  cursor: pointer;
  white-space: nowrap;
}

.row-btn.is-ok {
  border-color: rgba(95, 107, 58, 0.32);
  color: var(--cf-olive, #5f6b3a);
}

.row-btn.is-ghost {
  border-style: dashed;
}

.table-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 28px 0;
  color: var(--cf-ink-3);
}

.table-empty p {
  margin: 0;
  font-size: 13px;
  color: var(--cf-ink-2);
}

.table-empty small {
  font-size: 12px;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
  flex-wrap: wrap;
}

.pager__hint {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.reason-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.reason-panel__label {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.reason-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.reason-chip {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid rgba(42, 36, 32, 0.12);
  background: transparent;
  font-size: 12px;
  color: var(--cf-ink-2);
  cursor: pointer;
}

.reason-chip.is-active {
  border-color: rgba(181, 70, 44, 0.34);
  background: rgba(181, 70, 44, 0.08);
  color: var(--cf-terracotta, #b5462c);
}

@media (max-width: 1200px) {
  .workbench {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .toolbar__search,
  .toolbar__filters :deep(.el-date-editor),
  .batch-bar {
    display: none;
  }

  .workbench {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .toolbar__filters {
    gap: 6px;
  }

  .pager__hint {
    display: none;
  }

  :deep(.col-optional) {
    display: none;
  }

  :deep(.el-table__body-wrapper) {
    overflow-x: auto;
  }
}
</style>
