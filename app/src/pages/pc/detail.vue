<template>
  <view class="pc-shop">
    <view class="pc-shop__frame">
      <view class="pc-shop__top">
        <view class="pc-shop__brand" @click="goHome">
          <text class="pc-shop__eyebrow">SHOP DETAIL</text>
          <text class="pc-shop__title">{{ shop.name || '店铺详情' }}</text>
        </view>
        <view class="pc-shop__actions">
          <text class="pc-shop__link" @click="goCommunity">社区</text>
          <text class="pc-shop__link" @click="goHome">返回首页</text>
          <text class="pc-shop__link" @click="toMobile">切换到手机版</text>
        </view>
      </view>

      <view v-if="error" class="pc-shop__empty">{{ error }}</view>

      <view v-else class="pc-shop__body">
        <view class="pc-shop__main">
          <view class="pc-tabs">
            <text
              v-for="tab in tabs"
              :key="tab.value"
              class="pc-tab"
              :class="{ 'is-active': activeTab === tab.value }"
              @click="activeTab = tab.value"
            >{{ tab.label }}</text>
          </view>

          <view v-if="activeTab === 'overview'" class="pc-block">
            <text class="pc-block__title">店铺信息</text>
            <view class="pc-info">
              <view class="pc-info__row"><text class="pc-info__label">分类</text><text>{{ categoryName }}</text></view>
              <view class="pc-info__row"><text class="pc-info__label">位置</text><text>{{ shop.location || '未填写' }}</text></view>
              <view class="pc-info__row"><text class="pc-info__label">营业时间</text><text>{{ shop.businessHours || '未填写' }}</text></view>
              <view class="pc-info__row"><text class="pc-info__label">人均</text><text>{{ priceText }}</text></view>
            </view>
            <text class="pc-block__desc">{{ shop.description || '暂无店铺简介' }}</text>
            <view v-if="tags.length" class="pc-tags">
              <text v-for="tag in tags" :key="tag" class="pc-tag">{{ tag }}</text>
            </view>
          </view>

          <view v-else-if="activeTab === 'dishes'" class="pc-block">
            <text class="pc-block__title">推荐菜</text>
            <view v-if="!dishes.length" class="pc-empty">暂无已通过的推荐菜</view>
            <view v-else class="pc-dishes">
              <view v-for="dish in dishes" :key="dish.id" class="pc-dish">
                <text class="pc-dish__name">{{ dish.name }}</text>
                <text class="pc-dish__price cf-num">{{ Number(dish.price) > 0 ? `¥${Number(dish.price).toFixed(2)}` : '价格待补充' }}</text>
                <text v-if="dish.description" class="pc-dish__desc">{{ dish.description }}</text>
              </view>
            </view>
          </view>

          <view v-else class="pc-block">
            <view class="pc-rating__head">
              <view>
                <text class="pc-block__title">评分与评价</text>
                <text class="pc-rating__avg cf-num">{{ ratingCount ? `${Number(ratingAvg).toFixed(2)} 分` : '暂无评分' }}</text>
              </view>
              <text class="pc-rating__count">{{ ratingCount }} 人评分</text>
            </view>

            <view class="pc-rating">
              <view class="pc-stars">
                <view
                  v-for="n in 5"
                  :key="n"
                  class="pc-star"
                  :class="{ 'is-active': n <= form.score, 'is-locked': !canEditRating }"
                  @click="onStarClick(n)"
                >
                  <cf-icon name="star" :size="26" :color="n <= form.score ? 'var(--cf-amber)' : 'var(--cf-ink-4)'" />
                </view>
              </view>

              <textarea
                v-if="canEditRating && form.score > 0"
                v-model="form.review"
                class="pc-textarea"
                maxlength="1000"
                placeholder="填写文字评价（选填，可留空）"
                :disabled="submitting"
              />
              <text v-else-if="hasSaved && savedReview" class="pc-rating__saved">{{ savedReview }}</text>

              <view class="pc-rating__actions">
                <template v-if="hasSaved && !editing">
                  <view class="pc-btn is-ghost" :class="{ 'is-disabled': submitting }" @click="onDelete">删除</view>
                  <view class="pc-btn is-primary" :class="{ 'is-disabled': submitting }" @click="startEdit">修改评分</view>
                </template>
                <template v-else>
                  <view v-if="hasSaved || editing" class="pc-btn is-ghost" :class="{ 'is-disabled': submitting }" @click="cancelEdit">取消</view>
                  <view class="pc-btn is-primary" :class="{ 'is-disabled': !canSave }" @click="onSubmit">
                    {{ submitting ? '提交中…' : hasSaved ? '保存' : '提交评分' }}
                  </view>
                </template>
              </view>
            </view>

            <view class="pc-reviews">
              <view v-if="!reviews.length" class="pc-empty">暂无评价</view>
              <view v-for="item in reviews" :key="item.id" class="pc-review">
                <view class="pc-review__head">
                  <text class="pc-review__name">{{ item.userNickname || '未设置昵称' }}</text>
                  <text class="pc-review__score cf-num">{{ Number(item.score).toFixed(1) }} 分</text>
                </view>
                <text v-if="item.review" class="pc-review__text">{{ item.review }}</text>
              </view>
            </view>
          </view>
        </view>

        <view class="pc-shop__right">
          <view class="pc-side">
            <text class="pc-side__title">当前人均</text>
            <text class="pc-side__price cf-num">{{ priceText }}</text>
            <text class="pc-side__hint">前台只展示当前人均，不显示来源与审核信息。</text>
          </view>
          <view class="pc-side">
            <text class="pc-side__title">学生评分</text>
            <text class="pc-side__price cf-num">{{ ratingCount ? `${Number(ratingAvg).toFixed(2)} 分` : '暂无评分' }}</text>
            <text class="pc-side__hint">{{ ratingCount }} 人评分，仅有有效评分时显示平均分。</text>
          </view>
          <view class="pc-side">
            <text class="pc-side__title">平台测评</text>
            <text class="pc-side__price cf-num">{{ platform.score === null ? '暂无平台测评' : `${Number(platform.score).toFixed(2)} 分` }}</text>
            <text v-if="platform.comment" class="pc-side__hint">{{ platform.comment }}</text>
          </view>
          <view class="pc-side">
            <text class="pc-side__title">手机浏览</text>
            <text class="pc-side__hint">手机端为单列纵向卡片布局。</text>
            <view class="pc-side__action" @click="toMobile">切换到手机版</view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import { fetchShopDetail } from '../../api/shop.js'
