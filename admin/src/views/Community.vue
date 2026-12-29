<template>
  <div class="community-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">COMMUNITY</div>
        <h1>评价与投票</h1>
        <p>查看用户提交的店铺评价并隐藏、回复或删除；查看各店铺每日人气投票统计。只有展示中的评价与已上架店铺会出现在用户端。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新数据" icon="refresh" variant="ghost" :loading="refreshing" @click="refreshAll" />
      </div>
    </div>

    <div class="community-tabs">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        class="community-tab"
        :class="{ 'is-active': activeTab === tab.value }"
        @click="switchTab(tab.value)"
      >
        <AppIcon :name="tab.icon" :size="15" />
        <span>{{ tab.label }}</span>
        <span class="community-tab__count num">{{ counts[tab.countKey] }}</span>
      </button>
    </div>

    <!-- ── 评价管理 ── -->
    <div v-show="activeTab === 'reviews'" class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-input
              v-model="reviewFilters.keyword"
              class="toolbar__search"
              placeholder="搜索评价内容 / 昵称 / 店铺"
              clearable
              @keyup.enter="applyReviewSearch"
              @clear="applyReviewSearch"
            >
              <template #prefix>
                <AppIcon name="search" :size="16" />
              </template>
            </el-input>

            <el-select
              v-model="reviewFilters.status"
              placeholder="全部状态"
              clearable
              style="width: 132px"
              @change="applyReviewSearch"
            >
              <el-option label="展示中" value="published" />
              <el-option label="已隐藏" value="hidden" />
            </el-select>

            <el-select
              v-model="reviewFilters.rating"
              placeholder="全部评分"
              clearable
              style="width: 118px"
              @change="applyReviewSearch"
            >
              <el-option v-for="score in [5, 4, 3, 2, 1]" :key="score" :label="`${score} 星`" :value="score" />
            </el-select>

            <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="applyReviewSearch" />
            <button v-if="hasReviewFilter" type="button" class="link-reset" @click="resetReviewFilters">重置筛选</button>
          </div>
          <span class="toolbar__count num">共 {{ reviewTotal }} 条评价</span>
        </div>

        <div class="panel-body">
          <el-table
            v-loading="reviewsLoading"
            :data="reviewList"
            row-key="id"
            style="width: 100%"
            :header-cell-style="{ padding: '10px 0' }"
            :cell-style="{ padding: '12px 0' }"
          >
            <el-table-column label="评价" min-width="260">
              <template #default="{ row }">
                <div class="review-cell">
                  <span class="review-cell__content" :title="row.content">{{ row.content }}</span>
                  <span v-if="row.reply" class="review-cell__reply">
                    <AppIcon name="chat" :size="12" />
                    <span :title="row.reply">{{ row.reply }}</span>
                  </span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="店铺" min-width="140">
              <template #default="{ row }">
                <div class="shop-cell">
                  <strong>{{ row.shop?.name || '店铺已删除' }}</strong>
                  <span>{{ row.shop?.categoryName || '未分类' }}</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="评分" width="90">
              <template #default="{ row }">
                <span class="score num">
                  <AppIcon name="star" :size="13" />
                  {{ Number(row.rating).toFixed(1) }}
                </span>
              </template>
            </el-table-column>

            <el-table-column label="用户" width="98">
              <template #default="{ row }">
                <div class="user-cell">
                  <strong>{{ row.nickname || '未设置昵称' }}</strong>
                  <span class="num" :title="row.deviceId">{{ row.deviceId }}</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="状态" width="104">
              <template #default="{ row }">
                <span class="status-tag" :class="row.status === 'published' ? 'status-tag--published' : 'status-tag--offline'">
                  {{ reviewStatusLabel(row.status) }}
                </span>
              </template>
            </el-table-column>

            <el-table-column label="提交时间" width="142">
              <template #default="{ row }">
                <span class="time-cell num">{{ formatTime(row.createdAt) }}</span>
              </template>
            </el-table-column>

            <el-table-column label="操作" width="200" fixed="right">
              <template #default="{ row }">
                <div class="row-actions row-actions--review">
                  <button type="button" class="act" @click="openReply(row)">回复</button>
                  <button
                    v-if="row.status === 'published'"
                    type="button"
                    class="act act--soft"
                    @click="toggleReviewStatus(row)"
                  >隐藏</button>
                  <button v-else type="button" class="act act--ok" @click="toggleReviewStatus(row)">恢复</button>
                  <button type="button" class="act act--danger" @click="removeReview(row)">删除</button>
                </div>
              </template>
            </el-table-column>

            <template #empty>
              <div class="empty-tip">
                {{ hasReviewFilter ? '没有符合条件的评价，试试调整筛选条件。' : '还没有用户评价。' }}
              </div>
            </template>
          </el-table>

          <el-pagination
            v-if="reviewTotal > reviewPageSize"
            background
            layout="total, prev, pager, next"
            :total="reviewTotal"
            :page-size="reviewPageSize"
            :current-page="reviewPage"
            @current-change="onReviewPageChange"
          />
        </div>
      </div>
    </div>

    <!-- ── 投票统计 ── -->
    <template v-if="activeTab === 'votes'">
      <section class="vote-summary">
        <div class="vote-summary__card panel">
          <div class="vote-summary__inner panel__inner">
            <div class="vote-summary__head">
              <span class="vote-summary__icon vote-summary__icon--clay"><AppIcon name="thumbUp" :size="17" /></span>
              <span class="vote-summary__label">累计票数</span>
            </div>
            <div class="vote-summary__value num">{{ voteSummary.totalVotes }}</div>
            <div class="vote-summary__hint">全部历史投票记录</div>
          </div>
        </div>
        <div class="vote-summary__card panel">
          <div class="vote-summary__inner panel__inner">
            <div class="vote-summary__head">
              <span class="vote-summary__icon vote-summary__icon--amber"><AppIcon name="clock" :size="17" /></span>
              <span class="vote-summary__label">今日票数</span>
            </div>
            <div class="vote-summary__value num">{{ voteSummary.todayVotes }}</div>
            <div class="vote-summary__hint">统计日期 {{ voteSummary.today || '—' }}（Asia/Shanghai）</div>
          </div>
        </div>
        <div class="vote-summary__card panel">
          <div class="vote-summary__inner panel__inner">
            <div class="vote-summary__head">
              <span class="vote-summary__icon vote-summary__icon--olive"><AppIcon name="shop" :size="17" /></span>
              <span class="vote-summary__label">有票店铺</span>
            </div>
            <div class="vote-summary__value num">{{ voteSummary.votedShops }}</div>
            <div class="vote-summary__hint">共 {{ voteSummary.shopCount }} 家店铺</div>
          </div>
        </div>
      </section>

      <div class="panel">
        <div class="panel__inner">
          <div class="toolbar">
            <div class="toolbar__filters">
              <el-input
                v-model="voteKeyword"
                class="toolbar__search"
                placeholder="搜索店铺名称"
                clearable
                @keyup.enter="applyVoteSearch"
                @clear="applyVoteSearch"
              >
                <template #prefix>
                  <AppIcon name="search" :size="16" />
                </template>
              </el-input>
              <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="applyVoteSearch" />
              <button v-if="hasVoteFilter" type="button" class="link-reset" @click="resetVoteSearch">重置筛选</button>
            </div>
            <span class="toolbar__count num">共 {{ voteList.length }} 家店铺</span>
          </div>

          <div class="panel-body">
            <el-table
              v-loading="votesLoading"
              :data="voteList"
              row-key="shopId"
              style="width: 100%"
              :header-cell-style="{ padding: '10px 0' }"
              :cell-style="{ padding: '12px 0' }"
            >
              <el-table-column label="排名" width="76">
                <template #default="{ row }">
                  <span class="rank-cell num">{{ String(row.rank).padStart(2, '0') }}</span>
                </template>
              </el-table-column>

              <el-table-column label="店铺" min-width="240">
                <template #default="{ row }">
                  <div class="shop-cell">
                    <strong>{{ row.shopName }}</strong>
                    <span>{{ row.categoryName || '未分类' }}</span>
                  </div>
                </template>
              </el-table-column>

              <el-table-column label="店铺状态" width="104">
                <template #default="{ row }">
                  <span class="status-tag" :class="`status-tag--${row.shopStatus}`">{{ shopStatusLabel(row.shopStatus) }}</span>
                </template>
              </el-table-column>

              <el-table-column label="今日票数" width="110">
                <template #default="{ row }">
                  <span class="num vote-count">{{ row.todayVotes }}</span>
                </template>
              </el-table-column>

              <el-table-column label="累计票数" width="110">
                <template #default="{ row }">
                  <span class="num vote-count vote-count--strong">{{ row.totalVotes }}</span>
                </template>
              </el-table-column>

              <template #empty>
                <div class="empty-tip">
                  {{ hasVoteFilter ? '没有匹配的店铺，试试其他关键词。' : '暂无店铺数据。' }}
                </div>
              </template>
            </el-table>
          </div>
        </div>
      </div>
    </template>

    <!-- 回复评价 -->
    <el-dialog
      v-model="replyVisible"
      title="回复评价"
      width="min(500px, 94vw)"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <div v-if="replyTarget" class="reply-dialog">
        <div class="reply-dialog__quote">
          <div class="reply-dialog__meta">
            <strong>{{ replyTarget.shop?.name || '店铺' }}</strong>
            <span>· {{ replyTarget.nickname || '未设置昵称' }} · {{ Number(replyTarget.rating).toFixed(1) }} 星</span>
          </div>
          <p>{{ replyTarget.content }}</p>
        </div>
        <el-form label-position="top">
          <el-form-item label="管理员回复（最多 300 字，留空保存表示清除回复）">
            <el-input
              v-model="replyText"
              type="textarea"
              :rows="4"
              maxlength="300"
              show-word-limit
              placeholder="例如：感谢支持，欢迎常来！"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="dialog-footer">
          <CfButton label="取消" icon="close" variant="ghost" @click="replyVisible = false" />
          <CfButton label="保存回复" icon="check" variant="primary" :loading="replying" @click="confirmReply" />
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import {
  deleteReview,
  fetchVoteStats,
  listReviews,
  replyReview,
  updateReviewStatus
} from '../api/community.js'

