<template>
  <view class="page-board">
    <cf-nav :back="true" active="community" />

    <view v-if="missing" class="cf-container board-missing">
      <empty-state
        icon="search"
        title="板块不存在或已停用"
        description="该板块可能已停用，去看看其他板块的帖子吧"
        action-text="返回社区"
        @action="goCommunity"
      />
    </view>

    <template v-else>
      <view class="board-hero cf-container">
        <view class="board-hero__bezel">
          <view class="board-hero__inner">
            <view class="board-hero__icon">
              <cf-icon :name="board?.icon || 'chat'" :size="22" color="var(--cf-clay)" />
            </view>
            <view class="board-hero__text">
              <text class="board-hero__eyebrow">BOARD · 板块</text>
              <text class="board-hero__title">{{ board?.name || '板块' }}</text>
              <text class="board-hero__desc">{{ board?.description || '这个板块还没有简介' }}</text>
              <view class="board-hero__meta">
                <text class="cf-num">{{ board?.postCount || 0 }} 篇公开帖子</text>
                <text v-if="authorCount" class="cf-num">· {{ authorCount }} 位同学参与</text>
              </view>
            </view>
            <view class="board-hero__action" @click="goCreate">
              <text>发帖</text>
              <cf-icon name="edit" :size="13" color="#fffdf8" />
            </view>
          </view>
        </view>
      </view>

      <view v-if="otherBoards.length" class="board-switch cf-container">
        <text class="board-switch__label">切换板块</text>
        <scroll-view class="board-switch__scroll" scroll-x :show-scrollbar="false">
          <view class="board-switch__inner">
            <view
              v-for="item in otherBoards"
              :key="item.id"
              class="board-switch__chip"
              @click="goBoard(item.id)"
            >
              <cf-icon :name="item.icon || 'chat'" :size="13" />
              <text>{{ item.name }}</text>
            </view>
          </view>
        </scroll-view>
      </view>

      <view class="cf-container board-toolbar">
        <view class="board-search">
          <cf-icon name="search" :size="15" color="var(--cf-ink-3)" />
          <input
            v-model="keyword"
            class="board-search__input"
            placeholder="在板块内搜索标题或正文"
            confirm-type="search"
            @confirm="applySearch"
          />
          <view v-if="keyword" class="board-search__clear" @click="clearSearch">
            <cf-icon name="close" :size="14" color="var(--cf-ink-3)" />
          </view>
          <view class="board-search__btn" @click="applySearch">搜索</view>
        </view>
        <view class="board-sorts">
          <view
            class="board-sort"
            :class="{ 'is-active': sort === 'latest' }"
            @click="changeSort('latest')"
          >最新</view>
          <view
            class="board-sort"
            :class="{ 'is-active': sort === 'hot' }"
            @click="changeSort('hot')"
          >热门</view>
        </view>
      </view>

      <view class="cf-container board-list">
        <view v-if="loading && !posts.length" class="board-state">正在加载板块帖子…</view>
        <view v-else-if="failed && !posts.length" class="board-state">
          <text>加载失败，请稍后重试</text>
          <view class="board-state__btn" @click="load(true)">重试</view>
        </view>
        <empty-state
          v-else-if="!posts.length"
          icon="edit"
          :title="isFiltering ? '没有找到相关帖子' : '这个板块还没有帖子'"
          :description="isFiltering ? '换个关键词或排序试试' : '来发布第一篇，帮同学少踩一次雷'"
          :action-text="isFiltering ? '清除筛选' : '发帖到该板块'"
          @action="isFiltering ? resetFilter() : goCreate()"
        />
        <template v-else>
          <view class="board-list__head">
            <text class="board-list__eyebrow">{{ sort === 'hot' ? 'HOT IN BOARD' : 'LATEST IN BOARD' }}</text>
            <text class="board-list__count cf-num">共 {{ total }} 篇</text>
          </view>

          <template v-for="(item, index) in posts" :key="item.id">
            <view
              v-if="index === 0 && !isFiltering"
              class="board-feature"
              @click="goDetail(item.id)"
            >
              <view class="board-feature__bezel">
                <view class="board-feature__inner">
                  <view class="board-feature__tags">
                    <text v-if="item.isPinned" class="board-badge board-badge--pin">置顶</text>
                    <text v-if="item.isFeatured" class="board-badge">精华</text>
                    <text class="board-feature__eyebrow">BOARD PICK</text>
                  </view>
                  <text class="board-feature__title">{{ item.title }}</text>
                  <text class="board-feature__excerpt">{{ excerpt(item.content, 96) }}</text>
                  <view class="board-feature__meta">
                    <text>{{ item.author?.nickname || item.authorName || '未设置昵称' }}</text>
                    <text class="cf-num">· {{ formatTime(item.createdAt) }}</text>
                    <text class="cf-num">· 赞 {{ item.likeCount }} · 评 {{ item.commentCount }}</text>
                  </view>
                </view>
              </view>
            </view>

            <view v-else class="board-post" @click="goDetail(item.id)">
              <view class="board-post__main">
                <view class="board-post__title-row">
                  <text v-if="item.isPinned" class="board-badge board-badge--pin">置顶</text>
                  <text v-if="item.isFeatured" class="board-badge">精华</text>
                  <text class="board-post__title">{{ item.title }}</text>
                </view>
                <text class="board-post__excerpt">{{ excerpt(item.content) }}</text>
                <view class="board-post__meta">
                  <text>{{ item.author?.nickname || item.authorName || '未设置昵称' }}</text>
                  <text class="cf-num">· {{ formatTime(item.createdAt) }}</text>
                  <text class="cf-num">· 赞 {{ item.likeCount }} · 评 {{ item.commentCount }}</text>
                </view>
              </view>
              <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
            </view>
          </template>

          <view v-if="hasMore" class="board-more" @click="load(false)">
            <text>{{ loadingMore ? '加载中…' : '加载更多' }}</text>
          </view>
          <view v-else class="board-end">
            <text>已经看到这个板块的全部内容</text>
          </view>
        </template>
      </view>
    </template>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onPullDownRefresh, onReachBottom, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import EmptyState from '../../components/empty-state/empty-state.vue'
