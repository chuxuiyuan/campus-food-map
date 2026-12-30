<template>
  <view class="pc-shell">
    <view class="pc-frame">
      <view class="pc-topbar">
        <view class="pc-brand" @click="goHome">
          <text class="pc-eyebrow">COMMUNITY</text>
          <text class="pc-h1">校园社区</text>
        </view>
        <view class="pc-topbar__links">
          <text class="pc-link" @click="toCreate">发帖</text>
          <text class="pc-link" @click="goHome">返回首页</text>
          <text class="pc-link" @click="toMobile">切换到手机版</text>
        </view>
      </view>

      <view class="pc-grid3">
        <pc-nav active="community" />

        <view class="pc-col">
          <view class="board-entry" @click="toBoards">
            <view class="board-entry__copy">
              <text class="pc-eyebrow">BOARD CATEGORIES</text>
              <text class="board-entry__title">板块分类</text>
              <text class="board-entry__desc">按板块浏览帖子，共 {{ boards.length }} 个板块</text>
            </view>
            <text class="board-entry__arrow">进入 →</text>
          </view>

          <view class="pc-panel">
            <view class="pc-panel__head">
              <view>
                <text class="pc-eyebrow">ALL POSTS</text>
                <text class="pc-panel__title">全部帖子</text>
              </view>
              <view class="pc-sorts">
                <text
                  v-for="item in sorts"
                  :key="item.value"
                  class="pc-chip"
                  :class="{ 'is-active': sort === item.value }"
                  @click="changeSort(item.value)"
                >{{ item.label }}</text>
              </view>
            </view>

            <view v-if="loading" class="pc-empty">正在加载帖子…</view>
            <view v-else-if="sort === 'following' && !loggedIn" class="pc-empty">登录后查看关注动态</view>
            <view v-else-if="!pinnedPosts.length && !normalPosts.length" class="pc-empty">暂无帖子</view>
            <template v-else>
              <view v-if="pinnedPosts.length" class="pinned">
                <text class="pinned__label">置顶</text>
                <view
                  v-for="post in pinnedPosts"
                  :key="'pin-' + post.id"
                  class="pinned__item"
                  @click="openPost(post.id)"
                >
                  <text class="pinned__title">{{ post.title }}</text>
                  <text class="pinned__meta">{{ boardName(post) }}</text>
                </view>
              </view>

              <view class="post-list">
                <view v-for="post in normalPosts" :key="post.id" class="post-card" @click="openPost(post.id)">
                  <view class="post-card__head">
                    <text class="post-card__board" @click.stop="openBoard(post)">{{ boardName(post) }}</text>
                    <text class="post-card__time">{{ formatTime(post.createdAt) }}</text>
                  </view>
                  <text class="post-card__title">{{ post.title }}</text>
                  <text class="post-card__excerpt">{{ excerpt(post.content) }}</text>
                  <view class="post-card__foot">
                    <text>{{ post.authorName || post.author || '同学' }}</text>
                    <text class="cf-num">{{ post.likeCount || 0 }} 赞 · {{ post.commentCount || 0 }} 评论</text>
                  </view>
                </view>
              </view>

              <view v-if="totalPages > 1" class="pager">
                <text class="pager__btn" :class="{ 'is-disabled': page <= 1 }" @click="prevPage">上一页</text>
                <text class="pager__index cf-num">{{ page }} / {{ totalPages }}</text>
                <text class="pager__btn" :class="{ 'is-disabled': page >= totalPages }" @click="nextPage">下一页</text>
              </view>
            </template>
          </view>
        </view>

        <view class="pc-col">
          <view class="pc-panel">
            <view class="pc-panel__head">
              <view>
                <text class="pc-eyebrow">POST RANKING</text>
                <text class="pc-panel__title">全站帖子排行</text>
              </view>
              <view class="pc-sorts">
                <text
                  v-for="item in rankTabs"
                  :key="item.value"
                  class="pc-chip"
                  :class="{ 'is-active': rankTab === item.value }"
                  @click="changeRankTab(item.value)"
                >{{ item.label }}</text>
              </view>
            </view>

            <view v-if="rankLoading" class="pc-empty">正在加载排行…</view>
            <view v-else-if="!rankPosts.length" class="pc-empty">暂无排行</view>
            <view v-else class="rank">
              <view
                v-for="(post, index) in rankPosts"
                :key="post.id"
                class="rank__item"
                :class="{ 'is-top1': index === 0, 'is-top2': index === 1, 'is-top3': index === 2 }"
                @click="openPost(post.id)"
              >
                <text class="rank__no cf-num">{{ index + 1 }}</text>
                <view class="rank__main">
                  <text class="rank__title">{{ post.title }}</text>
                  <text class="rank__meta">{{ boardName(post) }}</text>
                </view>
                <text class="rank__heat cf-num">{{ heatText(post) }}</text>
              </view>
            </view>

            <view class="rank__more" @click="toRankings">查看完整榜单</view>
          </view>

          <view class="pc-panel">
            <text class="pc-eyebrow">HOT BOARDS</text>
            <text class="pc-panel__title">热门板块</text>
            <view v-if="!boards.length" class="pc-empty">暂无板块</view>
            <view v-else class="board-list">
              <view
                v-for="board in boards"
                :key="board.id"
                class="board-item"
                @click="openBoardById(board.id)"
              >
                <text class="board-item__name">{{ board.name }}</text>
                <text class="board-item__count cf-num">{{ board.postCount || 0 }}</text>
              </view>
            </view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import PcNav from '../../components/pc-nav/pc-nav.vue'
