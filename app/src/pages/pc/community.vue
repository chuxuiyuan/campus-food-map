<template>
  <view class="pc-community">
    <view class="pc-community__frame">
      <view class="pc-community__top">
        <view class="pc-community__brand" @click="goHome">
          <text class="pc-community__eyebrow">COMMUNITY</text>
          <text class="pc-community__title">校园社区</text>
        </view>
        <view class="pc-community__actions">
          <text class="pc-community__link" @click="goHome">返回首页</text>
          <text class="pc-community__link" @click="toMobile">切换到手机版</text>
          <view class="pc-community__post" @click="toCreate">发帖</view>
        </view>
      </view>

      <view class="pc-community__body">
        <view class="pc-community__left">
          <text class="pc-community__side-title">板块</text>
          <view
            class="pc-board"
            :class="{ 'is-active': !boardId }"
            @click="selectBoard(null)"
          >
            <text>全部帖子</text>
          </view>
          <view
            v-for="board in boards"
            :key="board.id"
            class="pc-board"
            :class="{ 'is-active': Number(boardId) === Number(board.id) }"
            @click="selectBoard(board.id)"
          >
            <text>{{ board.name }}</text>
          </view>
        </view>

        <view class="pc-community__main">
          <view class="pc-community__toolbar">
            <view class="pc-community__sorts">
              <text
                v-for="item in sorts"
                :key="item.value"
                class="pc-community__sort"
                :class="{ 'is-active': sort === item.value }"
                @click="changeSort(item.value)"
              >{{ item.label }}</text>
            </view>
            <text class="pc-community__count cf-num">共 {{ total }} 条</text>
          </view>

          <view v-if="loading" class="pc-community__empty">正在加载帖子…</view>
          <view v-else-if="!posts.length" class="pc-community__empty">该板块暂无帖子</view>
          <view v-else class="pc-community__list">
            <view v-for="post in posts" :key="post.id" class="pc-post-card" @click="openPost(post.id)">
              <view class="pc-post-card__head">
                <text class="pc-post-card__board">{{ boardName(post) }}</text>
                <text class="pc-post-card__time">{{ formatTime(post.createdAt) }}</text>
              </view>
              <text class="pc-post-card__title">{{ post.title }}</text>
              <text class="pc-post-card__excerpt">{{ excerpt(post.content) }}</text>
              <view class="pc-post-card__foot">
                <text>{{ post.authorName || post.author || '同学' }}</text>
                <text class="cf-num">{{ post.likeCount || 0 }} 赞 · {{ post.commentCount || 0 }} 评论</text>
              </view>
            </view>
          </view>

          <view v-if="totalPages > 1" class="pc-community__pager">
            <text class="pc-community__page" :class="{ 'is-disabled': page <= 1 }" @click="prevPage">上一页</text>
            <text class="pc-community__page-index cf-num">{{ page }} / {{ totalPages }}</text>
            <text class="pc-community__page" :class="{ 'is-disabled': page >= totalPages }" @click="nextPage">下一页</text>
          </view>
        </view>

        <view class="pc-community__right">
          <view class="pc-side">
            <text class="pc-side__title">发帖说明</text>
            <text class="pc-side__text">发帖只需选择启用中的板块，不再选择分类；历史帖子的板块保持不变。</text>
            <view class="pc-side__action" @click="toCreate">写一篇帖子</view>
          </view>
          <view class="pc-side">
            <text class="pc-side__title">当前布局</text>
            <text class="pc-side__text">电脑版社区：左侧板块、中间列表、右侧说明。</text>
            <view class="pc-side__action" @click="toMobile">切换到手机版</view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { fetchPostBoards, fetchPosts } from '../../api/community-posts.js'
import { goMobile, preferredLayout } from '../../utils/layout-mode.js'

const boards = ref([])
const posts = ref([])
const boardId = ref(null)
const sort = ref('latest')
const page = ref(1)
const pageSize = 10
const total = ref(0)
const loading = ref(false)

const sorts = [
  { value: 'latest', label: '最新' },
  { value: 'hot', label: '最热' },
  { value: 'recommended', label: '推荐' }
]

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

function boardName(post) {
  return post.boardName || (post.board && post.board.name) || '校园闲聊'
}

