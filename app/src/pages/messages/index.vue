<template>
  <view class="ce-page msg-page">
    <cf-nav active="" />

    <view class="ce-container msg-head">
      <view class="msg-head__row">
        <view>
          <text class="msg-head__title">消息</text>
        </view>
        <view v-if="loggedIn" class="msg-head__sync">
          <view class="msg-head__sync-dot" :class="{ 'is-offline': realtimeOffline }" />
          <text class="cf-num">{{ realtimeConnected && !realtimeOffline ? '实时连接中' : '正在重连' }}</text>
        </view>
      </view>

      <view class="msg-tabs">
        <view
          v-for="tab in tabs"
          :key="tab.key"
          class="msg-tab"
          :class="{ 'is-active': activeTab === tab.key }"
          @click="switchTab(tab.key)"
        >
          <cf-icon :name="tab.icon" :size="15" />
          <text>{{ tab.label }}</text>
          <text
            v-if="tabUnread(tab.key) > 0"
            class="msg-tab__badge cf-num"
          >{{ tabUnread(tab.key) > 99 ? '99+' : tabUnread(tab.key) }}</text>
        </view>
      </view>
    </view>

    <view v-if="networkError" class="ce-container msg-alert">
      <cf-icon name="info" :size="15" />
      <text class="msg-alert__text">网络异常，当前内容可能不是最新，请检查网络后重试。</text>
      <text class="msg-alert__retry" @click="reloadActive">重试</text>
    </view>

    <view class="ce-container msg-body">
      <!-- 游客 -->
      <view v-if="!loggedIn" class="ce-card msg-state">
        <text class="msg-state__title">登录后查看消息</text>
        <view class="msg-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="goLogin">
            <text>去登录</text>
            <view class="ce-btn__pod"><cf-icon name="arrowRight" :size="13" /></view>
          </view>
        </view>
      </view>

      <template v-else>
        <!-- 私信会话 -->
        <template v-if="activeTab === 'chats'">
          <view v-if="loadingChats && !conversations.length" class="msg-state-plain">
            <text>正在加载会话…</text>
          </view>

          <view v-else-if="!conversations.length" class="ce-card msg-state">
            <text class="msg-state__title">还没有私信会话</text>
          </view>

          <view v-else class="conversation-list">
            <view
              v-for="item in conversations"
              :key="item.id"
              class="ce-card conversation-item"
              @click="goChat(item)"
            >
              <image
                v-if="item.otherUser?.avatarUrl"
                class="msg-avatar"
                :src="resolveImageUrl(item.otherUser.avatarUrl)"
                mode="aspectFill"
              />
              <view v-else class="msg-avatar">
                <text class="cf-serif">{{ initialOf(item.otherUser?.nickname) }}</text>
              </view>
              <view class="conversation-item__main">
                <view class="conversation-item__top">
                  <text class="conversation-item__name">{{ item.otherUser?.nickname || '未设置昵称' }}</text>
                  <text class="conversation-item__time cf-num">{{ formatTime(item.lastMessageAt) }}</text>
                </view>
                <view class="conversation-item__bottom">
                  <text class="conversation-item__last">
                    {{ item.lastMessage?.content || '暂无消息' }}
                  </text>
                  <text v-if="item.unreadCount > 0" class="conversation-item__unread cf-num">
                    {{ item.unreadCount > 99 ? '99+' : item.unreadCount }}
                  </text>
                </view>
              </view>
            </view>
          </view>
        </template>

        <!-- 全部 / 互动 / 站内短信 -->
        <template v-else>
          <view class="notif-toolbar">
            <view class="notif-toolbar__left">
              <text class="cf-num">{{ total }} 条{{ tabLabel(activeTab) }}</text>
              <text v-if="tabUnread(activeTab) > 0" class="notif-toolbar__unread cf-num">
                {{ tabUnread(activeTab) > 99 ? '99+' : tabUnread(activeTab) }} 条未读
              </text>
            </view>
            <view class="notif-toolbar__actions">
              <view class="ce-btn ce-btn--ghost ce-btn--sm" @click="toggleSettings">
                <cf-icon name="sliders" :size="14" />
                <text>提醒设置</text>
              </view>
              <view
                v-if="notificationUnreadCount > 0"
                class="ce-btn ce-btn--primary ce-btn--sm"
                @click="onMarkAllRead"
              >
                <text>全部已读</text>
                <view class="ce-btn__pod"><cf-icon name="check" :size="13" /></view>
              </view>
            </view>
          </view>

          <!-- 通知设置面板 -->
          <view v-if="settingsVisible" class="ce-card settings-panel">
            <view class="settings-panel__head">
              <view>
                <text class="settings-panel__title">通知设置</text>
              </view>
              <view class="settings-panel__close" @click="settingsVisible = false">
                <cf-icon name="close" :size="16" color="var(--cf-ink-3)" />
              </view>
            </view>
            <view class="settings-list">
              <view
                v-for="item in settingRows"
                :key="item.key"
                class="settings-row"
                :class="{ 'is-locked': item.locked }"
              >
                <view class="settings-row__text">
                  <text class="settings-row__label">{{ item.label }}</text>
                  <text class="settings-row__desc">{{ item.desc }}</text>
                </view>
                <view
                  class="switch"
                  :class="{ 'is-on': item.locked ? true : Boolean(settings[item.key]), 'is-disabled': item.locked || updatingSetting === item.key }"
                  @click="onToggleSetting(item)"
                >
                  <view class="switch__dot" />
                </view>
              </view>
            </view>
            <text class="settings-panel__note">站内短信与账号处罚等必要消息不可关闭。</text>
          </view>

          <view v-if="loadingNotifs && !notifications.length" class="msg-state-plain">
            <text>正在加载消息…</text>
          </view>

          <view v-else-if="!notifications.length" class="ce-card msg-state">
            <text class="msg-state__title">{{ emptyText }}</text>
          </view>

          <view v-else class="notif-list">
            <view
              v-for="item in notifications"
              :key="item.id"
              class="ce-card notif-card"
              :class="{ 'is-read': item.isRead, 'is-system': isSystemMessage(item) }"
              @click="onOpenNotification(item)"
            >
              <view class="notif-card__rail">
                <view class="notif-card__dot" :class="{ 'is-unread': !item.isRead }" />
                <view class="notif-card__line" />
              </view>
              <view class="notif-card__main">
                <view class="notif-card__top">
                  <view class="notif-card__meta">
                    <text class="notif-card__kind">{{ kindLabel(item) }}</text>
                    <text
                      v-if="isSystemMessage(item) && (item.result || item.status)"
                      class="sms-status"
                      :class="statusClass(item.status)"
                    >{{ item.result || statusLabel(item.status) }}</text>
                    <text class="notif-card__time cf-num">{{ formatTime(item.createdAt) }}</text>
                  </view>
                  <cf-icon name="chevronRight" :size="15" color="var(--cf-ink-4)" />
                </view>
                <text class="notif-card__title">{{ item.title }}</text>
                <text class="notif-card__content">{{ item.content }}</text>

                <view v-if="isSystemMessage(item)" class="sms-meta">
                  <view v-if="item.relatedLabel" class="sms-meta__row">
                    <text class="sms-meta__label">关联对象</text>
                    <text class="sms-meta__value">{{ item.relatedLabel }}</text>
                  </view>
                  <view v-if="item.reason" class="sms-meta__row">
                    <text class="sms-meta__label">原因</text>
                    <text class="sms-meta__value">{{ item.reason }}</text>
                  </view>
                </view>

                <view class="notif-card__footer">
                  <view v-if="!item.isRead" class="notif-card__new">
                    <cf-icon name="bell" :size="12" />
                    <text>未读</text>
                  </view>
                  <view v-else class="notif-card__read">
                    <cf-icon name="check" :size="12" />
                    <text>已读</text>
                  </view>
                  <view class="notif-card__actions">
                    <text
                      v-if="!item.isRead"
                      class="notif-card__mark"
                      @click.stop="onMarkRead(item)"
                    >标为已读</text>
                    <text v-if="isSystemMessage(item)" class="notif-card__detail">查看详情</text>
                  </view>
                </view>
              </view>
            </view>

            <view v-if="hasMore" class="notif-more" @click="loadMoreNotifications">
              <text class="cf-num">{{ loadingMore ? '加载中…' : '加载更多' }}</text>
            </view>
          </view>
        </template>
      </template>
    </view>

    <view class="cf-tabbar-space" />
    <cf-tabbar active="messages" />
  </view>
