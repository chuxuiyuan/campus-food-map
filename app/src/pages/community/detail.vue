<template>
  <view class="page-post ce-page ce-page--detail">
    <cf-nav :back="true" active="community" />

    <view v-if="post && post.status && post.status !== 'published'" class="cf-container post-review-banner">
      <view class="post-review-banner__bezel">
        <view class="post-review-banner__inner">
          <view class="post-review-banner__dot" :class="`is-${post.status}`" />
          <view class="post-review-banner__text">
            <text class="post-review-banner__title">
              {{ post.status === 'pending' ? '帖子审核中' : post.status === 'rejected' ? '帖子已被驳回' : '帖子已下架' }}
            </text>
            <text class="post-review-banner__desc">
              {{ post.status === 'pending'
                ? '该帖子所在板块需要审核，通过后将自动公开，仅你本人可见当前内容。'
                : post.status === 'rejected'
                  ? `原因：${post.reviewNote || '未填写'}。可编辑修改后重新提交审核。`
                  : '该帖子已被管理员下架，仅你本人可见。' }}
            </text>
          </view>
          <text v-if="post.status === 'rejected'" class="post-review-banner__action" @click="goEdit">修改</text>
        </view>
      </view>
    </view>

    <view v-if="loading && !post" class="ce-container post-state-plain">
      <text>正在加载帖子…</text>
    </view>

    <view v-else-if="!post && failed" class="ce-container">
      <view class="ce-card ce-state">
        <text class="ce-state__title">帖子加载失败</text>
        <text class="ce-state__desc">网络开小差了，请稍后重试</text>
        <view class="ce-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="reloadPost">重试</view>
        </view>
      </view>
    </view>

    <view v-else-if="!post" class="ce-container">
      <view class="ce-card ce-state">
        <text class="ce-state__title">帖子不存在或已删除</text>
        <view class="ce-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="goCommunity">返回社区</view>
        </view>
      </view>
    </view>

    <template v-else>
      <view class="ce-container post-body">
        <!-- 帖子主体 -->
        <view class="ce-card post-main">
          <view v-if="post.isPinned || post.isFeatured" class="post-main__flags">
            <text v-if="post.isPinned" class="ce-tag ce-tag--pinned">置顶</text>
            <text v-if="post.isFeatured" class="ce-tag ce-tag--primary">加精</text>
          </view>
          <text class="post-main__title">{{ post.title }}</text>

          <view class="post-main__head">
            <view class="post-main__meta" @click="goUserProfile(authorIdOf(post))">
              <image
                v-if="avatarUrlOf(post)"
                class="ce-avatar ce-avatar--sm"
                :src="avatarUrlOf(post)"
                mode="aspectFill"
              />
              <view v-else class="ce-avatar ce-avatar--sm">
                <text>{{ avatarText(authorNameOf(post)) }}</text>
              </view>
              <view class="post-main__author">
                <text class="post-main__name">{{ authorNameOf(post) }}</text>
                <text class="post-main__sub cf-num">
                  {{ formatTime(post.createdAt) }} · 浏览 {{ postViews }} · {{ categoryLabel(post.category) }}
                  <text v-if="post.board" class="post-main__board" @click.stop="goBoard(post.board.id)">
                    · {{ post.board.name }}
                  </text>
                </text>
              </view>
            </view>
            <view class="post-main__owner">
              <template v-if="isOwner">
                <view class="ce-btn ce-btn--ghost ce-btn--sm" @click="goEdit">
                  <cf-icon name="edit" :size="13"  />
                  <text>编辑</text>
                </view>
                <view class="ce-btn ce-btn--danger ce-btn--sm" @click="onDeletePost">
                  <cf-icon name="trash" :size="13"  />
                  <text>删除</text>
                </view>
              </template>
              <template v-else>
                <view
                  v-if="loggedIn && authorIdOf(post)"
                  class="ce-btn ce-btn--ghost ce-btn--sm"
                  @click="startMessage(authorIdOf(post))"
                >
                  <cf-icon name="chat" :size="13"  />
                  <text>私信</text>
                </view>
                <view v-if="isAdmin" class="ce-btn ce-btn--danger ce-btn--sm" @click="onAdminRemovePost">
                  <cf-icon name="trash" :size="13"  />
                  <text>删除</text>
                </view>
              </template>
            </view>
          </view>

          <text class="post-main__content">{{ post.content }}</text>

          <view v-if="post.images && post.images.length" class="post-media">
            <image
              v-for="(img, idx) in post.images"
              :key="idx"
              class="post-media__img"
              :src="resolveImageUrl(img)"
              mode="aspectFill"
              @click="previewImages(idx)"
            />
          </view>

          <view v-if="post.shop" class="post-shop-card" @click="goShop">
            <view class="post-shop-card__icon">
              <cf-icon name="bowl" :size="18"  />
            </view>
            <view class="post-shop-card__info">
              <text class="post-shop-card__name">{{ post.shop.name }}</text>
              <text class="post-shop-card__label">关联店铺</text>
            </view>
            <cf-icon name="arrowRight" :size="15"  />
          </view>

          <view class="post-actions">
            <view
              class="post-action"
              :class="{ 'is-active': post.likedByMe, 'is-guest': !loggedIn }"
              @click="onToggleLike()"
            >
              <cf-icon name="heart" :size="17" />
              <text class="cf-num">{{ post.likedByMe ? '已点赞' : '点赞' }} {{ post.likeCount }}</text>
            </view>
            <view class="post-action" @click="focusComments">
              <cf-icon name="clipboard" :size="17"  />
              <text class="cf-num">评论 {{ commentTotal }}</text>
            </view>
            <view
              class="post-action"
              :class="{ 'is-active': favorited, 'is-guest': !loggedIn }"
              @click="onToggleFavorite()"
            >
              <cf-icon name="star" :size="17" />
              <text>{{ favorited ? '已收藏' : '收藏' }}</text>
            </view>
            <view class="post-action" @click="openReport('post', post.id)">
              <cf-icon name="info" :size="17"  />
              <text>举报</text>
            </view>
          </view>
        </view>

        <!-- 帖子投票 -->
        <view v-if="polls.length" class="post-polls">
          <view v-for="poll in polls" :key="poll.id" class="ce-card vote-card">
            <view class="vote-card__head">
              <text class="vote-card__title">{{ poll.title }}</text>
              <text class="vote-card__total cf-num">共 {{ poll.totalVotes }} 票</text>
            </view>

            <view class="vote-options" :class="{ 'is-guest': !loggedIn }">
              <view
                v-for="option in poll.options"
                :key="option.id"
                class="vote-option"
                :class="{
                  'is-voted': poll.myOptionId === option.id,
                  'is-guest': !loggedIn,
                  'is-disabled': poll.hasVoted || votingKey === `${poll.id}-${option.id}`
                }"
                @click="onVotePoll(poll, option)"
              >
                <view
                  class="vote-option__bar"
                  :style="{ width: `${poll.totalVotes > 0 ? option.percentage : 0}%` }"
                />
                <view class="vote-option__content">
                  <text class="vote-option__text">{{ option.text }}</text>
                  <text v-if="poll.totalVotes > 0" class="vote-option__count cf-num">
                    {{ option.count }} 票 · {{ option.percentage }}%
                  </text>
                </view>
                <cf-icon
                  v-if="poll.myOptionId === option.id"
                  name="check"
                  :size="16"
                  
                />
              </view>
            </view>

            <view class="vote-card__foot">
              <text class="vote-card__hint">
                {{
                  poll.hasVoted
                    ? '你已投票，结果实时展示'
                    : loggedIn
                      ? '点击选项即可投票，每个投票只能投一次'
                      : '登录后即可参与投票'
                }}
              </text>
              <text class="vote-card__link" @click="goPollDetail(poll.id)">投票详情</text>
            </view>
          </view>
        </view>

        <!-- 评论区 -->
        <view id="comments" class="ce-card comments-card">
          <view class="comments-head">
            <text class="comments-head__title">评论</text>
            <text class="comments-head__count cf-num">{{ commentTotal }} 条</text>
          </view>

          <view v-if="commentLoading && !comments.length" class="comment-state">
            <text>正在加载评论…</text>
          </view>
          <view v-else-if="!comments.length" class="comment-state">
            <text>还没有评论，来抢第一个沙发吧</text>
          </view>
          <view v-else class="comment-list">
            <view v-for="item in comments" :key="item.id" class="comment-item">
              <view class="comment-item__head">
                <image
                  v-if="avatarUrlOf(item)"
                  class="ce-avatar ce-avatar--xs"
                  :src="avatarUrlOf(item)"
                  mode="aspectFill"
                />
                <view v-else class="ce-avatar ce-avatar--xs">
                  <text>{{ avatarText(authorNameOf(item)) }}</text>
                </view>
                <view class="comment-item__meta" @click="goUserProfile(authorIdOf(item))">
                  <text class="comment-item__name">{{ authorNameOf(item) }}</text>
                  <text class="comment-item__time cf-num">{{ formatTime(item.createdAt) }}</text>
                </view>
                <view class="comment-item__ops">
                  <text class="comment-op" @click="openReport('comment', item.id)">举报</text>
                  <text
                    v-if="canDeleteComment(item)"
                    class="comment-op comment-op--danger"
                    @click="onDeleteComment(item)"
                  >删除</text>
                </view>
              </view>
              <text class="comment-item__content">{{ item.content }}</text>
            </view>
          </view>
        </view>
      </view>

      <!-- 底部固定评论输入框 -->
      <view class="comment-bar">
        <view v-if="loggedIn" class="comment-bar__inner">
          <input
            v-model="commentContent"
            class="comment-bar__input"
            type="text"
            maxlength="1000"
            placeholder="写评论…"
            confirm-type="send"
            :disabled="commentSubmitting"
            :focus="commentFocus"
            @confirm="onSubmitComment"
            @blur="commentFocus = false"
          />
          <view
            class="comment-bar__send"
            :class="{ 'is-disabled': commentSubmitting || !commentContent.trim() }"
            @click="onSubmitComment"
          >
            <text>{{ commentSubmitting ? '发送中' : '发送' }}</text>
            <view class="comment-bar__pod">
              <cf-icon name="send" :size="14" />
            </view>
          </view>
        </view>
        <view v-else class="comment-bar__inner" @click="onLoginForComment">
          <view class="comment-bar__fake">
            <text>登录后参与评论…</text>
          </view>
          <view class="comment-bar__send is-disabled">
            <text>发送</text>
            <view class="comment-bar__pod">
              <cf-icon name="send" :size="14" />
            </view>
          </view>
        </view>
      </view>
    </template>

    <!-- 举报弹层 -->
    <view v-if="reportVisible" class="report-modal" @click="closeReport">
      <view class="ce-card report-modal__panel" @click.stop>
        <text class="report-modal__title">举报{{ reportTarget.type === 'post' ? '帖子' : '评论' }}</text>
        <text class="report-modal__hint">请填写举报原因，管理员会尽快处理。</text>
        <textarea
          v-model="reportReason"
          class="ce-textarea report-modal__input"
          maxlength="500"
          placeholder="例如：广告营销、人身攻击、虚假信息…"
        />
        <view class="report-modal__actions">
          <view class="ce-btn ce-btn--ghost ce-btn--sm" @click="closeReport">取消</view>
          <view
            class="ce-btn ce-btn--primary ce-btn--sm"
            :class="{ 'is-disabled': reportSubmitting || !reportReason.trim() }"
            @click="onSubmitReport"
          >提交举报</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import { createConversation } from '../../api/social.js'
