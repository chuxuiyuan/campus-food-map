<template>
  <view class="ce-page">
    <cf-nav :back="true" active="" />

    <view class="ce-container user-body">
      <view v-if="loading && !profile" class="ce-state-plain">
        <text>正在加载个人主页…</text>
      </view>

      <view v-else-if="!profile" class="ce-card ce-state">
        <text class="ce-state__title">用户不存在或加载失败</text>
        <text class="ce-state__desc">请稍后重试，或返回社区浏览其他内容</text>
        <view class="ce-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="load">重试</view>
        </view>
      </view>

      <template v-else>
        <view class="ce-card user-card">
          <view class="user-card__top">
            <image
              v-if="profile.avatarUrl"
              class="user-card__avatar"
              :src="resolveImageUrl(profile.avatarUrl)"
              mode="aspectFill"
            />
            <view v-else class="user-card__avatar user-card__avatar--text">
              <text>{{ initialOf(profile.nickname) }}</text>
            </view>
            <view class="user-card__info">
              <text class="user-card__name">{{ profile.nickname || '未设置昵称' }}</text>
              <text class="user-card__meta cf-num">加入于 {{ formatDate(profile.createdAt) || '—' }}</text>
            </view>
          </view>

          <view class="user-stats">
            <view class="user-stat">
              <text class="user-stat__value cf-num">{{ profile.postCount || 0 }}</text>
              <text class="user-stat__label">帖子</text>
            </view>
            <view class="user-stat" @click="goFollows('following')">
              <text class="user-stat__value cf-num">{{ profile.followingCount || 0 }}</text>
              <text class="user-stat__label">关注</text>
            </view>
            <view class="user-stat" @click="goFollows('followers')">
              <text class="user-stat__value cf-num">{{ profile.followersCount || 0 }}</text>
              <text class="user-stat__label">粉丝</text>
            </view>
          </view>

          <view class="user-actions">
            <template v-if="profile.isSelf">
              <view class="ce-btn ce-btn--ghost ce-btn--sm" @click="goMyProfile">编辑资料</view>
              <view class="ce-btn ce-btn--primary ce-btn--sm" @click="goMessages">我的私信</view>
            </template>
            <template v-else>
              <view
                class="ce-btn ce-btn--sm"
                :class="profile.isFollowing ? 'ce-btn--ghost' : 'ce-btn--primary'"
                @click="onToggleFollow"
              >{{ profile.isFollowing ? '已关注' : '关注' }}</view>
              <view class="ce-btn ce-btn--ghost ce-btn--sm" @click="startMessage">
                <cf-icon name="chat" :size="13" color="#1F2937" />
                <text>私信</text>
              </view>
            </template>
          </view>
        </view>

        <view class="user-section-title">
          <text>TA 的帖子</text>
          <text class="user-section-title__count cf-num">{{ postTotal }} 条</text>
        </view>

        <view v-if="postLoading && !posts.length" class="ce-state-plain">
          <text>正在加载帖子…</text>
        </view>
        <view v-else-if="!posts.length" class="ce-card ce-state">
          <text class="ce-state__title">还没有公开帖子</text>
          <text class="ce-state__desc">TA 发布的帖子会展示在这里</text>
        </view>
        <view v-else class="user-posts">
          <view
            v-for="item in posts"
            :key="item.id"
            class="ce-card user-post"
            @click="goPost(item)"
          >
            <view class="user-post__head">
              <text class="user-post__title">{{ item.title }}</text>
              <view class="user-post__tags">
                <text v-if="item.isPinned" class="ce-tag ce-tag--danger">置顶</text>
                <text v-if="item.isFeatured" class="ce-tag ce-tag--primary">加精</text>
              </view>
            </view>
            <text class="user-post__excerpt">{{ item.content }}</text>
            <view class="user-post__foot">
              <text class="cf-num">{{ formatTime(item.createdAt) }}</text>
              <text class="cf-num">赞 {{ item.likeCount || 0 }} · 评论 {{ item.commentCount || 0 }}</text>
            </view>
          </view>
        </view>
      </template>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onPullDownRefresh, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import {
  createConversation,
  fetchUserPosts,
  fetchUserProfile,
  followUser,
  unfollowUser
} from '../../api/social.js'
import { getSession, hasSession } from '../../utils/session.js'
import { getCurrentPageUrl, requireLogin } from '../../utils/auth-guard.js'
import { resolveImageUrl } from '../../utils/storage.js'

const targetId = ref('')
const profile = ref(null)
const posts = ref([])
const postTotal = ref(0)
const loading = ref(false)
const postLoading = ref(false)
const followBusy = ref(false)
const loggedIn = ref(false)

const currentUserId = computed(() => getSession()?.user?.id || '')

onLoad((options) => {
  targetId.value = options && options.id ? decodeURIComponent(String(options.id)) : ''
})

onShow(() => {
  loggedIn.value = hasSession()
  if (!targetId.value) {
    if (currentUserId.value) targetId.value = currentUserId.value
    else return
  }
  load()
})