function excerpt(content) {
  const text = String(content || '').replace(/\s+/g, ' ').trim()
  return text.length > 90 ? `${text.slice(0, 90)}…` : text || '暂无正文摘要'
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
  loading.value = true
  try {
    const params = { page: page.value, pageSize, sort: sort.value }
    if (boardId.value) params.boardId = boardId.value
    const data = await fetchPosts(params)
    posts.value = Array.isArray(data && data.list) ? data.list : []
    total.value = Number(data && data.total) || 0
  } catch (error) {
    posts.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function selectBoard(id) {
  boardId.value = id
  page.value = 1
  loadPosts()
}

function changeSort(value) {
  sort.value = value
  page.value = 1
  loadPosts()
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

function goHome() {
  uni.reLaunch({ url: '/pages/pc/index' })
}

function toCreate() {
  uni.navigateTo({ url: '/pages/pc/create' })
}

function openPost(id) {
  uni.navigateTo({ url: `/pages/community/detail?id=${encodeURIComponent(String(id))}` })
}

function toMobile() {
  goMobile()
}

onLoad((options) => {
  if (preferredLayout() === 'mobile') {
    goMobile()
    return
  }
  if (options && options.boardId) boardId.value = Number(options.boardId)
  loadBoards()
  loadPosts()
})
</script>

<style lang="scss">
@import '../../uni.scss';

.pc-community {
  min-height: 100vh;
  background: var(--cf-canvas);
  padding: 28px 0 48px;

  &__frame {
    width: 1240px;
    max-width: calc(100% - 48px);
    margin: 0 auto;
  }

  &__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 22px;
    border-radius: 20px;
    background: var(--cf-surface);
    border: 1px solid rgba(42, 36, 32, 0.08);
  }

  &__brand {
    display: flex;
    flex-direction: column;
    cursor: pointer;
  }

  &__eyebrow {
    font-size: 10px;
    letter-spacing: 0.18em;
    color: var(--cf-ink-3);
  }

  &__title {
    margin-top: 2px;
    @include cf-serif;
    font-size: 20px;
    color: var(--cf-ink);
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 18px;
  }

  &__link {
    font-size: 13px;
    color: var(--cf-ink-2);
    cursor: pointer;
    white-space: nowrap;
  }

  &__post {
    padding: 8px 20px;
    border-radius: 999px;
    background: var(--cf-terracotta);
    color: #fffdf8;
    font-size: 13px;
    cursor: pointer;
    white-space: nowrap;
  }

  &__body {
    display: grid;
    grid-template-columns: 200px minmax(0, 1fr) 280px;
    gap: 20px;
    margin-top: 20px;
  }

  &__left {
    padding: 16px 12px;
    border-radius: 20px;
    background: var(--cf-surface);
    border: 1px solid rgba(42, 36, 32, 0.08);
    height: fit-content;
  }

  &__side-title {
    display: block;
    padding: 0 8px 8px;
    font-size: 11px;
    letter-spacing: 0.14em;
    color: var(--cf-ink-3);
  }

  &__main {
    min-width: 0;
    padding: 18px 20px;
    border-radius: 20px;
    background: var(--cf-surface);
    border: 1px solid rgba(42, 36, 32, 0.08);
  }

  &__toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
  }

  &__sorts {
    display: flex;
    gap: 6px;
  }

  &__sort {
    padding: 5px 14px;
    border-radius: 999px;
    font-size: 12px;
    color: var(--cf-ink-2);
    background: rgba(42, 36, 32, 0.05);
    cursor: pointer;
    white-space: nowrap;

    &.is-active {
      background: rgba(181, 70, 44, 0.12);
      color: var(--cf-terracotta);
    }
  }

  &__count {
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  &__empty {
    padding: 24px 0;
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__pager {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 16px;
    margin-top: 16px;
  }

  &__page {
    font-size: 12px;
    color: var(--cf-terracotta);
    cursor: pointer;
    white-space: nowrap;

    &.is-disabled {
      color: var(--cf-ink-4);
      cursor: default;
    }
  }

  &__page-index {
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__right {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
}

.pc-board {
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 13px;
  color: var(--cf-ink-2);
  cursor: pointer;

  &.is-active {
    background: rgba(181, 70, 44, 0.1);
    color: var(--cf-terracotta);
  }
}

.pc-post-card {
  padding: 16px 18px;
  border-radius: 16px;
  background: rgba(246, 241, 231, 0.56);
  border: 1px solid rgba(42, 36, 32, 0.06);
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease;

  &:hover {
    transform: translateY(-2px);
    border-color: rgba(181, 70, 44, 0.22);
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__board {
    font-size: 11px;
    padding: 2px 9px;
    border-radius: 999px;
    background: rgba(181, 70, 44, 0.1);
    color: var(--cf-terracotta);
  }

  &__time {
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__title {
    display: block;
    margin-top: 8px;
    @include cf-serif;
    font-size: 17px;
    color: var(--cf-ink);
  }

  &__excerpt {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    line-height: 1.7;
    color: var(--cf-ink-2);
  }

  &__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 10px;
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}

.pc-side {
  padding: 16px;
  border-radius: 20px;
  background: var(--cf-surface);
  border: 1px solid rgba(42, 36, 32, 0.08);

  &__title {
    display: block;
    font-size: 11px;
    letter-spacing: 0.12em;
    color: var(--cf-ink-3);
  }

  &__text {
    display: block;
    margin-top: 8px;
    font-size: 12px;
    line-height: 1.7;
    color: var(--cf-ink-2);
  }

  &__action {
    margin-top: 12px;
    padding: 9px 0;
    border-radius: 999px;
    text-align: center;
    font-size: 12px;
    cursor: pointer;
    background: rgba(42, 36, 32, 0.06);
    color: var(--cf-ink);
  }
}
</style>
