<template>
  <view class="page-vote-detail">
    <cf-nav :back="true" active="votes" />

    <view v-if="loading && !poll" class="cf-container vote-state">
      <text>正在加载投票…</text>
    </view>

    <empty-state
      v-else-if="!poll"
      icon="search"
      title="投票不存在或已结束"
      description="该投票可能已下架，去看看其他投票吧"
      action-text="返回投票列表"
      @action="goVotes"
    />

    <template v-else>
      <view class="cf-container vote-head">
        <text class="vote-head__title">{{ poll.title }}</text>
        <view class="vote-head__meta">
          <text>{{ poll.author?.nickname || '未设置昵称' }}</text>
          <text class="cf-num">· 共 {{ poll.totalVotes }} 人参与</text>
          <text v-if="poll.postId" class="vote-head__link" @click="goPost">查看关联帖子</text>
        </view>
        <view class="vote-head__actions">
          <view class="vote-report-entry" @click="openReport('poll', poll.id)">
            <cf-icon name="flag" :size="14" color="var(--cf-clay)" />
            <text>举报投票</text>
          </view>
          <text class="vote-head__hint">处理结果将通过站内短信通知</text>
        </view>
      </view>

      <view class="cf-container vote-body">
        <view class="panel">
          <view class="panel__bezel">
            <view class="panel__inner">
              <view class="vote-options">
                <view
                  v-for="option in poll.options"
                  :key="option.id"
                  class="vote-option"
                  :class="{
                    'is-voted': poll.myOptionId === option.id,
                    'is-disabled': poll.hasVoted || votingOptionId === option.id
                  }"
                  @click="onVote(option)"
                >
                  <view
                    class="vote-option__bar"
                    :style="{ width: `${poll.totalVotes > 0 ? option.percentage : 0}%` }"
                  />
                  <view class="vote-option__content">
                    <text class="vote-option__text">{{ option.text }}</text>
                    <view class="vote-option__side">
                      <text class="vote-option__count cf-num">
                        {{ option.count }} 票 · {{ option.percentage }}%
                      </text>
                      <view
                        class="vote-option__report"
                        @click.stop="openReport('option', option.id, option.text)"
                      >
                        <cf-icon name="flag" :size="12" color="var(--cf-ink-3)" />
                        <text>举报</text>
                      </view>
                    </view>
                  </view>
                  <cf-icon
                    v-if="poll.myOptionId === option.id"
                    name="check"
                    :size="17"
                    color="var(--cf-clay)"
                  />
                </view>
              </view>

              <view class="vote-foot">
                <text class="cf-muted">
                  {{ poll.hasVoted ? '你已投票' : loggedIn ? '每个投票只能投一次' : '登录后参与投票' }}
                </text>
                <cf-button label="刷新结果" icon="refresh" variant="ghost" size="sm" @tap="load" />
              </view>
            </view>
          </view>
        </view>

        <view v-if="loggedIn && myReports.length" class="vote-card-panel vote-myreports">
          <view class="vote-section-head">
            <text class="vote-section-eyebrow">MY REPORTS</text>
            <text class="vote-section-title">我的举报</text>
          </view>
          <view v-for="item in myReports" :key="item.id" class="my-report-row">
            <view class="my-report-row__main">
              <text class="my-report-row__target">{{ item.targetLabel || reportTargetLabel(item.targetType) }}</text>
              <text class="my-report-row__meta cf-num">{{ item.reasonLabel }} · {{ formatTime(item.createdAt) }}</text>
            </view>
            <text class="report-status" :class="`report-status--${item.status}`">{{ reportStatusLabel(item.status) }}</text>
          </view>
        </view>

        <view v-if="poll.postId" class="vote-card-panel vote-related">
          <view class="vote-section-head vote-section-head--row">
            <view>
              <text class="vote-section-eyebrow">RELATED POST</text>
              <text class="vote-section-title">所属帖子与投票评论</text>
            </view>
            <view class="vote-report-entry vote-report-entry--sm" @click="openReport('post', poll.postId)">
              <cf-icon name="flag" :size="12" color="var(--cf-clay)" />
              <text>举报帖子</text>
            </view>
          </view>
          <view class="related-post" @click="goPost">
            <text class="related-post__title">{{ relatedPost?.title || poll.post?.title || `帖子 #${poll.postId}` }}</text>
            <text v-if="relatedPost?.content" class="related-post__content">{{ relatedPost.content }}</text>
          </view>
          <view v-if="postComments.length" class="vote-comments">
            <view v-for="item in postComments" :key="item.id" class="vote-comment">
              <view class="vote-comment__head">
                <text class="vote-comment__author">{{ item.author?.nickname || item.authorName || '未设置昵称' }}</text>
                <text class="vote-comment__time cf-num">{{ formatTime(item.createdAt) }}</text>
                <view class="vote-option__report" @click="openReport('comment', item.id, item.content)">
                  <cf-icon name="flag" :size="12" color="var(--cf-ink-3)" />
                  <text>举报</text>
                </view>
              </view>
              <text class="vote-comment__content">{{ item.content }}</text>
            </view>
          </view>
          <text v-else class="vote-related__empty">还没有投票评论</text>
        </view>

        <view v-if="!poll.hasVoted" class="vote-tip">
          <cf-icon name="info" :size="15" color="var(--cf-clay)" />
          <text>{{ loggedIn ? '每个投票只能投一次' : '登录后参与投票' }}</text>
        </view>
      </view>
    </template>

    <!-- 投票举报弹层 -->
    <view v-if="reportVisible" class="poll-report-modal" @click="closeReport">
      <view class="poll-report-modal__panel" @click.stop>
        <view class="poll-report-modal__head">
          <view>
            <text class="poll-report-modal__eyebrow">POLL REPORT</text>
            <text class="poll-report-modal__title">{{ reportModalTitle }}</text>
          </view>
          <view class="poll-report-modal__close" @click="closeReport">
            <cf-icon name="close" :size="18" color="var(--cf-ink-2)" />
          </view>
        </view>
        <text class="poll-report-modal__hint">请选择举报原因，管理员会尽快核实处理，处理结果将通过站内短信通知你。</text>
        <view class="poll-reason-grid">
          <view
            v-for="item in reasonOptions"
            :key="item.value"
            class="poll-reason"
            :class="{ 'is-active': reportForm.reasonType === item.value }"
            @click="reportForm.reasonType = item.value"
          >
            <text>{{ item.label }}</text>
          </view>
        </view>
        <textarea
          v-model="reportForm.reason"
          class="poll-report-modal__input"
          maxlength="500"
          :placeholder="reportForm.reasonType === 'other' ? '请填写举报原因说明（必填）' : '补充说明（选填，最多 500 字）'"
        />
        <text v-if="reportTargetText" class="poll-report-modal__target">举报对象：{{ reportTargetText }}</text>
        <view class="poll-report-modal__actions">
          <view class="vote-modal-btn vote-modal-btn--ghost" @click="closeReport">取消</view>
          <view
            class="vote-modal-btn vote-modal-btn--primary"
            :class="{ 'is-disabled': reportSubmitting || !canSubmitReport }"
            @click="onSubmitReport"
          >{{ reportSubmitting ? '提交中…' : '提交举报' }}</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfButton from '../../components/cf-button/cf-button.vue'