onPullDownRefresh(async () => {
  if (targetId.value) await load()
  uni.stopPullDownRefresh()
})

async function load() {
  if (!targetId.value || loading.value) return
  loading.value = true
  postLoading.value = true
  try {
    const [userData, postsData] = await Promise.all([
      fetchUserProfile(targetId.value),
      fetchUserPosts(targetId.value, { page: 1, pageSize: 50, sort: 'latest' }).catch(() => null)
    ])
    profile.value = {
      ...userData,
      isSelf: Boolean(userData?.isSelf || (currentUserId.value && String(currentUserId.value) === String(targetId.value)))
    }
    posts.value = Array.isArray(postsData?.list) ? postsData.list : []
    postTotal.value = Number(postsData?.total) || posts.value.length
  } catch (error) {
    if (!profile.value) profile.value = null
    uni.showToast({ title: (error && error.message) || '个人主页加载失败', icon: 'none' })
  } finally {
    loading.value = false
    postLoading.value = false
  }
}

async function onToggleFollow() {
  if (!profile.value) return
  if (!hasSession()) {
    requireLogin({ redirect: getCurrentPageUrl() })
    return
  }
  if (followBusy.value) return
  followBusy.value = true
  try {
    const result = profile.value.isFollowing
      ? await unfollowUser(profile.value.id)
      : await followUser(profile.value.id)
    profile.value = {
      ...profile.value,
      isFollowing: Boolean(result.following),
      followersCount: Number(result.followersCount) || 0,
      followingCount: Number(result.followingCount) || profile.value.followingCount || 0
    }
    uni.showToast({ title: result.following ? '关注成功' : '已取消关注', icon: 'none' })
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '操作失败，请稍后重试', icon: 'none' })
  } finally {
    followBusy.value = false
  }
}

async function startMessage() {
  if (!profile.value) return
  if (!hasSession()) {
    requireLogin({ redirect: getCurrentPageUrl() })
    return
  }
  try {
    const conversation = await createConversation(profile.value.id)
    if (conversation && conversation.id) {
      const name = encodeURIComponent(profile.value.nickname || '')
      uni.navigateTo({ url: `/pages/messages/chat?id=${conversation.id}&name=${name}` })
    }
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '发起私信失败', icon: 'none' })
  }
}

function goFollows(type) {
  if (!profile.value) return
  uni.navigateTo({
    url: `/pages/user/follows?id=${encodeURIComponent(profile.value.id)}&type=${type}`
  })
}

function goPost(item) {
  uni.navigateTo({ url: `/pages/community/detail?id=${encodeURIComponent(String(item.id))}` })
}

function goMyProfile() {
  uni.navigateTo({ url: '/pages/profile/index' })
}

function goMessages() {
  uni.navigateTo({ url: '/pages/messages/index' })
}

function initialOf(name) {
  return String(name || '同').trim().slice(0, 1).toUpperCase()
}

function formatDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
</script>

<style lang="scss">
@import '../community/community.scss';

.user-body {
  padding-top: 16px;
}

.user-card {
  padding: 18px;

  &__top {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  &__avatar {
    width: 58px;
    height: 58px;
    border-radius: 50%;
    background: $ce-primary-soft;
    flex-shrink: 0;

    &--text {
      display: flex;
      align-items: center;
      justify-content: center;
      color: $ce-primary;
      font-size: 22px;
      font-weight: 600;
    }
  }

  &__info {
    flex: 1;
    min-width: 0;
  }

  &__name {
    display: block;
    font-size: 19px;
    font-weight: 700;
    color: $ce-text;
  }

  &__meta {
    display: block;
    margin-top: 5px;
    font-size: 12px;
    color: $ce-text-2;
  }
}

.user-stats {
  display: flex;
  align-items: center;
  justify-content: space-around;
  margin-top: 18px;
  padding: 12px 0;
  border-top: 1px solid $ce-border;
  border-bottom: 1px solid $ce-border;
}

.user-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;

  &__value {
    font-size: 17px;
    font-weight: 700;
    color: $ce-text;
  }

  &__label {
    font-size: 12px;
    color: $ce-text-2;
  }
}

.user-actions {
  display: flex;
  gap: 10px;
  margin-top: 16px;
}

.user-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 20px 2px 10px;
  font-size: 14px;
  font-weight: 600;
  color: $ce-text;

  &__count {
    font-size: 12px;
    font-weight: 400;
    color: $ce-text-2;
  }
}

.user-posts {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.user-post {
  padding: 14px;

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
  }

  &__title {
    font-size: 15px;
    font-weight: 600;
    color: $ce-text;
    line-height: 1.45;
  }

  &__tags {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
  }

  &__excerpt {
    display: block;
    margin-top: 6px;
    font-size: 13px;
    line-height: 1.65;
    color: $ce-text-2;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  &__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 10px;
    font-size: 11px;
    color: $ce-text-3;
  }
}
</style>