import {
  adminRemovePost,
  createPostComment,
  createReport,
  deleteComment,
  deletePost,
  fetchPostComments,
  fetchPostDetail,
  fetchVotes,
  likePost,
  unlikePost,
  voteOption
} from '../../api/community-posts.js'
import { getSession, hasSession } from '../../utils/session.js'
import {
  consumePendingAction,
  getCurrentPageUrl,
  requireLogin
} from '../../utils/auth-guard.js'
import { resolveImageUrl } from '../../utils/storage.js'
import {
  getPostViews,
  isPostFavorite,
  recordPostView,
  togglePostFavorite
} from './community-store.js'

const postId = ref('')
const post = ref(null)
const loading = ref(false)
const failed = ref(false)
const postViews = ref(0)
const favorited = ref(false)
let viewRecorded = false
let pendingFocusComment = false

const loggedIn = ref(false)
const currentUser = ref(getSession()?.user || null)

const comments = ref([])
const commentTotal = ref(0)
const commentLoading = ref(false)
const commentContent = ref('')
const commentSubmitting = ref(false)
const commentFocus = ref(false)

const polls = ref([])
const votingKey = ref('')

const reportVisible = ref(false)
const reportTarget = ref({ type: 'post', id: null })
const reportReason = ref('')
const reportSubmitting = ref(false)

