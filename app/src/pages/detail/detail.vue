<template>
  <view class="page-detail">
    <cf-nav :back="true" active="" />

    <empty-state
      v-if="!shop && !loading"
      icon="search"
      title="店铺不存在或已下架"
      description="该店铺可能已下架或被移除，返回首页看看其他店铺"
      action-text="回到首页"
      @action="goHome"
    />

    <view v-else-if="!shop && loading" class="cf-container detail-loading">
      <text class="detail-loading__text">正在加载店铺信息…</text>
    </view>

    <template v-else>
      <!-- ── 标题区：非对称（左大字 + 右数据栏）── -->
      <view class="cf-container detail-head">
        <view class="detail-head__main">
          <text class="detail-head__name">{{ shop.name }}</text>
          <view v-if="shop.isVerifiedMerchant" class="detail-verified">
            <cf-icon name="shield" :size="14" color="#2563EB" />
            <text>已认证商家</text>
          </view>
          <view class="detail-head__meta">
            <view class="detail-head__meta-item">
              <cf-icon name="pin" :size="16" color="var(--cf-ink-3)" />
              <text>{{ shop.location }}</text>
            </view>
            <view v-if="shop.businessHours" class="detail-head__meta-item">
              <cf-icon name="clock" :size="16" color="var(--cf-ink-3)" />
              <text class="cf-num">{{ shop.businessHours }}</text>
            </view>
          </view>
        </view>

        <view class="detail-head__stats">
          <view class="stat">
            <text class="stat__value cf-num" :class="{ 'stat__value--text': !ratingCount }">{{ ratingStatText }}</text>
            <text class="stat__label">评分</text>
          </view>
          <view class="stat__divider" />
          <view class="stat">
            <text class="stat__value cf-num">¥{{ shop.price }}</text>
            <text class="stat__label">人均</text>
          </view>
          <view class="stat__divider" />
          <view class="stat">
            <text class="stat__value stat__value--text">{{ shop.status === 'offline' ? '已下架' : '已上架' }}</text>
            <text class="stat__label">状态</text>
          </view>
        </view>
      </view>

      <!-- ── 正文区：左主栏 + 右侧栏 ── -->
      <view class="cf-container cf-section detail-body">
        <view class="detail-body__main">
          <view class="panel">
            <view class="panel__bezel">
              <view class="panel__inner">
                <text class="panel__title">推荐菜</text>
                <view v-if="detailDishes.length" class="chip-list">
                  <view v-for="(dish, idx) in detailDishes" :key="idx" class="chip">
                    <text>{{ dish.name }}</text>
                    <text v-if="dish.price !== null" class="chip__price cf-num">¥{{ dish.price }}</text>
                  </view>
                </view>
                <text v-else class="panel__empty">暂无推荐菜</text>
              </view>
            </view>
          </view>

          <view class="panel">
            <view class="panel__bezel">
              <view class="panel__inner">
                <text class="panel__title">简介</text>
                <text class="panel__text">{{ shop.description || '这家店铺还没有简介' }}</text>
              </view>
            </view>
          </view>
        </view>

        <view class="detail-body__side">
          <view class="panel vote-panel">
            <view class="panel__bezel">
              <view class="panel__inner">
                <text class="panel__title">人气投票</text>
                <text class="vote-panel__lead">每天可为喜欢的店铺投 1 票，次日可再次投票。</text>
                <view class="vote-panel__stats">
                  <view class="vote-stat">
                    <text class="vote-stat__value cf-num">{{ todayVoteCount }}</text>
                    <text class="vote-stat__label">今日票数</text>
                  </view>
                  <view class="vote-stat__divider" />
                  <view class="vote-stat">
                    <text class="vote-stat__value cf-num">{{ voteCount }}</text>
                    <text class="vote-stat__label">累计票数</text>
                  </view>
                </view>
                <view class="vote-panel__action">
                  <cf-button
                    :label="voting ? '处理中…' : hasVotedToday ? '今日已投 · 取消投票' : '为这家店投票'"
                    icon="star"
                    :variant="hasVotedToday ? 'ghost' : 'primary'"
                    size="md"
                    block
                    :disabled="voting"
                    @tap="onToggleVote"
                  />
                </view>
              </view>
            </view>
          </view>

          <view class="panel">
            <view class="panel__bezel">
              <view class="panel__inner">
                <text class="panel__title">标签</text>
                <view v-if="shop.tags && shop.tags.length" class="tag-list">
                  <text v-for="(tag, idx) in shop.tags" :key="idx" class="tag-list__item"># {{ tag }}</text>
                </view>
                <text v-else class="panel__empty">暂无标签</text>
              </view>
            </view>
          </view>

          <view class="panel">
            <view class="panel__bezel">
              <view class="panel__inner">
                <text class="panel__title">档案</text>
                <view class="info-row">
                  <text class="info-row__label">分类</text>
                  <text class="info-row__value">{{ shop.category }}</text>
                </view>
                <view class="info-row">
                  <text class="info-row__label">位置</text>
                  <text class="info-row__value">{{ shop.location }}</text>
                </view>
                <view class="info-row">
                  <text class="info-row__label">营业时间</text>
                  <text class="info-row__value cf-num">{{ shop.businessHours || '未提供' }}</text>
                </view>
                <view class="info-row">
                  <text class="info-row__label">更新时间</text>
                  <text class="info-row__value cf-num">{{ formatDateTime(shop.updatedAt) || '-' }}</text>
                </view>
              </view>
            </view>
          </view>
        </view>
      </view>

      <!-- ── 学生评分与平台测评 ── -->
      <view class="cf-container detail-reviews">
        <view class="panel">
          <view class="panel__bezel">
            <view class="panel__inner reviews-panel">
              <view class="reviews-head">
                <view class="reviews-head__main">
                  <text class="panel__title reviews-head__title">学生评分与评价</text>
                  <text class="reviews-head__sub">{{ reviewsHeadSub }}</text>
                </view>
                <view v-if="ratingCount" class="reviews-head__score">
                  <cf-icon name="star" :size="18" color="var(--cf-amber)" />
                  <text class="cf-num">{{ Number(ratingAvg).toFixed(2) }}</text>
                </view>
              </view>

              <!-- 评分汇总与星级分布 -->
              <view class="rating-summary">
                <view class="rating-summary__main">
                  <template v-if="ratingCount">
                    <text class="rating-summary__value cf-num">{{ Number(ratingAvg).toFixed(2) }}</text>
                    <text class="rating-summary__label">平均分 · {{ ratingCount }} 人评分</text>
                  </template>
                  <template v-else>
                    <text class="rating-summary__value rating-summary__value--empty">暂无评分</text>
                    <text class="rating-summary__label">还没有有效评分</text>
                  </template>
                  <view class="rating-summary__platform">
                    <text class="rating-summary__platform-label">平台测评（独立展示，不代表学生评分）</text>
                    <text v-if="platformRating.score !== null" class="cf-num rating-summary__platform-value">
                      {{ Number(platformRating.score).toFixed(2) }} 分（{{ platformRating.count }} 位管理员）
                    </text>
                    <text v-else class="rating-summary__platform-empty">暂无平台测评</text>
                    <text v-if="platformRating.comment" class="rating-summary__platform-comment">
                      {{ platformRating.comment }}
                    </text>
                  </view>
                </view>
                <view v-if="ratingCount" class="rating-distribution">
                  <view v-for="level in ratingLevels" :key="level" class="rating-distribution__row">
                    <text class="rating-distribution__level cf-num">{{ level }} 星</text>
                    <view class="rating-distribution__track">
                      <view
                        class="rating-distribution__bar"
                        :style="{ width: distributionPercent(level) + '%' }"
                      />
                    </view>
                    <text class="rating-distribution__count cf-num">{{ distribution[String(level)] || 0 }}</text>
                  </view>
                </view>
              </view>

              <!-- 写 / 改评分：Double-Bezel 评分卡片 + 即时反馈动效 -->
              <view
                class="rating-card"
                :class="{
                  'is-success': ratingSuccess && !ratingError,
                  'is-error': ratingShake,
                  'is-busy': submittingReview
                }"
              >
                <view class="rating-card__bezel">
                  <view class="rating-card__inner">
                    <view class="rating-card__head">
                      <view class="rating-card__head-copy">
                        <text class="rating-card__title">
                          {{ ratingCardTitle }}
                        </text>
                        <text class="rating-card__hint">{{ ratingCardHint }}</text>
                      </view>
                      <view class="rating-card__aside">
                        <view
                          class="rating-card__done"
                          :class="{ 'is-visible': ratingSuccess && !ratingError }"
                        >
                          <cf-icon name="check" :size="16" color="var(--cf-olive)" />
                        </view>
                        <view class="rating-card__counter" :class="{ 'is-set': form.score > 0 }">
                          <text class="rating-card__number cf-num">{{ displayedScore }}</text>
                          <text class="rating-card__unit">/ 5</text>
                        </view>
                      </view>
                    </view>

                    <view class="rating-card__stars" :class="{ 'is-locked': !canEditRating }">
                      <view
                        v-for="n in 5"
                        :key="n"
                        class="rating-star"
                        :class="{
                          'is-active': n <= form.score,
                          'is-dim': form.score > 0 && n > form.score,
                          'is-locked': !canEditRating,
                          'is-clicked': starPulse.active && starPulse.index === n,
                          'is-nudge':
                            starPulse.active && starPulse.repeat && starPulse.index === n
                        }"
                        @click="onStarClick(n)"
                      >
                        <cf-icon
                          name="star"
                          :size="30"
                          :color="n <= form.score ? 'var(--cf-amber)' : 'var(--cf-ink-4)'"
                        />
                      </view>
                    </view>

                    <view
                      class="rating-card__status"
                      :class="{
                        'is-error': !!ratingError,
                        'is-success': ratingSuccess && !ratingError
                      }"
                    >
                      <text class="rating-card__status-text">{{ ratingStatusText }}</text>
                    </view>

                    <view
                      class="rating-card__success-line"
                      :class="{ 'is-visible': ratingSuccess && !ratingError }"
                    />

                    <textarea
                      v-if="canEditRating && form.score > 0"
                      v-model="form.review"
                      class="cf-textarea rating-card__textarea"
                      maxlength="1000"
                      placeholder="填写文字评价（选填，可留空）"
                      :disabled="submittingReview"
                    />

                    <view v-else-if="hasSavedRating" class="rating-card__review-view">
                      <text v-if="savedReviewText" class="rating-card__review-text">{{ savedReviewText }}</text>
                      <text v-else class="rating-card__review-empty">未填写评价文字</text>
                    </view>

                    <view class="rating-card__foot">
                      <text v-if="canEditRating" class="rating-card__count cf-num">{{ form.review.length }}/1000</text>
                      <text v-else class="rating-card__count">已保存的评分与评价</text>
                      <view class="rating-card__actions">
                        <template v-if="hasSavedRating && !ratingEditing">
                          <cf-button
                            label="删除"
                            icon="trash"
                            variant="ghost"
                            size="sm"
                            :disabled="submittingReview"
                            @tap="onDeleteRating"
                          />
                          <cf-button
                            label="修改评分"
                            icon="edit"
                            variant="primary"
                            size="md"
                            :disabled="submittingReview"
                            @tap="startEditRating"
                          />
                        </template>
                        <template v-else>
                          <cf-button
                            v-if="hasSavedRating || ratingEditing"
                            label="取消"
                            icon="close"
                            variant="ghost"
                            size="sm"
                            :disabled="submittingReview"
                            @tap="cancelEditRating"
                          />
                          <cf-button
                            :label="submittingReview ? '提交中…' : hasSavedRating ? '保存' : '提交评分'"
                            icon="check"
                            variant="primary"
                            size="md"
                            :disabled="!canSaveRating"
                            @tap="onSubmitRating"
                          />
                        </template>
                      </view>
                    </view>

                    <text v-if="!loggedIn" class="rating-card__login-tip">登录后可提交评分</text>
                  </view>
                </view>
              </view>

              <!-- 评价列表：评分人数为 0 时不显示星级与评价内容 -->
              <template v-if="ratingCount">
              <view v-if="reviewsLoading && !reviews.length" class="reviews-state">
                <text>正在加载评价…</text>
              </view>
              <view v-else-if="reviewsFailed && !reviews.length" class="reviews-state">
                <text>评价加载失败，请检查网络后重试</text>
                <view class="reviews-state__action">
                  <cf-button label="重新加载" icon="refresh" variant="ghost" size="sm" @tap="retryReviews" />
                </view>
              </view>
              <view v-else-if="!reviews.length" class="reviews-state">
                <text>暂无评价</text>
              </view>
              <view v-else class="review-list">
                <view v-for="item in reviews" :key="item.id" class="review-item">
                  <view class="review-item__head">
                    <view class="review-item__avatar">
                      <text>{{ avatarText(item.userNickname) }}</text>
                    </view>
                    <view class="review-item__meta">
                      <text class="review-item__name">{{ item.userNickname || '未设置昵称' }}</text>
                      <view class="review-item__sub">
                        <view class="review-item__stars">
                          <view v-for="n in 5" :key="n" class="review-item__star">
                            <cf-icon
                              name="star"
                              :size="12"
                              :color="normalizeScore(item.score) >= n ? 'var(--cf-amber)' : 'var(--cf-ink-4)'"
                            />
                          </view>
                        </view>
                        <text class="review-item__score cf-num">{{ normalizeScore(item.score) }} 分</text>
                        <text class="review-item__time cf-num">{{ formatReviewTime(item.createdAt) }}</text>
                      </view>
                    </view>
                    <text
                      v-if="canReportRating(item)"
                      class="review-item__report"
                      @tap="openReportRating(item)"
                    >举报</text>
                  </view>
                  <text v-if="item.review" class="review-item__content">{{ item.review }}</text>
                </view>

                <view v-if="reviews.length < reviewTotal" class="review-list__more">
                  <cf-button
                    :label="reviewsLoadingMore ? '加载中…' : '加载更多评价（还有 ' + (reviewTotal - reviews.length) + ' 条）'"
                    icon="arrowDown"
                    variant="ghost"
                    size="sm"
                    :disabled="reviewsLoadingMore"
                    @tap="loadMoreReviews"
                  />
                </view>
              </view>
              </template>
            </view>
          </view>
        </view>
      </view>

      <!-- ── 行动区 ── -->
      <view class="cf-container detail-actions">
        <cf-button
          :label="shop.isFavorite ? '已收藏' : '收藏店铺'"
          icon="heart"
          :variant="shop.isFavorite ? 'olive' : 'primary'"
          size="lg"
          block
          @tap="onToggleFavorite"
        />
        <text class="detail-actions__note">
          {{ shop.isFavorite ? '已收入「我的收藏」，已登录时自动同步到云端' : '店铺信息与上下架由管理后台维护' }}
        </text>
        <view class="detail-claim-link" @click="goShopClaim">
          <cf-icon name="shop" :size="15" color="#2563EB" />
          <text>{{ shop.isVerifiedMerchant ? '已认证商家入口 · 维护店铺信息' : '申请认领这家店铺' }}</text>
        </view>
      </view>

      <!-- ── 评分举报弹层 ── -->
      <view v-if="reportVisible" class="report-modal" @click="closeReportRating">
        <view class="report-modal__panel" @click.stop>
          <text class="report-modal__title">举报该评分</text>
          <text class="report-modal__hint">管理员会核实并处理疑似恶意评分，请填写举报原因。</text>
          <textarea
            v-model="reportReason"
            class="cf-textarea report-modal__input"
            maxlength="500"
            placeholder="例如：虚假刷分、恶意低分、人身攻击…"
          />
          <view class="report-modal__actions">
            <cf-button label="取消" variant="ghost" size="sm" @tap="closeReportRating" />
            <cf-button
              :label="reportSubmitting ? '提交中…' : '提交举报'"
              variant="primary"
              size="sm"
              :disabled="reportSubmitting || !reportReason.trim()"
              @tap="onSubmitReportRating"
            />
          </view>
        </view>
      </view>
    </template>
  </view>
