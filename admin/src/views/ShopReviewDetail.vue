<template>
  <div class="shop-review-detail">
    <div class="page-head">
      <div>
        <div class="eyebrow">SHOP REVIEW · #{{ shopId }}</div>
        <h1>{{ shop ? shop.name : '店铺审核聚合页' }}</h1>
        <p>同一页面查看店铺信息、当前人均、待审核推荐菜与人均建议、已通过内容、历史记录与相关举报。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="返回审核中心" icon="chevronLeft" variant="ghost" size="sm" @click="router.push('/review')" />
        <CfButton label="刷新" icon="refresh" variant="primary" :loading="loading" @click="load" />
      </div>
    </div>

    <div v-if="error" class="panel">
      <div class="panel__inner error-panel">
        <AppIcon name="shield" :size="20" />
        <span>{{ error }}</span>
        <button type="button" class="link-reset" @click="load">重试</button>
      </div>
    </div>

    <template v-else>
      <div class="detail-grid">
        <section class="panel shop-card">
          <div class="panel__inner">
            <div class="shop-card__head">
              <div>
                <span class="eyebrow">SHOP PROFILE</span>
                <h2>{{ shop && shop.name }}</h2>
              </div>
              <span class="status-tag" :class="`status-tag--${shopStatusTone}`">{{ shopStatusLabel }}</span>
            </div>
            <dl class="shop-meta">
              <div><dt>分类</dt><dd>{{ shop && shop.categoryName || '未分类' }}</dd></div>
              <div><dt>位置</dt><dd>{{ shop && shop.location || '未填写' }}</dd></div>
              <div><dt>营业时间</dt><dd>{{ shop && shop.businessHours || '未填写' }}</dd></div>
              <div><dt>提交人</dt><dd>{{ shop && shop.submitterName }}</dd></div>
              <div><dt>来源</dt><dd>{{ shop && shop.source === 'user' ? '用户提交' : '管理端创建' }}</dd></div>
              <div><dt>提交时间</dt><dd class="num">{{ formatTime(shop && shop.createdAt) }}</dd></div>
            </dl>
            <p v-if="shop && shop.description" class="shop-desc">{{ shop.description }}</p>
            <div v-if="shop && shop.tags && shop.tags.length" class="tag-row">
              <span v-for="tag in shop.tags" :key="tag" class="tag-chip">{{ tag }}</span>
            </div>
            <div v-if="shop && shop.reviewNote" class="review-note">最近审核说明：{{ shop.reviewNote }}</div>
          </div>
        </section>

        <section class="panel price-card">
          <div class="panel__inner">
            <div class="shop-card__head">
              <div>
                <span class="eyebrow">OFFICIAL AVG PRICE</span>
                <h2>正式人均 ¥{{ formatAmount(shop && shop.price) }}</h2>
              </div>
              <span class="status-tag">管理员确认</span>
            </div>
            <p class="price-hint">
              正式人均只由管理员逐条确认，不会自动采用建议平均值。
              <template v-if="priceSummary.differs && priceSummary.count">当前正式人均不在本批建议区间内，请重点核对。</template>
            </p>
            <div class="price-stats">
              <div><span>建议条数</span><strong class="num">{{ priceSummary.count }}</strong></div>
              <div><span>金额区间</span><strong class="num">{{ priceRangeText }}</strong></div>
              <div><span>最近提交</span><strong class="num">{{ priceSummary.latestAt ? formatTime(priceSummary.latestAt) : '—' }}</strong></div>
              <div><span>凭证数量</span><strong class="num">{{ priceSummary.evidenceCount }}</strong></div>
            </div>
          </div>
        </section>
      </div>

      <section class="panel">
        <div class="panel__inner">
          <div class="section-head">
            <div>
              <span class="eyebrow">PRICE SUGGESTIONS</span>
              <h2>待审核人均建议（合并展示）</h2>
            </div>
            <span class="muted">同一店铺多条建议合并统计，逐条确认正式人均</span>
          </div>
          <div v-if="!pricePending.length" class="empty-line">暂无待审核人均建议</div>
          <div v-else class="suggest-list">
            <article v-for="item in pricePending" :key="item.id" class="suggest-row">
              <div class="suggest-row__main">
                <strong class="num">¥{{ formatAmount(item.amount) }}</strong>
                <span class="muted">{{ item.submitterName }} · {{ formatTime(item.createdAt) }}</span>
                <span v-if="item.note" class="suggest-row__note">{{ item.note }}</span>
              </div>
              <div class="row-actions">
                <button type="button" class="row-btn is-ok" @click="act('price', item.id, 'approve', '确认采用该人均')">通过</button>
                <button type="button" class="row-btn" @click="openReject('price', item.id)">驳回</button>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel__inner">
          <div class="section-head">
            <div>
              <span class="eyebrow">DISHES</span>
              <h2>推荐菜</h2>
            </div>
            <span class="muted">前台只展示已通过的推荐菜</span>
          </div>
          <div class="split">
            <div>
              <h3 class="sub-title">待审核（{{ dishPending.length }}）</h3>
              <div v-if="!dishPending.length" class="empty-line">暂无待审核推荐菜</div>
              <article v-for="item in dishPending" :key="item.id" class="suggest-row">
                <div class="suggest-row__main">
                  <strong>{{ item.name }}</strong>
                  <span class="muted">{{ item.price === null ? '未填写价格' : `¥${formatAmount(item.price)}` }} · {{ item.submitterName }} · {{ formatTime(item.createdAt) }}</span>
                  <span v-if="item.note" class="suggest-row__note">{{ item.note }}</span>
                </div>
                <div class="row-actions">
                  <button type="button" class="row-btn is-ok" @click="act('dish', item.id, 'approve')">通过</button>
                  <button type="button" class="row-btn" @click="openReject('dish', item.id)">驳回</button>
                </div>
              </article>
            </div>
            <div>
              <h3 class="sub-title">已通过（{{ dishApproved.length }}）</h3>
              <div v-if="!dishApproved.length" class="empty-line">暂无已通过推荐菜</div>
              <div v-for="dish in dishApproved" :key="dish.id" class="dish-chip">
                <span>{{ dish.name }}</span>
                <span class="num">¥{{ formatAmount(dish.price) }}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel__inner">
          <div class="section-head">
            <div>
              <span class="eyebrow">SHOP EDITS</span>
              <h2>店铺修改申请（{{ editRequests.length }}）</h2>
            </div>
            <span class="muted">通过后仅更新名称 / 位置 / 人均 / 营业时间 / 简介 / 标签</span>
          </div>
          <div v-if="!editRequests.length" class="empty-line">暂无待审核修改申请</div>
          <article v-for="item in editRequests" :key="item.id" class="suggest-row">
            <div class="suggest-row__main">
              <strong>{{ item.submitterName }} 提交的修改</strong>
              <span class="muted">{{ formatTime(item.createdAt) }}</span>
              <ul class="payload-list">
                <li v-for="(value, key) in item.payload" :key="key">
                  <span>{{ fieldLabel(key) }}</span>
                  <strong>{{ formatValue(value) }}</strong>
                </li>
              </ul>
              <span v-if="item.note" class="suggest-row__note">{{ item.note }}</span>
            </div>
            <div class="row-actions">
              <button type="button" class="row-btn is-ok" @click="act('shop_edit', item.id, 'approve')">通过</button>
              <button type="button" class="row-btn" @click="openReject('shop_edit', item.id)">驳回</button>
            </div>
          </article>
        </div>
      </section>

      <div class="detail-grid">
        <section class="panel">
          <div class="panel__inner">
            <div class="section-head">
              <div>
                <span class="eyebrow">REPORTS &amp; APPEALS</span>
                <h2>相关举报与评价申诉</h2>
              </div>
            </div>
            <div v-if="!reports.length && !appeals.length" class="empty-line">暂无待处理举报或申诉</div>
            <article v-for="item in reports" :key="`report-${item.id}`" class="suggest-row">
              <div class="suggest-row__main">
                <strong>评价举报 #{{ item.id }}</strong>
                <span class="muted">{{ item.reporterName }} · {{ formatTime(item.createdAt) }}</span>
                <span class="suggest-row__note">{{ item.reason }}</span>
              </div>
              <div class="row-actions">
                <button type="button" class="row-btn is-ok" @click="act('report', item.id, 'approve')">处理</button>
                <button type="button" class="row-btn" @click="openReject('report', item.id)">驳回</button>
              </div>
            </article>
            <article v-for="item in appeals" :key="`appeal-${item.id}`" class="suggest-row">
              <div class="suggest-row__main">
                <strong>评价申诉 #{{ item.id }}</strong>
                <span class="muted">{{ item.submitterName }} · {{ formatTime(item.createdAt) }}</span>
                <span class="suggest-row__note">{{ item.reason }}</span>
              </div>
              <div class="row-actions">
                <button type="button" class="row-btn is-ok" @click="act('appeal', item.id, 'approve')">申诉通过</button>
                <button type="button" class="row-btn" @click="openReject('appeal', item.id)">驳回</button>
              </div>
            </article>
          </div>
        </section>

        <section class="panel">
          <div class="panel__inner">
            <div class="section-head">
              <div>
                <span class="eyebrow">HISTORY</span>
                <h2>审核历史</h2>
              </div>
            </div>
            <div v-if="!history.length" class="empty-line">暂无审核记录</div>
            <ul class="history-list">
              <li v-for="item in history" :key="`${item.source}-${item.id}`">
                <span class="history-list__dot" />
                <div>
                  <strong>{{ historyActionLabel(item) }}</strong>
                  <span class="muted">{{ item.operatorName || '系统' }} · {{ formatTime(item.createdAt) }}</span>
                  <span v-if="item.reason" class="history-list__reason">{{ item.reason }}</span>
                </div>
              </li>
            </ul>
          </div>
        </section>
      </div>
    </template>

    <el-dialog v-model="rejectVisible" title="填写驳回原因" width="460px" align-center>
      <div class="reason-panel">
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
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import { actReviewItem, fetchRejectReasons, fetchReviewShop } from '../api/review.js'

