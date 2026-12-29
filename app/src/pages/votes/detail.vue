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
        <text class="cf-eyebrow">POLL · 投票详情</text>
        <text class="cf-display vote-head__title">{{ poll.title }}</text>
        <view class="vote-head__meta">
          <text>{{ poll.author?.nickname || '未设置昵称' }}</text>
          <text class="cf-num">· 共 {{ poll.totalVotes }} 人参与</text>
          <text v-if="poll.postId" class="vote-head__link" @click="goPost">查看关联帖子</text>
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
                    <text class="vote-option__count cf-num">
                      {{ option.count }} 票 · {{ option.percentage }}%
                    </text>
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
                  {{ poll.hasVoted ? '你已投票，感谢参与' : loggedIn ? '选择一个选项完成投票，每个投票只能投一次' : '登录后即可参与投票' }}
                </text>
                <cf-button label="刷新结果" icon="refresh" variant="ghost" size="sm" @tap="load" />
              </view>
            </view>
          </view>
        </view>

        <view v-if="!poll.hasVoted" class="vote-tip">
          <cf-icon name="info" :size="15" color="var(--cf-clay)" />
          <text>{{ loggedIn ? '同一用户对同一投票只能投票一次，提交后不可修改。' : '游客可以查看投票结果，点击选项会先跳转登录。' }}</text>
        </view>
      </view>
    </template>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfButton from '../../components/cf-button/cf-button.vue'
import EmptyState from '../../components/empty-state/empty-state.vue'
import { fetchVoteDetail, voteOption } from '../../api/community-posts.js'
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

onLoad((options) => {
  voteId.value = options && options.id ? decodeURIComponent(String(options.id)) : ''
})

onShow(async () => {
  loggedIn.value = hasSession()
  if (!voteId.value) return
  await load()
  if (!hasSession()) return
  const action = consumePendingAction('poll-vote')
  if (action && String(action.voteId) === String(voteId.value)) {
    await onVote({ id: action.optionId }, true)
  }
})

async function load() {
  if (!voteId.value) return
  loading.value = true
  try {
    poll.value = await fetchVoteDetail(voteId.value)
  } catch (error) {
    poll.value = null
    uni.showToast({ title: (error && error.message) || '投票加载失败', icon: 'none' })
  } finally {
    loading.value = false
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
    margin-top: 14px;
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

  &__count {
    font-size: 12px;
    color: var(--cf-ink-2);
    white-space: nowrap;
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
</style>