</template>

<script setup>
import { computed, onUnmounted, ref } from 'vue'
import {
  onLoad,
  onPullDownRefresh,
  onReachBottom,
  onShow,
  onUnload
} from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfTabbar from '../../components/cf-tabbar/cf-tabbar.vue'
import {
  fetchConversations,
  fetchNotificationSettings,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationSettings
} from '../../api/social.js'
import { hasSession } from '../../utils/session.js'
import { resolveImageUrl } from '../../utils/storage.js'
import {
  interactionUnreadCount,
  messageUnreadCount,
  notificationUnreadCount,
  onRealtimeEvent,
  realtimeConnected,
  realtimeOffline,
  refreshUnread,
  startRealtime,
  systemUnreadCount
} from '../../utils/realtime.js'

const tabs = [
  { key: 'all', label: '全部', icon: 'bell' },
  { key: 'interactions', label: '互动', icon: 'heart' },
  { key: 'system', label: '站内短信', icon: 'clipboard' },
  { key: 'chats', label: '私信', icon: 'chat' }
]

const settingRows = [
  { key: 'commentEnabled', label: '评论通知', desc: '有人评论我的帖子时提醒' },
  { key: 'likeEnabled', label: '点赞通知', desc: '有人赞了我的帖子时提醒' },
  { key: 'replyEnabled', label: '回复通知', desc: '有人回复我的评论时提醒' },
  { key: 'followEnabled', label: '关注通知', desc: '新关注者与关注对象新帖提醒' },
  { key: 'merchantClaimEnabled', label: '商家认领短信', desc: '站内短信，不可关闭', locked: true },
  { key: 'announcementEnabled', label: '社区公告短信', desc: '站内短信，不可关闭', locked: true },
  { key: 'ratingReviewEnabled', label: '评价处理短信', desc: '站内短信，不可关闭', locked: true },
  { key: 'accountPenaltyEnabled', label: '账号处罚短信', desc: '必要消息，不可关闭', locked: true }
]