const isOwner = computed(() => {
  const user = currentUser.value
  const ownerId = post.value?.authorId || post.value?.userId
  return Boolean(user && post.value && String(user.id) === String(ownerId))
})

const isAdmin = computed(() => {
  const role = currentUser.value?.role
  return role === 'admin' || role === 'super_admin'
})

onLoad((options) => {
  postId.value = options && options.id ? decodeURIComponent(String(options.id)) : ''
  pendingFocusComment = Boolean(options && options.focus === 'comment')
  viewRecorded = false
})

onShow(async () => {
  loggedIn.value = hasSession()
  currentUser.value = getSession()?.user || null
  if (!postId.value) return
  await Promise.all([loadPost(), loadComments(), loadPolls()])
  await resumePendingActions()
  if (pendingFocusComment) {
    pendingFocusComment = false
    focusComments()
  }
})

async function loadPost() {
  loading.value = true
  try {
    const data = await fetchPostDetail(postId.value)
    post.value = data
    failed.value = false
    favorited.value = isPostFavorite(data.id)
    if (!viewRecorded) {
      postViews.value = recordPostView(data.id)
      viewRecorded = true
    } else {
      postViews.value = getPostViews(data.id)
    }
  } catch (error) {
    const notFound =
      (error && (error.statusCode === 404 || error.code === 404)) ||
      /不存在|已删除/.test(String((error && error.message) || ''))
    if (notFound) {
      post.value = null
      failed.value = false
    } else if (!post.value) {
      post.value = null
      failed.value = true
    }
    uni.showToast({ title: (error && error.message) || '帖子加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

function reloadPost() {
  loadPost()
}

const CATEGORY_LABELS = { food: '美食分享', shop: '店铺讨论', help: '求助' }

function categoryLabel(code) {
  return CATEGORY_LABELS[code] || '美食分享'
}

function authorIdOf(item) {
  return item?.author?.id || item?.authorId || item?.userId || ''
}

function goUserProfile(userId) {
  if (!userId) return
  uni.navigateTo({ url: `/pages/user/profile?id=${encodeURIComponent(String(userId))}` })
}

function previewImages(index) {
  const urls = (post.value?.images || []).map((img) => resolveImageUrl(img))
  if (!urls.length) return
  uni.previewImage({ urls, current: urls[index] || urls[0] })
}

async function startMessage(userId) {
  if (!userId) return
  if (!requireLogin({ redirect: getCurrentPageUrl() })) return
  try {
    const conversation = await createConversation(userId)
    if (conversation && conversation.id) {
      uni.navigateTo({ url: `/pages/messages/chat?id=${encodeURIComponent(String(conversation.id))}` })
    }
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '发起私信失败', icon: 'none' })
  }
}

async function loadComments() {
  commentLoading.value = true
  try {
    const data = await fetchPostComments(postId.value, { page: 1, pageSize: 50 })
    comments.value = Array.isArray(data?.list) ? data.list : []
    commentTotal.value = Number(data?.total) || comments.value.length
  } catch (error) {
    // 保留已有评论
  } finally {
    commentLoading.value = false
  }
}

async function loadPolls() {
  try {
    const data = await fetchVotes({ postId: postId.value, page: 1, pageSize: 10 })
    polls.value = Array.isArray(data?.list) ? data.list : []
  } catch (error) {
    // ignore
  }
}

async function resumePendingActions() {
  if (!hasSession()) return
  const likeAction = consumePendingAction('post-like')
  if (likeAction && String(likeAction.postId) === String(postId.value)) {
    await onToggleLike(true)
    return
  }
  const favoriteAction = consumePendingAction('post-favorite')
  if (favoriteAction && String(favoriteAction.postId) === String(postId.value)) {
    onToggleFavorite(true)
    return
  }
  const commentAction = consumePendingAction('post-comment')
  if (commentAction && String(commentAction.postId) === String(postId.value)) {
    if (commentAction.content) {
      commentContent.value = String(commentAction.content)
      await onSubmitComment()
    } else {
      commentFocus.value = true
    }
    return
  }
  const voteAction = consumePendingAction('poll-vote')
  if (voteAction) {
    await onVotePoll({ id: voteAction.voteId }, { id: voteAction.optionId })
    return
  }
  const reportAction = consumePendingAction('report-post') || consumePendingAction('report-comment')
  if (reportAction) {
    openReport(
      reportAction.targetType || (reportAction.type === 'report-post' ? 'post' : 'comment'),
      reportAction.targetId
    )
  }
}

async function onToggleLike(skipGuard = false) {
  if (!post.value) return
  if (!skipGuard && !hasSession()) {
    requireLogin({
      redirect: getCurrentPageUrl(),
      action: { type: 'post-like', postId: post.value.id }
    })
    return
  }
  try {
    const targetId = post.value.id
    if (post.value.likedByMe) {
      const result = await unlikePost(targetId)
      post.value = { ...post.value, likedByMe: Boolean(result.liked), likeCount: Number(result.likeCount) || 0 }
      uni.showToast({ title: '已取消点赞', icon: 'none' })
    } else {
      const result = await likePost(targetId)
      post.value = { ...post.value, likedByMe: Boolean(result.liked), likeCount: Number(result.likeCount) || 0 }
      uni.showToast({ title: '点赞成功', icon: 'none' })
    }
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '操作失败，请稍后重试', icon: 'none' })
  }
}