import {
  deleteShopRating,
  fetchPlatformRating,
  fetchRatingSummary,
  fetchShopRatings,
  submitShopRating,
  updateShopRating
} from '../../api/ratings.js'
import { isLoggedIn } from '../../utils/auth.js'
import { goMobile, preferredLayout } from '../../utils/layout-mode.js'

const shopId = ref(0)
const shop = reactive({})
const reviews = ref([])
const ratingAvg = ref(null)
const ratingCount = ref(0)
const platform = reactive({ score: null, comment: '' })
const error = ref('')
const activeTab = ref('overview')
const form = reactive({ score: 0, review: '' })
const saved = ref(null)
const editing = ref(false)
const submitting = ref(false)

const tabs = [
  { value: 'overview', label: '概览' },
  { value: 'dishes', label: '推荐菜' },
  { value: 'ratings', label: '评分与评价' }
]

const categoryName = computed(() => (shop.category && shop.category.name) || shop.categoryName || '校园餐饮')

const tags = computed(() => (Array.isArray(shop.tags) ? shop.tags : []))

const dishes = computed(() => (Array.isArray(shop.dishes) ? shop.dishes : []))

const priceText = computed(() => {
  const price = Number(shop.price)
  return price > 0 ? `¥${price.toFixed(2)}` : '暂无人均'
})

const hasSaved = computed(() => Boolean(saved.value && saved.value.id))
const canEditRating = computed(() => editing.value || !hasSaved.value)
const canSave = computed(() => !submitting.value && Number.isInteger(Number(form.score)) && Number(form.score) >= 1)
const savedReview = computed(() => String((saved.value && saved.value.review) || '').trim())

function normalizeScore(value) {
  const num = Number(value)
  return Number.isInteger(num) && num >= 1 && num <= 5 ? num : 0
}

function onStarClick(value) {
  if (submitting.value || !canEditRating.value) return
  const score = normalizeScore(value)
  if (!score) return
  form.score = score
}

function syncSaved(summary) {
  const own = summary && (summary.currentUserRating || summary.user_rating || summary.myRating)
  saved.value = own && own.id ? own : null
  if (!editing.value) {
    form.score = normalizeScore(own && own.score)
    form.review = (own && own.review) || ''
  }
}

function toast(title) {
  uni.showToast({ title, icon: 'none' })
}

