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
            <cf-icon name="plus" :size="14" color="#FFFFFF" />
            <text>发布新帖</text>
          </view>
          <view class="ce-btn ce-btn--ghost ce-btn--sm" @click="load">
            <cf-icon name="refresh" :size="14" color="#1F2937" />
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
              :class="item.status === 'published' ? 'ce-tag--primary' : 'ce-tag--danger'"
            >{{ item.status === 'published' ? '已发布' : '已下架' }}</text>
            <text class="my-card__time cf-num">{{ formatTime(item.createdAt) }}</text>
          </view>

          <text class="my-card__title" @click="goDetail(item)">{{ item.title }}</text>
          <text class="my-card__excerpt">{{ item.content }}</text>

          <view class="my-card__foot">
            <view class="my-card__stats">
              <text class="cf-num">赞 {{ item.likeCount }}</text>
              <text class="cf-num">评论 {{ item.commentCount }}</text>
              <text class="cf-num">浏览 {{ viewsOf(item) }}</text>
            </view>
            <view class="my-card__ops">
              <text v-if="item.status === 'published'" class="my-op" @click="goDetail(item)">查看</text>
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
        <text class="ce-state__desc">去社区分享你的校园美食体验吧</text>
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
    confirmColor: '#DC2626',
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

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
</script>

<style lang="scss">
@import './community.scss';

.page-my-posts {
  padding-bottom: 72px;
}

.my-head {
  padding-top: 12px;

  &__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  &__title-wrap {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }

  &__title {
    font-size: 20px;
    font-weight: 700;
    color: $ce-text;
  }

  &__sub {
    font-size: 12px;
    color: $ce-text-2;
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
}

.my-body {
  padding-top: 14px;
}

.my-list {
  display: flex;
  flex-direction: column;
  gap: $ce-gap;
}

.my-card {
  padding: 14px;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  &__time {
    font-size: 12px;
    color: $ce-text-3;
  }

  &__title {
    display: block;
    margin-top: 10px;
    font-size: 16px;
    font-weight: 600;
    line-height: 1.45;
    color: $ce-text;
    word-break: break-word;
  }

  &__excerpt {
    display: block;
    margin-top: 6px;
    font-size: 14px;
    line-height: 1.6;
    color: $ce-text-2;
    word-break: break-word;
    @include ce-two-line;
  }

  &__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid $ce-border;
  }

  &__stats {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 12px;
    color: $ce-text-2;
  }

  &__ops {
    display: flex;
    align-items: center;
    gap: 14px;
  }
}

.my-op {
  font-size: 13px;
  color: $ce-primary;

  &--danger {
    color: $ce-danger;
  }
}
</style>