import { fetchPostBoards, fetchPosts } from '../../api/community-posts.js'
import { requireLogin } from '../../utils/auth-guard.js'

const boardId = ref(null)
const boards = ref([])
const posts = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = 10
const loading = ref(false)
const loadingMore = ref(false)
const failed = ref(false)
const boardsLoaded = ref(false)
const keyword = ref('')
const appliedKeyword = ref('')
const sort = ref('latest')

const board = computed(
  () => boards.value.find((item) => Number(item.id) === Number(boardId.value)) || null
)
const missing = computed(
  () => boardsLoaded.value && !loading.value && boardId.value !== null && !board.value
)
const otherBoards = computed(() =>
  boards.value.filter((item) => Number(item.id) !== Number(boardId.value)).slice(0, 8)
)
const authorCount = computed(() => {
  const set = new Set()
  posts.value.forEach((item) => {
    const id = item.author?.id || item.authorId || item.userId
    if (id) set.add(id)
  })
  return set.size
})
const hasMore = computed(() => posts.value.length < total.value)
const isFiltering = computed(() => Boolean(appliedKeyword.value) || sort.value === 'hot')

onLoad((options) => {
  const raw = options && options.id ? String(options.id) : ''
  boardId.value = /^\d+$/.test(raw) ? Number(raw) : null
  loadBoards()
  load(true)
})

onShow(() => {
  loadBoards()
})

onPullDownRefresh(async () => {
  await loadBoards()
  await load(true)
  uni.stopPullDownRefresh()
})

onReachBottom(() => {
  if (hasMore.value) load(false)
})

async function loadBoards() {
  try {
    const data = await fetchPostBoards()
    boards.value = Array.isArray(data) ? data : []
  } catch (error) {
    boards.value = []
  } finally {
    boardsLoaded.value = true
  }
}