import EmptyState from '../../components/empty-state/empty-state.vue'
import {
  createPollReport,
  fetchMyPollReports,
  fetchPostComments,
  fetchPostDetail,
  fetchVoteDetail,
  voteOption
} from '../../api/community-posts.js'
import { hasSession } from '../../utils/session.js'
import {
  consumePendingAction,
  getCurrentPageUrl,
  requireLogin
} from '../../utils/auth-guard.js'

const voteId = ref('')
const poll = ref(null)
const loading = ref(false)
const loggedIn = ref(false)
const votingOptionId = ref('')
const relatedPost = ref(null)
const postComments = ref([])
const myReports = ref([])

const reportVisible = ref(false)
const reportSubmitting = ref(false)
const reportTarget = reactive({ type: 'poll', id: null, pollId: null, text: '' })
const reportForm = reactive({ reasonType: 'spam', reason: '' })

const reasonOptions = [
  { value: 'spam', label: '垃圾广告' },
  { value: 'false_info', label: '虚假信息' },
  { value: 'violation', label: '违规内容' },
  { value: 'malicious_inducement', label: '恶意诱导' },
  { value: 'personal_attack', label: '人身攻击' },
  { value: 'other', label: '其他' }
]

const reportModalTitle = computed(() => {
  if (reportTarget.type === 'option') return '举报投票选项'
  if (reportTarget.type === 'post') return '举报所属帖子'
  if (reportTarget.type === 'comment') return '举报投票评论'
  return '举报投票'
})

