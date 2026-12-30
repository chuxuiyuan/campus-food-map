<template>
  <view class="pc-shell">
    <view class="pc-frame">
      <view class="pc-topbar">
        <view class="pc-brand" @click="goCommunity">
          <text class="pc-eyebrow">POST</text>
          <text class="pc-h1">{{ post.title || '帖子详情' }}</text>
        </view>
        <view class="pc-topbar__links">
          <text class="pc-link" @click="goCommunity">返回社区</text>
          <text v-if="boardId" class="pc-link" @click="goBoard">进入板块</text>
          <text class="pc-link" @click="toMobile">切换到手机版</text>
        </view>
      </view>

      <view v-if="error" class="pc-panel" style="margin-top: 20px">{{ error }}</view>

      <view v-else class="pc-grid3">
        <pc-nav active="community" />

        <view class="pc-col">
          <view class="pc-panel">
            <view class="post-head">
              <text class="post-head__board" @click="goBoard">{{ boardName }}</text>
              <text class="post-head__time">{{ formatTime(post.createdAt) }}</text>
            </view>
            <text class="post-title">{{ post.title }}</text>
            <view class="post-meta">
              <text>{{ post.authorName || post.author || '同学' }}</text>
              <text class="cf-num">{{ post.likeCount || 0 }} 赞 · {{ post.commentCount || 0 }} 评论</text>
            </view>
            <text v-if="post.content" class="post-content">{{ post.content }}</text>
            <view v-if="images.length" class="post-images">
              <cf-image
                v-for="(img, idx) in images"
                :key="idx"
                class="post-images__img"
                :src="img"
                :use-thumb="false"
              />
            </view>
          </view>

          <view class="pc-panel">
            <view class="pc-panel__head">
              <view>
                <text class="pc-eyebrow">COMMENTS</text>
                <text class="pc-panel__title">评论</text>
              </view>
              <text class="pc-link cf-num">{{ comments.length }} 条</text>
            </view>
            <view v-if="commentsLoading" class="pc-empty">正在加载评论…</view>
            <view v-else-if="!comments.length" class="pc-empty">暂无评论</view>
            <view v-else class="comment-list">
              <view v-for="item in comments" :key="item.id" class="comment">
                <view class="comment__head">
                  <text class="comment__name">{{ item.authorName || item.nickname || '同学' }}</text>
                  <text class="comment__time">{{ formatTime(item.createdAt) }}</text>
                </view>
                <text class="comment__content">{{ item.content }}</text>
              </view>
            </view>
          </view>
        </view>

        <view class="pc-col">
          <view class="pc-panel">
            <text class="pc-eyebrow">BOARD</text>
            <text class="pc-panel__title">{{ boardName }}</text>
            <text class="pc-side__text">帖子来自该板块，点击查看更多同板块内容。</text>
            <view class="pc-side__action" @click="goBoard">查看板块全部帖子</view>
          </view>

          <view class="pc-panel">
            <text class="pc-eyebrow">RELATED POSTS</text>
            <text class="pc-panel__title">相关帖子</text>
            <view v-if="relatedLoading" class="pc-empty">正在加载…</view>
            <view v-else-if="!related.length" class="pc-empty">暂无相关帖子</view>
            <view v-else class="related">
              <view v-for="item in related" :key="item.id" class="related__item" @click="openPost(item.id)">
                <text class="related__title">{{ item.title }}</text>
                <text class="related__meta">{{ formatTime(item.createdAt) }} · {{ item.likeCount || 0 }} 赞</text>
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
import CfImage from '../../components/cf-image/cf-image.vue'
import { fetchPostComments, fetchPostDetail, fetchPosts } from '../../api/community-posts.js'
import { goMobile, preferredLayout } from '../../utils/layout-mode.js'

const post = ref({})
const comments = ref([])
const related = ref([])
const error = ref('')
const commentsLoading = ref(false)
const relatedLoading = ref(false)
const postId = ref(0)

const boardId = computed(() => {
  if (!post.value) return 0
  if (post.value.board && post.value.board.id) return Number(post.value.board.id)
  return Number(post.value.boardId || 0)
})