async function load(reset) {
  if (!boardId.value) return
  if (reset ? loading.value : loadingMore.value) return
  const targetPage = reset ? 1 : page.value + 1
  if (reset) loading.value = true
  else loadingMore.value = true
  try {
    const params = {
      page: targetPage,
      pageSize,
      boardId: boardId.value,
      sort: sort.value
    }
    if (appliedKeyword.value) params.keyword = appliedKeyword.value
    const data = await fetchPosts(params)
    const chunk = Array.isArray(data?.list) ? data.list : []
    posts.value = reset ? chunk : posts.value.concat(chunk.filter((item) => !posts.value.some((old) => old.id === item.id)))
    total.value = Number(data?.total) || posts.value.length
    page.value = targetPage
    failed.value = false
  } catch (error) {
    failed.value = true
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

function applySearch() {
  appliedKeyword.value = String(keyword.value || '').trim()
  page.value = 1
  load(true)
}

function clearSearch() {
  keyword.value = ''
  appliedKeyword.value = ''
  load(true)
}

function changeSort(next) {
  if (sort.value === next) return
  sort.value = next
  page.value = 1
  load(true)
}

function resetFilter() {
  keyword.value = ''
  appliedKeyword.value = ''
  sort.value = 'latest'
  load(true)
}

function goCreate() {
  const url = `/pages/community/create?boardId=${boardId.value}`
  if (!requireLogin({ redirect: url })) return
  uni.navigateTo({ url })
}

function goBoard(id) {
  if (!id || Number(id) === Number(boardId.value)) return
  uni.redirectTo({ url: `/pages/community/board?id=${encodeURIComponent(String(id))}` })
}

function goDetail(id) {
  if (!id) return
  uni.navigateTo({ url: `/pages/community/detail?id=${encodeURIComponent(String(id))}` })
}

function goCommunity() {
  uni.reLaunch({ url: '/pages/community/index' })
}

function excerpt(content, limit = 72) {
  const text = String(content || '').replace(/\s+/g, ' ').trim()
  return text.length > limit ? `${text.slice(0, limit)}…` : text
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
@import '../../uni.scss';

.page-board {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 84px);
  padding-bottom: 80px;
}

.board-missing {
  padding-top: 60px;
}

.board-hero {
  padding-top: 24px;

  &__bezel {
    @include cf-bezel-outer('lg');
  }

  &__inner {
    @include cf-bezel-inner('lg');
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 20px 18px;
  }

  &__icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 46px;
    height: 46px;
    border-radius: 15px;
    background: var(--cf-clay-tint);
    flex-shrink: 0;
  }

  &__text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  &__eyebrow {
    font-size: 10px;
    letter-spacing: 0.14em;
    color: var(--cf-clay);
    font-weight: 600;
  }

  &__title {
    @include cf-serif;
    font-size: 24px;
    line-height: 1.3;
    color: var(--cf-ink);
  }

  &__desc {
    font-size: 12px;
    line-height: 1.7;
    color: var(--cf-ink-2);
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__action {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 14px;
    border-radius: 999px;
    background: var(--cf-clay);
    color: #fffdf8;
    font-size: 12px;
    font-weight: 600;
    flex-shrink: 0;
  }
}

.board-switch {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 16px;

  &__label {
    font-size: 11px;
    letter-spacing: 0.1em;
    color: var(--cf-ink-3);
  }

  &__scroll {
    width: 100%;
    white-space: nowrap;
  }

  &__inner {
    display: inline-flex;
    gap: 8px;
  }

  &__chip {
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
  }
}

.board-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 18px;
}

.board-search {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--cf-hairline);
  background: var(--cf-surface);

  &__input {
    flex: 1;
    min-width: 0;
    font-size: 13px;
    color: var(--cf-ink);
  }

  &__clear {
    display: flex;
    align-items: center;
  }

  &__btn {
    flex-shrink: 0;
    font-size: 12px;
    font-weight: 600;
    color: var(--cf-clay);
  }
}

.board-sorts {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border-radius: 999px;
  border: 1px solid var(--cf-hairline);
  background: var(--cf-surface-soft);
  flex-shrink: 0;
}

.board-sort {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 12px;
  color: var(--cf-ink-2);

  &.is-active {
    background: var(--cf-ink);
    color: var(--cf-paper);
    font-weight: 600;
  }
}

.board-list {
  margin-top: 20px;

  &__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 10px;
  }

  &__eyebrow {
    font-size: 10px;
    letter-spacing: 0.14em;
    color: var(--cf-clay);
    font-weight: 600;
  }

  &__count {
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}

.board-feature {
  margin-bottom: 12px;

  &__bezel {
    @include cf-bezel-outer('md');
  }

  &__inner {
    @include cf-bezel-inner('md');
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 18px;
  }

  &__tags {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  &__eyebrow {
    font-size: 10px;
    letter-spacing: 0.14em;
    color: var(--cf-clay);
    font-weight: 600;
  }

  &__title {
    @include cf-serif;
    font-size: 21px;
    line-height: 1.4;
    color: var(--cf-ink);
  }

  &__excerpt {
    font-size: 13px;
    line-height: 1.7;
    color: var(--cf-ink-2);
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}

.board-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--cf-olive-tint, rgba(95, 107, 58, 0.14));
  color: var(--cf-olive);
  font-size: 10px;
  font-weight: 600;
  flex-shrink: 0;

  &--pin {
    background: var(--cf-clay-tint);
    color: var(--cf-clay);
  }
}

.board-post {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 15px 16px;
  margin-bottom: 10px;
  border: 1px solid var(--cf-hairline);
  border-radius: 18px;
  background: var(--cf-surface);
  box-shadow: 0 14px 28px -26px rgba(72, 46, 24, 0.36);

  &__main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  &__title-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  &__title {
    font-size: 15px;
    font-weight: 600;
    color: var(--cf-ink);
    line-height: 1.4;
  }

  &__excerpt {
    font-size: 12px;
    line-height: 1.6;
    color: var(--cf-ink-2);
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}

.board-more {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 42px;
  margin-top: 6px;
  border-radius: 999px;
  border: 1px solid var(--cf-hairline);
  background: var(--cf-surface-soft);
  color: var(--cf-ink-2);
  font-size: 13px;
}

.board-end {
  padding: 16px 0 4px;
  text-align: center;
  font-size: 11px;
  color: var(--cf-ink-4);
}

.board-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 60px 0;
  font-size: 13px;
  color: var(--cf-ink-3);

  &__btn {
    padding: 8px 18px;
    border-radius: 999px;
    border: 1px solid var(--cf-hairline);
    background: var(--cf-surface);
    color: var(--cf-clay);
    font-size: 12px;
  }
}
</style>