const reportTargetText = computed(() => {
  if (reportTarget.type === 'poll') return `投票「${poll.value?.title || ''}」`
  if (reportTarget.type === 'option') return `选项「${reportTarget.text || ''}」`
  if (reportTarget.type === 'post') return `帖子「${relatedPost.value?.title || poll.value?.post?.title || ''}」`
  if (reportTarget.type === 'comment') return `评论「${String(reportTarget.text || '').slice(0, 30)}」`
  return ''
})

const canSubmitReport = computed(() => {
  if (!reportForm.reasonType) return false
  if (reportForm.reasonType === 'other' && !String(reportForm.reason || '').trim()) return false
  return true
})

onLoad((options) => {
  voteId.value = options && options.id ? decodeURIComponent(String(options.id)) : ''
})

onShow(async () => {
  loggedIn.value = hasSession()
  if (!voteId.value) return
  await load()
  if (!hasSession()) return
  const voteAction = consumePendingAction('poll-vote')
  if (voteAction && String(voteAction.voteId) === String(voteId.value)) {
    await onVote({ id: voteAction.optionId }, true)
  }
  const reportAction = consumePendingAction('poll-report')
  if (reportAction && String(reportAction.pollId) === String(voteId.value)) {
    openReport(reportAction.targetType, reportAction.targetId, reportAction.optionText, true)
  }
})

async function load() {
  if (!voteId.value) return
  loading.value = true
  try {
    poll.value = await fetchVoteDetail(voteId.value)
    await Promise.all([loadRelated(), loadMyReports()])
  } catch (error) {
    poll.value = null
    uni.showToast({ title: (error && error.message) || '投票加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

async function loadRelated() {
  const postId = poll.value?.postId
  if (!postId) {
    relatedPost.value = null
    postComments.value = []
    return
  }
  try {
    const [post, comments] = await Promise.all([
      fetchPostDetail(postId).catch(() => null),
      fetchPostComments(postId, { page: 1, pageSize: 20 }).catch(() => null)
    ])
    relatedPost.value = post || null
    postComments.value = Array.isArray(comments?.list) ? comments.list : []
  } catch (error) {
    relatedPost.value = null
    postComments.value = []
  }
}

async function loadMyReports() {
  if (!hasSession() || !voteId.value) {
    myReports.value = []
    return
  }
  try {
    const data = await fetchMyPollReports({ pollId: voteId.value })
    myReports.value = Array.isArray(data) ? data : []
  } catch (error) {
    myReports.value = []
  }
}

async function onVote(option, skipGuard = false) {
  if (!poll.value || !option) return
  if (poll.value.hasVoted) {
    uni.showToast({ title: '你已经投过票了，同一用户只能投一次', icon: 'none' })
    return
  }
  if (!skipGuard && !hasSession()) {
    requireLogin({
      redirect: getCurrentPageUrl(),
      action: { type: 'poll-vote', voteId: poll.value.id, optionId: option.id }
    })
    return
  }
  if (votingOptionId.value) return
  votingOptionId.value = option.id
  try {
    poll.value = await voteOption(voteId.value, option.id)
    uni.showToast({ title: '投票成功', icon: 'none' })
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '投票失败，请稍后重试', icon: 'none' })
    await load()
  } finally {
    votingOptionId.value = ''
  }
}

function openReport(type, id, extraText = '', skipGuard = false) {
  if (!id) return
  if (!skipGuard && !hasSession()) {
    requireLogin({
      redirect: getCurrentPageUrl(),
      action: {
        type: 'poll-report',
        pollId: poll.value?.id || voteId.value,
        targetType: type,
        targetId: id,
        optionText: extraText
      }
    })
    return
  }
  reportTarget.type = type
  reportTarget.id = id
  reportTarget.pollId = poll.value?.id || voteId.value
  reportTarget.text = extraText || ''
  reportForm.reasonType = 'spam'
  reportForm.reason = ''
  reportVisible.value = true
}

function closeReport() {
  reportVisible.value = false
}

async function onSubmitReport() {
  if (reportSubmitting.value) return
  if (!reportForm.reasonType) {
    uni.showToast({ title: '请选择举报原因', icon: 'none' })
    return
  }
  if (reportForm.reasonType === 'other' && !String(reportForm.reason || '').trim()) {
    uni.showToast({ title: '请填写举报原因说明', icon: 'none' })
    return
  }
  reportSubmitting.value = true
  try {
    await createPollReport({
      targetType: reportTarget.type,
      targetId: Number(reportTarget.id),
      pollId: Number(reportTarget.pollId),
      reasonType: reportForm.reasonType,
      reason: String(reportForm.reason || '').trim()
    })
    closeReport()
    uni.showToast({ title: '举报已提交，等待管理员处理', icon: 'none' })
    await loadMyReports()
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '举报失败，请稍后重试', icon: 'none' })
  } finally {
    reportSubmitting.value = false
  }
}