async function load() {
  error.value = ''
  try {
    const detail = await fetchShopDetail(shopId.value)
    Object.assign(shop, detail || {})
  } catch (err) {
    error.value = (err && err.message) || '店铺不存在或已下架'
    return
  }
  try {
    const summary = await fetchRatingSummary(shopId.value)
    ratingCount.value = Number(summary && summary.ratingCount) || 0
    ratingAvg.value = ratingCount.value && summary.averageScore !== null && summary.averageScore !== undefined
      ? Number(summary.averageScore)
      : null
    syncSaved(summary)
  } catch (err) {
    // 评分汇总失败不阻塞详情
  }
  try {
    const data = await fetchShopRatings(shopId.value, { page: 1, pageSize: 10 })
    reviews.value = Array.isArray(data && data.list) ? data.list : []
  } catch (err) {
    reviews.value = []
  }
  try {
    const data = await fetchPlatformRating(shopId.value)
    platform.score = data && data.score !== null && data.score !== undefined ? Number(data.score) : null
    platform.comment = (data && data.comment) || ''
  } catch (err) {
    platform.score = null
    platform.comment = ''
  }
}

function startEdit() {
  if (submitting.value || !hasSaved.value) return
  form.score = normalizeScore(saved.value && saved.value.score)
  form.review = (saved.value && saved.value.review) || ''
  editing.value = true
}

function cancelEdit() {
  if (submitting.value) return
  editing.value = false
  form.score = normalizeScore(saved.value && saved.value.score)
  form.review = (saved.value && saved.value.review) || ''
}

async function onSubmit() {
  if (submitting.value || !canSave.value) return
  if (!isLoggedIn()) {
    toast('请先登录后再评分')
    uni.navigateTo({ url: '/pages/login/index?from=pc' })
    return
  }
  const score = Number(form.score)
  const review = String(form.review || '').trim()
  submitting.value = true
  try {
    if (hasSaved.value) {
      await updateShopRating(shopId.value, { score, review })
      toast('评分与评价已更新')
    } else {
      await submitShopRating(shopId.value, { score, review })
      toast('评分已提交')
    }
    editing.value = false
    await load()
  } catch (err) {
    toast((err && err.message) || '提交失败，请重试')
  } finally {
    submitting.value = false
  }
}

function onDelete() {
  if (submitting.value) return
  uni.showModal({
    title: '删除评分',
    content: '删除后平均分与星级分布会重新计算，确定删除吗？',
    confirmText: '删除',
    success: async (res) => {
      if (!res.confirm) return
      submitting.value = true
      try {
        await deleteShopRating(shopId.value)
        saved.value = null
        editing.value = false
        form.score = 0
        form.review = ''
        await load()
        toast('评分已删除')
      } catch (err) {
        toast((err && err.message) || '删除失败，请稍后重试')
      } finally {
        submitting.value = false
      }
    }
  })
}

function goHome() {
  uni.reLaunch({ url: '/pages/pc/index' })
}

function goCommunity() {
  uni.navigateTo({ url: '/pages/pc/community' })
}

function toMobile() {
  goMobile()
}

onLoad((options) => {
  if (preferredLayout() === 'mobile') {
    goMobile()
    return
  }
  shopId.value = Number(options && options.id) || 0
  if (!shopId.value) {
    error.value = '缺少店铺参数'
    return
  }
  load()
})
</script>

<style lang="scss">
@import '../../uni.scss';

.pc-shop {
  min-height: 100vh;
  background: var(--cf-canvas);
  padding: 28px 0 48px;

  &__frame {
    width: 1240px;
    max-width: calc(100% - 48px);
    margin: 0 auto;
  }

  &__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 22px;
    border-radius: 20px;
    background: var(--cf-surface);
    border: 1px solid rgba(42, 36, 32, 0.08);
  }

  &__brand {
    display: flex;
    flex-direction: column;
    cursor: pointer;
  }

  &__eyebrow {
    font-size: 10px;
    letter-spacing: 0.18em;
    color: var(--cf-ink-3);
  }

  &__title {
    margin-top: 2px;
    @include cf-serif;
    font-size: 20px;
    color: var(--cf-ink);
  }

  &__actions {
    display: flex;
    gap: 18px;
  }

  &__link {
    font-size: 13px;
    color: var(--cf-ink-2);
    cursor: pointer;
    white-space: nowrap;
  }

  &__body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 280px;
    gap: 20px;
    margin-top: 20px;
  }

  &__main {
    min-width: 0;
  }

  &__right {
    display: flex;
    flex-direction: column;
    gap: 14px;
    height: fit-content;
  }

  &__empty {
    margin-top: 20px;
    padding: 40px;
    border-radius: 20px;
    background: var(--cf-surface);
    font-size: 13px;
    color: var(--cf-ink-3);
    text-align: center;
  }
}

.pc-tabs {
  display: flex;
  gap: 8px;
  padding: 6px;
  border-radius: 999px;
  background: var(--cf-surface);
  border: 1px solid rgba(42, 36, 32, 0.08);
  width: fit-content;
  margin-bottom: 16px;
}