function onToggleFavorite(skipGuard = false) {
  if (!post.value) return
  if (!skipGuard && !hasSession()) {
    requireLogin({
      redirect: getCurrentPageUrl(),
      action: { type: 'post-favorite', postId: post.value.id }
    })
    return
  }
  const next = togglePostFavorite(post.value.id)
  favorited.value = next
  uni.showToast({ title: next ? '已收藏' : '已取消收藏', icon: 'none' })
}

function onLoginForComment() {
  requireLogin({
    redirect: getCurrentPageUrl(),
    action: { type: 'post-comment', postId: postId.value }
  })
}

async function onSubmitComment(skipGuard = false) {
  if (commentSubmitting.value || !postId.value) return
  const content = String(commentContent.value || '').trim()
  if (!skipGuard && !hasSession()) {
    requireLogin({
      redirect: getCurrentPageUrl(),
      action: { type: 'post-comment', postId: postId.value, content }
    })
    return
  }
  if (!String((currentUser.value && currentUser.value.nickname) || '').trim()) {
    uni.showModal({
      title: '请先完善资料',
      content: '评论前请先在个人资料中设置昵称',
      confirmText: '去完善',
      success: (res) => {
        if (res.confirm) uni.navigateTo({ url: '/pages/profile/index' })
      }
    })
    return
  }
  if (!content) {
    uni.showToast({ title: '请填写评论内容', icon: 'none' })
    return
  }
  commentSubmitting.value = true
  try {
    await createPostComment(postId.value, { content })
    commentContent.value = ''
    commentFocus.value = false
    uni.showToast({ title: '评论成功', icon: 'none' })
    await Promise.all([loadComments(), loadPost()])
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '评论失败，请稍后重试', icon: 'none' })
  } finally {
    commentSubmitting.value = false
  }
}