function reportStatusLabel(status) {
  if (status === 'pending') return '待处理'
  if (status === 'accepted') return '已受理'
  if (status === 'resolved') return '已处理'
  if (status === 'rejected') return '已驳回'
  return status || ''
}

function reportTargetLabel(type) {
  if (type === 'option') return '投票选项'
  if (type === 'post') return '所属帖子'
  if (type === 'comment') return '投票评论'
  return '投票'
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function goPost() {
  if (!poll.value?.postId) return
  uni.navigateTo({ url: `/pages/community/detail?id=${encodeURIComponent(String(poll.value.postId))}` })
}

function goVotes() {
  uni.reLaunch({ url: '/pages/votes/index' })
}
</script>

<style lang="scss">
@import '../../uni.scss';

.page-vote-detail {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 84px);
  padding-bottom: 72px;
}

.vote-head {
  padding-top: 24px;

  &__title {
    display: block;
    @include cf-serif;
    font-size: 24px;
    line-height: 1.35;
    color: var(--cf-ink);
    max-width: 22em;
  }

  &__meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 16px;
    font-size: 13px;
    color: var(--cf-ink-2);
  }

  &__link {
    color: var(--cf-clay);
    font-weight: 500;
  }

  &__actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 14px;
  }

  &__hint {
    font-size: 12px;
    color: var(--cf-ink-3);
  }
}

.vote-report-entry {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--cf-hairline);
  background: var(--cf-surface-soft);
  color: var(--cf-clay);
  font-size: 12px;
  font-weight: 500;
  flex-shrink: 0;

  &--sm {
    height: 28px;
    padding: 0 10px;
    font-size: 11px;
  }
}

.vote-body {
  padding-top: 22px;
  max-width: 680px;
  margin-left: auto;
  margin-right: auto;

  .panel__bezel {
    @include cf-bezel-outer('lg');
  }

  .panel__inner {
    @include cf-bezel-inner('lg');
    padding: 20px 18px;
  }
}

.vote-options {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.vote-option {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 52px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--cf-hairline);
  background: var(--cf-surface-soft);
  overflow: hidden;
  transition: border-color 0.2s ease;

  &__bar {
    position: absolute;
    top: 0;
    left: 0;
    bottom: 0;
    background: var(--cf-clay-tint);
    transition: width 0.35s ease;
  }

  &__content {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
  }

  &__text {
    font-size: 15px;
    color: var(--cf-ink);
  }

  &__side {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    flex-shrink: 0;
  }

  &__count {
    font-size: 12px;
    color: var(--cf-ink-2);
    white-space: nowrap;
  }

  &__report {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &.is-voted {
    border-color: var(--cf-clay);
  }

  &.is-disabled {
    opacity: 0.88;
  }
}

.vote-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--cf-hairline);
  font-size: 12px;
}

.vote-tip {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 16px;
  padding: 0 4px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--cf-ink-3);
}

.vote-state {
  padding-top: 80px;
  text-align: center;
  font-size: 14px;
  color: var(--cf-ink-3);
}

.vote-card-panel {
  margin-top: 16px;
  padding: 18px;
  border: 1px solid var(--cf-hairline);
  border-radius: 20px;
  background: var(--cf-surface);
  box-shadow: 0 16px 32px -26px rgba(72, 46, 24, 0.35);
}