</template>

<script setup>
import { ref, computed, reactive, nextTick } from 'vue'
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfButton from '../../components/cf-button/cf-button.vue'
import EmptyState from '../../components/empty-state/empty-state.vue'
import { getShopById, isFavorite, upsertCachedShop } from '../../utils/storage.js'
import { toggleFavoriteSynced } from '../../utils/favorites.js'
import { fetchShopDetail } from '../../api/shop.js'
import { cancelVote, submitVote } from '../../api/community.js'
import { createReport } from '../../api/community-posts.js'
import {
  deleteShopRating,
  fetchPlatformRating,
  fetchRatingSummary,
  fetchShopRatings,
  submitShopRating,
  updateShopRating
} from '../../api/ratings.js'
import { getDeviceId } from '../../utils/device.js'
import { hasMyVoteToday, markMyVoteToday } from '../../utils/community.js'
import { formatDateTime } from '../../utils/format.js'
import { getCurrentUser, hasSession } from '../../utils/session.js'
import {
  consumePendingAction,
  getCurrentPageUrl,
  requireLogin
} from '../../utils/auth-guard.js'

const RATING_PAGE_SIZE = 5

const shopId = ref('')
const shop = ref(null)
const loading = ref(false)

/* ── 投票 ── */
const voting = ref(false)