function canDeleteComment(item) {
  const user = currentUser.value
  if (!user) return false
  const isAdmin = user.role === 'admin' || user.role === 'super_admin'
  return isAdmin || String(item.authorId || item.userId) === String(user.id)
}

async function onDeleteComment(item) {
  uni.showModal({
    title: '删除评论',
    content: '确定删除这条评论吗？删除后不可恢复。',
    confirmText: '删除',
    confirmColor: '#8e2a20',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await deleteComment(item.id)
        uni.showToast({ title: '已删除评论', icon: 'none' })
        await Promise.all([loadComments(), loadPost()])
      } catch (error) {
        uni.showToast({ title: (error && error.message) || '删除失败', icon: 'none' })
      }
    }
  })
}

async function onVotePoll(poll, option, skipGuard = false) {
  if (!poll || !option) return
  if (poll.hasVoted) {
    uni.showToast({ title: '你已经为该投票投过票了', icon: 'none' })
    return
  }
  const key = `${poll.id}-${option.id}`
  if (votingKey.value === key) return
  if (!skipGuard && !hasSession()) {
    requireLogin({
      redirect: getCurrentPageUrl(),
      action: { type: 'poll-vote', voteId: poll.id, optionId: option.id }
    })
    return
  }
  votingKey.value = key
  try {
    await voteOption(poll.id, option.id)
    uni.showToast({ title: '投票成功', icon: 'none' })
    await loadPolls()
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '投票失败，请稍后重试', icon: 'none' })
    await loadPolls()
  } finally {
    votingKey.value = ''
  }
}