.pc-tab {
  padding: 8px 22px;
  border-radius: 999px;
  font-size: 13px;
  color: var(--cf-ink-2);
  cursor: pointer;
  white-space: nowrap;

  &.is-active {
    background: rgba(181, 70, 44, 0.12);
    color: var(--cf-terracotta);
  }
}

.pc-block {
  padding: 22px;
  border-radius: 20px;
  background: var(--cf-surface);
  border: 1px solid rgba(42, 36, 32, 0.08);

  &__title {
    display: block;
    @include cf-serif;
    font-size: 18px;
    color: var(--cf-ink);
  }

  &__desc {
    display: block;
    margin-top: 14px;
    font-size: 13px;
    line-height: 1.8;
    color: var(--cf-ink-2);
  }
}

.pc-info {
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 24px;

  &__row {
    display: flex;
    gap: 10px;
    font-size: 13px;
    color: var(--cf-ink);
  }

  &__label {
    min-width: 64px;
    color: var(--cf-ink-3);
  }
}

.pc-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 14px;
}

.pc-tag {
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(42, 36, 32, 0.06);
  font-size: 11px;
  color: var(--cf-ink-2);
}

.pc-dishes {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
}

.pc-dish {
  padding: 14px;
  border-radius: 16px;
  background: rgba(246, 241, 231, 0.6);
  border: 1px solid rgba(42, 36, 32, 0.06);

  &__name {
    display: block;
    font-size: 14px;
    color: var(--cf-ink);
  }

  &__price {
    display: block;
    margin-top: 6px;
    font-size: 13px;
    color: var(--cf-terracotta);
  }

  &__desc {
    display: block;
    margin-top: 6px;
    font-size: 11px;
    line-height: 1.6;
    color: var(--cf-ink-3);
  }
}

.pc-rating__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
}

.pc-rating__avg {
  display: block;
  margin-top: 6px;
  font-size: 22px;
  color: var(--cf-amber);
}

.pc-rating__count {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.pc-rating {
  margin-top: 14px;
  padding: 16px;
  border-radius: 16px;
  background: rgba(246, 241, 231, 0.5);
  border: 1px solid rgba(42, 36, 32, 0.06);
}

.pc-stars {
  display: flex;
  gap: 6px;
}

.pc-star {
  cursor: pointer;

  &.is-locked {
    cursor: default;
  }
}

.pc-textarea {
  width: 100%;
  min-height: 64px;
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--cf-surface);
  font-size: 13px;
  line-height: 1.6;
  color: var(--cf-ink);
}

.pc-rating__saved {
  display: block;
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--cf-surface);
  font-size: 13px;
  line-height: 1.6;
  color: var(--cf-ink);
}

.pc-rating__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 10px;
  flex-wrap: nowrap;
  white-space: nowrap;
}

.pc-btn {
  padding: 8px 16px;
  border-radius: 999px;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
  flex: 0 0 auto;

  &.is-primary {
    background: var(--cf-terracotta);
    color: #fffdf8;
  }

  &.is-ghost {
    background: rgba(42, 36, 32, 0.06);
    color: var(--cf-ink);
  }

  &.is-disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.pc-reviews {
  margin-top: 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pc-review {
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(255, 253, 248, 0.8);
  border: 1px solid rgba(42, 36, 32, 0.06);

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__name {
    font-size: 12px;
    color: var(--cf-ink);
  }

  &__score {
    font-size: 12px;
    color: var(--cf-amber);
  }

  &__text {
    display: block;
    margin-top: 6px;
    font-size: 13px;
    line-height: 1.7;
    color: var(--cf-ink-2);
  }
}

.pc-empty {
  padding: 16px 0;
  font-size: 12px;
  color: var(--cf-ink-3);
}

.pc-side {
  padding: 16px;
  border-radius: 20px;
  background: var(--cf-surface);
  border: 1px solid rgba(42, 36, 32, 0.08);

  &__title {
    display: block;
    font-size: 11px;
    letter-spacing: 0.12em;
    color: var(--cf-ink-3);
  }

  &__price {
    display: block;
    margin-top: 6px;
    font-size: 22px;
    color: var(--cf-ink);
  }

  &__hint {
    display: block;
    margin-top: 8px;
    font-size: 12px;
    line-height: 1.7;
    color: var(--cf-ink-3);
  }

  &__action {
    margin-top: 12px;
    padding: 9px 0;
    border-radius: 999px;
    text-align: center;
    font-size: 12px;
    cursor: pointer;
    background: rgba(42, 36, 32, 0.06);
    color: var(--cf-ink);
  }
}
</style>