const route = useRoute()
const router = useRouter()
const shopId = Number(route.params.id)
const loading = ref(false)
const acting = ref(false)
const error = ref('')
const shop = ref(null)
const dishPending = ref([])
const dishApproved = ref([])
const pricePending = ref([])
const editRequests = ref([])
const reports = ref([])
const appeals = ref([])
const history = ref([])
const priceSummary = reactive({
  count: 0,
  min: null,
  max: null,
  average: null,
  latestAt: null,
  evidenceCount: 0,
  officialPrice: 0,
  differs: false
})

const rejectVisible = ref(false)
const rejectReason = ref('')
const rejectReasons = ref([])
const rejectTarget = ref(null)

const shopStatusLabel = computed(() => {
  const map = { pending: '待审核', published: '已上架', rejected: '已驳回', offline: '已下架' }
  return map[shop.value && shop.value.status] || '未知状态'
})

const shopStatusTone = computed(() => {
  const status = shop.value && shop.value.status
  if (status === 'published') return 'approved'
  if (status === 'rejected' || status === 'offline') return 'rejected'
  return 'pending'
})

const priceRangeText = computed(() => {
  if (!priceSummary.count) return '—'
  return `¥${formatAmount(priceSummary.min)} – ¥${formatAmount(priceSummary.max)}`
})