function openReport(type, id) {
  if (!hasSession()) {
    requireLogin({
      redirect: getCurrentPageUrl(),
      action: {
        type: type === 'post' ? 'report-post' : 'report-comment',
        targetType: type,
        targetId: id
      }
    })
    return
  }
  reportTarget.value = { type, id }
  reportReason.value = ''
  reportVisible.value = true
}

function closeReport() {
  reportVisible.value = false
  reportReason.value = ''
}

async function onSubmitReport() {
  if (reportSubmitting.value) return
  const reason = String(reportReason.value || '').trim()
  if (!reason) {
    uni.showToast({ title: '请填写举报原因', icon: 'none' })
    return
  }
  reportSubmitting.value = true
  try {
    await createReport({
      targetType: reportTarget.value.type,
      targetId: reportTarget.value.id,
      reason
    })
    closeReport()
    uni.showToast({ title: '举报已提交，等待管理员处理', icon: 'none' })
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '举报失败，请稍后重试', icon: 'none' })
  } finally {
    reportSubmitting.value = false
  }
}

function onDeletePost() {
  uni.showModal({
    title: '删除帖子',
    content: '确定删除自己的帖子吗？帖子下的评论也会一并删除。',
    confirmText: '删除',
    confirmColor: '#8e2a20',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await deletePost(postId.value)
        uni.showToast({ title: '帖子已删除', icon: 'none' })
        setTimeout(() => goCommunity(), 300)
      } catch (error) {
        uni.showToast({ title: (error && error.message) || '删除失败', icon: 'none' })
      }
    }
  })
}

function onAdminRemovePost() {
  if (!post.value || !isAdmin.value) return
  uni.showModal({
    title: '删除违规帖子',
    content: '确定删除（下架）该违规帖子吗？下架后公开页面不再展示，关联投票与待处理举报会一并处理。',
    confirmText: '删除',
    confirmColor: '#8e2a20',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await adminRemovePost(postId.value)
        uni.showToast({ title: '帖子已下架', icon: 'none' })
        setTimeout(() => goCommunity(), 300)
      } catch (error) {
        uni.showToast({ title: (error && error.message) || '操作失败，请稍后重试', icon: 'none' })
      }
    }
  })
}

function goEdit() {
  if (!requireLogin({ redirect: `/pages/community/create?id=${encodeURIComponent(postId.value)}` })) return
  uni.navigateTo({ url: `/pages/community/create?id=${encodeURIComponent(postId.value)}` })
}

function goBoard(boardId) {
  if (!boardId) return
  uni.navigateTo({ url: `/pages/community/board?id=${encodeURIComponent(String(boardId))}` })
}

function goShop() {
  if (!post.value || !post.value.shop) return
  uni.navigateTo({ url: `/pages/detail/detail?id=${encodeURIComponent(String(post.value.shop.id))}` })
}

function goPollDetail(id) {
  uni.navigateTo({ url: `/pages/votes/detail?id=${encodeURIComponent(String(id))}` })
}

function focusComments() {
  uni.pageScrollTo({ selector: '#comments', duration: 220 })
  if (loggedIn.value) commentFocus.value = true
}

