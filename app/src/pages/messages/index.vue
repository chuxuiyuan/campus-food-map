<template>
  <view class="ce-page">
    <cf-nav :back="true" active="" />

    <view class="ce-container msg-head">
      <text class="msg-head__title">我的私信</text>
      <text class="msg-head__desc">仅展示你参与的会话，游客不能发送私信</text>
    </view>

    <view class="ce-container msg-body">
      <view v-if="!loggedIn" class="ce-card ce-state">
        <text class="ce-state__title">登录后查看私信</text>
        <text class="ce-state__desc">私信仅对登录用户开放，且只能查看自己参与的会话</text>
        <view class="ce-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="goLogin">去登录</view>
        </view>
      </view>

      <view v-else-if="loading && !list.length" class="ce-state-plain">
        <text>正在加载会话…</text>
      </view>

      <view v-else-if="!list.length" class="ce-card ce-state">
        <text class="ce-state__title">还没有私信会话</text>
        <text class="ce-state__desc">可以在同学的个人主页点击「私信」发起聊天</text>
      </view>

      <view v-else class="conversation-list">
        <view
          v-for="item in list"
          :key="item.id"
          class="ce-card conversation-item"
          @click="goChat(item)"
        >
          <image
            v-if="item.otherUser?.avatarUrl"
            class="ce-avatar ce-avatar--sm"
            :src="resolveImageUrl(item.otherUser.avatarUrl)"
            mode="aspectFill"
          />
          <view v-else class="ce-avatar ce-avatar--sm">
            <text>{{ initialOf(item.otherUser?.nickname) }}</text>
          </view>
          <view class="conversation-item__main">
            <view class="conversation-item__top">
              <text class="conversation-item__name">{{ item.otherUser?.nickname || '未设置昵称' }}</text>
              <text class="conversation-item__time cf-num">{{ formatTime(item.lastMessageAt) }}</text>
            </view>
            <view class="conversation-item__bottom">
              <text class="conversation-item__last">
                {{ item.lastMessage?.content || '还没有消息，打个招呼吧' }}
              </text>
              <text v-if="item.unreadCount > 0" class="conversation-item__unread cf-num">
                {{ item.unreadCount > 99 ? '99+' : item.unreadCount }}
              </text>
            </view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import { fetchConversations } from '../../api/social.js'
import { hasSession } from '../../utils/session.js'
import { resolveImageUrl } from '../../utils/storage.js'

const loggedIn = ref(false)
const loading = ref(false)
const list = ref([])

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
    const data = await fetchConversations()
    list.value = Array.isArray(data?.list) ? data.list : []
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '加载会话失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

function initialOf(name) {
  return String(name || '同').trim().slice(0, 1).toUpperCase()
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  const now = new Date()
  if (date.toDateString() === now.toDateString()) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function goChat(item) {
  uni.navigateTo({ url: `/pages/messages/chat?id=${encodeURIComponent(String(item.id))}` })
}

function goLogin() {
  uni.navigateTo({ url: `/pages/login/index?redirect=${encodeURIComponent('/pages/messages/index')}` })
}
</script>

<style lang="scss">
@import '../community/community.scss';

.msg-head {
  padding-top: 12px;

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

.msg-body {
  padding-top: 16px;
}

.conversation-list {
  display: flex;
  flex-direction: column;
  gap: $ce-gap;
}

.conversation-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__top,
  &__bottom {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  &__name {
    font-size: 15px;
    font-weight: 600;
    color: $ce-text;
  }

  &__time {
    flex-shrink: 0;
    font-size: 11px;
    color: $ce-text-3;
  }

  &__bottom {
    margin-top: 5px;
  }

  &__last {
    flex: 1;
    min-width: 0;
    font-size: 13px;
    color: $ce-text-2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__unread {
    flex-shrink: 0;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: $ce-primary;
    color: #ffffff;
    font-size: 11px;
    line-height: 18px;
    text-align: center;
  }
}
</style>