const activeTab = ref('reviews')
const refreshing = ref(false)

const tabs = [
  { value: 'reviews', label: '评价管理', icon: 'chat', countKey: 'reviews' },
  { value: 'votes', label: '投票统计', icon: 'thumbUp', countKey: 'votes' }
]

const counts = reactive({ reviews: 0, hidden: 0, votes: 0 })

/* ── 评价管理 ── */
const reviewsLoading = ref(false)
const reviewList = ref([])
const reviewTotal = ref(0)
const reviewPage = ref(1)
const reviewPageSize = ref(10)
const reviewFilters = reactive({ status: '', rating: '', keyword: '' })
const hasReviewFilter = computed(() =>
  Boolean(String(reviewFilters.keyword || '').trim() || reviewFilters.status || reviewFilters.rating)
)

const replyVisible = ref(false)
const replyTarget = ref(null)
const replyText = ref('')
const replying = ref(false)

/* ── 投票统计 ── */
const votesLoading = ref(false)
const voteList = ref([])
const voteKeyword = ref('')
const appliedVoteKeyword = ref('')
const hasVoteFilter = computed(() => Boolean(appliedVoteKeyword.value))
const voteSummary = reactive({ totalVotes: 0, todayVotes: 0, shopCount: 0, votedShops: 0, today: '' })