/* ── 评分与评价（1–5 整数评分） ── */
const ratingLevels = [5, 4, 3, 2, 1]
const reviews = ref([])
const reviewsPage = ref(1)
const reviewTotal = ref(0)
const ratingAvg = ref(null)
const ratingCount = ref(0)
const distribution = ref({})
const currentUserRating = ref(null)
const platformRating = reactive({ score: null, count: 0, comment: '', ratings: [] })
const reviewsLoading = ref(false)
const reviewsLoadingMore = ref(false)
const reviewsFailed = ref(false)
const submittingReview = ref(false)
const ratingEditing = ref(false)
const loggedIn = ref(hasSession())
const currentUserId = ref((getCurrentUser() && getCurrentUser().id) || '')
const form = reactive({ score: 0, review: '' })
const displayedScore = ref(0)
const scoreCounting = ref(false)
const ratingSuccess = ref(false)
const ratingSuccessText = ref('评分已提交')
const ratingError = ref('')
const ratingShake = ref(false)
const starPulse = reactive({ index: 0, active: false, repeat: false })
let scoreTimer = null
let starTimer = null
let shakeTimer = null
const reportVisible = ref(false)
const reportRatingId = ref(null)
const reportReason = ref('')
const reportSubmitting = ref(false)
let reviewsInFlight = false

const detailDishes = computed(() => {
  const current = shop.value
  if (!current) return []
  if (Array.isArray(current.dishes) && current.dishes.length) {
    return current.dishes.map((dish) => ({ name: dish.name, price: dish.price }))
  }
  return (current.recommendedDishes || []).map((name) => ({ name, price: null }))
})

const voteCount = computed(() => Number((shop.value && shop.value.voteCount) || 0))
const todayVoteCount = computed(() => Number((shop.value && shop.value.todayVoteCount) || 0))
const hasVotedToday = computed(() => {
  if (shop.value && shop.value.hasVotedToday === true) return true
  return hasMyVoteToday(shopId.value)
})
const ratingStatusText = computed(() => {
  if (ratingError.value) return ratingError.value
  if (ratingSuccess.value) return ratingSuccessText.value
  if (hasSavedRating.value && !ratingEditing.value) {
    return '已提交评分，点击「修改评分」可调整星级与评价'
  }
  if (Number(form.score) > 0) return `已选择 ${form.score} 星，点击「${hasSavedRating.value ? '保存' : '提交评分'}」生效`
  return '选择 1–5 星后，评价文字可填可不填'
})