function formatAmount(value) {
  if (value === null || value === undefined || value === '') return '—'
  const num = Number(value)
  return Number.isFinite(num) ? num.toFixed(2) : '—'
}

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function fieldLabel(key) {
  const map = {
    name: '名称',
    location: '位置',
    price: '人均',
    business_hours: '营业时间',
    description: '简介',
    tags: '标签'
  }
  return map[key] || key
}

function formatValue(value) {
  if (Array.isArray(value)) return value.join('、')
  if (value === null || value === undefined) return '—'
  return String(value)
}

function historyActionLabel(item) {
  if (item.source === 'shop_review') {
    return item.status === 'approved' ? '店铺审核通过' : '店铺审核驳回'
  }
  const map = {
    review_shop_approve: '店铺审核通过',
    review_shop_reject: '店铺审核驳回',
    review_shop_hide: '店铺下架',
    post_approve: '帖子审核通过',
    post_reject: '帖子审核驳回'
  }
  return map[item.status] || item.status
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await fetchReviewShop(shopId)
    shop.value = data.shop
    dishPending.value = data.dishPending || []
    dishApproved.value = data.dishApproved || []
    pricePending.value = data.pricePending || []
    editRequests.value = data.editRequests || []
    reports.value = data.reports || []
    appeals.value = data.appeals || []
    history.value = data.history || []
    Object.assign(priceSummary, data.priceSummary || {})
  } catch (err) {
    error.value = (err && err.message) || '店铺审核信息加载失败'
  } finally {
    loading.value = false
  }
}

