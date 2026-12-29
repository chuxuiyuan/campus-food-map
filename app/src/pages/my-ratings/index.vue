<template>
  <view class="ce-page my-ratings-page">
    <cf-nav :back="true" active="" />

    <view class="ce-container my-ratings-head">
      <text class="cf-eyebrow">MY REVIEWS · 我的评价</text>
      <text class="my-ratings-head__title">我写下的校园味道</text>
      <text class="my-ratings-head__desc">仅展示自己提交的店铺评分与文字评价，管理员不会修改你的评分分值。</text>
    </view>

    <view class="ce-container my-ratings-body">
      <view v-if="!loggedIn" class="ce-card my-ratings-state">
        <text class="my-ratings-state__title">登录后查看我的评价</text>
        <text class="my-ratings-state__desc">游客可以浏览公开评价，但查看个人评价需要登录账号。</text>
        <view class="my-ratings-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="goLogin">
            <text>去登录</text>
            <view class="ce-btn__pod"><cf-icon name="arrowRight" :size="13" /></view>
          </view>
        </view>
      </view>

      <view v-else-if="loading && !list.length" class="my-ratings-plain">
        <text>正在加载我的评价…</text>
      </view>

      <view v-else-if="!list.length" class="ce-card my-ratings-state">
        <text class="my-ratings-state__title">还没有评价</text>
        <text class="my-ratings-state__desc">在店铺详情页点击星级即可提交 1～5 的整数评分与文字评价。</text>
      </view>

      <view v-else class="my-ratings-list">
        <view
          v-for="item in list"
          :key="item.id"
          class="ce-card rating-card"
          :class="{ 'is-highlight': String(item.id) === highlightId }"
          @click="goShop(item.shopId)"
        >
          <view class="rating-card__head">
            <view class="rating-card__shop">
              <text class="rating-card__name">{{ item.shopName }}</text>
              <text class="rating-card__meta cf-num">
                {{ item.categoryName || '未分类' }} · {{ formatTime(item.updatedAt || item.createdAt) }}
              </text>
            </view>
            <text class="ce-tag" :class="statusClass(item.status)">{{ statusLabel(item.status) }}</text>
          </view>

          <view class="rating-card__score">
            <view class="rating-card__stars">
              <cf-icon
                v-for="n in 5"
                :key="n"
                name="star"
                :size="14"
                :color="n <= item.score ? '#B5462C' : 'rgba(42,36,32,0.22)'"
              />
            </view>
            <text class="rating-card__value cf-num">{{ item.score }} 星</text>
          </view>

          <text v-if="item.review" class="rating-card__review">{{ item.review }}</text>
          <text v-else class="rating-card__review is-empty">未填写文字评价</text>

          <view v-if="item.status !== 'active' && item.hiddenReason" class="rating-card__note">
            <text>处理说明：{{ item.hiddenReason }}</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import { fetchMyRatings } from '../../api/social.js'
import { hasSession } from '../../utils/session.js'
import { getCurrentPageUrl, requireLogin } from '../../utils/auth-guard.js'

const loggedIn = ref(false)
const loading = ref(false)
const list = ref([])
const highlightId = ref('')

onLoad((options) => {
  highlightId.value = options && options.id ? decodeURIComponent(String(options.id)) : ''
})

onShow(() => {
  loggedIn.value = hasSession()
  if (!loggedIn.value) {
    list.value = []
    return
  }
  load()
})

async function load() {
  if (loading.value) return
  loading.value = true
  try {
    const data = await fetchMyRatings()
    list.value = Array.isArray(data?.list) ? data.list : []
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

function statusLabel(status) {
  if (status === 'hidden') return '已隐藏'
  if (status === 'active') return '展示中'
  return '未知状态'
}

function statusClass(status) {
  if (status === 'active') return 'ce-tag--olive'
  if (status === 'hidden') return 'ce-tag--primary'
  return ''
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function goShop(shopId) {
  uni.navigateTo({ url: `/pages/detail/detail?id=${encodeURIComponent(String(shopId))}` })
}

function goLogin() {
  requireLogin({ redirect: getCurrentPageUrl() })
}
</script>

<style lang="scss">
@import '../community/community.scss';

.my-ratings-page {
  padding-bottom: 72px;
}

.my-ratings-head {
  padding-top: 12px;

  &__title {
    display: block;
    margin-top: 8px;
    font-family: $cf-font-serif;
    font-size: 24px;
    font-weight: 600;
    color: var(--cf-ink);
  }

  &__desc {
    display: block;
    margin-top: 6px;
    font-size: 13px;
    line-height: 1.7;
    color: var(--cf-ink-3);
  }
}

.my-ratings-body {
  padding-top: 20px;
}

.my-ratings-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 28px 18px;

  &__title {
    font-family: $cf-font-serif;
    font-size: 17px;
    font-weight: 600;
    color: var(--cf-ink);
  }

  &__desc {
    margin-top: 8px;
    max-width: 30em;
    font-size: 13px;
    line-height: 1.7;
    color: var(--cf-ink-3);
  }

  &__action {
    margin-top: 16px;
  }
}

.my-ratings-plain {
  padding: 36px 0;
  text-align: center;
  font-size: 13px;
  color: var(--cf-ink-3);
}

.my-ratings-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.rating-card {
  padding: 16px;
  transition: transform 0.26s $cf-ease-out, box-shadow 0.26s ease;

  &:active {
    transform: scale(0.994);
  }

  &.is-highlight {
    box-shadow: 0 0 0 1px rgba(181, 70, 44, 0.28), $cf-shadow-inner;
  }

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  &__shop {
    flex: 1;
    min-width: 0;
  }

  &__name {
    display: block;
    font-family: $cf-font-serif;
    font-size: 17px;
    font-weight: 600;
    color: var(--cf-ink);
  }

  &__meta {
    display: block;
    margin-top: 4px;
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__score {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 12px;
  }

  &__stars {
    display: flex;
    align-items: center;
    gap: 3px;
  }

  &__value {
    font-size: 13px;
    font-weight: 600;
    color: $cf-clay;
  }

  &__review {
    display: block;
    margin-top: 10px;
    font-size: 14px;
    line-height: 1.7;
    color: var(--cf-ink-2);

    &.is-empty {
      color: var(--cf-ink-3);
      font-size: 13px;
    }
  }

  &__note {
    margin-top: 10px;
    padding: 8px 10px;
    border-radius: $cf-radius-inner-sm;
    background: $cf-danger-tint;
    color: $cf-danger;
    font-size: 12px;
    line-height: 1.6;
  }
}
</style>
