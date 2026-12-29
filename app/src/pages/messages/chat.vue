<template>
  <view class="ce-page chat-page">
    <cf-nav :back="true" active="" />

    <view class="ce-container chat-wrap">
      <view v-if="!loggedIn" class="ce-card ce-state">
        <text class="ce-state__title">登录后查看私信</text>
        <text class="ce-state__desc">游客不能发送或查看私信，登录后仅可查看自己参与的会话</text>
        <view class="ce-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="goLogin">去登录</view>
        </view>
      </view>

      <template v-else>
        <view class="chat-head">
          <text class="chat-head__name">{{ otherName || '私信聊天' }}</text>
          <text class="chat-head__hint">长按对方消息可举报违规内容</text>
        </view>

        <view v-if="errorMessage" class="chat-alert">
          <cf-icon name="info" :size="14" color="#8e2a20" />
          <text class="chat-alert__text">{{ errorMessage }}</text>
          <text class="chat-alert__retry" @click="load">重试</text>
        </view>

        <view v-if="sentNotice" class="chat-sent">
          <cf-icon name="check" :size="12" color="#5f6b3a" />
          <text>消息已发送</text>
        </view>

        <view v-if="loading && !messages.length" class="ce-state-plain">
          <text>正在加载历史消息…</text>
        </view>
        <view v-else-if="!messages.length" class="ce-card ce-state">
          <text class="ce-state__title">还没有消息</text>
          <text class="ce-state__desc">发送第一条文本消息，开始聊天吧</text>
        </view>
        <view v-else id="chat-bottom" class="chat-list">
          <view
            v-for="item in messages"
            :key="item.id"
            class="chat-row"
            :class="{ 'is-mine': item.isMine }"
          >
            <view class="chat-bubble-wrap">
              <text v-if="!item.isMine" class="chat-sender">{{ item.sender?.nickname || otherName || '未设置昵称' }}</text>
              <view
                class="chat-bubble"
                :class="{ 'is-mine': item.isMine }"
                @longpress="openReport(item)"
              >
                <text class="chat-bubble__text">{{ item.content }}</text>
              </view>
              <view class="chat-meta">
                <text class="cf-num">{{ formatTime(item.createdAt) }}</text>
                <text v-if="item.isMine && !item.isRead" class="chat-meta__unread">未读</text>
                <view v-if="item.isMine && sentCheckId === item.id" class="chat-meta__check">
                  <cf-icon name="check" :size="11" color="#5f6b3a" />
                  <text>已发送</text>
                </view>
              </view>
            </view>
          </view>
        </view>
      </template>
    </view>

    <view v-if="loggedIn" class="chat-composer">
      <input
        v-model="content"
        class="chat-composer__input"
        type="text"
        maxlength="2000"
        placeholder="输入文本消息…"
        confirm-type="send"
        :disabled="sending"
        @confirm="onSend"
      />
      <view
        class="chat-composer__send"
        :class="{ 'is-disabled': sending || !content.trim() }"
        @click="onSend"
      >
        <cf-icon name="send" :size="15" color="#FFFFFF" />
        <text>{{ sending ? '发送中' : '发送' }}</text>
      </view>
    </view>

    <view v-if="reportVisible" class="report-modal" @click="closeReport">
      <view class="report-modal__panel" @click.stop>
        <text class="report-modal__title">举报私信</text>
        <text class="report-modal__hint">仅被举报的这条消息会进入管理员举报处理流程。</text>
        <textarea
          v-model="reportReason"
          class="ce-textarea report-modal__input"
          maxlength="500"
          placeholder="请填写举报原因，例如：广告营销、人身攻击…"
        />
        <view class="report-modal__actions">
          <view class="ce-btn ce-btn--ghost ce-btn--sm" @click="closeReport">取消</view>
          <view
            class="ce-btn ce-btn--primary ce-btn--sm"
            :class="{ 'is-disabled': reportSubmitting || !reportReason.trim() }"
            @click="onSubmitReport"
          >提交举报</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { nextTick, ref } from 'vue'
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import { createReport } from '../../api/community-posts.js'
import {
  fetchConversations,
  fetchMessages,
  markMessageRead,
  sendMessage
} from '../../api/social.js'
import { hasSession } from '../../utils/session.js'
import { getCurrentPageUrl, requireLogin } from '../../utils/auth-guard.js'
import { onRealtimeEvent, refreshUnread } from '../../utils/realtime.js'