import { fetchPostBoards, fetchPosts } from '../../api/community-posts.js'
import { goMobile, preferredLayout } from '../../utils/layout-mode.js'
import { isLoggedIn } from '../../utils/auth.js'

const boards = ref([])
const pinnedPosts = ref([])
const normalPosts = ref([])
const sort = ref('latest')
const page = ref(1)
const pageSize = 10
const total = ref(0)
const loading = ref(false)
const loggedIn = ref(isLoggedIn())

const rankTab = ref('hot')
const rankPosts = ref([])
const rankLoading = ref(false)

const sorts = [
  { value: 'recommended', label: '热门推荐' },
  { value: 'following', label: '关注' },
  { value: 'latest', label: '最新' },
  { value: 'hot', label: '最热' }
]
const rankTabs = [
  { value: 'hot', label: '热帖' },
  { value: 'latest', label: '最新' }
]

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

function boardName(post) {
  return post.boardName || (post.board && post.board.name) || '校园闲聊'
}

function excerpt(content) {
  const text = String(content || '').replace(/\s+/g, ' ').trim()
  return text.length > 90 ? `${text.slice(0, 90)}…` : text || '暂无正文摘要'
}

function heatText(post) {
  const likes = Number(post.likeCount || 0)
  const comments = Number(post.commentCount || 0)
  return `${likes + comments * 2} 热度`
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function loadBoards() {
  try {
    const data = await fetchPostBoards()
    boards.value = Array.isArray(data) ? data : []
  } catch (error) {
    boards.value = []
  }
}

async function loadPosts() {
  if (sort.value === 'following' && !isLoggedIn()) {
    pinnedPosts.value = []
    normalPosts.value = []
    total.value = 0
    loading.value = false
    return
  }
  loading.value = true
  try {
    const params = { page: page.value, pageSize }
    if (sort.value === 'following') params.feed = 'following'
    else params.sort = sort.value
    const data = await fetchPosts(params)
    const list = (Array.isArray(data && data.list) ? data.list : []).filter(
      (post) => !post.status || post.status === 'published'
    )
    pinnedPosts.value = list.filter((post) => post.isPinned)
    normalPosts.value = list.filter((post) => !post.isPinned)
    total.value = Number(data && data.total) || 0
  } catch (error) {
    pinnedPosts.value = []
    normalPosts.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

async function loadRank() {
  rankLoading.value = true
  try {
    const data = await fetchPosts({ page: 1, pageSize: 8, sort: rankTab.value === 'hot' ? 'hot' : 'latest' })
    rankPosts.value = (Array.isArray(data && data.list) ? data.list : [])
      .filter((post) => (!post.status || post.status === 'published') && !post.isPinned)
      .slice(0, 8)
  } catch (error) {
    rankPosts.value = []
  } finally {
    rankLoading.value = false
  }
}

function changeSort(value) {
  if (sort.value === value) return
  sort.value = value
  page.value = 1
  loadPosts()
}

function changeRankTab(value) {
  if (rankTab.value === value) return
  rankTab.value = value
  loadRank()
}

function prevPage() {
  if (page.value <= 1) return
  page.value -= 1
  loadPosts()
}

function nextPage() {
  if (page.value >= totalPages.value) return
  page.value += 1
  loadPosts()
}

function openPost(id) {
  uni.navigateTo({ url: `/pages/pc/post?id=${encodeURIComponent(String(id))}` })
}

function openBoard(post) {
  const boardId = post.board && post.board.id
  if (boardId) openBoardById(boardId)
}

function openBoardById(boardId) {
  uni.navigateTo({ url: `/pages/pc/board?id=${encodeURIComponent(String(boardId))}` })
}

function toBoards() {
  uni.navigateTo({ url: '/pages/pc/boards' })
}

function toCreate() {
  uni.navigateTo({ url: '/pages/pc/create' })
}

function toRankings() {
  uni.navigateTo({ url: '/pages/pc/rankings' })
}

function goHome() {
  uni.reLaunch({ url: '/pages/pc/index' })
}

function toMobile() {
  goMobile()
}

onLoad(() => {
  if (preferredLayout() === 'mobile') {
    goMobile()
    return
  }
  loadBoards()
  loadPosts()
  loadRank()
})
</script>

<style lang="scss">
@import '../../styles/pc.scss';
@import './community.scss';
</style>