function reviewStatusLabel(status) {
  return { published: '展示中', hidden: '已隐藏' }[status] || status
}

function shopStatusLabel(status) {
  return { published: '已通过', pending: '待审核', rejected: '已驳回', offline: '已下架' }[status] || status
}

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function loadReviewCounts() {
  try {
    const [all, hidden, votes] = await Promise.all([
      listReviews({ page: 1, pageSize: 1 }),
      listReviews({ page: 1, pageSize: 1, status: 'hidden' }),
      fetchVoteStats()
    ])
    counts.reviews = all.total || 0
    counts.hidden = hidden.total || 0
    counts.votes = votes.totalVotes || 0
  } catch {
    // 拦截器已提示
  }
}

async function loadReviews() {
  reviewsLoading.value = true
  try {
    const params = { page: reviewPage.value, pageSize: reviewPageSize.value }
    if (reviewFilters.status) params.status = reviewFilters.status
    if (reviewFilters.rating) params.rating = Number(reviewFilters.rating)
    const keyword = String(reviewFilters.keyword || '').trim()
    if (keyword) params.keyword = keyword
    const data = await listReviews(params)
    reviewList.value = data.list || []
    reviewTotal.value = data.total || 0
  } catch {
    reviewList.value = []
    reviewTotal.value = 0
  } finally {
    reviewsLoading.value = false
  }
}