const TYPE_LABELS = {
  comment: '评论',
  like: '点赞',
  reply: '回复',
  follow: '关注',
  follow_post: '关注',
  merchant_claim: '商家认领',
  shop_claim: '商家认领',
  shop_review: '店铺上传',
  report_result: '举报处理',
  rating_review: '评价处理',
  rating_moderation: '评价处理',
  rating_appeal: '评价申诉',
  account_penalty: '账号处罚',
  announcement: '社区公告'
}

const STATUS_LABELS = {
  approved: '已通过',
  rejected: '已驳回',
  resolved: '已处理',
  revoked: '已解除',
  hidden: '已隐藏',
  deleted: '已删除',
  restored: '已恢复',
  muted: '已禁言',
  banned: '已封禁',
  rating_restricted: '评分受限',
  published: '已发布'
}

const activeTab = ref('all')
const loggedIn = ref(false)
const networkError = ref(false)
const conversations = ref([])
const loadingChats = ref(false)
const notifications = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = 20
const loadingNotifs = ref(false)
const loadingMore = ref(false)
const settingsVisible = ref(false)
const settings = ref({})
const updatingSetting = ref('')
let unsubscribers = []

const hasMore = computed(() => notifications.value.length < total.value)
const emptyText = computed(() => {
  if (activeTab.value === 'interactions') return '暂时没有互动消息'
  if (activeTab.value === 'system') return '还没有站内短信'
  return '还没有消息'
})