const hasSavedRating = computed(() => Boolean(currentUserRating.value && currentUserRating.value.id))
/** 星级是否可操作：首次评分或点击「修改评分」进入编辑态 */
const canEditRating = computed(() => ratingEditing.value || !hasSavedRating.value)
const canSaveRating = computed(
  () => !submittingReview.value && Number.isInteger(Number(form.score)) && Number(form.score) >= 1
)
const savedReviewText = computed(() => String((currentUserRating.value && currentUserRating.value.review) || '').trim())
const ratingCardTitle = computed(() => {
  if (!hasSavedRating.value) return '写评分与评价'
  return ratingEditing.value ? '修改我的评分与评价' : '我的评分与评价'
})
const ratingCardHint = computed(() => {
  if (!hasSavedRating.value) return '点击星星选择评分，再点击「提交评分」'
  return ratingEditing.value ? '可只改星级、只改评价，或两者都改' : '已保存，点击「修改评分」进入编辑'
})

const ratingStatText = computed(() => {
  if (ratingCount.value > 0 && ratingAvg.value !== null && Number.isFinite(Number(ratingAvg.value))) {
    return Number(ratingAvg.value).toFixed(1)
  }
  return '暂无评分'
})

function requireNicknameBeforeAction(contentText) {
  const user = getCurrentUser()
  if (user && String(user.nickname || '').trim()) return true
  uni.showModal({
    title: '请先完善资料',
    content: contentText || '操作前请先在个人资料中设置昵称',
    confirmText: '去完善',
    success: (res) => {
      if (res.confirm) uni.navigateTo({ url: '/pages/profile/index' })
    }
  })
  return false
}
/** 评价区头部副标题：加载中 / 失败 / 空态不误显示「还没有评价」 */
const reviewsHeadSub = computed(() => {
  if (ratingCount.value) {
    const avgText = ratingAvg.value !== null && Number.isFinite(Number(ratingAvg.value))
      ? Number(ratingAvg.value).toFixed(2)
      : '—'
    return `平均 ${avgText} 分 · 共 ${ratingCount.value} 人评分`
  }
  if (reviewsLoading.value) return '正在加载评分与评价…'
  if (reviewsFailed.value) return '评分加载失败，请稍后重试'
  return '还没有学生评分，来写第一条吧'
})

function distributionPercent(level) {
  if (!ratingCount.value) return 0
  const count = Number(distribution.value[String(level)] || 0)
  return Math.min(100, Math.round((count / ratingCount.value) * 100))
}

onUnload(() => {
  if (scoreTimer) clearInterval(scoreTimer)
  if (starTimer) clearTimeout(starTimer)
  if (shakeTimer) clearTimeout(shakeTimer)
  scoreTimer = null
  starTimer = null
  shakeTimer = null
})

onLoad((options) => {
  shopId.value = options && options.id ? decodeURIComponent(options.id) : ''
  shop.value = getShopById(shopId.value)
  if (!shop.value) loading.value = true
  loadRemote()
  if (shopId.value) {
    loadRatings()
    loadPlatformRating()
  }
})

onShow(() => {
  loggedIn.value = hasSession()
  currentUserId.value = (getCurrentUser() && getCurrentUser().id) || ''
  if (!shopId.value || !hasSession()) return
  const reportAction = consumePendingAction('report-rating')
  if (reportAction && reportAction.targetId) {
    reportRatingId.value = reportAction.targetId
    reportReason.value = ''
    reportVisible.value = true
    return
  }
  const favorite = consumePendingAction('favorite')
  if (favorite && String(favorite.shopId) === String(shopId.value)) {
    onToggleFavorite()
    return
  }
  const vote = consumePendingAction('shop-vote')
  if (vote) {
    onToggleVote()
    return
  }
  const review = consumePendingAction('shop-review')
  if (review) {
    const pendingScore = normalizeScore(review.score)
    if (pendingScore) {
      form.score = pendingScore
      animateScoreTo(pendingScore)
    }
    if (review.review) form.review = String(review.review)
    if (pendingScore || form.review) onSubmitRating()
  }
  loadRatings()
})

/** 详情优先取线上最新数据；失败（离线/超时）回退本地缓存 */
async function loadRemote() {
  if (!shopId.value) {
    loading.value = false
    return
  }
  try {
    const detail = await fetchShopDetail(shopId.value, getDeviceId())
    if (detail && detail.id !== undefined) {
      const saved = upsertCachedShop(detail)
      shop.value = {
        ...saved,
        isFavorite: isFavorite(shopId.value),
        hasVotedToday: detail.hasVotedToday === true
      }
      markMyVoteToday(shopId.value, detail.hasVotedToday === true)
    }
  } catch (e) {
    // 保留本地缓存；无缓存时显示空态
  } finally {
    loading.value = false
  }
}

/** 评分汇总（平均分 / 人数 / 星级分布 / 当前用户评分） */
async function loadRatingSummary() {
  const summary = await fetchRatingSummary(shopId.value)
  if (!summary) return
  const count = Number(summary.ratingCount) || 0
  ratingCount.value = count
  const avg = summary.averageScore === null || summary.averageScore === undefined ? null : Number(summary.averageScore)
  ratingAvg.value = count > 0 && Number.isFinite(avg) ? avg : null
  distribution.value = summary.distribution || {}
  currentUserRating.value = summary.user_rating ?? summary.currentUserRating ?? summary.myRating ?? null
  const normalized = normalizeScore(currentUserRating.value && currentUserRating.value.score)
  if (!ratingEditing.value) {
    form.score = normalized
    if (!scoreCounting.value) displayedScore.value = normalized
    form.review = currentUserRating.value ? currentUserRating.value.review || '' : ''
  }
}

/** 评分与评价列表（公开，仅 status=active） */
async function loadRatings(isRetry = false) {
  if (!shopId.value || reviewsInFlight) return
  reviewsInFlight = true
  reviewsLoading.value = true
  try {
    const [summary, data] = await Promise.all([
      loadRatingSummary(),
      fetchShopRatings(shopId.value, { page: 1, pageSize: RATING_PAGE_SIZE })
    ])
    const list = Array.isArray(data && data.list) ? data.list : []
    reviews.value = list
    reviewTotal.value = Number(data && data.total) || 0
    reviewsPage.value = 1
    reviewsFailed.value = false
  } catch (error) {
    if (!reviews.value.length) {
      reviewsFailed.value = true
      if (isRetry) uni.showToast({ title: '加载失败，请稍后重试', icon: 'none' })
    }
  } finally {
    reviewsInFlight = false
    reviewsLoading.value = false
  }
}

async function loadPlatformRating() {
  try {
    const data = await fetchPlatformRating(shopId.value)
    if (data) {
      platformRating.score = data.score === null || data.score === undefined ? null : Number(data.score)
      platformRating.count = Number(data.count || 0)
      platformRating.comment = data.comment || ''
      platformRating.ratings = Array.isArray(data.ratings) ? data.ratings : []
    }
  } catch (error) {
    platformRating.score = null
    platformRating.count = 0
    platformRating.comment = ''
    platformRating.ratings = []
  }
}

