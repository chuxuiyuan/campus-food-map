<template>
  <view class="page-community ce-page">
    <cf-nav active="community" />

    <view class="ce-container community-head">
      <view class="community-head__masthead">
        <view class="community-head__title-block">
          <text class="community-head__title">社区</text>
        </view>
        <view class="community-head__links">
          <view class="ce-pill-link" @click="goMyPosts">
            <cf-icon name="edit" :size="15" />
            <text>我的帖子</text>
          </view>
          <view class="ce-pill-link" @click="goVotes">
            <cf-icon name="star" :size="15" />
            <text>投票</text>
          </view>
        </view>
      </view>

      <view class="ce-search">
        <view class="ce-search__bezel">
          <view class="ce-search__inner">
            <cf-icon name="search" :size="18" />
            <input
              v-model="keyword"
              class="ce-search__input"
              type="text"
              placeholder="搜索帖子标题或正文"
              confirm-type="search"
              @confirm="onSearch"
            />
            <view v-if="keyword" class="ce-search__clear" @click="clearKeyword">
              <cf-icon name="close" :size="16" />
            </view>
            <view class="ce-search__btn" @click="onSearch">
              <text>搜索</text>
              <view class="ce-search__pod">
                <cf-icon name="arrowRight" :size="14" />
              </view>
            </view>
          </view>
        </view>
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
      <view v-if="activeBoardId" class="ce-board-more" @click="goBoardPage">
        <text>板块主页</text>
        <cf-icon name="chevronRight" :size="13" />
      </view>
    </view>

    <view v-if="boards.length" class="ce-container ce-board-row">
      <scroll-view class="ce-boards" scroll-x :show-scrollbar="false">
        <view class="ce-boards__inner">
          <view
            class="ce-board-chip"
            :class="{ 'is-active': activeBoardId === null }"
            @click="onBoardChange(null)"
          >
            <text>全部板块</text>
          </view>
          <view
            v-for="board in boards"
            :key="board.id"
            class="ce-board-chip"
            :class="{ 'is-active': activeBoardId === board.id }"
            @click="onBoardChange(board.id)"
          >
            <cf-icon :name="board.icon || 'chat'" :size="13" />
            <text>{{ board.name }}</text>
            <text class="ce-board-chip__count cf-num">{{ board.postCount }}</text>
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
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="reload">
            <text>重试</text>
            <view class="ce-btn__pod">
              <cf-icon name="refresh" :size="13" />
            </view>
          </view>
        </view>
      </view>

      <!-- 首次加载 -->
      <view v-else-if="loading && !rawPosts.length" class="ce-state-plain">
        <text>正在加载社区帖子…</text>
      </view>

      <!-- 空状态 -->
      <view v-else-if="!displayPosts.length" class="ce-card ce-state">
        <text class="ce-state__title">
          {{ activeTab === '关注' ? '关注的人还没有发布帖子' : isFiltering ? '没有找到相关帖子' : '还没有帖子，来发布第一条吧' }}
        </text>
        <text class="ce-state__desc">
          {{ isFiltering ? '换个关键词或分类试试' : '分享你最近发现的校园好味道' }}
        </text>
        <view class="ce-state__action">
          <view v-if="isFiltering" class="ce-btn ce-btn--ghost ce-btn--sm" @click="resetFilter">
            <text>清除筛选</text>
          </view>
          <view v-else class="ce-btn ce-btn--primary ce-btn--sm" @click="goCreate">
            <text>发布帖子</text>
            <view class="ce-btn__pod">
              <cf-icon name="arrowRight" :size="13" />
            </view>
          </view>
        </view>
      </view>

      <template v-else>
        <view v-if="failed" class="community-retry">
          <text>加载失败，当前显示上次内容</text>
          <text class="community-retry__btn" @click="reload">重试</text>
        </view>

        <!-- 杂志布局：置顶重点大卡 + 编辑精选 / 热门讨论 -->
        <view v-if="isEditorialView && leadPost" class="editorial-lead">
          <view class="editorial-lead__main">
            <view class="ce-card lead-card" @click="goDetail(leadPost.id)">
              <view class="lead-card__top">
                <view class="lead-card__flags">
                  <text v-if="leadPost.isPinned" class="ce-tag ce-tag--pinned">置顶</text>
                  <text v-if="leadPost.isFeatured" class="ce-tag ce-tag--primary">加精</text>
                  <text class="ce-tag">{{ categoryOf(leadPost) }}</text>
                </view>
                <text class="cf-eyebrow lead-card__eyebrow">
                  {{ leadPost.isPinned ? 'PINNED STORY' : 'FEATURED STORY' }}
                </text>
              </view>

              <text class="lead-card__title">{{ leadPost.title }}</text>
              <text class="lead-card__excerpt">{{ leadPost.content }}</text>

              <view v-if="leadPost.images && leadPost.images.length" class="lead-card__images">
                <image
                  v-for="(img, idx) in leadPost.images.slice(0, 3)"
                  :key="idx"
                  class="lead-card__image"
                  :src="resolvePostImage(img)"
                  mode="aspectFill"
                />
              </view>

              <view v-if="leadPost.shop" class="lead-card__shop" @click.stop="goDetail(leadPost.id)">
                <cf-icon name="bowl" :size="15" />
                <text class="lead-card__shop-name">{{ leadPost.shop.name }}</text>
                <text class="lead-card__shop-label">关联店铺</text>
              </view>

              <view class="lead-card__foot">
                <view class="author-line" @click.stop="goUserProfile(authorIdOf(leadPost))">
                  <image
                    v-if="avatarUrlOf(leadPost)"
                    class="ce-avatar ce-avatar--sm"
                    :src="avatarUrlOf(leadPost)"
                    mode="aspectFill"
                  />
                  <view v-else class="ce-avatar ce-avatar--sm">
                    <text>{{ avatarText(authorNameOf(leadPost)) }}</text>
                  </view>
                  <view class="author-line__info">
                    <text class="author-line__name">{{ authorNameOf(leadPost) }}</text>
                    <text class="author-line__sub cf-num">{{ formatRelativeTime(leadPost.createdAt) }}</text>
                  </view>
                </view>

                <view class="lead-card__stats">
                  <view class="metric">
                    <cf-icon name="search" :size="14" />
                    <text class="cf-num">{{ viewCountOf(leadPost) }}</text>
                  </view>
                  <view class="metric">
                    <cf-icon name="chat" :size="14" />
                    <text class="cf-num">{{ leadPost.commentCount }}</text>
                  </view>
                  <view
                    class="metric"
                    :class="{ 'is-active': leadPost.likedByMe }"
                    @click.stop="onCardLike(leadPost)"
                  >
                    <cf-icon name="heart" :size="14" />
                    <text class="cf-num">{{ leadPost.likeCount }}</text>
                  </view>
                </view>
              </view>
            </view>
          </view>

          <view class="editorial-lead__rail">
            <view v-if="editorPickPosts.length" class="ce-card rail-card">
              <view class="rail-card__head">
                <text class="cf-eyebrow">EDITOR'S PICK</text>
                <text class="rail-card__title">编辑精选</text>
              </view>
              <view
                v-for="(item, index) in editorPickPosts"
                :key="item.id"
                class="pick-item"
                @click="goDetail(item.id)"
              >
                <text class="pick-item__index cf-num">0{{ index + 1 }}</text>
                <view class="pick-item__body">
                  <text class="pick-item__title">{{ item.title }}</text>
                  <text class="pick-item__meta cf-num">
                    {{ authorNameOf(item) }} · {{ formatRelativeTime(item.createdAt) }}
                  </text>
                </view>
                <cf-icon name="arrowUpRight" :size="16" />
              </view>
            </view>

            <view v-if="hotPosts.length" class="ce-card rail-card rail-card--hot">
              <view class="rail-card__head">
                <text class="cf-eyebrow">HOT TALK</text>
                <text class="rail-card__title">热门讨论</text>
              </view>
              <view
                v-for="(item, index) in hotPosts"
                :key="item.id"
                class="hot-item"
                @click="goDetail(item.id)"
              >
                <view class="hot-item__rank cf-num">{{ index + 1 }}</view>
                <view class="hot-item__body">
                  <text class="hot-item__title">{{ item.title }}</text>
                  <text class="hot-item__meta cf-num">
                    {{ item.commentCount }} 条评论 · {{ item.likeCount }} 赞
                  </text>
                </view>
              </view>
            </view>
          </view>
        </view>

        <!-- 帖子信息流 -->
        <view v-if="feedPosts.length" class="feed-head">
          <view>
            <text class="cf-eyebrow">{{ isEditorialView ? 'LATEST NOTES' : 'POSTS' }}</text>
            <text class="feed-head__title">{{ isEditorialView ? '帖子信息流' : activeTab }}</text>
          </view>
          <text class="feed-head__count cf-num">{{ displayPosts.length }} 篇</text>
        </view>

        <view v-if="feedPosts.length" class="post-list" :class="{ 'is-editorial': isEditorialView }">
          <view v-for="item in feedPosts" :key="item.id" class="ce-card post-card">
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
                <text v-if="item.isPinned" class="ce-tag ce-tag--pinned">置顶</text>
                <text v-if="item.isFeatured" class="ce-tag ce-tag--primary">加精</text>
                <text class="ce-tag">{{ categoryOf(item) }}</text>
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

            <view v-if="item.shop" class="post-card__shop" @click.stop="goDetail(item.id)">
              <cf-icon name="bowl" :size="14" />
              <text class="post-card__shop-name">{{ item.shop.name }}</text>
              <text class="post-card__shop-label">关联店铺</text>
            </view>

            <view class="post-card__foot">
              <view
                class="post-card__act"
                :class="{ 'is-active': item.likedByMe, 'is-guest': !loggedIn }"
                @click.stop="onCardLike(item)"
              >
                <cf-icon name="heart" :size="15" />
                <text class="cf-num">{{ item.likedByMe ? '已赞' : '点赞' }} {{ item.likeCount }}</text>
              </view>
              <view
                class="post-card__act"
                :class="{ 'is-guest': !loggedIn }"
                @click.stop="onCardComment(item)"
              >
                <cf-icon name="chat" :size="15" />
                <text class="cf-num">评论 {{ item.commentCount }}</text>
              </view>
              <view
                v-if="item.hasVote"
                class="post-card__act"
                :class="{ 'is-guest': !loggedIn }"
                @click.stop="onCardVote(item)"
              >
                <cf-icon name="star" :size="15" />
                <text>投票</text>
              </view>
              <view class="post-card__more" @click.stop="goDetail(item.id)">
                <text>阅读全文</text>
                <view class="post-card__more-pod">
                  <cf-icon name="arrowRight" :size="13" />
                </view>
              </view>
            </view>
          </view>
        </view>

        <view v-if="hasMore" class="community-more" @click="loadNext">
          <view class="community-more__pill">
            <text class="cf-num">{{ loadingMore ? '加载中…' : '加载更多' }}</text>
            <cf-icon name="chevronDown" :size="14" />
          </view>
        </view>
        <view v-else class="community-end">
          <text>没有更多了</text>
        </view>
      </template>
    </view>

    <!-- 右下角发帖按钮：药丸造型 + 内嵌圆形图标底托 -->
    <view class="community-fab" @click="goCreate">
      <text class="community-fab__text">发帖</text>
      <view class="community-fab__pod">
        <cf-icon name="edit" :size="16" />
      </view>
    </view>

    <view class="cf-tabbar-space" />
    <cf-tabbar active="community" />
  </view>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { onPullDownRefresh, onReachBottom, onShow, onLoad } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfTabbar from '../../components/cf-tabbar/cf-tabbar.vue'