onLoad((options) => {
  if (options && options.tab) {
    const raw = String(options.tab)
    if (raw === 'interactions' || raw === 'interaction') activeTab.value = 'interactions'
    else if (raw === 'system' || raw === 'sms' || raw === 'notifications' || raw === 'notification') activeTab.value = 'system'
    else if (raw === 'chats' || raw === 'messages' || raw === 'chat') activeTab.value = 'chats'
    else activeTab.value = 'all'
  }
  unsubscribers = [
    onRealtimeEvent('notification', () => {
      if (activeTab.value !== 'chats') loadNotifications(true)
      refreshUnread()
    }),
    onRealtimeEvent('message', () => {
      if (activeTab.value === 'chats') loadConversations()
      refreshUnread()
    }),
    onRealtimeEvent('visible', () => {
      reloadActive()
      refreshUnread()
    }),
    onRealtimeEvent('poll', () => {
      refreshUnread()
      if (activeTab.value === 'chats') loadConversations()
    })
  ]
})

onShow(() => {
  loggedIn.value = hasSession()
  if (!loggedIn.value) {
    conversations.value = []
    notifications.value = []
    return
  }
  startRealtime()
  refreshUnread()
  reloadActive()
  loadSettings()
})

onUnload(() => {
  unsubscribers.forEach((off) => {
    if (typeof off === 'function') off()
  })
  unsubscribers = []
})

onUnmounted(() => {
  unsubscribers.forEach((off) => {
    if (typeof off === 'function') off()
  })
  unsubscribers = []
})

onReachBottom(() => {
  if (activeTab.value !== 'chats') loadMoreNotifications()
})

onPullDownRefresh(async () => {
  if (loggedIn.value) {
    await Promise.all([reloadActive(), refreshUnread()])
  }
  uni.stopPullDownRefresh()
})

function tabUnread(key) {
  if (key === 'all') return notificationUnreadCount.value
  if (key === 'interactions') return interactionUnreadCount.value
  if (key === 'system') return systemUnreadCount.value
  if (key === 'chats') return messageUnreadCount.value
  return 0
}

function tabLabel(key) {
  const found = tabs.find((item) => item.key === key)
  return found ? found.label : '消息'
}

function reloadActive() {
  if (activeTab.value === 'chats') return loadConversations()
  return loadNotifications(true)
}

function switchTab(key) {
  if (activeTab.value === key) return
  activeTab.value = key
  if (key === 'chats') {
    loadConversations()
  } else {
    loadNotifications(true)
  }
}

async function loadConversations() {
  if (loadingChats.value) return
  loadingChats.value = true
  try {
    const data = await fetchConversations()
    conversations.value = Array.isArray(data?.list) ? data.list : []
    networkError.value = false
  } catch (error) {
    networkError.value = Boolean(error && (error.network || !error.statusCode))
  } finally {
    loadingChats.value = false
  }
}

async function loadNotifications(reset = true) {
  if (reset ? loadingNotifs.value : loadingMore.value) return
  const targetPage = reset ? 1 : page.value + 1
  if (reset) loadingNotifs.value = true
  else loadingMore.value = true
  try {
    const params = { page: targetPage, pageSize }
    if (activeTab.value === 'interactions') params.group = 'interaction'
    else if (activeTab.value === 'system') params.group = 'system'
    const data = await fetchNotifications(params)
    const chunk = Array.isArray(data?.list) ? data.list : []
    notifications.value = reset ? chunk : notifications.value.concat(chunk)
    total.value = Number(data?.total) || notifications.value.length
    page.value = targetPage
    networkError.value = false
    refreshUnread()
  } catch (error) {
    networkError.value = Boolean(error && (error.network || !error.statusCode))
    if (!notifications.value.length) {
      uni.showToast({ title: (error && error.message) || '消息加载失败', icon: 'none' })
    }
  } finally {
    loadingNotifs.value = false
    loadingMore.value = false
  }
}

