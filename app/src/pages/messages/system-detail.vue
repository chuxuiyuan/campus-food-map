<template>
  <view class="ce-page sms-page">
    <cf-nav :back="true" active="" />

    <view class="ce-container sms-head">
      <text class="sms-head__title">站内短信</text>
    </view>

    <view class="ce-container sms-body">
      <view v-if="!loggedIn" class="ce-card sms-state">
        <text class="sms-state__title">登录后查看站内短信</text>
        <view class="sms-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="goLogin">
            <text>去登录</text>
            <view class="ce-btn__pod"><cf-icon name="arrowRight" :size="13" /></view>
          </view>
        </view>
      </view>

      <view v-else-if="loading && !detail" class="sms-plain">
        <text>正在加载站内短信…</text>
      </view>

      <view v-else-if="errorText && !detail" class="ce-card sms-state">
        <text class="sms-state__title">{{ errorText }}</text>
        <view class="sms-state__action">
          <view class="ce-btn ce-btn--ghost ce-btn--sm" @click="loadDetail">
            <text>重新加载</text>
          </view>
        </view>
      </view>

      <template v-else-if="detail">
        <view class="ce-card sms-hero">
          <view class="sms-hero__top">
            <text class="sms-hero__kind">{{ detail.itemTypeLabel || '站内短信' }}</text>
            <text class="sms-hero__status" :class="statusClass(detail.status)">
              {{ detail.result || statusLabel(detail.status) }}
            </text>
          </view>
          <text class="sms-hero__title">{{ detail.title }}</text>
          <text class="sms-hero__content">{{ detail.content }}</text>
          <view class="sms-hero__foot">
            <text class="sms-hero__time cf-num">{{ formatDateTime(detail.createdAt) }}</text>
            <text class="sms-hero__read cf-num">{{ detail.isRead ? '已读' : '未读' }}</text>
          </view>
        </view>

        <view class="ce-card sms-detail">
          <view class="sms-detail__head">
            <text class="sms-detail__title">短信详情</text>
            <cf-icon name="clipboard" :size="17" color="var(--cf-clay)" />
          </view>

          <view class="sms-field">
            <text class="sms-field__label">事项类型</text>
            <text class="sms-field__value">{{ detail.itemTypeLabel || kindFallback }}</text>
          </view>
          <view class="sms-field">
            <text class="sms-field__label">状态</text>
            <text class="sms-field__value">{{ statusLabel(detail.status) || '—' }}</text>
          </view>
          <view class="sms-field">
            <text class="sms-field__label">关联对象</text>
            <text class="sms-field__value">{{ detail.relatedLabel || '—' }}</text>
          </view>
          <view class="sms-field">
            <text class="sms-field__label">处理结果</text>
            <text class="sms-field__value">{{ detail.result || '—' }}</text>
          </view>
          <view class="sms-field">
            <text class="sms-field__label">原因</text>
            <text class="sms-field__value">{{ detail.reason || '无' }}</text>
          </view>
          <view class="sms-field sms-field--last">
            <text class="sms-field__label">时间</text>
            <text class="sms-field__value cf-num">{{ formatDateTime(detail.createdAt) }}</text>
          </view>
        </view>

        <view v-if="detail.detailPath" class="sms-entry">
          <view class="ce-btn ce-btn--primary ce-btn--block" @click="goDetailPath">
            <text>{{ detail.detailLabel || '查看详情' }}</text>
            <view class="ce-btn__pod"><cf-icon name="arrowRight" :size="13" /></view>
          </view>
        </view>
      </template>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import { fetchNotificationDetail, markNotificationRead } from '../../api/social.js'
import { hasSession } from '../../utils/session.js'
import { refreshUnread } from '../../utils/realtime.js'
import { getCurrentPageUrl, requireLogin } from '../../utils/auth-guard.js'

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

const TYPE_LABELS = {
  shop_review: '店铺上传',
  merchant_claim: '商家认领',
  shop_claim: '商家认领',
  report_result: '举报处理',
  rating_review: '评价处理',
  rating_moderation: '评价处理',
  rating_appeal: '评价申诉',
  account_penalty: '账号处罚',
  announcement: '社区公告'
}

const loggedIn = ref(false)
const loading = ref(false)
const detail = ref(null)
const errorText = ref('')
let smsId = ''