function applyReviewSearch() {
  reviewPage.value = 1
  loadReviews()
}

function resetReviewFilters() {
  reviewFilters.keyword = ''
  reviewFilters.status = ''
  reviewFilters.rating = ''
  applyReviewSearch()
}

function onReviewPageChange(page) {
  reviewPage.value = page
  loadReviews()
}

function openReply(row) {
  replyTarget.value = row
  replyText.value = row.reply || ''
  replyVisible.value = true
}

async function confirmReply() {
  if (replying.value || !replyTarget.value) return
  const text = String(replyText.value || '').trim()
  if (text.length > 300) {
    ElMessage.error('回复内容最多 300 个字')
    return
  }
  replying.value = true
  try {
    await replyReview(replyTarget.value.id, text)
    ElMessage.success(text ? '回复已保存' : '回复已清除')
    replyVisible.value = false
    await Promise.all([loadReviews(), loadReviewCounts()])
  } catch {
    // 拦截器已提示
  } finally {
    replying.value = false
  }
}

async function toggleReviewStatus(row) {
  const nextStatus = row.status === 'published' ? 'hidden' : 'published'
  try {
    await updateReviewStatus(row.id, nextStatus)
    ElMessage.success(nextStatus === 'hidden' ? '评价已隐藏，用户端不再展示' : '评价已恢复展示')
    await Promise.all([loadReviews(), loadReviewCounts()])
  } catch {
    // 拦截器已提示
  }
}

async function removeReview(row) {
  try {
    await ElMessageBox.confirm(
      `删除「${row.nickname || '未设置昵称'}」的这条评价后不可恢复，确定删除吗？`,
      '删除评价',
      {
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        type: 'error',
        confirmButtonClass: 'el-button--danger'
      }
    )
  } catch {
    return
  }
  try {
    await deleteReview(row.id)
    ElMessage.success('评价已删除')
    if (reviewList.value.length === 1 && reviewPage.value > 1) reviewPage.value -= 1
    await Promise.all([loadReviews(), loadReviewCounts()])
  } catch {
    // 拦截器已提示
  }
}

/* ── 投票统计 ── */
async function loadVotes() {
  votesLoading.value = true
  try {
    const params = {}
    if (appliedVoteKeyword.value) params.keyword = appliedVoteKeyword.value
    const data = await fetchVoteStats(params)
    voteList.value = data.list || []
    voteSummary.totalVotes = data.totalVotes || 0
    voteSummary.todayVotes = data.todayVotes || 0
    voteSummary.shopCount = data.shopCount || 0
    voteSummary.votedShops = data.votedShops || 0
    voteSummary.today = data.today || ''
    counts.votes = data.totalVotes || 0
  } catch {
    voteList.value = []
  } finally {
    votesLoading.value = false
  }
}

function applyVoteSearch() {
  appliedVoteKeyword.value = String(voteKeyword.value || '').trim()
  loadVotes()
}

function resetVoteSearch() {
  voteKeyword.value = ''
  appliedVoteKeyword.value = ''
  loadVotes()
}

