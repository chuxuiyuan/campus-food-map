<template>
  <view class="ce-page">
    <cf-nav :back="true" active="" />

    <view class="ce-container notif-head">
      <view class="notif-head__row">
        <view>
          <text class="notif-head__title">站内通知</text>
          <text class="notif-head__desc">
            {{ unreadCount > 0 ? `有 ${unreadCount} 条未读通知` : '暂无未读通知' }}
          </text>
        </view>
        <view
          v-if="unreadCount > 0"
          class="ce-btn ce-btn--ghost ce-btn--sm"
          @click="onMarkAllRead"
        >全部已读</view>
      </view>
    </view>

    <view class="ce-container notif-body">
      <view v-if="!loggedIn" class="ce-card ce-state">
        <text class="ce-state__title">登录后查看站内通知</text>
        <text class="ce-state__desc">新帖发布、商家认领审核结果等通知仅登录后可见</text>
        <view class="ce-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="goLogin">去登录</view>
        </view>
      </view>

      <view v-else-if="loading && !list.length" class="ce-state-plain">
        <text>正在加载通知…</text>
      </view>

      <view v-else-if="!list.length" class="ce-card ce-state">
        <text class="ce-state__title">还没有站内通知</text>
        <text class="ce-state__desc">关注同学发布新帖或商家认领审核结果会在这里通知你</text>
      </view>

      <view v-else class="notif-list">
        <view
          v-for="item in list"
          :key="item.id"
          class="ce-card notif-item"
          :class="{ 'is-read': item.isRead }"
          @click="onOpen(item)"
        >
          <view class="notif-item__dot" :class="{ 'is-unread': !item.isRead }" />
          <view class="notif-item__main">
            <view class="notif-item__top">
              <text class="notif-item__title">{{ item.title }}</text>
              <text class="notif-item__time cf-num">{{ formatTime(item.createdAt) }}</text>
            </view>
            <text class="notif-item__content">{{ item.content }}</text>
          </view>
        </view>

        <view v-if="hasMore" class="notif-more" @click="loadNext">
          <text class="cf-num">{{ loadingMore ? '加载中…' : '加载更多' }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onPullDownRefresh, onReachBottom, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from '../../api/social.js'
import { hasSession } from '../../utils/session.js'

const loggedIn = ref(false)
const loading = ref(false)
const loadingMore = ref(false)
const list = ref([])
const total = ref(0)
const page = ref(1)
const unreadCount = ref(0)
const pageSize = 20

const hasMore = computed(() => list.value.length < total.value)

onShow(() => {
  loggedIn.value = hasSession()
  if (!loggedIn.value) {
    list.value = []
    unreadCount.value = 0
    return
  }
  load(true)
})

onReachBottom(() => loadNext())

onPullDownRefresh(async () => {
  if (loggedIn.value) await load(true)
  uni.stopPullDownRefresh()
})

async function load(reset = true) {
  if (reset ? loading.value : loadingMore.value) return
  const targetPage = reset ? 1 : page.value + 1
  if (reset) loading.value = true
  else loadingMore.value = true
  try {
    const data = await fetchNotifications({ page: targetPage, pageSize })
    const chunk = Array.isArray(data?.list) ? data.list : []
    list.value = reset ? chunk : list.value.concat(chunk)
    total.value = Number(data?.total) || list.value.length
    unreadCount.value = Number(data?.unreadCount) || 0
    page.value = targetPage
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '通知加载失败', icon: 'none' })
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

function loadNext() {
  if (!hasMore.value || loading.value || loadingMore.value) return
  load(false)
}

async function onMarkAllRead() {
  try {
    await markAllNotificationsRead()
    list.value = list.value.map((item) => ({ ...item, isRead: true }))
    unreadCount.value = 0
    uni.showToast({ title: '已全部标记为已读', icon: 'none' })
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '操作失败', icon: 'none' })
  }
}

async function onOpen(item) {
  if (!item.isRead) {
    try {
      await markNotificationRead(item.id)
      item.isRead = true
      unreadCount.value = Math.max(0, unreadCount.value - 1)
    } catch (error) {
      // ignore
    }
  }
  if (item.relatedType === 'post' && item.relatedId) {
    uni.navigateTo({ url: `/pages/community/detail?id=${encodeURIComponent(String(item.relatedId))}` })
  } else if (item.relatedType === 'shop' && item.relatedId) {
    uni.navigateTo({ url: `/pages/shop-claims/index?shopId=${encodeURIComponent(String(item.relatedId))}` })
  }
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function goLogin() {
  uni.navigateTo({ url: `/pages/login/index?redirect=${encodeURIComponent('/pages/notifications/index')}` })
}
</script>

<style lang="scss">
@import '../community/community.scss';

.notif-head {
  padding-top: 12px;

  &__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  &__title {
    display: block;
    font-size: 20px;
    font-weight: 700;
    color: $ce-text;
  }

  &__desc {
    display: block;
    margin-top: 6px;
    font-size: 13px;
    color: $ce-text-2;
  }
}

.notif-body {
  padding-top: 16px;
}

.notif-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.notif-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px;

  &.is-read {
    opacity: 0.72;
  }

  &__dot {
    width: 8px;
    height: 8px;
    margin-top: 6px;
    border-radius: 50%;
    background: transparent;
    flex-shrink: 0;

    &.is-unread {
      background: $ce-primary;
    }
  }

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
  }

  &__title {
    font-size: 14px;
    font-weight: 600;
    color: $ce-text;
  }

  &__time {
    flex-shrink: 0;
    font-size: 11px;
    color: $ce-text-3;
  }

  &__content {
    display: block;
    margin-top: 5px;
    font-size: 13px;
    line-height: 1.65;
    color: $ce-text-2;
  }
}

.notif-more {
  padding: 14px 0;
  text-align: center;
  font-size: 13px;
  color: $ce-text-2;
}
</style>
