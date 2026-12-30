<template>
  <view class="pc-shell">
    <view class="pc-frame">
      <view class="pc-topbar">
        <view class="pc-brand" @click="goCommunity">
          <text class="pc-eyebrow">BOARD</text>
          <text class="pc-h1">{{ board.name || '板块' }}</text>
        </view>
        <view class="pc-topbar__links">
          <text class="pc-link" @click="goBoards">板块分类</text>
          <text class="pc-link" @click="goCommunity">全部帖子</text>
          <text class="pc-link" @click="toCreate">发帖</text>
          <text class="pc-link" @click="toMobile">切换到手机版</text>
        </view>
      </view>

      <view class="pc-grid3">
        <pc-nav active="community" />

        <view class="pc-col">
          <view class="pc-panel">
            <view class="pc-panel__head">
              <view>
                <text class="pc-eyebrow">BOARD POSTS</text>
                <text class="pc-panel__title">{{ board.name || '板块帖子' }}</text>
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
            <view v-else-if="!posts.length" class="pc-empty">暂无帖子</view>
            <view v-else class="post-list">
              <view v-for="post in posts" :key="post.id" class="post-card" @click="openPost(post.id)">
                <view class="post-card__head">
                  <text class="post-card__board">{{ board.name || boardName(post) }}</text>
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
          </view>
        </view>

        <view class="pc-col">
          <view class="pc-panel">
            <text class="pc-eyebrow">BOARD INFO</text>
            <text class="pc-panel__title">{{ board.name || '板块' }}</text>
            <text class="pc-side__text">{{ board.description || '该板块暂无简介' }}</text>
            <text class="pc-side__text cf-num">共 {{ total }} 条帖子</text>
            <view class="pc-side__action" @click="goBoards">返回板块分类</view>
          </view>

          <view class="pc-panel">
            <view class="pc-panel__head">
              <view>
                <text class="pc-eyebrow">BOARD RANKING</text>
                <text class="pc-panel__title">板块帖子排行</text>
              </view>
            </view>
            <view class="pc-sorts" style="margin-bottom: 8px">
              <text
                v-for="item in rankTabs"
                :key="item.value"
                class="pc-chip"
                :class="{ 'is-active': rankTab === item.value }"
                @click="changeRankTab(item.value)"
              >{{ item.label }}</text>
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
          </view>

          <view class="pc-panel">
            <text class="pc-eyebrow">RELATED</text>
            <text class="pc-panel__title">相关推荐</text>
            <view v-if="!relatedPosts.length" class="pc-empty">暂无推荐</view>
            <view v-else class="related">
              <view v-for="post in relatedPosts" :key="post.id" class="related__item" @click="openPost(post.id)">
                <text class="related__title">{{ post.title }}</text>
                <text class="related__meta">{{ boardName(post) }} · {{ formatTime(post.createdAt) }}</text>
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

const board = ref({})
const boardId = ref(0)
const posts = ref([])
const page = ref(1)
const pageSize = 10
const total = ref(0)
const loading = ref(false)
const sort = ref('latest')
const rankTab = ref('hot')
const rankPosts = ref([])
const rankLoading = ref(false)
const relatedPosts = ref([])

const sorts = [
  { value: 'latest', label: '最新' },
  { value: 'hot', label: '最热' }
]
const rankTabs = [
  { value: 'hot', label: '热帖' },
  { value: 'latest', label: '最新' }
]
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

function boardName(post) {
  return post.boardName || (post.board && post.board.name) || board.value.name || '校园闲聊'
}

function excerpt(content) {
  const text = String(content || '').replace(/\s+/g, ' ').trim()
  return text.length > 90 ? `${text.slice(0, 90)}…` : text || '暂无正文摘要'
}

function heatText(post) {
  return `${Number(post.likeCount || 0) + Number(post.commentCount || 0) * 2} 热度`
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

async function loadBoard() {
  try {
    const data = await fetchPostBoards()
    const list = Array.isArray(data) ? data : []
    const found = list.find((item) => Number(item.id) === Number(boardId.value))
    board.value = found || { id: boardId.value, name: '板块' }
  } catch (error) {
    board.value = { id: boardId.value, name: '板块' }
  }
}

async function loadPosts() {
  loading.value = true
  try {
    const data = await fetchPosts({ boardId: boardId.value, page: page.value, pageSize, sort: sort.value })
    posts.value = (Array.isArray(data && data.list) ? data.list : []).filter(
      (post) => !post.status || post.status === 'published'
    )
    total.value = Number(data && data.total) || 0
  } catch (error) {
    posts.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

async function loadRank() {
  rankLoading.value = true
  try {
    const data = await fetchPosts({
      boardId: boardId.value,
      page: 1,
      pageSize: 8,
      sort: rankTab.value === 'hot' ? 'hot' : 'latest'
    })
    rankPosts.value = (Array.isArray(data && data.list) ? data.list : [])
      .filter((post) => (!post.status || post.status === 'published') && !post.isPinned)
      .slice(0, 8)
  } catch (error) {
    rankPosts.value = []
  } finally {
    rankLoading.value = false
  }
}

async function loadRelated() {
  try {
    const data = await fetchPosts({ boardId: boardId.value, page: 1, pageSize: 3, sort: 'latest' })
    relatedPosts.value = (Array.isArray(data && data.list) ? data.list : []).filter(
      (post) => (!post.status || post.status === 'published') && !post.isPinned
    )
  } catch (error) {
    relatedPosts.value = []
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

function toCreate() {
  uni.navigateTo({ url: `/pages/pc/create?boardId=${encodeURIComponent(String(boardId.value))}` })
}

function goBoards() {
  uni.redirectTo({ url: '/pages/pc/boards' })
}

function goCommunity() {
  uni.redirectTo({ url: '/pages/pc/community' })
}

function toMobile() {
  goMobile()
}

onLoad((options) => {
  if (preferredLayout() === 'mobile') {
    goMobile()
    return
  }
  boardId.value = Number(options && options.id) || 0
  if (!boardId.value) {
    uni.redirectTo({ url: '/pages/pc/community' })
    return
  }
  loadBoard()
  loadPosts()
  loadRank()
  loadRelated()
})
</script>

<style lang="scss">
@import '../../styles/pc.scss';
@import './community.scss';
</style>