function goCommunity() {
  uni.reLaunch({ url: '/pages/community/index' })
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

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
</script>

<style lang="scss">
.post-review-banner {
  padding-top: 16px;

  &__bezel {
    border: 1px solid var(--cf-hairline);
    border-radius: 18px;
    padding: 5px;
    background: var(--cf-paper-deep);
  }

  &__inner {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 13px 14px;
    border-radius: 14px;
    background: var(--cf-surface);
  }

  &__dot {
    width: 8px;
    height: 8px;
    margin-top: 6px;
    border-radius: 50%;
    background: var(--cf-ink-3);
    flex-shrink: 0;

    &.is-pending {
      background: #c9873a;
    }

    &.is-rejected {
      background: var(--cf-danger);
    }
  }

  &__text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  &__title {
    font-size: 13px;
    font-weight: 600;
    color: var(--cf-ink);
  }

  &__desc {
    font-size: 12px;
    line-height: 1.6;
    color: var(--cf-ink-2);
  }

  &__action {
    flex-shrink: 0;
    font-size: 12px;
    font-weight: 600;
    color: var(--cf-clay);
  }
}
.post-main__board {
  color: var(--cf-clay);
}
@import './community.scss';

.page-post.ce-page--detail {
  padding-bottom: calc(102px + env(safe-area-inset-bottom));
}

.post-state-plain {
  padding: 80px 0;
  text-align: center;
  font-size: 13px;
  color: $cf-ink-3;
}

.post-body {
  display: flex;
  flex-direction: column;
  gap: 32px;
  max-width: 860px;
  margin: 0 auto;
  padding-top: 44px;
  padding-bottom: 40px;

  @media (min-width: 768px) {
    gap: 42px;
    padding-top: 90px;
    padding-bottom: 72px;
  }
}

.post-main {
  padding: 22px 18px 14px;

  @media (min-width: 768px) {
    padding: 34px 38px 20px;
  }

  &__eyebrow {
    color: $cf-clay;
  }

  &__flags {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    margin: 10px 0 12px;
  }

  &__title {
    display: block;
    @include cf-serif;
    font-size: 27px;
    line-height: 1.34;
    letter-spacing: -0.01em;
    color: $cf-ink;
    word-break: break-word;

    @media (min-width: 768px) {
      font-size: 34px;
      line-height: 1.28;
    }
  }

  &__head {
    margin-top: 18px;
    padding-bottom: 18px;
    border-bottom: 1px solid $cf-hairline;
  }

  &__meta {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  &__author {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  &__name {
    font-size: 14px;
    font-weight: 600;
    color: $cf-ink;
  }

  &__sub {
    font-size: 12px;
    color: $cf-ink-3;
  }

  &__owner {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 14px;
  }

  &__content {
    display: block;
    margin-top: 22px;
    font-size: 16px;
    line-height: 1.95;
    color: $cf-ink;
    white-space: pre-wrap;
    word-break: break-word;

    @media (min-width: 768px) {
      font-size: 17px;
    }
  }
}

.post-media {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 22px;

  @media (min-width: 600px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  &__img {
    width: 100%;
    height: 130px;
    border-radius: 14px;
    background: $cf-paper-deep;

    @media (min-width: 768px) {
      height: 164px;
    }
  }
}

.post-shop-card {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 22px;
  padding: 12px 16px;
  border-radius: 20px;
  background: $cf-olive-tint;
  color: $cf-olive;

  &__icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    flex-shrink: 0;
    border-radius: 50%;
    background: $cf-surface;
    color: $cf-olive;
  }

  &__info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  &__name {
    font-size: 14px;
    font-weight: 600;
    color: $cf-olive-hover;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__label {
    font-size: 11px;
    opacity: 0.72;
  }
}

.post-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 24px;
  padding-top: 16px;
  border-top: 1px solid $cf-hairline;
}

.post-action {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 13px;
  border-radius: $cf-radius-pill;
  font-size: 13px;
  color: $cf-ink-2;
  transition: background-color 0.2s ease, color 0.2s ease;

  &:active {
    background: $cf-paper-deep;
  }

  &.is-active {
    color: $cf-clay;
    background: $cf-clay-tint;
  }

  &.is-guest {
    color: $cf-ink-3;
  }
}

.post-polls {
  display: flex;
  flex-direction: column;
  gap: 32px;
}

.vote-card {
  padding: 20px 18px;

  @media (min-width: 768px) {
    padding: 26px 30px 22px;
  }

  &__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }

  &__title {
    @include cf-serif;
    font-size: 17px;
    font-weight: 600;
    line-height: 1.5;
    color: $cf-ink;
  }

  &__total {
    flex-shrink: 0;
    font-size: 12px;
    color: $cf-ink-3;
  }

  &__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-top: 14px;
    font-size: 12px;
  }

  &__hint {
    color: $cf-ink-3;
  }

  &__link {
    color: $cf-clay;
    font-weight: 500;
  }
}

.vote-options {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 16px;

  &.is-guest .vote-option {
    background: $cf-surface-soft;

    .vote-option__bar {
      background: $cf-paper-deep;
    }

    .vote-option__text,
    .vote-option__count {
      color: $cf-ink-3;
    }
  }
}

.vote-option {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 46px;
  padding: 10px 14px;
  border: 1px solid $cf-hairline;
  border-radius: 14px;
  background: $cf-surface-soft;
  color: $cf-ink-2;
  overflow: hidden;
  transition: border-color 0.2s ease, background-color 0.2s ease;

  &__bar {
    position: absolute;
    top: 0;
    left: 0;
    bottom: 0;
    background: $cf-clay-tint;
    transition: width 0.3s ease;
  }

  &__content {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
  }

  &__text {
    font-size: 14px;
    color: $cf-ink;
    word-break: break-word;
  }

  &__count {
    flex-shrink: 0;
    font-size: 12px;
    color: $cf-ink-2;
    white-space: nowrap;
  }

  &.is-voted {
    border-color: $cf-clay;
    background: $cf-surface;
    color: $cf-clay;

    .vote-option__bar {
      background: $cf-clay-tint;
    }
  }

  &.is-disabled {
    opacity: 0.92;
  }
}

.comments-card {
  padding: 20px 18px 8px;

  @media (min-width: 768px) {
    padding: 28px 32px 12px;
  }
}

.comments-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 16px;
  border-bottom: 1px solid $cf-hairline;

  &__title {
    @include cf-serif;
    font-size: 22px;
    font-weight: 600;
    color: $cf-ink;
  }

  &__count {
    font-size: 12px;
    color: $cf-ink-3;
  }
}

