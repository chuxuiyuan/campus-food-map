<template>
  <view class="pc-shell">
    <view class="pc-frame">
      <view class="pc-topbar">
        <view class="pc-brand" @click="goHome">
          <text class="pc-eyebrow">MY RATINGS</text>
          <text class="pc-h1">我的评价</text>
        </view>
        <view class="pc-topbar__links">
          <text class="pc-link" @click="goHome">首页</text>
          <text class="pc-link" @click="toMobile">切换到手机版</text>
        </view>
      </view>

      <view class="pc-grid2 pc-grid-nav">
        <pc-nav active="my-ratings" />
        <view class="pc-panel">
        <view class="pc-panel__head">
          <view>
            <text class="pc-eyebrow">RATING HISTORY</text>
            <text class="pc-panel__title">评分与评价记录</text>
          </view>
          <text class="pc-link cf-num">共 {{ list.length }} 条</text>
        </view>

        <view v-if="!loggedIn" class="pc-empty">登录后可查看我的评价</view>
        <view v-else-if="loading" class="pc-empty">正在加载…</view>
        <view v-else-if="!list.length" class="pc-empty">还没有评价记录</view>
        <view v-else class="mr-list">
          <view v-for="item in list" :key="item.id" class="mr-card">
            <view class="mr-card__head">
              <text class="mr-card__name" @click="openShop(item.shopId)">{{ item.shopName || '店铺' }}</text>
              <text class="mr-card__status" :class="{ 'is-off': item.status !== 'active' }">{{ statusLabel(item.status) }}</text>
            </view>
            <view class="mr-card__stars">
              <cf-icon
                v-for="n in 5"
                :key="n"
                name="star"
                :size="14"
                :color="n <= Number(item.score) ? 'var(--cf-amber)' : 'var(--cf-ink-4)'"
              />
              <text class="mr-card__score cf-num">{{ Number(item.score).toFixed(0) }} 星</text>
            </view>
            <text v-if="item.review" class="mr-card__review">{{ item.review }}</text>
            <text class="mr-card__time">{{ formatTime(item.createdAt) }}</text>
          </view>
        </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import PcNav from '../../components/pc-nav/pc-nav.vue'
import { fetchMyRatings } from '../../api/social.js'
import { isLoggedIn } from '../../utils/auth.js'
import { goMobile, preferredLayout } from '../../utils/layout-mode.js'

const list = ref([])
const loading = ref(false)
const loggedIn = ref(isLoggedIn())

function statusLabel(status) {
  if (status === 'hidden') return '已隐藏'
  if (status === 'deleted') return '已删除'
  return '展示中'
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

async function load() {
  if (!loggedIn.value) return
  loading.value = true
  try {
    const data = await fetchMyRatings()
    list.value = Array.isArray(data && data.list) ? data.list : []
  } catch (error) {
    list.value = []
  } finally {
    loading.value = false
  }
}

function openShop(shopId) {
  if (!shopId) return
  uni.navigateTo({ url: `/pages/pc/detail?id=${encodeURIComponent(String(shopId))}` })
}

function goHome() {
  uni.reLaunch({ url: '/pages/pc/index' })
}

function toMobile() {
  goMobile()
}

onLoad(() => {
  if (preferredLayout() === 'mobile') goMobile()
})

onMounted(load)
</script>

<style lang="scss">
@import '../../styles/pc.scss';

.mr-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.mr-card {
  padding: 16px;
  border-radius: 16px;
  background: rgba(246, 241, 231, 0.58);
  border: 1px solid rgba(42, 36, 32, 0.06);

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  &__name {
    font-size: 15px;
    color: var(--cf-ink);
    cursor: pointer;
  }

  &__status {
    font-size: 11px;
    padding: 2px 9px;
    border-radius: 999px;
    background: rgba(95, 107, 58, 0.14);
    color: var(--cf-olive);
    white-space: nowrap;

    &.is-off {
      background: rgba(142, 42, 32, 0.12);
      color: #8e2a20;
    }
  }

  &__stars {
    display: flex;
    align-items: center;
    gap: 3px;
    margin-top: 10px;
  }

  &__score {
    margin-left: 6px;
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__review {
    display: block;
    margin-top: 8px;
    font-size: 13px;
    line-height: 1.7;
    color: var(--cf-ink-2);
  }

  &__time {
    display: block;
    margin-top: 8px;
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}
</style>