function retryReviews() {
  loadRatings(true)
}

async function loadMoreReviews() {
  if (reviewsLoadingMore.value || reviewsLoading.value || !shopId.value) return
  if (reviews.value.length >= reviewTotal.value) return
  reviewsLoadingMore.value = true
  try {
    const nextPage = reviewsPage.value + 1
    const data = await fetchShopRatings(shopId.value, { page: nextPage, pageSize: RATING_PAGE_SIZE })
    const chunk = Array.isArray(data && data.list) ? data.list : []
    const seen = new Set(reviews.value.map((item) => item.id))
    reviews.value = reviews.value.concat(chunk.filter((item) => !seen.has(item.id)))
    reviewTotal.value = Number(data && data.total) || reviewTotal.value
    reviewsPage.value = nextPage
  } catch (error) {
    uni.showToast({ title: '加载更多评价失败', icon: 'none' })
  } finally {
    reviewsLoadingMore.value = false
  }
}

function normalizeScore(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 1) return 0
  return Math.min(5, Math.max(1, Math.round(n)))
}

function triggerStarPulse(index, repeat) {
  starPulse.active = false
  starPulse.index = index
  starPulse.repeat = repeat
  if (starTimer) clearTimeout(starTimer)
  nextTick(() => {
    starPulse.active = true
    starTimer = setTimeout(() => {
      starPulse.active = false
      starPulse.repeat = false
      starTimer = null
    }, 560)
  })
}

function animateScoreTo(target) {
  if (scoreTimer) {
    clearInterval(scoreTimer)
    scoreTimer = null
  }
  const finalScore = normalizeScore(target)
  if (!finalScore) {
    displayedScore.value = 0
    scoreCounting.value = false
    return
  }
  const duration = 280
  const startTime = Date.now()
  displayedScore.value = 0
  scoreCounting.value = true
  scoreTimer = setInterval(() => {
    const t = Math.min(1, (Date.now() - startTime) / duration)
    const eased = 1 - Math.pow(1 - t, 3)
    displayedScore.value = Math.round(finalScore * eased)
    if (t >= 1) {
      clearInterval(scoreTimer)
      scoreTimer = null
      displayedScore.value = finalScore
      scoreCounting.value = false
    }
  }, 24)
}

function triggerRatingSuccess(text) {
  ratingSuccessText.value = text || '评分已提交'
  ratingError.value = ''
  ratingShake.value = false
  ratingSuccess.value = false
  nextTick(() => {
    ratingSuccess.value = true
  })
}

function triggerRatingError(message) {
  ratingError.value = message || '评分提交失败，请稍后重试'
  ratingSuccess.value = false
  ratingShake.value = false
  if (shakeTimer) clearTimeout(shakeTimer)
  nextTick(() => {
    ratingShake.value = true
    shakeTimer = setTimeout(() => {
      ratingShake.value = false
      shakeTimer = null
    }, 520)
  })
}

function onStarClick(value) {
  if (submittingReview.value) return
  if (!canEditRating.value) return
  const score = normalizeScore(value)
  if (!score) return
  const repeat = Number(form.score) === score
  form.score = score
  ratingError.value = ''
  ratingSuccess.value = false
  triggerStarPulse(score, repeat)
  animateScoreTo(score)
}

/** 进入编辑态：回填当前星级与评价，星级恢复可操作 */
function startEditRating() {
  if (submittingReview.value || !hasSavedRating.value) return
  const saved = currentUserRating.value
  form.score = normalizeScore(saved && saved.score)
  form.review = (saved && saved.review) || ''
  displayedScore.value = form.score
  ratingEditing.value = true
  ratingError.value = ''
  ratingSuccess.value = false
}

/** 取消修改：放弃本次选择，恢复已保存的评分与评价 */
function cancelEditRating() {
  if (submittingReview.value) return
  if (hasSavedRating.value) {
    form.score = normalizeScore(currentUserRating.value && currentUserRating.value.score)
    form.review = (currentUserRating.value && currentUserRating.value.review) || ''
    displayedScore.value = form.score
  } else {
    form.score = 0
    form.review = ''
    displayedScore.value = 0
  }
  ratingEditing.value = false
  ratingError.value = ''
  ratingSuccess.value = false
}

function avatarText(name) {
  const text = String(name || '').trim()
  return text ? text.slice(0, 1) : '同'
}

function canReportRating(item) {
  if (!item) return false
  if (loggedIn.value && currentUserId.value && item.userId === currentUserId.value) return false
  return true
}

function openReportRating(item) {
  if (!item || !item.id) return
  if (!hasSession()) {
    requireLogin({
      redirect: getCurrentPageUrl(),
      action: { type: 'report-rating', targetType: 'rating', targetId: item.id }
    })
    return
  }
  reportRatingId.value = item.id
  reportReason.value = ''
  reportVisible.value = true
}

function closeReportRating() {
  reportVisible.value = false
  reportReason.value = ''
}

async function onSubmitReportRating() {
  if (reportSubmitting.value) return
  const reason = String(reportReason.value || '').trim()
  if (!reason) {
    uni.showToast({ title: '请填写举报原因', icon: 'none' })
    return
  }
  if (!reportRatingId.value) return
  reportSubmitting.value = true
  try {
    await createReport({ targetType: 'rating', targetId: reportRatingId.value, reason })
    closeReportRating()
    uni.showToast({ title: '举报已提交，等待管理员处理', icon: 'none' })
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '举报失败，请稍后重试', icon: 'none' })
  } finally {
    reportSubmitting.value = false
  }
}

function formatReviewTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function onSubmitRating() {
  if (submittingReview.value || !shopId.value) return
  if (!hasSession()) {
    requireLogin({
      redirect: getCurrentPageUrl(),
      action: {
        type: 'shop-review',
        score: normalizeScore(form.score),
        review: form.review
      }
    })
    return
  }
  if (!requireNicknameBeforeAction('评分前请先在个人资料中完善昵称')) return
  const rawScore = Number(form.score)
  if (!Number.isInteger(rawScore) || rawScore < 1 || rawScore > 5) {
    triggerRatingError('请先选择 1–5 星的整数评分')
    return
  }
  if (!canSaveRating.value) return
  const score = rawScore
  const review = String(form.review || '').trim()
  if (review.length > 1000) {
    triggerRatingError('评价内容最多 1000 个字')
    return
  }
  submittingReview.value = true
  ratingSuccess.value = false
  ratingError.value = ''
  const isUpdate = hasSavedRating.value
  try {
    const payload = { score, review }
    if (isUpdate) {
      await updateShopRating(shopId.value, payload)
    } else {
      await submitShopRating(shopId.value, payload)
    }
    if (scoreTimer) {
      clearInterval(scoreTimer)
      scoreTimer = null
    }
    scoreCounting.value = false
    displayedScore.value = score
    ratingEditing.value = false
    await loadRatings(true)
    displayedScore.value = score
    triggerRatingSuccess(isUpdate ? '评分与评价已更新' : '评分已提交')
  } catch (error) {
    // 失败时保留已选星级与评价，提示重试
    const msg = (error && error.message) || '评分提交失败，请稍后重试'
    triggerRatingError(`${msg}，请重试`)
  } finally {
    submittingReview.value = false
  }
}