async function act(type, id, action, reason = '') {
  if (acting.value) return
  if (action === 'delete') {
    const confirmed = await ElMessageBox.confirm(
      '删除后该记录将从审核队列移除（保留原始数据，不物理删除），影响范围：1 条记录。',
      '确认删除',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    ).catch(() => false)
    if (!confirmed) return
  }
  acting.value = true
  try {
    await actReviewItem(type, id, { action, reason })
    ElMessage.success('已处理')
    await load()
  } catch (err) {
    // 错误提示由请求拦截器统一处理
  } finally {
    acting.value = false
  }
}

function openReject(type, id) {
  rejectTarget.value = { type, id }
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
    await actReviewItem(rejectTarget.value.type, rejectTarget.value.id, { action: 'reject', reason })
    ElMessage.success('已驳回')
    rejectVisible.value = false
    await load()
  } catch (err) {
    // ignore
  } finally {
    acting.value = false
  }
}

onMounted(async () => {
  await load()
  try {
    rejectReasons.value = await fetchRejectReasons()
  } catch (err) {
    rejectReasons.value = []
  }
})
</script>

<style scoped>
.shop-review-detail {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.detail-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 16px;
}

.shop-card__head,
.section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.shop-card__head h2,
.section-head h2 {
  margin: 4px 0 0;
  font-family: var(--cf-font-serif, 'Noto Serif SC', serif);
  font-size: 20px;
  color: var(--cf-ink);
}

.shop-meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 18px;
  margin: 16px 0 0;
}

.shop-meta dt {
  font-size: 11px;
  color: var(--cf-ink-3);
}

.shop-meta dd {
  margin: 3px 0 0;
  font-size: 13px;
  color: var(--cf-ink);
}

.shop-desc {
  margin: 14px 0 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--cf-ink-2);
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
}

.tag-chip {
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(42, 36, 32, 0.06);
  font-size: 12px;
  color: var(--cf-ink-2);
}

.review-note {
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(176, 123, 34, 0.1);
  font-size: 12px;
  color: #8a5c12;
}

.price-hint {
  margin: 12px 0 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--cf-ink-3);
}

.price-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
}

.price-stats span {
  display: block;
  font-size: 11px;
  color: var(--cf-ink-3);
}

.price-stats strong {
  display: block;
  margin-top: 3px;
  font-size: 16px;
  color: var(--cf-ink);
}

.suggest-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.suggest-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid rgba(42, 36, 32, 0.08);
  background: rgba(255, 253, 248, 0.7);
}

.suggest-row__main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.suggest-row__main strong {
  font-size: 14px;
  color: var(--cf-ink);
}

.suggest-row__note {
  font-size: 12px;
  color: var(--cf-ink-2);
  word-break: break-word;
}

.muted {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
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

.split {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 18px;
  margin-top: 12px;
}

.sub-title {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--cf-ink-2);
}

.dish-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  margin-bottom: 6px;
  border-radius: 12px;
  background: rgba(42, 36, 32, 0.04);
  font-size: 13px;
  color: var(--cf-ink);
}

.empty-line {
  padding: 14px 0;
  font-size: 12px;
  color: var(--cf-ink-3);
}

.payload-list {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}

.payload-list li {
  display: flex;
  gap: 8px;
  font-size: 12px;
  color: var(--cf-ink-3);
}

.payload-list strong {
  font-size: 12px;
  color: var(--cf-ink);
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
}

.history-list li {
  display: flex;
  gap: 10px;
}

.history-list__dot {
  width: 8px;
  height: 8px;
  margin-top: 6px;
  border-radius: 50%;
  background: rgba(181, 70, 44, 0.5);
  flex-shrink: 0;
}

.history-list strong {
  display: block;
  font-size: 13px;
  color: var(--cf-ink);
}

.history-list__reason {
  display: block;
  font-size: 12px;
  color: var(--cf-ink-3);
}

.status-tag {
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

.status-tag--pending {
  background: rgba(176, 123, 34, 0.12);
  color: #8a5c12;
}

.status-tag--approved {
  background: rgba(95, 107, 58, 0.14);
  color: var(--cf-olive, #5f6b3a);
}

.status-tag--rejected {
  background: rgba(142, 42, 32, 0.12);
  color: #8e2a20;
}

.error-panel {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: var(--cf-ink-2);
}

.link-reset {
  border: none;
  background: none;
  color: var(--cf-terracotta, #b5462c);
  font-size: 12px;
  cursor: pointer;
  padding: 0;
}

.reason-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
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
  .detail-grid,
  .split {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