function loadMoreNotifications() {
  if (!hasMore.value || loadingNotifs.value || loadingMore.value) return
  loadNotifications(false)
}

async function loadSettings() {
  try {
    settings.value = (await fetchNotificationSettings()) || {}
  } catch (error) {
    // 设置加载失败不影响消息列表
  }
}

function toggleSettings() {
  settingsVisible.value = !settingsVisible.value
  if (settingsVisible.value && !settings.value?.updatedAt) loadSettings()
}

async function onToggleSetting(item) {
  if (item.locked) {
    uni.showToast({ title: '站内短信与账号处罚等必要消息不可关闭', icon: 'none' })
    return
  }
  if (updatingSetting.value) return
  const next = !settings.value[item.key]
  updatingSetting.value = item.key
  try {
    const updated = await updateNotificationSettings({ [item.key]: next })
    settings.value = { ...settings.value, ...(updated || {}), [item.key]: next }
    uni.showToast({ title: next ? '已开启提醒' : '已关闭提醒', icon: 'none' })
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '设置失败，请稍后重试', icon: 'none' })
  } finally {
    updatingSetting.value = ''
  }
}

async function onMarkAllRead() {
  try {
    await markAllNotificationsRead()
    notifications.value = notifications.value.map((item) => ({ ...item, isRead: true }))
    await refreshUnread()
    uni.showToast({ title: '已全部标记为已读', icon: 'none' })
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '操作失败', icon: 'none' })
  }
}

async function onMarkRead(item) {
  if (!item || item.isRead) return
  try {
    await markNotificationRead(item.id)
    item.isRead = true
    await refreshUnread()
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '标记失败', icon: 'none' })
  }
}

async function onOpenNotification(item) {
  if (!item.isRead) {
    try {
      await markNotificationRead(item.id)
      item.isRead = true
      refreshUnread()
    } catch (error) {
      // 已读标记失败不阻塞打开详情
    }
  }
  if (isSystemMessage(item)) {
    uni.navigateTo({ url: `/pages/messages/system-detail?id=${encodeURIComponent(String(item.id))}` })
    return
  }
  navigateForNotification(item)
}

function navigateForNotification(item) {
  const extra = item.extra || {}
  if (item.relatedType === 'post' && item.relatedId) {
    uni.navigateTo({ url: `/pages/community/detail?id=${encodeURIComponent(String(item.relatedId))}` })
    return
  }
  if (item.relatedType === 'shop' && item.relatedId) {
    uni.navigateTo({ url: `/pages/detail/detail?id=${encodeURIComponent(String(item.relatedId))}` })
    return
  }
  if (item.relatedType === 'shop_rating') {
    const ratingId = item.relatedId || extra.ratingId || ''
    uni.navigateTo({ url: `/pages/my-ratings/index?id=${encodeURIComponent(String(ratingId))}` })
    return
  }
  if (item.relatedType === 'shop_claim') {
    const claimId = item.relatedId || extra.claimId || ''
    const shopId = extra.shopId || ''
    uni.navigateTo({
      url: `/pages/shop-claims/index?claimId=${encodeURIComponent(String(claimId))}&shopId=${encodeURIComponent(String(shopId))}`
    })
    return
  }
  if (item.relatedType === 'user') {
    const userId = item.relatedUuid || extra.userId || ''
    if (userId) uni.navigateTo({ url: `/pages/user/profile?id=${encodeURIComponent(String(userId))}` })
    return
  }
  if (item.relatedType === 'announcement') {
    uni.navigateTo({ url: `/pages/messages/system-detail?id=${encodeURIComponent(String(item.id))}` })
  }
}

function isSystemMessage(item) {
  if (item.category) return item.category === 'system'
  return ['shop_review', 'merchant_claim', 'shop_claim', 'report_result', 'rating_review', 'rating_moderation', 'rating_appeal', 'account_penalty', 'announcement'].includes(item.type)
}

function kindLabel(item) {
  return item.itemTypeLabel || TYPE_LABELS[item.type] || '通知'
}