function onDeleteRating() {
  if (submittingReview.value || !shopId.value) return
  uni.showModal({
    title: '删除评分',
    content: '删除后平均分与星级分布会重新计算，确定删除吗？',
    confirmText: '删除',
    success: async (res) => {
      if (!res.confirm) return
      submittingReview.value = true
      try {
        await deleteShopRating(shopId.value)
        form.review = ''
        form.score = 0
        displayedScore.value = 0
        currentUserRating.value = null
        ratingEditing.value = false
        await loadRatings(true)
        triggerRatingSuccess('评分已删除')
      } catch (error) {
        const msg = (error && error.message) || '删除失败，请稍后重试'
        uni.showToast({ title: msg, icon: 'none' })
      } finally {
        submittingReview.value = false
      }
    }
  })
}

/** 更新本地缓存中的店铺并保留当前投票状态 */
function patchShopCache(patch) {
  if (!shop.value) return
  const nextHasVoted =
    patch.hasVotedToday !== undefined ? patch.hasVotedToday : shop.value.hasVotedToday
  const merged = { ...shop.value, ...patch }
  const saved = upsertCachedShop(merged)
  shop.value = {
    ...saved,
    isFavorite: isFavorite(shopId.value),
    hasVotedToday: nextHasVoted
  }
  if (patch.hasVotedToday !== undefined) {
    markMyVoteToday(shopId.value, patch.hasVotedToday)
  }
}

async function onToggleVote() {
  if (voting.value || !shopId.value) return
  if (!hasSession()) {
    requireLogin({
      redirect: getCurrentPageUrl(),
      action: { type: 'shop-vote', shopId: shopId.value }
    })
    return
  }
  voting.value = true
  const deviceId = getDeviceId()
  try {
    if (hasVotedToday.value) {
      const result = await cancelVote(shopId.value, deviceId)
      patchShopCache({
        voteCount: Number(result && result.voteCount) || 0,
        todayVoteCount: Number(result && result.todayVoteCount) || 0,
        hasVotedToday: false
      })
      uni.showToast({ title: '已取消今日投票', icon: 'none' })
    } else {
      const result = await submitVote(shopId.value, deviceId)
      patchShopCache({
        voteCount: Number(result && result.voteCount) || 0,
        todayVoteCount: Number(result && result.todayVoteCount) || 0,
        hasVotedToday: true
      })
      uni.showToast({ title: '投票成功', icon: 'none' })
    }
  } catch (error) {
    const msg = (error && error.message) || '投票失败，请稍后重试'
    uni.showToast({ title: msg, icon: 'none' })
    // 本地状态过期（例如换了日期后仍显示已投）时以服务端结果为准刷新详情
    if (msg.includes('已经为这家店铺投过票')) {
      try {
        const detail = await fetchShopDetail(shopId.value, deviceId)
        if (detail && detail.id !== undefined) {
          const saved = upsertCachedShop(detail)
          shop.value = {
            ...saved,
            isFavorite: isFavorite(shopId.value),
            hasVotedToday: detail.hasVotedToday === true
          }
          markMyVoteToday(shopId.value, detail.hasVotedToday === true)
        }
      } catch (e) {
        // ignore
      }
    }
  } finally {
    voting.value = false
  }
}

async function onToggleFavorite() {
  if (!hasSession()) {
    requireLogin({
      redirect: getCurrentPageUrl(),
      action: { type: 'favorite', shopId: shopId.value }
    })
    return
  }
  const result = await toggleFavoriteSynced(shopId.value)
  if (shop.value) shop.value = { ...shop.value, isFavorite: result.favorited }
  if (result && !result.synced && !result.guest) {
    uni.showToast({
      title: result.favorited ? '已收藏（待同步到云端）' : '已取消收藏（待同步）',
      icon: 'none'
    })
    return
  }
  uni.showToast({ title: result.favorited ? '已收藏' : '已取消收藏', icon: 'none' })
}

function goHome() {
  uni.reLaunch({ url: '/pages/index/index' })
}

function goShopClaim() {
  uni.navigateTo({
    url: `/pages/shop-claims/index?shopId=${encodeURIComponent(String(shopId.value))}`
  })
}
</script>

<style lang="scss">
@import '../../uni.scss';

.page-detail {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 84px);
  padding-bottom: 64px;
}

.detail-head {
  padding-top: 28px;

  &__main {
    min-width: 0;
  }

  &__name {
    display: block;
    @include cf-serif;
    font-size: 28px;
    line-height: 1.25;
    color: var(--cf-ink);
    max-width: 14em;
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 22px;
    margin-top: 20px;
  }

  &__meta-item {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    color: var(--cf-ink-2);
  }

  &__stats {
    display: flex;
    align-items: center;
    gap: 24px;
    margin-top: 32px;
    padding: 20px 24px;
    border-radius: $cf-radius-inner;
    background: var(--cf-surface);
    box-shadow: $cf-shadow-inner;
  }

  @media (min-width: 768px) {
    padding-top: 56px;
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    gap: 72px;
    align-items: end;

    &__stats {
      margin-top: 0;
    }
  }
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 4px;

  &__value {
    @include cf-serif;
    font-size: 26px;
    line-height: 1.2;
    color: var(--cf-ink);

    &--text {
      font-size: 18px;
      line-height: 31px;
    }
  }

  &__label {
    font-size: 11px;
    letter-spacing: 0.1em;
    color: var(--cf-ink-3);
  }

  &__divider {
    width: 1px;
    height: 34px;
    background: var(--cf-hairline);
  }
}