.vote-section-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: 12px;

  &--row {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
}

.vote-section-eyebrow {
  font-size: 10px;
  letter-spacing: 0.14em;
  color: var(--cf-clay);
  font-weight: 600;
}

.vote-section-title {
  font-family: var(--cf-font-serif);
  font-size: 17px;
  font-weight: 600;
  color: var(--cf-ink);
}

.my-report-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 0;
  border-top: 1px solid var(--cf-hairline);

  &:first-of-type {
    border-top: none;
    padding-top: 0;
  }

  &__main {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  &__target {
    font-size: 13px;
    color: var(--cf-ink);
  }

  &__meta {
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}

.report-status {
  flex-shrink: 0;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: var(--cf-paper-deep);
  color: var(--cf-ink-2);

  &--pending {
    background: var(--cf-amber-soft, rgba(201, 135, 58, 0.14));
    color: #9a5d18;
  }

  &--accepted {
    background: rgba(181, 70, 44, 0.12);
    color: var(--cf-clay);
  }

  &--resolved {
    background: rgba(95, 107, 58, 0.14);
    color: var(--cf-olive);
  }

  &--rejected {
    background: rgba(142, 42, 32, 0.1);
    color: var(--cf-danger);
  }
}

.related-post {
  padding: 12px 14px;
  border-radius: 14px;
  background: var(--cf-paper-deep);
  border: 1px solid var(--cf-hairline);

  &__title {
    display: block;
    font-size: 14px;
    font-weight: 600;
    color: var(--cf-ink);
  }

  &__content {
    display: block;
    margin-top: 5px;
    font-size: 12px;
    line-height: 1.65;
    color: var(--cf-ink-2);
  }
}

.vote-comments {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.vote-comment {
  padding: 11px 12px;
  border-radius: 14px;
  border: 1px solid var(--cf-hairline);
  background: var(--cf-surface-soft);

  &__head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__author {
    font-size: 12px;
    font-weight: 600;
    color: var(--cf-ink);
  }

  &__time {
    flex: 1;
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__content {
    display: block;
    margin-top: 6px;
    font-size: 13px;
    line-height: 1.65;
    color: var(--cf-ink-2);
  }
}

.vote-related__empty {
  display: block;
  margin-top: 12px;
  font-size: 12px;
  color: var(--cf-ink-3);
}

.poll-report-modal {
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
    padding: 22px;
    border-radius: $cf-radius-inner;
    background: $cf-surface;
    box-shadow: $cf-shadow-float;
  }

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  &__eyebrow {
    display: block;
    font-size: 10px;
    letter-spacing: 0.14em;
    color: var(--cf-clay);
    font-weight: 600;
  }

  &__title {
    display: block;
    margin-top: 4px;
    @include cf-serif;
    font-size: 20px;
    font-weight: 600;
    color: var(--cf-ink);
  }

  &__close {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    flex-shrink: 0;
  }

  &__hint {
    display: block;
    margin-top: 8px;
    font-size: 12px;
    line-height: 1.7;
    color: var(--cf-ink-2);
  }

  &__input {
    width: 100%;
    box-sizing: border-box;
    min-height: 92px;
    margin-top: 12px;
    padding: 12px;
    border-radius: 14px;
    border: 1px solid var(--cf-hairline);
    background: var(--cf-surface-soft);
    font-size: 13px;
    color: var(--cf-ink);
  }

  &__target {
    display: block;
    margin-top: 10px;
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 16px;
  }
}

.poll-reason-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}

.poll-reason {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--cf-hairline);
  background: var(--cf-surface-soft);
  font-size: 12px;
  color: var(--cf-ink-2);

  &.is-active {
    border-color: var(--cf-clay);
    background: var(--cf-clay-tint);
    color: var(--cf-clay);
    font-weight: 600;
  }
}

.vote-modal-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 38px;
  padding: 0 18px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;

  &--ghost {
    border: 1px solid var(--cf-hairline);
    background: var(--cf-surface-soft);
    color: var(--cf-ink-2);
  }

  &--primary {
    background: var(--cf-clay);
    color: #fffdf8;
  }

  &.is-disabled {
    opacity: 0.45;
  }
}
</style>