.comment-state {
  padding: 34px 0;
  text-align: center;
  font-size: 13px;
  color: $cf-ink-3;
}

.comment-list {
  display: flex;
  flex-direction: column;
}

.comment-item {
  padding: 18px 0;
  border-bottom: 1px solid $cf-hairline;

  &:last-child {
    border-bottom: none;
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 9px;
  }

  &__meta {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  &__name {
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

  &__ops {
    display: flex;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
  }

  &__content {
    display: block;
    margin-top: 10px;
    padding-left: 41px;
    font-size: 15px;
    line-height: 1.8;
    color: $cf-ink;
    word-break: break-word;
    white-space: pre-wrap;
  }
}

.comment-op {
  padding: 4px 7px;
  border-radius: $cf-radius-pill;
  font-size: 12px;
  color: $cf-ink-3;

  &--danger {
    color: $cf-danger;
  }
}

.comment-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 750;
  padding: 10px 18px calc(12px + env(safe-area-inset-bottom));
  background: rgba(246, 241, 231, 0.84);
  border-top: 1px solid $cf-hairline;
  -webkit-backdrop-filter: blur(22px) saturate(1.45);
  backdrop-filter: blur(22px) saturate(1.45);

  &__inner {
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: 860px;
    margin: 0 auto;
  }

  &__input,
  &__fake {
    flex: 1;
    min-width: 0;
    height: 44px;
    padding: 0 16px;
    border: 1px solid $cf-hairline;
    border-radius: $cf-radius-pill;
    background: rgba(255, 253, 248, 0.94);
    font-size: 14px;
    color: $cf-ink;
    box-shadow: 0 12px 26px -22px rgba(42, 36, 32, 0.38);
  }

  &__input {
    font-family: var(--cf-font-sans);
  }

  &__fake {
    display: flex;
    align-items: center;
    font-size: 14px;
    color: $cf-ink-3;
  }

  &__send {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    flex-shrink: 0;
    height: 44px;
    padding: 0 5px 0 16px;
    border-radius: $cf-radius-pill;
    background: $cf-clay;
    color: $cf-ink-on-dark;
    font-size: 13px;
    font-weight: 500;
    box-shadow: 0 14px 26px -18px rgba(181, 70, 44, 0.72);

    &.is-disabled {
      background: $cf-paper-deep;
      color: $cf-ink-4;
      box-shadow: none;
    }
  }

  &__pod {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: rgba(255, 248, 240, 0.18);
    color: $cf-ink-on-dark;
    transition: transform 0.3s $cf-ease-spring;
  }

  &__send:not(.is-disabled):hover &__pod {
    transform: translateX(2px) scale(1.05);
  }
}

.report-modal {
  position: fixed;
  inset: 0;
  z-index: 950;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(42, 36, 32, 0.36);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);

  &__panel {
    width: 100%;
    max-width: 460px;
    padding: 24px;
    border-radius: $cf-radius-inner;
    background: $cf-surface;
    box-shadow: $cf-shadow-float;
  }

  &__title {
    display: block;
    @include cf-serif;
    font-size: 20px;
    font-weight: 600;
    color: $cf-ink;
  }

  &__hint {
    display: block;
    margin-top: 8px;
    margin-bottom: 14px;
    font-size: 12px;
    line-height: 1.7;
    color: $cf-ink-2;
  }

  &__input {
    min-height: 120px;
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 16px;
  }
}
</style>