/* ── 正文 ───────────────────────────────────────────────── */
.detail-body {
  padding-top: 32px;

  &__main,
  &__side {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  &__side {
    margin-top: 14px;
  }

  @media (min-width: 768px) {
    padding-top: 48px;
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    gap: 24px 72px;
    align-items: start;

    &__side {
      margin-top: 0;
    }
  }
}

.panel {
  &__bezel {
    @include cf-bezel-outer('sm');
  }

  &__inner {
    @include cf-bezel-inner('sm');
    padding: 20px 20px 22px;
  }

  &__title {
    display: block;
    @include cf-serif;
    font-size: 16px;
    color: var(--cf-ink);
    margin-bottom: 14px;
  }

  &__text {
    display: block;
    font-size: 15px;
    line-height: 1.85;
    color: var(--cf-ink-2);
  }

  &__empty {
    display: block;
    font-size: 14px;
    color: var(--cf-ink-3);
  }
}

.chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 14px;
  border-radius: $cf-radius-pill;
  background: var(--cf-paper-deep);
  font-size: 13px;
  color: var(--cf-ink-2);

  &__price {
    font-size: 12px;
    color: var(--cf-clay);
  }
}

.detail-loading {
  padding-top: 120px;
  text-align: center;

  &__text {
    font-size: 14px;
    color: var(--cf-ink-3);
  }
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;

  &__item {
    font-size: 13px;
    color: var(--cf-olive);
  }
}

.info-row {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 9px 0;
  border-bottom: 1px solid var(--cf-hairline);

  &:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }

  &__label {
    width: 72px;
    flex-shrink: 0;
    font-size: 13px;
    color: var(--cf-ink-3);
  }

  &__value {
    flex: 1;
    font-size: 13px;
    color: var(--cf-ink);
    word-break: break-all;
  }
}

/* ── 行动区 ─────────────────────────────────────────────── */
.detail-verified {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 6px;
  padding: 3px 9px;
  border: 1px solid #bfdbfe;
  border-radius: 12rpx;
  background: #eff6ff;
  font-size: 12px;
  color: #2563eb;
}

.detail-claim-link {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-top: 12px;
  padding: 6px 0;
  font-size: 13px;
  color: #2563eb;
}

.detail-actions {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 520px;

  &__note {
    font-size: 12px;
    line-height: 1.7;
    color: var(--cf-ink-3);
    text-align: center;
    letter-spacing: 0.02em;
  }

  @media (min-width: 768px) {
    margin-top: 8px;
  }
}

/* ── 人气投票 ─────────────────────────────────────────────── */
.vote-panel {
  &__lead {
    display: block;
    font-size: 12px;
    line-height: 1.7;
    color: var(--cf-ink-3);
    margin-bottom: 14px;
  }

  &__stats {
    display: flex;
    align-items: center;
    gap: 20px;
    padding: 14px 16px;
    border-radius: $cf-radius-inner-sm;
    background: var(--cf-paper);
  }

  &__action {
    margin-top: 14px;
  }
}

.vote-stat {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;

  &__value {
    @include cf-serif;
    font-size: 24px;
    line-height: 1.2;
    color: var(--cf-ink);
  }

  &__label {
    font-size: 11px;
    letter-spacing: 0.08em;
    color: var(--cf-ink-3);
  }

  &__divider {
    width: 1px;
    height: 32px;
    background: var(--cf-hairline);
  }
}

/* ── 评价区 ───────────────────────────────────────────────── */
.detail-reviews {
  padding-top: 14px;
}

.reviews-panel {
  padding: 20px 20px 22px;
}

.reviews-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;

  &__title {
    margin-bottom: 4px;
  }

  &__sub {
    display: block;
    font-size: 13px;
    color: var(--cf-ink-3);
  }

  &__score {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    @include cf-serif;
    font-size: 26px;
    line-height: 1;
    color: var(--cf-amber);
    flex-shrink: 0;
  }
}

.rating-card {
  position: relative;
  margin-bottom: 20px;

  &__bezel {
    @include cf-bezel-outer('sm');
    transition: border-color 0.28s ease, background-color 0.28s ease;
  }

  &__inner {
    @include cf-bezel-inner('sm');
    position: relative;
    overflow: hidden;
    padding: 18px 18px 16px;
    transition: box-shadow 0.32s ease;
  }

  &.is-success &__bezel {
    border-color: rgba(95, 107, 58, 0.24);
  }

  &.is-success &__inner {
    animation: ratingCardFloat 0.46s $cf-ease-out;
  }

  &.is-error &__bezel {
    border-color: rgba(142, 42, 32, 0.2);
  }

  &.is-error &__inner {
    animation: ratingCardShake 0.46s ease;
  }

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 14px;
  }

  &__head-copy {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  &__eyebrow {
    color: var(--cf-amber);
  }

  &__title {
    display: block;
    margin-top: 4px;
    @include cf-serif;
    font-size: 18px;
    line-height: 1.4;
    color: var(--cf-ink);
  }

  &__hint {
    display: block;
    margin-top: 3px;
    font-size: 11px;
    line-height: 1.6;
    color: var(--cf-ink-3);
  }

  &__aside {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  &__done {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    opacity: 0;
    transform: scale(0.7) translateX(4px);
    transition: opacity 0.28s ease, transform 0.36s $cf-ease-spring;

    &.is-visible {
      opacity: 1;
      transform: scale(1) translateX(0);
    }
  }

  &__counter {
    display: flex;
    align-items: baseline;
    gap: 2px;
    color: var(--cf-ink-4);
    transition: color 0.24s ease;

    &.is-set {
      color: var(--cf-amber);
    }
  }

  &__number {
    @include cf-serif;
    @include cf-num;
    font-size: 30px;
    line-height: 1;
  }

  &__unit {
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__stars {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 12px;
    padding: 2px 0;
  }

  &__status {
    min-height: 18px;
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--cf-ink-3);
    transition: color 0.22s ease;

    &.is-error {
      color: var(--cf-danger);
    }

    &.is-success {
      color: var(--cf-olive);
    }
  }

  &__success-line {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 2px;
    background: var(--cf-olive);
    opacity: 0;
    transform: scaleX(0);
    transform-origin: left center;
    transition: transform 0.48s $cf-ease-out, opacity 0.24s ease;

    &.is-visible {
      opacity: 1;
      transform: scaleX(1);
    }
  }

  &__textarea {
    width: 100%;
    min-height: 92px;
    margin-top: 10px;
    font-size: 14px;
    line-height: 1.7;
    background: var(--cf-surface);
  }

  &__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 10px;
  }

  &__review-view {
    margin-top: 10px;
    padding: 12px 14px;
    border-radius: 14px;
    background: rgba(246, 241, 231, 0.72);
    border: 1px solid rgba(42, 36, 32, 0.06);
  }

  &__review-text {
    display: block;
    font-size: 14px;
    line-height: 1.7;
    color: var(--cf-ink);
    word-break: break-word;
  }

  &__review-empty {
    display: block;
    font-size: 13px;
    line-height: 1.6;
    color: var(--cf-ink-3);
  }

  &__count {
    font-size: 12px;
    color: var(--cf-ink-3);
    white-space: nowrap;
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: nowrap;
    flex-shrink: 0;
    white-space: nowrap;

    /* 按钮宽度随文字自适应，文字单行不换行 */
    :deep(.cf-btn) {
      flex: 0 0 auto;
      width: auto;
      white-space: nowrap;
    }

    :deep(.cf-btn__label) {
      white-space: nowrap;
    }
  }

  &__login-tip {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    color: var(--cf-ink-3);
  }
}

