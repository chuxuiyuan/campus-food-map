<template>
  <view class="page-my-posts ce-page">
    <cf-nav :back="true" active="community" />

    <view class="ce-container my-head">
      <view class="my-head__row">
        <view class="my-head__title-wrap">
          <text class="my-head__title">我的帖子</text>
          <text class="my-head__sub cf-num">共 {{ posts.length }} 条</text>
        </view>
        <view class="my-head__actions">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="goCreate">
            <cf-icon name="plus" :size="14"  />
            <text>发布新帖</text>
          </view>
          <view class="ce-btn ce-btn--ghost ce-btn--sm" @click="load">
            <cf-icon name="refresh" :size="14"  />
            <text>刷新</text>
          </view>
        </view>
      </view>
    </view>

    <view class="ce-container my-body">
      <view v-if="posts.length" class="my-list">
        <view v-for="item in posts" :key="item.id" class="ce-card my-card">
          <view class="my-card__head">
            <text
              class="ce-tag"
              :class="statusClass(item.status)"
            >{{ statusLabel(item.status) }}</text>
            <text class="my-card__time cf-num">{{ formatTime(item.createdAt) }}</text>
          </view>

          <text class="my-card__title" @click="goDetail(item)">{{ item.title }}</text>
          <text class="my-card__excerpt">{{ item.content }}</text>
          <text v-if="item.status === 'rejected' && item.reviewNote" class="my-card__review">
            驳回原因：{{ item.reviewNote }}
          </text>
          <text v-else-if="item.status === 'pending'" class="my-card__review my-card__review--pending">
            正在等待板块审核，通过后自动公开
          </text>

          <view class="my-card__foot">
            <view class="my-card__stats">
              <text class="cf-num">赞 {{ item.likeCount }}</text>
              <text class="cf-num">评论 {{ item.commentCount }}</text>
              <text class="cf-num">浏览 {{ viewsOf(item) }}</text>
            </view>
            <view class="my-card__ops">
              <text class="my-op" @click="goDetail(item)">查看</text>
              <text class="my-op" @click="goEdit(item)">编辑</text>
              <text class="my-op my-op--danger" @click="onDelete(item)">删除</text>
            </view>
          </view>
        </view>
      </view>

      <view v-else-if="loading" class="ce-state-plain">
        <text>正在加载我的帖子…</text>
      </view>

      <view v-else-if="failed" class="ce-card ce-state">
        <text class="ce-state__title">加载失败</text>
        <text class="ce-state__desc">网络开小差了，请稍后重试</text>
        <view class="ce-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="load">重试</view>
        </view>
      </view>

      <view v-else class="ce-card ce-state">
        <text class="ce-state__title">还没有发布过帖子</text>
        <view class="ce-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="goCreate">发布帖子</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import { deletePost, fetchMyPosts } from '../../api/community-posts.js'
import { hasSession } from '../../utils/session.js'
import { requireLogin } from '../../utils/auth-guard.js'
import { getPostViews } from './community-store.js'

const posts = ref([])
const loading = ref(false)
const failed = ref(false)

onShow(() => {
  if (!hasSession()) {
    requireLogin({ redirect: '/pages/community/my-posts' })
    return
  }
  load()
})

async function load() {
  if (loading.value) return
  loading.value = true
  failed.value = false
  try {
    const data = await fetchMyPosts({ page: 1, pageSize: 50 })
    posts.value = Array.isArray(data?.list) ? data.list : []
  } catch (error) {
    failed.value = true
    uni.showToast({ title: (error && error.message) || '加载失败，请稍后重试', icon: 'none' })
  } finally {
    loading.value = false
  }
}

function viewsOf(item) {
  return getPostViews(item?.id)
}

function goDetail(item) {
  if (!item || item.status !== 'published') {
    uni.showToast({ title: '该帖子已被管理员下架，暂不可公开展示', icon: 'none' })
    return
  }
  uni.navigateTo({ url: `/pages/community/detail?id=${encodeURIComponent(String(item.id))}` })
}

