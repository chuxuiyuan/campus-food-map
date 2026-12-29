<template>
  <view class="page-my-submissions">
    <cf-nav :back="true" />

    <view class="cf-container submissions-hero">
      <text class="submissions-hero__title">我的提交</text>
    </view>

    <!-- 未登录 -->
    <view v-if="!loggedIn" class="cf-container submissions-body">
      <view class="cf-bezel submissions-card">
        <view class="cf-bezel__inner submissions-card__inner">
          <empty-state
            icon="clipboard"
            title="登录后查看我的提交"
            action-text="去登录"
            @action="goLogin"
          />
        </view>
      </view>
    </view>

    <view v-else class="cf-container submissions-body">
      <view class="submissions-toolbar">
        <text class="cf-muted cf-num">{{ submissions.length }} 条记录</text>
        <view class="submissions-toolbar__actions">
          <cf-button
            label="上传店铺"
            icon="upload"
            variant="olive"
            size="sm"
            @tap="goSubmitShop"
          />
          <cf-button
            :label="loading ? '刷新中…' : '刷新'"
            icon="refresh"
            variant="ghost"
            size="sm"
            :disabled="loading"
            @tap="load(true)"
          />
        </view>
      </view>

      <view v-if="offlineTip" class="submissions-offline">
        <cf-icon name="info" :size="15" color="var(--cf-amber)" />
        <text>{{ offlineTip }}</text>
      </view>

      <view v-if="loading && !submissions.length" class="submissions-loading">
        <text class="cf-muted">正在加载提交记录…</text>
      </view>

      <view v-else-if="!submissions.length" class="cf-bezel submissions-card">
        <view class="cf-bezel__inner submissions-card__inner">
          <empty-state
            icon="clipboard"
            title="还没有提交记录"
            action-text="上传店铺"
            @action="goSubmitShop"
          />
        </view>
      </view>

      <view v-else class="submissions-list">
        <view
          v-for="item in submissions"
          :key="item.id"
          class="cf-bezel submission-card"
          :class="{ 'is-highlight': String(item.id) === highlightShopId }"
        >
          <view class="cf-bezel__inner submission-card__inner">
            <view class="submission-card__head">
              <text class="submission-card__name">{{ item.name }}</text>
              <text class="cf-tag" :class="statusClass(item.status)">{{ statusText(item.status) }}</text>
            </view>
            <view class="submission-card__meta">
              <text class="cf-muted cf-num">
                {{ item.category ? item.category.name : '未分类' }} · {{ item.location || '位置待补充' }}
              </text>
              <text class="cf-muted cf-num">{{ formatTime(item.createdAt) }}</text>
            </view>

            <view v-if="item.status === 'rejected'" class="submission-card__note">
              <text class="submission-card__note-label">驳回原因</text>
              <text class="submission-card__note-text">{{ item.reviewNote || '未填写原因' }}</text>
            </view>
            <view v-else-if="item.status === 'pending'" class="submission-card__pending">
              <cf-icon name="clock" :size="14" color="var(--cf-ink-3)" />
              <text>等待审核</text>
            </view>

            <view v-if="(item.reviews || []).length" class="submission-card__history">
              <text class="submission-card__history-title">审核记录</text>
              <view v-for="review in item.reviews" :key="review.id" class="submission-card__history-item">
                <text class="submission-card__history-status" :class="review.status === 'approved' ? 'is-olive' : 'is-clay'">
                  {{ review.status === 'approved' ? '审核通过' : '审核驳回' }}
                </text>
                <text class="cf-muted cf-num">{{ formatDateTime(review.createdAt) }}</text>
                <text v-if="review.reason" class="submission-card__history-reason">{{ review.reason }}</text>
              </view>
            </view>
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
import CfButton from '../../components/cf-button/cf-button.vue'
import EmptyState from '../../components/empty-state/empty-state.vue'
import { fetchMySubmissions } from '../../api/submit.js'
import { getCachedSubmissions, saveCachedSubmissions } from '../../utils/storage.js'
import { getSession } from '../../utils/session.js'
import { formatDateTime } from '../../utils/format.js'