const boardName = computed(() => {
  if (post.value.board && post.value.board.name) return post.value.board.name
  return post.value.boardName || '校园闲聊'
})

const images = computed(() => (Array.isArray(post.value.images) ? post.value.images : []))

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function loadPost() {
  try {
    const data = await fetchPostDetail(postId.value)
    if (!data || (data.status && data.status !== 'published')) {
      error.value = '帖子不存在或已下架'
      return
    }
    post.value = data || {}
  } catch (err) {
    error.value = (err && err.message) || '帖子不存在或已下架'
  }
}

async function loadComments() {
  commentsLoading.value = true
  try {
    const data = await fetchPostComments(postId.value, { page: 1, pageSize: 50 })
    comments.value = (Array.isArray(data && data.list) ? data.list : []).filter(
      (item) => !item.status || item.status === 'published'
    )
  } catch (err) {
    comments.value = []
  } finally {
    commentsLoading.value = false
  }
}

async function loadRelated() {
  if (!boardId.value) {
    related.value = []
    return
  }
  relatedLoading.value = true
  try {
    const data = await fetchPosts({ boardId: boardId.value, page: 1, pageSize: 6, sort: 'hot' })
    related.value = (Array.isArray(data && data.list) ? data.list : [])
      .filter(
        (item) =>
          Number(item.id) !== Number(postId.value) &&
          (!item.status || item.status === 'published') &&
          !item.isPinned
      )
      .slice(0, 5)
  } catch (err) {
    related.value = []
  } finally {
    relatedLoading.value = false
  }
}

function openPost(id) {
  uni.redirectTo({ url: `/pages/pc/post?id=${encodeURIComponent(String(id))}` })
}

function goBoard() {
  if (!boardId.value) return
  uni.navigateTo({ url: `/pages/pc/board?id=${encodeURIComponent(String(boardId.value))}` })
}

function goCommunity() {
  uni.redirectTo({ url: '/pages/pc/community' })
}

function toMobile() {
  goMobile()
}

onLoad(async (options) => {
  if (preferredLayout() === 'mobile') {
    goMobile()
    return
  }
  postId.value = Number(options && options.id) || 0
  if (!postId.value) {
    error.value = '缺少帖子参数'
    return
  }
  await loadPost()
  if (!error.value) {
    loadComments()
    loadRelated()
  }
})
</script>

<style lang="scss">
@import '../../styles/pc.scss';

.post-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;

  &__board {
    font-size: 11px;
    padding: 3px 10px;
    border-radius: 999px;
    background: rgba(181, 70, 44, 0.1);
    color: var(--cf-terracotta);
    cursor: pointer;
  }

  &__time {
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}

.post-title {
  display: block;
  margin-top: 12px;
  @include cf-serif;
  font-size: 26px;
  line-height: 1.4;
  color: var(--cf-ink);
}

.post-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
  font-size: 12px;
  color: var(--cf-ink-3);
}

.post-content {
  display: block;
  margin-top: 16px;
  font-size: 14px;
  line-height: 1.9;
  color: var(--cf-ink);
  white-space: pre-wrap;
  word-break: break-word;
}

.post-images {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 16px;

  &__img {
    width: 100%;
    height: 160px;
    border-radius: 12px;
    background: rgba(42, 36, 32, 0.04);
  }
}

.comment-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.comment {
  padding: 12px 14px;
  border-radius: 12px;
  background: rgba(246, 241, 231, 0.5);

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__name {
    font-size: 12px;
    color: var(--cf-ink);
  }

  &__time {
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__content {
    display: block;
    margin-top: 6px;
    font-size: 13px;
    line-height: 1.7;
    color: var(--cf-ink-2);
    word-break: break-word;
  }
}

.related {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;

  &__item {
    padding: 8px 10px;
    border-radius: 10px;
    cursor: pointer;

    &:hover {
      background: rgba(42, 36, 32, 0.04);
    }
  }

  &__title {
    display: block;
    font-size: 12px;
    color: var(--cf-ink);
    @include cf-ellipsis;
  }

  &__meta {
    display: block;
    margin-top: 3px;
    font-size: 10px;
    color: var(--cf-ink-3);
  }
}
</style>