function goEdit(item) {
  if (!item) return
  if (item.status !== 'published') {
    uni.showToast({ title: '已下架的帖子不能编辑', icon: 'none' })
    return
  }
  uni.navigateTo({ url: `/pages/community/create?id=${encodeURIComponent(String(item.id))}` })
}

function goCreate() {
  uni.navigateTo({ url: '/pages/community/create' })
}

function onDelete(item) {
  uni.showModal({
    title: '删除帖子',
    content: `确定删除《${item.title}》吗？删除后不可恢复。`,
    confirmText: '删除',
    confirmColor: '#8e2a20',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await deletePost(item.id)
        uni.showToast({ title: '帖子已删除', icon: 'none' })
        await load()
      } catch (error) {
        uni.showToast({ title: (error && error.message) || '删除失败', icon: 'none' })
      }
    }
  })
}

function statusLabel(status) {
  if (status === 'pending') return '审核中'
  if (status === 'rejected') return '已驳回'
  if (status === 'hidden') return '已下架'
  return '已发布'
}

function statusClass(status) {
  if (status === 'pending') return 'ce-tag--pending'
  if (status === 'rejected' || status === 'hidden') return 'ce-tag--danger'
  return 'ce-tag--primary'
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
</script>

<style lang="scss">
.my-card__review {
  display: block;
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: 10px;
  background: rgba(142, 42, 32, 0.08);
  color: var(--cf-danger);
  font-size: 12px;
  line-height: 1.6;
}

.my-card__review--pending {
  background: rgba(201, 135, 58, 0.14);
  color: #9a5d18;
}

.ce-tag--pending {
  background: rgba(201, 135, 58, 0.16);
  color: #9a5d18;
}
@import './community.scss';

.page-my-posts {
  padding-bottom: 84px;
}

.my-head {
  padding-top: 40px;

  &__row {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
  }

  &__title-block {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__title-wrap {
    display: flex;
    align-items: baseline;
    gap: 10px;
  }

  &__title {
    @include cf-serif;
    font-size: 32px;
    line-height: 1.2;
    color: $cf-ink;
  }

  &__sub {
    font-size: 12px;
    color: $cf-ink-3;
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  @media (min-width: 768px) {
    padding-top: 56px;

    &__title {
      font-size: 42px;
    }
  }
}

.my-body {
  padding-top: 36px;
  padding-bottom: 40px;

  @media (min-width: 768px) {
    padding-top: 72px;
  }
}

.my-list {
  display: flex;
  flex-direction: column;
  gap: 30px;
  max-width: 860px;
}

.my-card {
  padding: 20px 18px 16px;

  @media (min-width: 768px) {
    padding: 26px 30px 20px;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  &__time {
    font-size: 12px;
    color: $cf-ink-3;
  }

  &__title {
    display: block;
    margin-top: 12px;
    @include cf-serif;
    font-size: 21px;
    font-weight: 600;
    line-height: 1.45;
    color: $cf-ink;
    word-break: break-word;
  }

  &__excerpt {
    display: block;
    margin-top: 8px;
    font-size: 14px;
    line-height: 1.75;
    color: $cf-ink-2;
    word-break: break-word;
    white-space: pre-line;
    @include ce-two-line;
  }

  &__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-top: 18px;
    padding-top: 14px;
    border-top: 1px solid $cf-hairline;
  }

  &__stats {
    display: flex;
    align-items: center;
    gap: 14px;
    font-size: 12px;
    color: $cf-ink-3;
  }

  &__ops {
    display: flex;
    align-items: center;
    gap: 6px;
  }
}

.my-op {
  padding: 6px 11px;
  border-radius: $cf-radius-pill;
  font-size: 13px;
  color: $cf-clay;
  transition: background-color 0.2s ease;

  &:active {
    background: $cf-clay-tint;
  }

  &--danger {
    color: $cf-danger;
  }
}
</style>