function switchTab(tab) {
  if (activeTab.value === tab) return
  activeTab.value = tab
  if (tab === 'votes') {
    loadVotes()
  } else {
    loadReviews()
  }
}

async function refreshAll() {
  if (refreshing.value) return
  refreshing.value = true
  try {
    await Promise.all([
      activeTab.value === 'votes' ? loadVotes() : loadReviews(),
      loadReviewCounts()
    ])
  } finally {
    refreshing.value = false
  }
}

onMounted(async () => {
  await Promise.all([loadReviews(), loadReviewCounts()])
})
</script>

<style scoped>
.community-tabs {
  display: flex;
  gap: 10px;
  margin-bottom: 18px;
}

.community-tab {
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

.community-tab:hover {
  border-color: var(--cf-ink-3);
  color: var(--cf-ink);
}

.community-tab.is-active {
  background: var(--cf-ink);
  border-color: var(--cf-ink);
  color: #fffdf8;
}

.community-tab__count {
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

.community-tab.is-active .community-tab__count {
  background: rgba(255, 253, 248, 0.18);
  color: #fffdf8;
}

.toolbar__count {
  font-size: 12px;
  color: var(--cf-ink-3);
  white-space: nowrap;
}

.link-reset {
  border: 0;
  background: transparent;
  color: var(--cf-clay);
  font-size: 12px;
  cursor: pointer;
  padding: 4px 6px;
}

.link-reset:hover {
  text-decoration: underline;
}

.review-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.review-cell__content {
  font-size: 13px;
  color: var(--cf-ink);
  line-height: 1.55;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}

.review-cell__reply {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--cf-olive);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.review-cell__reply span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shop-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.shop-cell strong {
  font-weight: 600;
  font-size: 13px;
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

.score {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: var(--cf-amber);
}

.user-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.user-cell strong {
  font-size: 12px;
  font-weight: 500;
  color: var(--cf-ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-cell span {
  font-size: 10px;
  color: var(--cf-ink-4);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.time-cell {
  font-size: 12px;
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

.act--soft {
  border-color: var(--cf-amber);
  color: var(--cf-amber);
  background: var(--cf-amber-soft);
}

.act--soft:hover {
  color: #fffdf8;
  background: var(--cf-amber);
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

.vote-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 18px;
}

.vote-summary__inner {
  padding: 20px 22px;
}

.vote-summary__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.vote-summary__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
}

.vote-summary__icon--clay {
  background: var(--cf-clay-soft);
  color: var(--cf-clay);
}

.vote-summary__icon--amber {
  background: var(--cf-amber-soft);
  color: var(--cf-amber);
}

.vote-summary__icon--olive {
  background: var(--cf-olive-soft);
  color: var(--cf-olive);
}

.vote-summary__label {
  font-size: 13px;
  color: var(--cf-ink-2);
}

.vote-summary__value {
  margin-top: 10px;
  font-family: var(--cf-font-serif);
  font-size: 30px;
  line-height: 1.2;
  color: var(--cf-ink);
}

.vote-summary__hint {
  margin-top: 4px;
  font-size: 12px;
  color: var(--cf-ink-3);
}

.rank-cell {
  font-family: var(--cf-font-serif);
  font-size: 16px;
  color: var(--cf-ink-3);
}

.vote-count {
  font-size: 13px;
  color: var(--cf-ink-2);
}

.vote-count--strong {
  font-size: 15px;
  font-weight: 600;
  color: var(--cf-clay);
}

.reply-dialog__quote {
  margin-bottom: 16px;
  padding: 14px 16px;
  border-radius: var(--cf-radius-md);
  background: var(--cf-paper);
  border: 1px solid var(--cf-line);
}

.reply-dialog__meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--cf-ink-3);
  margin-bottom: 6px;
}

.reply-dialog__meta strong {
  color: var(--cf-ink);
  font-size: 13px;
}

.reply-dialog__quote p {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--cf-ink-2);
  white-space: pre-wrap;
  word-break: break-word;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 8px;
}

@media (max-width: 900px) {
  .vote-summary {
    grid-template-columns: 1fr;
  }
}
</style>
