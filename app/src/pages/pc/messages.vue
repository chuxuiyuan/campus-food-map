<template>
  <view class="pc-shell">
    <view class="pc-frame">
      <view class="pc-topbar">
        <view class="pc-brand" @click="goHome">
          <text class="pc-eyebrow">MESSAGES</text>
          <text class="pc-h1">消息</text>
        </view>
        <view class="pc-topbar__links">
          <text class="pc-link" @click="goHome">首页</text>
          <text class="pc-link" @click="toMobile">切换到手机版</text>
        </view>
      </view>

      <view class="pc-grid2 pc-grid-nav">
        <pc-nav active="messages" />
        <view class="pc-panel">
        <view class="msg-tabs">
          <text
            v-for="tab in tabs"
            :key="tab.value"
            class="pc-chip"
            :class="{ 'is-active': activeTab === tab.value }"
            @click="switchTab(tab.value)"
          >{{ tab.label }}</text>
          <text v-if="activeTab === 'notifications' && unreadCount" class="msg-read-all" @click="markAll">全部已读（{{ unreadCount }}）</text>
        </view>

        <view v-if="!loggedIn" class="pc-empty">登录后可查看消息</view>

        <view v-else-if="activeTab === 'notifications'" class="msg-list">
          <view v-if="loadingNotif" class="pc-empty">正在加载通知…</view>
          <view v-else-if="!notifications.length" class="pc-empty">暂无消息</view>
          <view
            v-for="item in notifications"
            :key="item.id"
            class="msg-item"
            :class="{ 'is-unread': !item.isRead }"
            @click="openNotification(item)"
          >
            <view class="msg-item__head">
              <text class="msg-item__title">{{ item.title || '通知' }}</text>
              <text class="msg-item__time">{{ formatTime(item.createdAt) }}</text>
            </view>
            <text class="msg-item__content">{{ item.content }}</text>
          </view>
        </view>

        <view v-else class="chat">
          <view class="chat__list">
            <view v-if="loadingChats" class="pc-empty">正在加载会话…</view>
            <view v-else-if="!conversations.length" class="pc-empty">暂无私信</view>
            <view
              v-for="item in conversations"
              :key="item.id"
              class="chat__item"
              :class="{ 'is-active': Number(activeConversation) === Number(item.id) }"
              @click="openConversation(item.id)"
            >
              <text class="chat__name">{{ (item.otherUser && item.otherUser.nickname) || '未设置昵称' }}</text>
              <text class="chat__preview">{{ item.lastMessage || '暂无消息' }}</text>
            </view>
          </view>

          <view class="chat__main">
            <view v-if="!activeConversation" class="pc-empty">选择左侧会话开始聊天</view>
            <template v-else>
              <view class="chat__messages">
                <view
                  v-for="message in messages"
                  :key="message.id"
                  class="chat__bubble"
                  :class="{ 'is-mine': message.senderId === myId }"
                >
                  <text>{{ message.content }}</text>
                </view>
              </view>
              <view class="chat__input">
                <input v-model="draft" class="chat__field" type="text" placeholder="输入消息…" @confirm="send" />
                <view class="pc-btn is-primary" :class="{ 'is-disabled': sending || !draft.trim() }" @click="send">发送</view>
              </view>
            </template>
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
import PcNav from '../../components/pc-nav/pc-nav.vue'
import {
  fetchConversations,
  fetchMessages,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  sendMessage
} from '../../api/social.js'
import { isLoggedIn } from '../../utils/auth.js'
import { getSession } from '../../utils/session.js'
import { goMobile, preferredLayout } from '../../utils/layout-mode.js'

const tabs = [
  { value: 'notifications', label: '站内短信' },
  { value: 'chats', label: '私信' }
]
const activeTab = ref('notifications')
const loggedIn = ref(isLoggedIn())
const myId = (getSession() && getSession().user && getSession().user.id) || ''

const notifications = ref([])
const unreadCount = ref(0)
const loadingNotif = ref(false)

const conversations = ref([])
const loadingChats = ref(false)
const activeConversation = ref(0)
const messages = ref([])
const draft = ref('')
const sending = ref(false)

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function loadNotifications() {
  if (!loggedIn.value) return
  loadingNotif.value = true
  try {
    const data = await fetchNotifications({ page: 1, pageSize: 30, group: 'system' })
    notifications.value = Array.isArray(data && data.list) ? data.list : []
    unreadCount.value = Number((data && data.unreadCount) || 0)
  } catch (error) {
    notifications.value = []
  } finally {
    loadingNotif.value = false
  }
}