const conversationId = ref('')
const loggedIn = ref(false)
const loading = ref(false)
const messages = ref([])
const otherName = ref('')
const content = ref('')
const sending = ref(false)
const sentCheckId = ref(null)
const sentNotice = ref(false)
const errorMessage = ref('')
let offRealtime = null

const reportVisible = ref(false)
const reportTargetId = ref(null)
const reportReason = ref('')
const reportSubmitting = ref(false)

onLoad((options) => {
  conversationId.value = options && options.id ? decodeURIComponent(String(options.id)) : ''
  if (options && options.name) otherName.value = decodeURIComponent(String(options.name))
  offRealtime = onRealtimeEvent('message', (data) => {
    if (String(data?.conversationId || '') === String(conversationId.value)) {
      refreshMessages()
    }
  })
})

onUnload(() => {
  if (typeof offRealtime === 'function') offRealtime()
  offRealtime = null
})

onShow(() => {
  loggedIn.value = hasSession()
  if (!loggedIn.value || !conversationId.value) return
  load()
})

async function load() {
  if (loading.value) return
  loading.value = true
  errorMessage.value = ''
  try {
    const [convData, msgData] = await Promise.all([
      fetchConversations().catch(() => null),
      fetchMessages(conversationId.value, { page: 1, pageSize: 50 })
    ])
    const conv = (convData?.list || []).find(
      (item) => String(item.id) === String(conversationId.value)
    )
    if (conv?.otherUser?.nickname) otherName.value = conv.otherUser.nickname
    messages.value = Array.isArray(msgData?.list) ? msgData.list : []
    await markIncomingRead()
    scrollToBottom()
  } catch (error) {
    errorMessage.value = (error && error.message) || '网络异常，加载私信失败'
    uni.showToast({ title: (error && error.message) || '加载私信失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

async function refreshMessages() {
  try {
    const msgData = await fetchMessages(conversationId.value, { page: 1, pageSize: 50 })
    const incoming = Array.isArray(msgData?.list) ? msgData.list : []
    messages.value = incoming
    await markIncomingRead()
    refreshUnread()
    scrollToBottom()
  } catch (error) {
    // 实时刷新失败时保留现有消息列表，等待重连后由服务端重新同步
  }
}

async function markIncomingRead() {
  const unread = messages.value.filter((item) => !item.isMine && !item.isRead)
  if (!unread.length) return
  await Promise.all(
    unread.map((item) =>
      markMessageRead(item.id)
        .then(() => {
          item.isRead = true
        })
        .catch(() => {})
    )
  )
}

async function onSend() {
  if (sending.value) return
  if (!hasSession()) {
    requireLogin({ redirect: getCurrentPageUrl() })
    return
  }
  const text = String(content.value || '').trim()
  if (!text) {
    uni.showToast({ title: '请输入消息内容', icon: 'none' })
    return
  }
  sending.value = true
  errorMessage.value = ''
  try {
    // 只提交 content，禁止前端传入 sender_id / senderId
    const message = await sendMessage(conversationId.value, text)
    if (message && message.id) {
      if (!messages.value.some((item) => String(item.id) === String(message.id))) {
        messages.value.push({ ...message, isMine: true })
      }
      sentCheckId.value = message.id
      sentNotice.value = true
      setTimeout(() => {
        sentNotice.value = false
      }, 1600)
    } else {
      const data = await fetchMessages(conversationId.value, { page: 1, pageSize: 50 })
      messages.value = Array.isArray(data?.list) ? data.list : messages.value
    }
    content.value = ''
    scrollToBottom()
  } catch (error) {
    errorMessage.value = (error && error.message) || '网络异常，发送失败，请稍后重试'
    uni.showToast({ title: (error && error.message) || '发送失败，请稍后重试', icon: 'none' })
  } finally {
    sending.value = false
  }
}

function scrollToBottom() {
  nextTick(() => {
    setTimeout(() => {
      uni.pageScrollTo({ scrollTop: 999999, duration: 0 })
    }, 60)
  })
}

function openReport(item) {
  if (!item || item.isMine) return
  reportTargetId.value = item.id
  reportReason.value = ''
  reportVisible.value = true
}

function closeReport() {
  reportVisible.value = false
  reportReason.value = ''
}

async function onSubmitReport() {
  if (reportSubmitting.value) return
  const reason = String(reportReason.value || '').trim()
  if (!reason) {
    uni.showToast({ title: '请填写举报原因', icon: 'none' })
    return
  }
  reportSubmitting.value = true
  try {
    await createReport({ targetType: 'message', targetId: reportTargetId.value, reason })
    closeReport()
    uni.showToast({ title: '举报已提交，管理员会尽快处理', icon: 'none' })
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '举报失败，请稍后重试', icon: 'none' })
  } finally {
    reportSubmitting.value = false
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
  uni.navigateTo({ url: `/pages/login/index?redirect=${encodeURIComponent(getCurrentPageUrl())}` })
}
</script>

<style lang="scss">
@import '../community/community.scss';

.chat-page {
  padding-bottom: calc(84px + env(safe-area-inset-bottom));
}

.chat-wrap {
  padding-top: 12px;
}

.chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  margin-bottom: 14px;
  border: 1px solid $ce-border;
  border-radius: $ce-radius-sm;
  background: $cf-surface;

  &__name {
    font-size: 15px;
    font-weight: 600;
    color: $ce-text;
  }

  &__hint {
    font-size: 11px;
    color: $ce-text-3;
  }
}

.chat-alert {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid rgba(142, 42, 32, 0.16);
  border-radius: $ce-radius-sm;
  background: $cf-danger-tint;
  font-size: 12px;

  &__text {
    flex: 1;
    min-width: 0;
    color: $cf-danger;
    line-height: 1.5;
  }

  &__retry {
    color: $cf-danger;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}

.chat-sent {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 10px;
  padding: 5px 10px;
  border-radius: $cf-radius-pill;
  background: $cf-olive-tint;
  color: $cf-olive;
  font-size: 11px;
  animation: chat-sent-in 0.32s $cf-ease-out;

  text {
    color: $cf-olive;
  }
}

@keyframes chat-sent-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.chat-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.chat-row {
  display: flex;
  justify-content: flex-start;

  &.is-mine {
    justify-content: flex-end;
  }
}

.chat-bubble-wrap {
  max-width: 78%;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.chat-row.is-mine .chat-bubble-wrap {
  align-items: flex-end;
}

.chat-sender {
  font-size: 11px;
  color: $ce-text-2;
}

.chat-bubble {
  padding: 10px 12px;
  border: 1px solid $ce-border;
  border-radius: 12px;
  background: $cf-surface;

  &.is-mine {
    border-color: $ce-primary;
    background: $ce-primary;
  }

  &__text {
    font-size: 14px;
    line-height: 1.65;
    color: $ce-text;
    word-break: break-word;
  }

  &.is-mine .chat-bubble__text {
    color: #ffffff;
  }
}

.chat-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: $ce-text-3;

  &__unread {
    color: $ce-text-2;
  }

  &__check {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: $cf-olive;
    animation: chat-sent-in 0.32s $cf-ease-out;

    text {
      color: $cf-olive;
    }
  }
}

.chat-composer {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 700;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px calc(10px + env(safe-area-inset-bottom));
  border-top: 1px solid $ce-border;
  background: $cf-surface;

  &__input {
    flex: 1;
    height: 40px;
    padding: 0 12px;
    border: 1px solid $ce-border;
    border-radius: $ce-radius-sm;
    font-size: 14px;
    color: $ce-text;
    background: $cf-surface-soft;
  }

  &__send {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 40px;
    padding: 0 14px;
    border-radius: $ce-radius-sm;
    background: $ce-primary;
    color: #ffffff;
    font-size: 13px;
    font-weight: 600;

    &.is-disabled {
      opacity: 0.45;
      pointer-events: none;
    }
  }
}

.report-modal {
  position: fixed;
  inset: 0;
  z-index: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(17, 24, 39, 0.45);

  &__panel {
    width: 100%;
    max-width: 440px;
    padding: 20px;
    border: 1px solid $ce-border;
    border-radius: $ce-radius;
    background: #ffffff;
  }

  &__title {
    display: block;
    font-size: 16px;
    font-weight: 700;
    color: $ce-text;
  }

  &__hint {
    display: block;
    margin: 6px 0 12px;
    font-size: 12px;
    color: $ce-text-2;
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
</style>