import { fetchPostBoards, fetchPosts, likePost, unlikePost } from '../../api/community-posts.js'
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
const boards = ref([])
const activeBoardId = ref(null)

const activeTabId = computed(() => {
  const index = CATEGORY_TABS.indexOf(activeTab.value)
  return index >= 0 ? `ce-tab-${index}` : ''
})

const hasMore = computed(() => rawPosts.value.length < rawTotal.value)
const isFiltering = computed(
  () =>
    Boolean(appliedKeyword.value) ||
    Boolean(activeBoardId.value) ||
    CONTENT_TABS.includes(activeTab.value) ||
    activeTab.value === '关注'
)

const displayPosts = computed(() =>
  rawPosts.value.map((item) => ({ ...item, views: getPostViews(item.id) }))
)

const isEditorialView = computed(
  () => activeTab.value === '推荐' && !appliedKeyword.value
)

const leadPost = computed(() => {
  if (!isEditorialView.value) return null
  const list = displayPosts.value
  if (!list.length) return null
  return list.find((item) => item.isPinned) || list.find((item) => item.isFeatured) || list[0]
})

const leadPostId = computed(() => (leadPost.value ? String(leadPost.value.id) : ''))

const editorPickPosts = computed(() => {
  if (!isEditorialView.value) return []
  const rest = displayPosts.value.filter((item) => String(item.id) !== leadPostId.value)
  const featured = rest.filter((item) => item.isFeatured)
  const pool = featured.length ? featured : rest.slice().sort((a, b) => hotScore(b) - hotScore(a))
  return pool.slice(0, 3)
})