function statusLabel(status) {
  return STATUS_LABELS[status] || status || ''
}

function statusClass(status) {
  if (['approved', 'resolved', 'restored', 'published'].includes(status)) return 'is-olive'
  if (['rejected', 'hidden', 'deleted', 'banned', 'muted', 'rating_restricted'].includes(status)) return 'is-danger'
  return ''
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
  uni.navigateTo({
    url: `/pages/login/index?redirect=${encodeURIComponent('/pages/messages/index')}`
  })
}
</script>

<style lang="scss">
@import '../community/community.scss';

.msg-page {
  padding-bottom: 64px;
}

.msg-head {
  padding-top: 12px;

  &__row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
  }

  &__title {
    display: block;
    margin-top: 4px;
    font-family: $cf-font-serif;
    font-size: 24px;
    font-weight: 600;
    line-height: 1.32;
    color: var(--cf-ink);
  }

  &__sync {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
    padding: 6px 10px;
    border: 1px solid $cf-hairline;
    border-radius: $cf-radius-pill;
    background: rgba(255, 253, 248, 0.72);
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__sync-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: $cf-olive;

    &.is-offline {
      background: $cf-danger;
    }
  }
}

.msg-tabs {
  display: flex;
  gap: 8px;
  margin-top: 18px;
  padding: 5px;
  border: 1px solid $cf-hairline;
  border-radius: $cf-radius-pill;
  background: rgba(255, 253, 248, 0.7);
  width: fit-content;
  max-width: 100%;
  overflow-x: auto;
}

.msg-tab {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border-radius: $cf-radius-pill;
  font-size: 13px;
  color: var(--cf-ink-2);
  white-space: nowrap;
  word-break: keep-all;
  transition: background-color 0.24s ease, color 0.24s ease;

  &.is-active {
    background: $cf-surface;
    color: $cf-clay;
    box-shadow: 0 6px 16px -12px rgba(72, 46, 24, 0.42);
    font-weight: 600;
  }

  &__badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: $cf-clay-tint;
    color: $cf-clay;
    font-size: 10px;
    font-weight: 600;
  }
}

.msg-alert {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  padding: 10px 14px;
  border: 1px solid rgba(142, 42, 32, 0.16);
  border-radius: $cf-radius-inner-sm;
  background: $cf-danger-tint;
  color: $cf-danger;
  font-size: 12px;

  &__text {
    flex: 1;
    min-width: 0;
    color: $cf-danger;
  }

  &__retry {
    font-weight: 600;
    color: $cf-danger;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}

.msg-body {
  padding-top: 18px;
}

.msg-state {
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

  &__action {
    margin-top: 16px;
  }
}

.msg-state-plain {
  padding: 36px 0;
  text-align: center;
  font-size: 13px;
  color: var(--cf-ink-3);
}

.msg-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  border-radius: 50%;
  background: $cf-clay-tint;
  color: $cf-clay;
  font-size: 15px;
  overflow: hidden;
}

.conversation-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.conversation-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 15px 16px;
  transition: transform 0.26s $cf-ease-out;

  &:active {
    transform: scale(0.99);
  }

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
    color: var(--cf-ink);
  }

  &__time {
    flex-shrink: 0;
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__bottom {
    margin-top: 5px;
  }

  &__last {
    flex: 1;
    min-width: 0;
    font-size: 13px;
    color: var(--cf-ink-2);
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
    background: $cf-clay;
    color: $cf-ink-on-dark;
    font-size: 11px;
    line-height: 18px;
    text-align: center;
  }
}

.notif-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;

  &__left {
    display: flex;
    align-items: baseline;
    gap: 10px;
    font-size: 13px;
    color: var(--cf-ink-2);
  }

  &__unread {
    font-size: 12px;
    color: $cf-clay;
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
}

