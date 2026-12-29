<template>
  <view class="page-community ce-page">
    <cf-nav active="community" />

    <view class="ce-container community-head">
      <view class="community-head__row">
        <text class="community-head__title">校园食集 · 社区</text>
        <view class="community-head__links">
          <text class="community-head__link" @click="goMyPosts">我的帖子</text>
          <text class="community-head__link" @click="goVotes">投票</text>
        </view>
      </view>

      <view class="ce-search">
        <cf-icon name="search" :size="16" color="#9CA3AF" />
        <input
          v-model="keyword"
          class="ce-search__input"
          type="text"
          placeholder="搜索帖子标题或正文"
          confirm-type="search"
          @confirm="onSearch"
        />
        <view v-if="keyword" class="ce-search__clear" @click="clearKeyword">
          <cf-icon name="close" :size="14" color="#9CA3AF" />
        </view>
        <view class="ce-search__btn" @click="onSearch">搜索</view>
      </view>

      <scroll-view
        class="ce-tabs"
        scroll-x
        :scroll-into-view="activeTabId"
        :show-scrollbar="false"
      >
        <view class="ce-tabs__inner">
          <view
            v-for="(tab, index) in CATEGORY_TABS"
            :id="`ce-tab-${index}`"
            :key="tab"
            class="ce-tab"
            :class="{ 'is-active': activeTab === tab }"
            @click="onTabChange(tab)"
          >
            <text class="ce-tab__text">{{ tab }}</text>
          </view>
        </view>
      </scroll-view>
    </view>

    <view class="ce-container community-body">
      <!-- 加载失败且无缓存 -->
      <view v-if="failed && !rawPosts.length && !loading" class="ce-card ce-state">
        <text class="ce-state__title">加载失败</text>
        <text class="ce-state__desc">网络开小差了，请检查网络后重试</text>
        <view class="ce-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="reload">重试</view>
        </view>
      </view>

      <!-- 首次加载 -->
      <view v-else-if="loading && !rawPosts.length" class="ce-state-plain">
        <text>正在加载社区帖子…</text>
      </view>

      <!-- 空状态 -->
      <view v-else-if="!displayPosts.length" class="ce-card ce-state">
        <text class="ce-state__title">{{ activeTab === '关注' ? '关注的人还没有发布帖子' : isFiltering ? '没有找到相关帖子' : '还没有帖子，来发布第一条吧' }}</text>
        <text class="ce-state__desc">
          {{ isFiltering ? '换个关键词或分类试试' : '分享你最近发现的校园好味道' }}
        </text>
        <view class="ce-state__action">
          <view v-if="isFiltering" class="ce-btn ce-btn--ghost ce-btn--sm" @click="resetFilter">清除筛选</view>
          <view v-else class="ce-btn ce-btn--primary ce-btn--sm" @click="goCreate">发布帖子</view>
        </view>
      </view>

      <!-- 帖子列表 -->
      <view v-else class="post-list">
        <view v-if="failed" class="community-retry">
          <text>加载失败，当前显示上次内容</text>
          <text class="community-retry__btn" @click="reload">重试</text>
        </view>

        <view v-for="item in displayPosts" :key="item.id" class="ce-card post-card">
          <view class="post-card__head">
            <image
              v-if="avatarUrlOf(item)"
              class="ce-avatar ce-avatar--sm"
              :src="avatarUrlOf(item)"
              mode="aspectFill"
            />
            <view v-else class="ce-avatar ce-avatar--sm">
              <text>{{ avatarText(authorNameOf(item)) }}</text>
            </view>
            <view class="post-card__meta" @click.stop="goUserProfile(authorIdOf(item))">
              <text class="post-card__author">{{ authorNameOf(item) }}</text>
              <text class="post-card__time cf-num">
                {{ formatRelativeTime(item.createdAt) }} · 浏览 {{ viewCountOf(item) }}
              </text>
            </view>
            <view class="post-card__tags">
              <text v-if="item.isPinned" class="ce-tag ce-tag--danger">置顶</text>
              <text v-if="item.isFeatured" class="ce-tag ce-tag--primary">加精</text>
              <text class="ce-tag post-card__cat">{{ categoryOf(item) }}</text>
            </view>
          </view>

          <view class="post-card__main" @click="goDetail(item.id)">
            <text class="post-card__title">{{ item.title }}</text>
            <text class="post-card__excerpt">{{ item.content }}</text>
            <view v-if="item.images && item.images.length" class="post-card__images">
              <image
                v-for="(img, idx) in item.images.slice(0, 3)"
                :key="idx"
                class="post-card__image"
                :src="resolvePostImage(img)"
                mode="aspectFill"
              />
              <text v-if="item.images.length > 3" class="post-card__image-more cf-num">
                +{{ item.images.length - 3 }}
              </text>
            </view>
          </view>

          <view v-if="item.shop" class="post-card__shop" @click="goDetail(item.id)">
            <cf-icon name="bowl" :size="14" color="#2563EB" />
            <text class="post-card__shop-name">{{ item.shop.name }}</text>
            <text class="post-card__shop-label">关联店铺</text>
          </view>

          <view class="post-card__foot">
            <view
              class="post-card__act"
              :class="{ 'is-active': item.likedByMe, 'is-guest': !loggedIn }"
              @click.stop="onCardLike(item)"
            >
              <cf-icon
                name="heart"
                :size="15"
                :color="item.likedByMe ? '#2563EB' : loggedIn ? '#6B7280' : '#9CA3AF'"
              />
              <text class="cf-num">{{ item.likedByMe ? '已赞' : '点赞' }} {{ item.likeCount }}</text>
            </view>
            <view
              class="post-card__act"
              :class="{ 'is-guest': !loggedIn }"
              @click.stop="onCardComment(item)"
            >
              <cf-icon name="clipboard" :size="15" :color="loggedIn ? '#6B7280' : '#9CA3AF'" />
              <text class="cf-num">评论 {{ item.commentCount }}</text>
            </view>
            <view
              v-if="item.hasVote"
              class="post-card__act"
              :class="{ 'is-guest': !loggedIn }"
              @click.stop="onCardVote(item)"
            >
              <cf-icon name="star" :size="15" :color="loggedIn ? '#6B7280' : '#9CA3AF'" />
              <text>投票</text>
            </view>
            <view class="post-card__more" @click.stop="goDetail(item.id)">
              <text>查看详情</text>
              <cf-icon name="arrowRight" :size="13" color="#6B7280" />
            </view>
          </view>
        </view>

        <view v-if="hasMore" class="community-more" @click="loadNext">
          <text class="cf-num">{{ loadingMore ? '加载中…' : '加载更多' }}</text>
        </view>
        <view v-else class="community-end">
          <text>没有更多了</text>
        </view>
      </view>
    </view>

    <!-- 右下角发帖按钮 -->
    <view class="community-fab" @click="goCreate">
      <cf-icon name="edit" :size="17" color="#FFFFFF" />
      <text class="community-fab__text">发帖</text>
    </view>
  </view>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { onPullDownRefresh, onReachBottom, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import { fetchPosts, likePost, unlikePost } from '../../api/community-posts.js'
import { hasSession } from '../../utils/session.js'
import { requireLogin } from '../../utils/auth-guard.js'
import { resolveImageUrl } from '../../utils/storage.js'
import {
  getPostCategoryMap,
  getPostViews,
  inferPostCategory
} from './community-store.js'

const CACHE_KEY = 'campus_food_posts_cache'
const pageSize = 10
const CATEGORY_TABS = ['推荐', '最新', '热门', '关注', '美食分享', '店铺讨论', '求助']
const CONTENT_TABS = ['美食分享', '店铺讨论', '求助']
const CATEGORY_CODES = { 美食分享: 'food', 店铺讨论: 'shop', 求助: 'help' }
const CATEGORY_LABELS = { food: '美食分享', shop: '店铺讨论', help: '求助' }

const rawPosts = ref([])
const rawTotal = ref(0)
const page = ref(1)
const keyword = ref('')
const appliedKeyword = ref('')
const activeTab = ref('推荐')
const loading = ref(false)
const loadingMore = ref(false)
const failed = ref(false)
const loggedIn = ref(false)
const categoryMap = ref({})
const likingId = ref('')

const activeTabId = computed(() => {
  const index = CATEGORY_TABS.indexOf(activeTab.value)
  return index >= 0 ? `ce-tab-${index}` : ''
})

const hasMore = computed(() => rawPosts.value.length < rawTotal.value)
const isFiltering = computed(
  () =>
    Boolean(appliedKeyword.value) ||
    CONTENT_TABS.includes(activeTab.value) ||
    activeTab.value === '关注'
)

const displayPosts = computed(() =>
  rawPosts.value.map((item) => ({ ...item, views: getPostViews(item.id) }))
)

function cacheKey() {
  return `${CACHE_KEY}_${activeTab.value}_${appliedKeyword.value.trim() || 'all'}`
}

function buildQueryParams(targetPage) {
  const params = {
    page: targetPage,
    pageSize,
    keyword: appliedKeyword.value || undefined
  }
  if (activeTab.value === '推荐') params.sort = 'recommended'
  else if (activeTab.value === '最新') params.sort = 'latest'
  else if (activeTab.value === '热门') params.sort = 'hot'
  else if (activeTab.value === '关注') {
    params.feed = 'following'
    params.sort = 'latest'
  } else if (CATEGORY_CODES[activeTab.value]) {
    params.category = CATEGORY_CODES[activeTab.value]
  }
  return params
}

function readCache() {
  try {
    const raw = uni.getStorageSync(cacheKey())
    if (raw && Array.isArray(raw.list)) {
      rawPosts.value = raw.list
      rawTotal.value = Number(raw.total) || raw.list.length
    }
  } catch (e) {
    // ignore
  }
}

function writeCache() {
  try {
    uni.setStorageSync(cacheKey(), {
      list: rawPosts.value,
      total: rawTotal.value,
      syncedAt: Date.now()
    })
  } catch (e) {
    // ignore
  }
}

async function load(reset = true) {
  if (reset ? loading.value : loadingMore.value) return
  const targetPage = reset ? 1 : page.value + 1
  if (reset) loading.value = true
  else loadingMore.value = true
  try {
    const data = await fetchPosts(buildQueryParams(targetPage))
    const chunk = Array.isArray(data?.list) ? data.list : []
    if (reset) {
      rawPosts.value = chunk
    } else {
      const seen = new Set(rawPosts.value.map((item) => item.id))
      rawPosts.value = rawPosts.value.concat(chunk.filter((item) => !seen.has(item.id)))
    }
    rawTotal.value = Number(data?.total) || rawPosts.value.length
    page.value = targetPage
    failed.value = false
    writeCache()
  } catch (error) {
    failed.value = true
    if (reset) {
      const before = rawPosts.value.length
      readCache()
      if (rawPosts.value.length) {
        if (before) uni.showToast({ title: '社区加载失败，已显示缓存', icon: 'none' })
      }
    } else {
      uni.showToast({ title: (error && error.message) || '加载失败，请稍后重试', icon: 'none' })
    }
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

async function ensureFilteredLoaded() {
  let guard = 0
  while (
    CONTENT_TABS.includes(activeTab.value) &&
    displayPosts.value.length < 4 &&
    hasMore.value &&
    !loading.value &&
    !failed.value &&
    guard < 3
  ) {
    guard += 1
    await load(false)
  }
}

function reload() {
  load(true)
}

function onSearch() {
  appliedKeyword.value = keyword.value.trim()
  rawPosts.value = []
  rawTotal.value = 0
  failed.value = false
  load(true)
}

function clearKeyword() {
  keyword.value = ''
  appliedKeyword.value = ''
  rawPosts.value = []
  rawTotal.value = 0
  failed.value = false
  load(true)
}

function resetFilter() {
  keyword.value = ''
  appliedKeyword.value = ''
  activeTab.value = '推荐'
  rawPosts.value = []
  rawTotal.value = 0
  failed.value = false
  load(true)
}

function onTabChange(tab) {
  if (activeTab.value === tab) return
  if (tab === '关注' && !hasSession()) {
    activeTab.value = '关注'
    requireLogin({ redirect: '/pages/community/index' })
    return
  }
  activeTab.value = tab
  rawPosts.value = []
  rawTotal.value = 0
  page.value = 1
  failed.value = false
  load(true)
}

function loadNext() {
  if (!hasMore.value || loading.value || loadingMore.value) return
  load(false)
}

function updateRawPost(id, patch) {
  rawPosts.value = rawPosts.value.map((item) =>
    String(item.id) === String(id) ? { ...item, ...patch } : item
  )
  writeCache()
}

async function onCardLike(item) {
  if (!item || !item.id) return
  if (!hasSession()) {
    requireLogin({
      redirect: `/pages/community/detail?id=${encodeURIComponent(String(item.id))}`,
      action: { type: 'post-like', postId: item.id }
    })
    return
  }
  if (likingId.value === String(item.id)) return
  likingId.value = String(item.id)
  try {
    const result = item.likedByMe ? await unlikePost(item.id) : await likePost(item.id)
    updateRawPost(item.id, {
      likedByMe: Boolean(result.liked),
      likeCount: Number(result.likeCount) || 0
    })
    uni.showToast({ title: result.liked ? '点赞成功' : '已取消点赞', icon: 'none' })
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '操作失败，请稍后重试', icon: 'none' })
  } finally {
    likingId.value = ''
  }
}

function onCardComment(item) {
  if (!item || !item.id) return
  const detailUrl = `/pages/community/detail?id=${encodeURIComponent(String(item.id))}`
  if (!hasSession()) {
    requireLogin({
      redirect: detailUrl,
      action: { type: 'post-comment', postId: item.id }
    })
    return
  }
  uni.navigateTo({ url: `${detailUrl}&focus=comment` })
}

function onCardVote(item) {
  if (!item || !item.id) return
  const detailUrl = `/pages/community/detail?id=${encodeURIComponent(String(item.id))}`
  if (!hasSession()) {
    requireLogin({ redirect: detailUrl })
    return
  }
  uni.navigateTo({ url: detailUrl })
}

function authorNameOf(item) {
  return item?.author?.nickname || item?.authorName || '未设置昵称'
}

function avatarUrlOf(item) {
  const raw = String(item?.author?.avatarUrl || '').trim()
  return raw ? resolveImageUrl(raw) : ''
}

function avatarText(name) {
  const text = String(name || '').trim()
  return text ? text.slice(0, 1) : '同'
}

function categoryOf(item) {
  if (item?.category && CATEGORY_LABELS[item.category]) return CATEGORY_LABELS[item.category]
  return inferPostCategory(item)
}

function authorIdOf(item) {
  return item?.author?.id || item?.authorId || item?.userId || ''
}

function resolvePostImage(raw) {
  return resolveImageUrl(raw)
}

function goUserProfile(userId) {
  if (!userId) return
  uni.navigateTo({ url: `/pages/user/profile?id=${encodeURIComponent(String(userId))}` })
}

function hotScore(item) {
  return Number(item?.likeCount || 0) * 3 + Number(item?.commentCount || 0) * 2 + getPostViews(item?.id)
}

function dateValue(value) {
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? 0 : time
}

function viewCountOf(item) {
  if (typeof item.views === 'number') return item.views
  return getPostViews(item.id)
}

function formatRelativeTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const diff = Date.now() - date.getTime()
  if (diff >= 0 && diff < 60 * 1000) return '刚刚'
  if (diff >= 0 && diff < 60 * 60 * 1000) return `${Math.floor(diff / (60 * 1000))} 分钟前`
  if (diff >= 0 && diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / (60 * 60 * 1000))} 小时前`
  const pad = (n) => String(n).padStart(2, '0')
  const now = new Date()
  if (date.getFullYear() === now.getFullYear()) {
    return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  }
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function goDetail(id) {
  if (!id) return
  uni.navigateTo({ url: `/pages/community/detail?id=${encodeURIComponent(String(id))}` })
}

function goCreate() {
  if (!requireLogin({ redirect: '/pages/community/create' })) return
  uni.navigateTo({ url: '/pages/community/create' })
}

function goMyPosts() {
  if (!requireLogin({ redirect: '/pages/community/my-posts' })) return
  uni.navigateTo({ url: '/pages/community/my-posts' })
}

function goVotes() {
  uni.reLaunch({ url: '/pages/votes/index' })
}

onShow(() => {
  loggedIn.value = hasSession()
  categoryMap.value = getPostCategoryMap()
  readCache()
  load(true)
})

onReachBottom(() => {
  loadNext()
})

onPullDownRefresh(async () => {
  await load(true)
  uni.stopPullDownRefresh()
})

// #ifdef H5
// H5 端页面滚动容器为 body，uni-app 的 onReachBottom 仅响应 window 滚动，
// 这里补充 H5 滚动监听，触发上拉加载下一页（与榜单页保持一致）。
function onH5PageScroll() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const docEl = document.documentElement
  const body = document.body
  const scrollTop = Math.max(window.scrollY || 0, docEl.scrollTop || 0, body ? body.scrollTop : 0)
  const viewport = window.innerHeight || docEl.clientHeight || 0
  const scrollHeight = Math.max(docEl.scrollHeight || 0, body ? body.scrollHeight : 0)
  if (scrollHeight > viewport && scrollTop + viewport >= scrollHeight - 120) {
    loadNext()
  }
}

onMounted(() => {
  if (typeof window === 'undefined') return
  window.addEventListener('scroll', onH5PageScroll, true)
})

onUnmounted(() => {
  if (typeof window === 'undefined') return
  window.removeEventListener('scroll', onH5PageScroll, true)
})
// #endif
</script>

<style lang="scss">
@import './community.scss';

.community-head {
  padding-top: 12px;

  &__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  &__title {
    font-size: 20px;
    font-weight: 700;
    line-height: 1.3;
    color: $ce-text;
    letter-spacing: 0.01em;
  }

  &__links {
    display: flex;
    align-items: center;
    gap: 14px;
    flex-shrink: 0;
  }

  &__link {
    font-size: 13px;
    color: $ce-primary;
  }
}

.ce-search {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  margin-top: 14px;
  padding: 0 6px 0 12px;
  background: #ffffff;
  border: 1px solid $ce-border;
  border-radius: $ce-radius-sm;

  &__input {
    flex: 1;
    min-width: 0;
    height: 100%;
    font-family: var(--cf-font-sans);
    font-size: 14px;
    color: $ce-text;
    background: transparent;
  }

  &__clear {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    flex-shrink: 0;
  }

  &__btn {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    height: 30px;
    padding: 0 14px;
    border-radius: $ce-radius-sm;
    background: $ce-primary;
    color: #ffffff;
    font-size: 13px;
    font-weight: 600;
  }
}

.ce-tabs {
  width: 100%;
  margin-top: 6px;
  white-space: nowrap;

  &__inner {
    display: inline-flex;
    align-items: center;
    gap: 22px;
    padding: 0 2px;
  }
}

.ce-tab {
  position: relative;
  flex-shrink: 0;
  padding: 10px 0 12px;

  &__text {
    font-size: 15px;
    color: $ce-text-2;
    line-height: 1.2;
  }

  &.is-active {
    .ce-tab__text {
      color: $ce-text;
      font-weight: 700;
    }

    &::after {
      content: '';
      position: absolute;
      left: 50%;
      bottom: 4px;
      width: 22px;
      height: 3px;
      border-radius: 2px;
      background: $ce-primary;
      transform: translateX(-50%);
    }
  }
}

.community-body {
  padding-top: 14px;
  padding-bottom: 80px;
}

.post-list {
  display: flex;
  flex-direction: column;
  gap: $ce-gap;
}

.post-card {
  padding: 14px 14px 10px;

  &__head {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  &__meta {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  &__author {
    font-size: 13px;
    font-weight: 600;
    color: $ce-text;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__time {
    font-size: 12px;
    color: $ce-text-3;
  }

  &__cat {
    flex-shrink: 0;
    background: $ce-primary-soft;
    color: $ce-primary;
  }

  &__main {
    display: block;
    margin-top: 12px;
  }

  &__title {
    display: block;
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

  &__shop {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    margin-top: 10px;
    padding: 5px 9px;
    border: 1px solid $ce-border;
    border-radius: $ce-radius-sm;
    background: #f9fafb;
  }

  &__shop-name {
    max-width: 220px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
    color: $ce-text;
  }

  &__shop-label {
    flex-shrink: 0;
    font-size: 11px;
    color: $ce-text-3;
  }

  &__foot {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 12px;
    padding-top: 8px;
    border-top: 1px solid $ce-border;
  }

  &__act {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 5px 8px;
    border-radius: $ce-radius-sm;
    font-size: 12px;
    color: $ce-text-2;

    &.is-active {
      color: $ce-primary;
    }

    &.is-guest {
      color: $ce-text-3;
      background: #f3f4f6;
    }
  }

  &__more {
    display: flex;
    align-items: center;
    gap: 2px;
    margin-left: auto;
    padding: 5px 0;
    font-size: 12px;
    color: $ce-text-2;
  }
}

.community-retry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  border: 1px solid #fde68a;
  border-radius: $ce-radius-sm;
  background: #fffbeb;
  font-size: 12px;
  color: #92400e;

  &__btn {
    flex-shrink: 0;
    color: $ce-primary;
    font-weight: 600;
  }
}

.community-more,
.community-end {
  display: flex;
  justify-content: center;
  padding: 12px 0 20px;
  font-size: 13px;
  color: $ce-text-2;
}

.community-end {
  color: $ce-text-3;
}

.community-fab {
  position: fixed;
  right: $ce-pad-x;
  bottom: calc(28px + env(safe-area-inset-bottom));
  z-index: 700;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 44px;
  padding: 0 18px;
  border-radius: $ce-radius;
  background: $ce-primary;
  color: #ffffff;
  box-shadow: 0 2px 8px rgba(37, 99, 235, 0.24);

  &__text {
    font-size: 14px;
    font-weight: 600;
    color: #ffffff;
  }
}

.post-card__tags {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.post-card__images {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
}

.post-card__image {
  width: 92px;
  height: 92px;
  border-radius: $ce-radius-sm;
  background: #f3f4f6;
}

.post-card__image-more {
  font-size: 12px;
  color: $ce-text-2;
}
</style>