const loggedIn = ref(Boolean(getSession()))
const loading = ref(false)
const submissions = ref([])
const offlineTip = ref('')
const highlightShopId = ref('')

onLoad((options) => {
  highlightShopId.value = options && options.shopId ? decodeURIComponent(String(options.shopId)) : ''
})

const STATUS_TEXT = {
  pending: '待审核',
  published: '已通过',
  rejected: '已驳回',
  offline: '已下架'
}

function statusText(status) {
  return STATUS_TEXT[status] || '审核中'
}

function statusClass(status) {
  if (status === 'published') return 'is-olive'
  if (status === 'rejected') return 'is-clay'
  return ''
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

async function load(force = false) {
  const session = getSession()
  loggedIn.value = Boolean(session)
  if (!session) {
    submissions.value = []
    offlineTip.value = ''
    return
  }
  if (loading.value) return
  loading.value = true
  offlineTip.value = ''
  try {
    const data = await fetchMySubmissions({ page: 1, pageSize: 50 })
    const list = data && Array.isArray(data.list) ? data.list : []
    submissions.value = list
    saveCachedSubmissions(list)
  } catch (error) {
    if (error && (error.statusCode === 401 || error.code === 401)) {
      loggedIn.value = false
      submissions.value = []
      return
    }
    const cached = getCachedSubmissions()
    submissions.value = cached
    offlineTip.value = cached.length
      ? '当前无法连接服务器，正在读取本机缓存的提交记录'
      : '当前无法连接服务器，暂时拿不到提交记录，请稍后重试'
  } finally {
    loading.value = false
  }
}

onShow(() => {
  loggedIn.value = Boolean(getSession())
  if (loggedIn.value) {
    const cached = getCachedSubmissions()
    if (cached.length) submissions.value = cached
    load()
  } else {
    submissions.value = []
  }
})

function goLogin() {
  const redirect = encodeURIComponent('/pages/my-submissions/index')
  uni.navigateTo({ url: `/pages/login/index?redirect=${redirect}` })
}

function goSubmitShop() {
  uni.navigateTo({ url: '/pages/submit-shop/index' })
}
</script>

<style lang="scss">
@import '../../uni.scss';

.page-my-submissions {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 88px);
  padding-bottom: 72px;
}

.submissions-hero {
  padding-top: 16px;

  &__title {
    display: block;
    @include cf-serif;
    font-size: 24px;
    color: var(--cf-ink);
  }

  &__desc {
    display: block;
    max-width: 34em;
  }
}

.submissions-body {
  margin-top: 28px;
}

.submissions-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;

  &__actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
}

.submissions-offline {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
  padding: 10px 14px;
  border-radius: $cf-radius-inner-sm;
  background: var(--cf-amber-tint);
  font-size: 12px;
  color: var(--cf-ink-2);
}

.submissions-loading {
  padding: 32px 0;
  text-align: center;
}

.submissions-card {
  &__inner {
    padding: 16px 12px;
  }
}

.submissions-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.submission-card {
  &.is-highlight {
    box-shadow: 0 0 0 1px rgba(181, 70, 44, 0.28);
  }

  &__inner {
    padding: 16px;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  &__name {
    font-family: var(--cf-font-serif);
    font-size: 17px;
    color: var(--cf-ink);
    flex: 1;
    min-width: 0;
  }

  &__meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-top: 8px;
    flex-wrap: wrap;
  }

  &__note {
    margin-top: 12px;
    padding: 10px 12px;
    border-radius: $cf-radius-inner-sm;
    background: var(--cf-clay-tint);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  &__note-label {
    font-size: 12px;
    color: var(--cf-clay);
    font-weight: 500;
  }

  &__note-text {
    font-size: 13px;
    line-height: 1.6;
    color: var(--cf-ink);
  }

  &__pending {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 12px;
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__history {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px dashed var(--cf-hairline);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  &__history-title {
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__history-item {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    font-size: 12px;
  }

  &__history-status {
    font-weight: 500;

    &.is-olive {
      color: var(--cf-olive);
    }

    &.is-clay {
      color: var(--cf-clay);
    }
  }

  &__history-reason {
    width: 100%;
    font-size: 12px;
    line-height: 1.6;
    color: var(--cf-ink-2);
  }
}
</style>