const hotPosts = computed(() => {
  if (!isEditorialView.value) return []
  return displayPosts.value
    .filter((item) => String(item.id) !== leadPostId.value)
    .slice()
    .sort((a, b) => hotScore(b) - hotScore(a))
    .slice(0, 4)
})

const feedPosts = computed(() => {
  if (!isEditorialView.value) return displayPosts.value
  if (!leadPost.value) return displayPosts.value
  return displayPosts.value.filter((item) => String(item.id) !== leadPostId.value)
})

function cacheKey() {
  return `${CACHE_KEY}_${activeTab.value}_${appliedKeyword.value.trim() || 'all'}_${activeBoardId.value || 'all'}`
}

function buildQueryParams(targetPage) {
  const params = {
    page: targetPage,
    pageSize,
    keyword: appliedKeyword.value || undefined
  }
  if (activeBoardId.value) params.boardId = activeBoardId.value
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

function goBoardPage() {
  if (!activeBoardId.value) return
  uni.navigateTo({ url: `/pages/community/board?id=${encodeURIComponent(String(activeBoardId.value))}` })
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

async function loadBoards() {
  try {
    const data = await fetchPostBoards()
    boards.value = Array.isArray(data) ? data : []
  } catch (error) {
    boards.value = []
  }
}

function onBoardChange(boardId) {
  if (activeBoardId.value === boardId) return
  activeBoardId.value = boardId
  rawPosts.value = []
  rawTotal.value = 0
  page.value = 1
  failed.value = false
  load(true)
}

onLoad((options) => {
  const raw = options && options.boardId ? String(options.boardId) : ''
  if (/^\d+$/.test(raw)) activeBoardId.value = Number(raw)
})

onShow(() => {
  loggedIn.value = hasSession()
  loadBoards()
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
.ce-board-more {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  align-self: flex-end;
  margin-top: 8px;
  padding: 0 2px;
  font-size: 12px;
  font-weight: 600;
  color: var(--cf-clay);
}
.ce-board-row {
  margin-top: 10px;
}

.ce-boards {
  width: 100%;
  white-space: nowrap;
}

.ce-boards__inner {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 2px 0 4px;
}

.ce-board-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--cf-hairline);
  background: var(--cf-surface);
  color: var(--cf-ink-2);
  font-size: 12px;
  flex-shrink: 0;

  &__count {
    font-size: 11px;
    color: var(--cf-ink-4);
  }

  &.is-active {
    border-color: var(--cf-clay);
    background: var(--cf-clay-tint);
    color: var(--cf-clay);
    font-weight: 600;
  }
}

@import './community.scss';

.community-head {
  padding-top: 40px;

  &__masthead {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  &__title-block {
    max-width: 720px;
  }

  &__title {
    display: block;
    @include cf-serif;
    font-size: 24px;
    line-height: 1.2;
    letter-spacing: -0.01em;
    color: $cf-ink;
  }

  &__desc {
    display: block;
    max-width: 560px;
    margin-top: 12px;
    font-size: 14px;
    line-height: 1.75;
    color: $cf-ink-2;
  }

  &__links {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  @media (min-width: 768px) {
    padding-top: 56px;

    &__masthead {
      flex-direction: row;
      align-items: flex-end;
      justify-content: space-between;
      gap: 40px;
    }

    &__title {
      font-size: 46px;
    }

    &__desc {
      font-size: 15px;
    }
  }
}

.ce-search {
  max-width: 640px;
  margin-top: 28px;

  &__bezel {
    @include cf-bezel-outer('lg');
  }

  &__inner {
    @include cf-bezel-inner('lg');
    display: flex;
    align-items: center;
    gap: 10px;
    height: 54px;
    padding: 0 8px 0 18px;
    color: $cf-ink-3;
  }

  &__input {
    flex: 1;
    min-width: 0;
    height: 100%;
    font-family: var(--cf-font-sans);
    font-size: 15px;
    color: $cf-ink;
    background: transparent;
  }

  &__clear {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    flex-shrink: 0;
    border-radius: 50%;

    &:active {
      background: $cf-paper-deep;
    }
  }

  &__btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
    height: 38px;
    padding: 0 7px 0 16px;
    border-radius: $cf-radius-pill;
    background: $cf-ink;
    color: $cf-ink-on-dark;
    font-size: 13px;
    font-weight: 500;
    transition: transform 0.22s $cf-ease-out;

    &:active {
      transform: scale(0.97);
    }
  }

  &__pod {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: $cf-clay;
    color: $cf-ink-on-dark;
    transition: transform 0.3s $cf-ease-spring;
  }

  &__btn:hover &__pod {
    transform: translateX(2px) scale(1.06);
  }
}

.ce-tabs {
  width: 100%;
  margin-top: 18px;
  white-space: nowrap;

  &__inner {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 2px;
  }
}

.ce-tab {
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 0 16px;
  flex-shrink: 0;
  border: 1px solid transparent;
  border-radius: $cf-radius-pill;
  color: $cf-ink-2;
  transition: background-color 0.22s ease, color 0.22s ease, border-color 0.22s ease;

  &__text {
    font-size: 13px;
    line-height: 1;
  }

  &.is-active {
    background: $cf-ink;
    border-color: $cf-ink;
    color: $cf-ink-on-dark;

    .ce-tab__text {
      font-weight: 500;
    }
  }

  @media (hover: hover) {
    &:not(.is-active):hover {
      background: rgba(255, 253, 248, 0.72);
      color: $cf-ink;
    }
  }
}

.community-body {
  padding-top: 44px;
  padding-bottom: 90px;

  @media (min-width: 768px) {
    padding-top: 90px;
    padding-bottom: 104px;
  }
}

/* ── 杂志布局：重点大卡 + 侧栏 ─────────────────────────── */
.editorial-lead {
  display: grid;
  grid-template-columns: 1fr;
  gap: 38px;
  align-items: start;

  &__rail {
    display: flex;
    flex-direction: column;
    gap: 28px;
  }

  @media (min-width: 960px) {
    grid-template-columns: minmax(0, 1.42fr) minmax(300px, 0.88fr);
    gap: 46px;
  }
}

.lead-card {
  padding: 22px 20px 18px;
  cursor: pointer;
  transition: transform 0.32s $cf-ease-out;

  @media (min-width: 768px) {
    padding: 34px 34px 24px;
  }

  @media (hover: hover) {
    &:hover {
      transform: translateY(-2px);
    }
  }

  &__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  &__flags {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  &__eyebrow {
    color: $cf-clay;
    white-space: nowrap;
  }

  &__title {
    display: block;
    margin-top: 18px;
    @include cf-serif;
    font-size: 27px;
    line-height: 1.3;
    letter-spacing: -0.01em;
    color: $cf-ink;
    word-break: break-word;

    @media (min-width: 768px) {
      font-size: 38px;
      line-height: 1.22;
    }
  }

  &__excerpt {
    display: block;
    margin-top: 14px;
    font-size: 15px;
    line-height: 1.85;
    color: $cf-ink-2;
    white-space: pre-line;
    @include ce-clamp(4);
  }

  &__images {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin-top: 20px;
  }

  &__image {
    width: 100%;
    height: 110px;
    border-radius: 12px;
    background: $cf-paper-deep;

    @media (min-width: 768px) {
      height: 150px;
    }
  }

  &__shop {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: 100%;
    margin-top: 18px;
    padding: 7px 13px;
    border-radius: $cf-radius-pill;
    background: $cf-olive-tint;
    color: $cf-olive;
    font-size: 12px;
  }

  &__shop-name {
    max-width: 260px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__shop-label {
    font-size: 11px;
    opacity: 0.68;
  }

  &__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
    margin-top: 24px;
    padding-top: 16px;
    border-top: 1px solid $cf-hairline;
  }

  &__stats {
    display: flex;
    align-items: center;
    gap: 14px;
  }
}

.author-line {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;

  &__info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  &__name {
    font-size: 13px;
    font-weight: 600;
    color: $cf-ink;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__sub {
    font-size: 11px;
    color: $cf-ink-3;
  }
}

.metric {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: $cf-ink-3;
  transition: color 0.2s ease;

  &.is-active {
    color: $cf-clay;
  }
}

.rail-card {
  padding: 20px 18px 14px;

  @media (min-width: 768px) {
    padding: 24px 24px 16px;
  }

  &__head {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding-bottom: 14px;
    border-bottom: 1px solid $cf-hairline;
  }

  &__title {
    @include cf-serif;
    font-size: 20px;
    color: $cf-ink;
  }
}

.pick-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 15px 0;
  border-bottom: 1px solid $cf-hairline;
  transition: transform 0.22s ease;

  &:last-child {
    padding-bottom: 4px;
    border-bottom: none;
  }

  &:active {
    transform: scale(0.992);
  }

  &__index {
    flex-shrink: 0;
    padding-top: 2px;
    @include cf-serif;
    font-size: 14px;
    color: $cf-clay;
  }

  &__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  &__title {
    font-size: 15px;
    font-weight: 600;
    line-height: 1.55;
    color: $cf-ink;
    @include ce-clamp(2);
  }

  &__meta {
    font-size: 11px;
    color: $cf-ink-3;
  }

  > .cf-icon {
    margin-top: 3px;
    color: $cf-ink-4;
    transition: transform 0.28s $cf-ease-spring, color 0.2s ease;
  }

  @media (hover: hover) {
    &:hover > .cf-icon {
      color: $cf-clay;
      transform: translate(2px, -2px);
    }
  }
}

.hot-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 13px 0;
  border-bottom: 1px solid $cf-hairline;

  &:last-child {
    padding-bottom: 4px;
    border-bottom: none;
  }

  &__rank {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 25px;
    height: 25px;
    flex-shrink: 0;
    border-radius: 50%;
    background: $cf-clay-tint;
    color: $cf-clay;
    font-size: 11px;
    font-weight: 600;
  }

  &__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  &__title {
    font-size: 14px;
    font-weight: 500;
    line-height: 1.55;
    color: $cf-ink;
    @include ce-clamp(2);
  }

  &__meta {
    font-size: 11px;
    color: $cf-ink-3;
  }
}

.feed-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 26px;

  .editorial-lead + & {
    margin-top: 64px;
  }

  &__title {
    display: block;
    margin-top: 6px;
    @include cf-serif;
    font-size: 26px;
    color: $cf-ink;
  }

  &__count {
    font-size: 12px;
    color: $cf-ink-3;
    white-space: nowrap;
  }

  @media (min-width: 768px) {
    margin-bottom: 36px;

    .editorial-lead + & {
      margin-top: 90px;
    }

    &__title {
      font-size: 32px;
    }
  }
}

.post-list {
  display: grid;
  grid-template-columns: 1fr;
  gap: 30px;
  align-items: start;

  @media (min-width: 960px) {
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 38px 30px;

    .post-card {
      grid-column: span 12;
    }

    &.is-editorial .post-card:nth-child(4n + 1) {
      grid-column: span 7;
    }

    &.is-editorial .post-card:nth-child(4n + 2) {
      grid-column: span 5;
      margin-top: 42px;
    }

    &.is-editorial .post-card:nth-child(4n + 3) {
      grid-column: span 5;
    }

    &.is-editorial .post-card:nth-child(4n + 4) {
      grid-column: span 7;
      margin-top: 42px;
    }
  }
}

.post-card {
  padding: 20px 18px 16px;
  transition: transform 0.3s $cf-ease-out;

  @media (min-width: 768px) {
    padding: 24px 26px 18px;
  }

  @media (hover: hover) {
    &:hover {
      transform: translateY(-2px);
    }

    &:hover .post-card__more-pod {
      transform: translateX(2px);
    }
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  &__meta {
    flex: 1;
    min-width: 120px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    cursor: pointer;
  }

  &__author {
    font-size: 13px;
    font-weight: 600;
    color: $cf-ink;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__time {
    font-size: 11px;
    color: $cf-ink-3;
  }

  &__tags {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    flex-shrink: 0;
  }

  &__main {
    display: block;
    margin-top: 16px;
    cursor: pointer;
  }

  &__title {
    display: block;
    @include cf-serif;
    font-size: 20px;
    line-height: 1.45;
    color: $cf-ink;
    word-break: break-word;

    @media (min-width: 768px) {
      font-size: 22px;
    }
  }

  &__excerpt {
    display: block;
    margin-top: 8px;
    font-size: 14px;
    line-height: 1.78;
    color: $cf-ink-2;
    word-break: break-word;
    white-space: pre-line;
    @include ce-clamp(3);
  }

  &__images {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 14px;
  }

  &__image {
    width: 92px;
    height: 92px;
    border-radius: 12px;
    background: $cf-paper-deep;
  }

  &__image-more {
    font-size: 12px;
    color: $cf-ink-3;
  }

  &__shop {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    max-width: 100%;
    margin-top: 14px;
    padding: 6px 12px;
    border-radius: $cf-radius-pill;
    background: $cf-olive-tint;
    color: $cf-olive;
    font-size: 12px;
  }

  &__shop-name {
    max-width: 240px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__shop-label {
    flex-shrink: 0;
    font-size: 11px;
    opacity: 0.68;
  }

  &__foot {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid $cf-hairline;
  }

  &__act {
    display: flex;
    align-items: center;
    gap: 5px;
    height: 32px;
    padding: 0 10px;
    border-radius: $cf-radius-pill;
    font-size: 12px;
    color: $cf-ink-2;
    transition: background-color 0.2s ease, color 0.2s ease;

    &:active {
      background: $cf-paper-deep;
    }

    &.is-active {
      color: $cf-clay;
    }

    &.is-guest {
      color: $cf-ink-3;
    }
  }

  &__more {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-left: auto;
    padding: 2px 2px 2px 10px;
    font-size: 12px;
    color: $cf-ink-2;
  }

  &__more-pod {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: $cf-clay-tint;
    color: $cf-clay;
    transition: transform 0.28s $cf-ease-spring;
  }
}

.community-retry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
  padding: 11px 16px;
  border-radius: $cf-radius-pill;
  background: $cf-amber-tint;
  font-size: 12px;
  color: $cf-amber;

  &__btn {
    flex-shrink: 0;
    color: $cf-clay;
    font-weight: 600;
  }
}

.community-more,
.community-end {
  display: flex;
  justify-content: center;
  padding: 30px 0 8px;
  font-size: 12px;
  color: $cf-ink-3;
}

.community-more__pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 40px;
  padding: 0 18px;
  border: 1px solid $cf-hairline-strong;
  border-radius: $cf-radius-pill;
  background: $cf-surface;
  color: $cf-ink-2;
  transition: border-color 0.2s ease, color 0.2s ease, transform 0.22s ease;

  &:active {
    transform: scale(0.97);
  }

  @media (hover: hover) {
    &:hover {
      border-color: $cf-clay;
      color: $cf-clay;
    }
  }
}

.community-fab {
  position: fixed;
  right: 18px;
  bottom: calc(94px + env(safe-area-inset-bottom));
  z-index: 700;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 48px;
  padding: 0 6px 0 20px;
  border-radius: $cf-radius-pill;
  background: $cf-clay;
  color: $cf-ink-on-dark;
  box-shadow: 0 18px 34px -18px rgba(181, 70, 44, 0.75);
  transition: transform 0.24s $cf-ease-out;

  &:active {
    transform: scale(0.972);
  }

  &__text {
    font-size: 14px;
    font-weight: 600;
  }

  &__pod {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: $cf-surface;
    color: $cf-clay;
    transition: transform 0.3s $cf-ease-spring;
  }

  @media (hover: hover) {
    &:hover .community-fab__pod {
      transform: translateX(2px) scale(1.05);
    }
  }

  @media (min-width: 768px) {
    right: 40px;
    bottom: 36px;
  }
}
</style>
