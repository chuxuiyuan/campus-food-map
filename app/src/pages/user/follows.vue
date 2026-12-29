<template>
  <view class="ce-page">
    <cf-nav :back="true" active="" />

    <view class="ce-container follows-body">
      <view class="follows-tabs">
        <view
          class="follows-tab"
          :class="{ 'is-active': type === 'following' }"
          @click="switchType('following')"
        >关注 {{ followingTotal }}</view>
        <view
          class="follows-tab"
          :class="{ 'is-active': type === 'followers' }"
          @click="switchType('followers')"
        >粉丝 {{ followersTotal }}</view>
      </view>

      <view v-if="loading && !list.length" class="ce-state-plain">
        <text>正在加载列表…</text>
      </view>

      <view v-else-if="!list.length" class="ce-card ce-state">
        <text class="ce-state__title">{{ type === 'following' ? '还没有关注任何人' : '还没有粉丝' }}</text>
        <text class="ce-state__desc">公开的关注与粉丝列表会展示在这里</text>
      </view>

      <view v-else class="follow-list">
        <view
          v-for="item in list"
          :key="item.id"
          class="ce-card follow-item"
          @click="goProfile(item.id)"
        >
          <image
            v-if="item.avatarUrl"
            class="ce-avatar ce-avatar--sm"
            :src="resolveImageUrl(item.avatarUrl)"
            mode="aspectFill"
          />
          <view v-else class="ce-avatar ce-avatar--sm">
            <text>{{ initialOf(item.nickname) }}</text>
          </view>
          <view class="follow-item__info">
            <text class="follow-item__name">{{ item.nickname || '未设置昵称' }}</text>
            <text class="follow-item__time cf-num">{{ formatTime(item.followedAt) }}</text>
          </view>
          <text v-if="item.isSelf" class="ce-tag">我自己</text>
          <text v-else-if="item.isFollowing" class="ce-tag ce-tag--primary">已关注</text>
          <cf-icon v-else name="chevronRight" :size="15" color="#9CA3AF" />
        </view>

        <view v-if="hasMore" class="follows-more" @click="loadMore">
          <text class="cf-num">{{ loadingMore ? '加载中…' : '加载更多' }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import { fetchFollowers, fetchFollowing } from '../../api/social.js'
import { resolveImageUrl } from '../../utils/storage.js'

const targetId = ref('')
const type = ref('following')
const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = 20
const loading = ref(false)
const loadingMore = ref(false)
const followingTotal = ref(0)
const followersTotal = ref(0)

const hasMore = computed(() => list.value.length < total.value)

onLoad((options) => {
  targetId.value = options && options.id ? decodeURIComponent(String(options.id)) : ''
  type.value = options && options.type === 'followers' ? 'followers' : 'following'
  load(true)
  loadCounts()
})

async function loadCounts() {
  if (!targetId.value) return
  try {
    const [following, followers] = await Promise.all([
      fetchFollowing(targetId.value, { page: 1, pageSize: 1 }),
      fetchFollowers(targetId.value, { page: 1, pageSize: 1 })
    ])
    followingTotal.value = Number(following?.total) || 0
    followersTotal.value = Number(followers?.total) || 0
  } catch (error) {
    // ignore
  }
}

async function load(reset = true) {
  if (!targetId.value) return
  if (reset ? loading.value : loadingMore.value) return
  const targetPage = reset ? 1 : page.value + 1
  if (reset) loading.value = true
  else loadingMore.value = true
  try {
    const fetcher = type.value === 'followers' ? fetchFollowers : fetchFollowing
    const data = await fetcher(targetId.value, { page: targetPage, pageSize })
    const chunk = Array.isArray(data?.list) ? data.list : []
    list.value = reset ? chunk : list.value.concat(chunk)
    total.value = Number(data?.total) || list.value.length
    page.value = targetPage
    if (type.value === 'followers') followersTotal.value = total.value
    else followingTotal.value = total.value
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '列表加载失败', icon: 'none' })
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

function switchType(next) {
  if (type.value === next) return
  type.value = next
  list.value = []
  total.value = 0
  page.value = 1
  load(true)
}

function loadMore() {
  if (!hasMore.value || loading.value || loadingMore.value) return
  load(false)
}

function goProfile(id) {
  uni.navigateTo({ url: `/pages/user/profile?id=${encodeURIComponent(String(id))}` })
}

function initialOf(name) {
  return String(name || '同').trim().slice(0, 1).toUpperCase()
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
</script>

<style lang="scss">
@import '../community/community.scss';

.follows-body {
  padding-top: 16px;
}

.follows-tabs {
  display: flex;
  gap: 10px;
  margin-bottom: 14px;
}

.follows-tab {
  flex: 1;
  height: 38px;
  line-height: 38px;
  text-align: center;
  border: 1px solid $ce-border;
  border-radius: $ce-radius-sm;
  background: #ffffff;
  font-size: 13px;
  color: $ce-text-2;

  &.is-active {
    border-color: $ce-primary;
    background: $ce-primary-soft;
    color: $ce-primary;
    font-weight: 600;
  }
}

.follow-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.follow-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;

  &__info {
    flex: 1;
    min-width: 0;
  }

  &__name {
    display: block;
    font-size: 14px;
    font-weight: 600;
    color: $ce-text;
  }

  &__time {
    display: block;
    margin-top: 3px;
    font-size: 11px;
    color: $ce-text-3;
  }
}

.follows-more {
  padding: 14px 0;
  text-align: center;
  font-size: 13px;
  color: $ce-text-2;
}
</style>