.rating-star {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  cursor: pointer;
  transition: transform 0.3s $cf-ease-spring, opacity 0.22s ease;

  &.is-locked {
    cursor: default;

    &:active {
      transform: none;
    }
  }

  &::before {
    content: '';
    position: absolute;
    inset: -5px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(176, 123, 34, 0.3) 0%, rgba(176, 123, 34, 0.12) 46%, transparent 72%);
    opacity: 0;
    transform: scale(0.78);
    transition: opacity 0.28s ease, transform 0.36s $cf-ease-out;
    pointer-events: none;
  }

  &:active {
    transform: scale(0.94);
  }

  &.is-dim {
    opacity: 0.42;
  }

  &.is-clicked {
    transform: scale(1.16);
    z-index: 1;

    &::before {
      opacity: 1;
      transform: scale(1);
    }
  }

  &.is-nudge {
    animation: ratingStarNudge 0.46s $cf-ease-out;
    z-index: 1;

    &::before {
      opacity: 1;
      transform: scale(1);
    }
  }

  @media (hover: hover) {
    &:not(.is-dim):hover {
      transform: translateY(-1px) scale(1.04);
    }
  }
}

@keyframes ratingCardFloat {
  0% {
    transform: translateY(0);
  }
  45% {
    transform: translateY(-3px);
  }
  100% {
    transform: translateY(0);
  }
}

@keyframes ratingCardShake {
  0%,
  100% {
    transform: translateX(0);
  }
  20% {
    transform: translateX(-4px);
  }
  40% {
    transform: translateX(4px);
  }
  60% {
    transform: translateX(-3px);
  }
  80% {
    transform: translateX(2px);
  }
}

@keyframes ratingStarNudge {
  0% {
    transform: scale(1.16);
  }
  45% {
    transform: scale(1.28) translateY(-1px);
  }
  100% {
    transform: scale(1.16);
  }
}

.rating-summary {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  padding: 14px 16px;
  margin-bottom: 14px;
  border-radius: $cf-radius-inner-sm;
  background: var(--cf-surface);
  border: 1px solid var(--cf-hairline);

  &__main {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  &__value {
    font-size: 34px;
    line-height: 1.1;
    color: var(--cf-clay);

    &--empty {
      font-size: 22px;
      color: var(--cf-ink-3);
    }
  }

  &__label {
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__platform {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px dashed var(--cf-hairline);
  }

  &__platform-label {
    font-size: 11px;
    letter-spacing: 0.08em;
    color: var(--cf-ink-3);
  }

  &__platform-value {
    font-size: 14px;
    color: var(--cf-olive);
  }

  &__platform-empty,
  &__platform-comment {
    font-size: 12px;
    color: var(--cf-ink-3);
    line-height: 1.6;
  }

  @media (min-width: 768px) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
    align-items: center;
  }
}

.rating-distribution {
  display: flex;
  flex-direction: column;
  gap: 4px;

  &__row {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) 28px;
    align-items: center;
    gap: 8px;
  }

  &__level,
  &__count {
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__count {
    text-align: right;
  }

  &__track {
    height: 6px;
    border-radius: 999px;
    overflow: hidden;
    background: var(--cf-paper-deep);
  }

  &__bar {
    height: 100%;
    border-radius: 999px;
    background: var(--cf-amber);
    transition: width 0.2s ease;
  }
}

.review-item {
  &__score {
    font-size: 11px;
    color: var(--cf-amber);
  }
}

.star-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  transition: background-color 0.2s ease, transform 0.2s ease;

  &:active {
    transform: scale(0.9);
    background: var(--cf-amber-tint);
  }
}

.reviews-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 26px 12px 10px;
  text-align: center;
  font-size: 14px;
  color: var(--cf-ink-3);

  &__action {
    margin-top: 2px;
  }
}

.review-list {
  display: flex;
  flex-direction: column;
  gap: 14px;

  &__more {
    display: flex;
    justify-content: center;
    margin-top: 4px;
  }

  &__offline {
    display: block;
    text-align: center;
    font-size: 12px;
    color: var(--cf-ink-3);
  }
}

.review-item {
  padding: 14px 16px;
  border-radius: $cf-radius-inner-sm;
  background: var(--cf-surface);
  border: 1px solid var(--cf-hairline);

  &__head {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
  }

  &__avatar {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--cf-clay-tint);
    color: var(--cf-clay);
    font-family: var(--cf-font-serif);
    font-size: 15px;
  }

  &__meta {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    flex: 1;
  }

  &__name {
    font-size: 13px;
    font-weight: 600;
    color: var(--cf-ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__sub {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  &__stars {
    display: inline-flex;
    align-items: center;
    gap: 1px;
  }

  &__star {
    display: inline-flex;
    align-items: center;
  }

  &__time {
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__content {
    display: block;
    font-size: 14px;
    line-height: 1.8;
    color: var(--cf-ink-2);
    white-space: pre-wrap;
    word-break: break-word;
  }

  &__report {
    margin-left: auto;
    flex-shrink: 0;
    font-size: 12px;
    color: var(--cf-ink-3);
    padding: 4px 6px;

    &:active {
      color: var(--cf-clay);
    }
  }
}

.report-modal {
  position: fixed;
  inset: 0;
  z-index: 950;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(17, 24, 39, 0.45);

  &__panel {
    width: 100%;
    max-width: 440px;
    padding: 20px;
    border: 1px solid var(--cf-hairline);
    border-radius: $cf-radius-inner-sm;
    background: var(--cf-surface);
    box-shadow: 0 8px 24px rgba(17, 24, 39, 0.14);
  }

  &__title {
    display: block;
    font-size: 16px;
    font-weight: 700;
    color: var(--cf-ink);
  }

  &__hint {
    display: block;
    margin-top: 6px;
    margin-bottom: 12px;
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__input {
    min-height: 110px;
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 14px;
  }
}

.review-reply {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--cf-olive-tint);

  &__label {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.08em;
    color: var(--cf-olive);
  }

  &__text {
    font-size: 13px;
    line-height: 1.7;
    color: var(--cf-ink-2);
    white-space: pre-wrap;
    word-break: break-word;
  }
}

@media (min-width: 768px) {
  .detail-reviews {
    padding-top: 24px;
  }

  .reviews-panel {
    padding: 24px 26px 26px;
  }

  .detail-reviews .reviews-panel {
    display: block;
  }
}
</style>