const kindFallback = computed(() => {
  if (!detail.value) return '站内短信'
  return TYPE_LABELS[detail.value.type] || '站内短信'
})

onLoad((options) => {
  smsId = options && options.id ? decodeURIComponent(String(options.id)) : ''
})

onShow(() => {
  loggedIn.value = hasSession()
  if (!loggedIn.value) return
  loadDetail()
})

async function loadDetail() {
  if (!smsId || loading.value) return
  loading.value = true
  errorText.value = ''
  try {
    const data = await fetchNotificationDetail(smsId)
    detail.value = data || null
    if (detail.value && !detail.value.isRead) {
      try {
        await markNotificationRead(detail.value.id)
        detail.value.isRead = true
        refreshUnread()
      } catch (e) {
        // 已读标记失败不阻塞查看详情
      }
    }
  } catch (error) {
    errorText.value = (error && error.message) || '站内短信不存在'
  } finally {
    loading.value = false
  }
}

function statusLabel(status) {
  return STATUS_LABELS[status] || status || ''
}

function statusClass(status) {
  if (['approved', 'resolved', 'restored', 'published'].includes(status)) return 'is-olive'
  if (['rejected', 'hidden', 'deleted', 'banned', 'muted', 'rating_restricted'].includes(status)) return 'is-danger'
  return ''
}

function formatDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function goDetailPath() {
  const path = detail.value?.detailPath
  if (!path) return
  uni.navigateTo({ url: path })
}

function goLogin() {
  requireLogin({ redirect: getCurrentPageUrl() })
}
</script>

<style lang="scss">
@import '../community/community.scss';

.sms-page {
  padding-bottom: 72px;
}

.sms-head {
  padding-top: 12px;

  &__title {
    display: block;
    font-family: $cf-font-serif;
    font-size: 24px;
    font-weight: 600;
    color: var(--cf-ink);
  }
}

.sms-body {
  padding-top: 20px;
  max-width: 680px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.sms-state {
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

.sms-plain {
  padding: 36px 0;
  text-align: center;
  font-size: 13px;
  color: var(--cf-ink-3);
}

.sms-hero {
  padding: 20px 18px;
  animation: sms-enter 0.38s $cf-ease-out both;

  &__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  &__kind {
    display: inline-flex;
    align-items: center;
    height: 24px;
    padding: 0 10px;
    border-radius: $cf-radius-pill;
    background: $cf-paper-deep;
    color: var(--cf-ink-2);
    font-size: 12px;
  }

  &__status {
    display: inline-flex;
    align-items: center;
    height: 24px;
    padding: 0 10px;
    border-radius: $cf-radius-pill;
    background: $cf-paper-deep;
    color: var(--cf-ink-2);
    font-size: 12px;

    &.is-olive {
      background: $cf-olive-tint;
      color: $cf-olive;
    }

    &.is-danger {
      background: $cf-danger-tint;
      color: $cf-danger;
    }
  }

  &__title {
    display: block;
    margin-top: 14px;
    font-family: $cf-font-serif;
    font-size: 20px;
    font-weight: 600;
    line-height: 1.4;
    color: var(--cf-ink);
  }

  &__content {
    display: block;
    margin-top: 10px;
    font-size: 14px;
    line-height: 1.75;
    color: var(--cf-ink-2);
  }

  &__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid $cf-hairline;
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__read {
    color: var(--cf-ink-3);
  }
}

.sms-detail {
  padding: 20px 18px;
  animation: sms-enter 0.42s $cf-ease-out both;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-bottom: 12px;
    border-bottom: 1px solid $cf-hairline;
  }

  &__title {
    font-family: $cf-font-serif;
    font-size: 17px;
    font-weight: 600;
    color: var(--cf-ink);
  }
}

.sms-field {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 13px 0;
  border-bottom: 1px solid $cf-hairline;

  &--last {
    border-bottom: none;
    padding-bottom: 2px;
  }

  &__label {
    width: 72px;
    flex-shrink: 0;
    font-size: 13px;
    color: var(--cf-ink-3);
  }

  &__value {
    flex: 1;
    min-width: 0;
    font-size: 14px;
    line-height: 1.6;
    color: var(--cf-ink);
    word-break: break-word;
  }
}

.sms-entry {
  padding-bottom: 8px;
}

@keyframes sms-enter {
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