async function loadConversations() {
  if (!loggedIn.value) return
  loadingChats.value = true
  try {
    const data = await fetchConversations()
    conversations.value = Array.isArray(data && data.list) ? data.list : []
  } catch (error) {
    conversations.value = []
  } finally {
    loadingChats.value = false
  }
}

async function openConversation(id) {
  activeConversation.value = id
  try {
    const data = await fetchMessages(id, { page: 1, pageSize: 50 })
    messages.value = Array.isArray(data && data.list) ? data.list.slice().reverse() : []
  } catch (error) {
    messages.value = []
  }
}

async function send() {
  const text = String(draft.value || '').trim()
  if (!text || sending.value || !activeConversation.value) return
  sending.value = true
  try {
    const message = await sendMessage(activeConversation.value, text)
    if (message) messages.value.push(message)
    draft.value = ''
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '发送失败', icon: 'none' })
  } finally {
    sending.value = false
  }
}

async function openNotification(item) {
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
    uni.navigateTo({ url: `/pages/pc/detail?id=${encodeURIComponent(String(item.relatedId))}` })
  }
}

async function markAll() {
  try {
    await markAllNotificationsRead()
    notifications.value = notifications.value.map((item) => ({ ...item, isRead: true }))
    unreadCount.value = 0
  } catch (error) {
    // ignore
  }
}

function switchTab(value) {
  activeTab.value = value
  if (value === 'chats' && !conversations.value.length) loadConversations()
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

onMounted(() => {
  loadNotifications()
  loadConversations()
})
</script>

<style lang="scss">
@import '../../styles/pc.scss';

.msg-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}

.msg-read-all {
  margin-left: auto;
  font-size: 12px;
  color: var(--cf-terracotta);
  cursor: pointer;
  white-space: nowrap;
}

.msg-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.msg-item {
  padding: 14px 16px;
  border-radius: 14px;
  background: rgba(246, 241, 231, 0.5);
  border: 1px solid rgba(42, 36, 32, 0.06);
  cursor: pointer;

  &.is-unread {
    border-color: rgba(181, 70, 44, 0.26);
    background: rgba(181, 70, 44, 0.05);
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  &__title {
    font-size: 14px;
    color: var(--cf-ink);
  }

  &__time {
    font-size: 11px;
    color: var(--cf-ink-3);
    white-space: nowrap;
  }

  &__content {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    line-height: 1.7;
    color: var(--cf-ink-2);
  }
}

.chat {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 16px;
  min-height: 420px;

  &__list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-right: 12px;
    border-right: 1px solid rgba(42, 36, 32, 0.08);
  }

  &__item {
    padding: 10px 12px;
    border-radius: 12px;
    cursor: pointer;

    &.is-active {
      background: rgba(181, 70, 44, 0.1);
    }
  }

  &__name {
    display: block;
    font-size: 13px;
    color: var(--cf-ink);
  }

  &__preview {
    display: block;
    margin-top: 4px;
    font-size: 11px;
    color: var(--cf-ink-3);
    @include cf-ellipsis;
  }

  &__main {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  &__messages {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 4px 2px 12px;
    max-height: 360px;
    overflow-y: auto;
  }

  &__bubble {
    align-self: flex-start;
    max-width: 70%;
    padding: 9px 13px;
    border-radius: 14px;
    background: rgba(246, 241, 231, 0.9);
    font-size: 13px;
    line-height: 1.6;
    color: var(--cf-ink);

    &.is-mine {
      align-self: flex-end;
      background: rgba(181, 70, 44, 0.12);
    }
  }

  &__input {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-top: 10px;
    border-top: 1px solid rgba(42, 36, 32, 0.08);
  }

  &__field {
    flex: 1;
    height: 40px;
    padding: 0 14px;
    border-radius: 999px;
    background: rgba(246, 241, 231, 0.8);
    border: 1px solid rgba(42, 36, 32, 0.08);
    font-size: 13px;
    color: var(--cf-ink);
  }
}
</style>