.settings-panel {
  padding: 18px;
  margin-bottom: 18px;
  animation: notif-enter 0.36s $cf-ease-out;

  &__head {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;
  }

  &__title {
    display: block;
    font-family: $cf-font-serif;
    font-size: 16px;
    font-weight: 600;
    color: var(--cf-ink);
  }

  &__close {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
  }

  &__note {
    display: block;
    margin-top: 10px;
    padding-top: 10px;
    border-top: 1px solid $cf-hairline;
    font-size: 12px;
    color: var(--cf-ink-3);
  }
}

.settings-list {
  display: flex;
  flex-direction: column;
}

.settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 0;
  border-top: 1px solid $cf-hairline;

  &:first-child {
    border-top: 0;
  }

  &__text {
    flex: 1;
    min-width: 0;
  }

  &__label {
    display: block;
    font-size: 14px;
    color: var(--cf-ink);
  }

  &__desc {
    display: block;
    margin-top: 3px;
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &.is-locked &__label {
    color: var(--cf-ink-3);
  }
}

.switch {
  position: relative;
  width: 42px;
  height: 24px;
  flex-shrink: 0;
  border-radius: 12px;
  background: $cf-hairline-strong;
  transition: background-color 0.24s ease;

  &__dot {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: $cf-surface;
    box-shadow: 0 2px 6px rgba(42, 36, 32, 0.18);
    transition: transform 0.28s $cf-ease-out;
  }

  &.is-on {
    background: $cf-olive;
  }

  &.is-on .switch__dot {
    transform: translateX(18px);
  }

  &.is-disabled {
    opacity: 0.62;
  }
}

.notif-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.notif-card {
  display: flex;
  gap: 12px;
  padding: 15px 16px;
  transition: transform 0.26s $cf-ease-out, filter 0.24s ease, opacity 0.24s ease;
  animation: notif-enter 0.42s $cf-ease-out both;

  &:active {
    transform: scale(0.992);
  }

  &.is-read {
    filter: saturate(0.45);
    opacity: 0.76;
  }

  &__rail {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding-top: 4px;
  }

  &__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: $cf-hairline-strong;

    &.is-unread {
      background: $cf-clay;
      box-shadow: 0 0 0 4px rgba(181, 70, 44, 0.1);
    }
  }

  &__line {
    flex: 1;
    width: 1px;
    background: $cf-hairline;
  }

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  &__meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  &__kind {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 9px;
    border-radius: $cf-radius-pill;
    background: $cf-paper-deep;
    font-size: 11px;
    color: var(--cf-ink-2);
  }

  &__time {
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__title {
    display: block;
    margin-top: 8px;
    font-family: $cf-font-serif;
    font-size: 15px;
    font-weight: 600;
    line-height: 1.45;
    color: var(--cf-ink);
  }

  &__content {
    display: block;
    margin-top: 5px;
    font-size: 13px;
    line-height: 1.65;
    color: var(--cf-ink-2);
  }

  &__footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-top: 10px;
  }

  &__new,
  &__read {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    color: $cf-clay;
  }

  &__read {
    color: var(--cf-ink-3);
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  &__mark,
  &__detail {
    font-size: 12px;
    color: $cf-clay;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  &__detail {
    color: var(--cf-ink-2);
  }
}

.sms-status {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 9px;
  border-radius: $cf-radius-pill;
  background: $cf-paper-deep;
  color: var(--cf-ink-2);
  font-size: 11px;

  &.is-olive {
    background: $cf-olive-tint;
    color: $cf-olive;
  }

  &.is-danger {
    background: $cf-danger-tint;
    color: $cf-danger;
  }
}

.sms-meta {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: $cf-radius-inner-sm;
  background: $cf-paper;
  display: flex;
  flex-direction: column;
  gap: 5px;

  &__row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    font-size: 12px;
    line-height: 1.55;
  }

  &__label {
    flex-shrink: 0;
    color: var(--cf-ink-3);
  }

  &__value {
    flex: 1;
    min-width: 0;
    color: var(--cf-ink-2);
    word-break: break-word;
  }
}

.notif-more {
  padding: 14px 0;
  text-align: center;
  font-size: 13px;
  color: var(--cf-ink-2);
}

@keyframes notif-enter {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
