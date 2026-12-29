<template>
  <view class="page-votes">
    <cf-nav active="votes" />

    <view class="cf-container votes-hero">
      <text class="cf-eyebrow">POLLS · 校园投票</text>
      <text class="cf-display votes-hero__title">今天吃什么，大家来投票</text>
      <text class="cf-lead votes-hero__desc">
        游客可以查看投票和实时结果；登录后可以发起投票并参与投票，每个投票每人只能投一次。
      </text>
      <view class="votes-hero__actions">
        <cf-button
          :label="showCreate ? '收起发起表单' : '发起投票'"
          icon="plus"
          variant="primary"
          size="md"
          @tap="toggleCreate"
        />
        <cf-button label="刷新投票" icon="refresh" variant="ghost" size="md" :disabled="loading" @tap="load" />
      </view>
    </view>

    <view class="cf-container votes-body">
      <view v-if="showCreate" class="create-panel">
        <view class="panel__bezel">
          <view class="panel__inner">
            <text class="panel__title">发起新投票</text>
            <view class="cf-field create-field">
              <text class="cf-field__label">投票问题</text>
              <input
                v-model="form.title"
                class="cf-input"
                type="text"
                maxlength="200"
                placeholder="例如：今晚宵夜选哪家？"
              />
            </view>
            <view class="cf-field">
              <text class="cf-field__label">投票选项（2–10 个）</text>
              <view class="create-options">
                <view v-for="(item, index) in form.options" :key="index" class="create-option">
                  <input
                    v-model="form.options[index]"
                    class="cf-input create-option__input"
                    type="text"
                    maxlength="200"
                    :placeholder="`选项 ${index + 1}`"
                  />
                  <view v-if="form.options.length > 2" class="create-option__remove" @click="removeOption(index)">
                    <cf-icon name="trash" :size="16" color="var(--cf-danger)" />
                  </view>
                </view>
              </view>
              <view v-if="form.options.length < 10" class="create-option-add">
                <cf-button label="添加选项" icon="plus" variant="ghost" size="sm" @tap="addOption" />
              </view>
            </view>
            <view v-if="myPosts.length" class="cf-field">
              <text class="cf-field__label">关联我的帖子（可选）</text>
              <picker mode="selector" :range="postNames" :value="postIndex" @change="onPostChange">
                <view class="picker-box">
                  <text>{{ postNames[postIndex] || '不关联帖子' }}</text>
                  <cf-icon name="chevronDown" :size="16" color="var(--cf-ink-3)" />
                </view>
              </picker>
            </view>
            <view class="create-actions">
              <cf-button label="取消" icon="close" variant="ghost" size="sm" @tap="showCreate = false" />
              <cf-button
                :label="creating ? '创建中…' : '创建投票'"
                icon="check"
                variant="primary"
                size="sm"
                :disabled="creating"
                @tap="onCreatePoll"
              />
            </view>
          </view>
        </view>
      </view>

      <view v-if="polls.length" class="votes-list">
        <view v-for="poll in polls" :key="poll.id" class="poll-card" @click="goDetail(poll.id)">
          <view class="poll-card__bezel">
            <view class="poll-card__inner">
              <view class="poll-card__head">
                <text class="cf-tag is-clay">投票</text>
                <text class="poll-card__time cf-num">{{ formatTime(poll.createdAt) }}</text>
              </view>
              <text class="poll-card__title">{{ poll.title }}</text>
              <text class="poll-card__meta cf-num">
                {{ poll.author?.nickname || '未设置昵称' }} · 共 {{ poll.totalVotes }} 票
              </text>
              <view class="poll-card__options">
                <view
                  v-for="option in (poll.options || []).slice(0, 3)"
                  :key="option.id"
                  class="poll-preview"
                >
                  <text class="poll-preview__text">{{ option.text }}</text>
                  <text class="poll-preview__count cf-num">{{ option.count }} 票</text>
                </view>
                <text v-if="(poll.options || []).length > 3" class="poll-card__more cf-num">
                  还有 {{ poll.options.length - 3 }} 个选项
                </text>
              </view>
              <view class="poll-card__foot">
                <text class="poll-card__status">{{ poll.hasVoted ? '你已参与' : '点击查看并投票' }}</text>
                <cf-icon name="arrowRight" :size="15" color="var(--cf-clay)" />
              </view>
            </view>
          </view>
        </view>
      </view>

      <view v-else-if="loading" class="votes-state">
        <text>正在加载投票…</text>
      </view>

      <empty-state
        v-else
        icon="star"
        title="还没有投票"
        description="登录后发起第一个投票，让大家一起决定吃什么"
        action-text="发起投票"
        @action="toggleCreate"
      />
    </view>
  </view>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { onPullDownRefresh, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfButton from '../../components/cf-button/cf-button.vue'
import EmptyState from '../../components/empty-state/empty-state.vue'
import { createVote, fetchMyPosts, fetchVotes } from '../../api/community-posts.js'
import { hasSession } from '../../utils/session.js'
import { consumePendingAction, requireLogin } from '../../utils/auth-guard.js'

const polls = ref([])
const loading = ref(false)
const showCreate = ref(false)
const creating = ref(false)
const form = reactive({ title: '', options: ['', ''] })
const myPosts = ref([])
const postNames = ref(['不关联帖子'])
const postIndex = ref(0)

onShow(async () => {
  await load()
  if (hasSession()) {
    const action = consumePendingAction('create-poll')
    if (action) {
      await openCreate()
    }
  }
})

async function load() {
  if (loading.value) return
  loading.value = true
  try {
    const data = await fetchVotes({ page: 1, pageSize: 50 })
    polls.value = Array.isArray(data?.list) ? data.list : []
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '投票加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

async function toggleCreate() {
  if (showCreate.value) {
    showCreate.value = false
    return
  }
  if (!hasSession()) {
    requireLogin({ redirect: '/pages/votes/index', action: { type: 'create-poll' } })
    return
  }
  await openCreate()
}

async function openCreate() {
  showCreate.value = true
  form.title = ''
  form.options = ['', '']
  postIndex.value = 0
  try {
    const data = await fetchMyPosts({ page: 1, pageSize: 50 })
    myPosts.value = (Array.isArray(data?.list) ? data.list : []).filter((item) => item.status === 'published')
    postNames.value = ['不关联帖子'].concat(myPosts.value.map((item) => item.title))
  } catch (error) {
    myPosts.value = []
    postNames.value = ['不关联帖子']
  }
}

function onPostChange(event) {
  postIndex.value = Number(event.detail.value) || 0
}

function addOption() {
  if (form.options.length >= 10) return
  form.options.push('')
}

function removeOption(index) {
  if (form.options.length <= 2) return
  form.options.splice(index, 1)
}

async function onCreatePoll() {
  if (creating.value) return
  if (!hasSession()) {
    requireLogin({ redirect: '/pages/votes/index', action: { type: 'create-poll' } })
    return
  }
  const title = String(form.title || '').trim()
  if (!title) {
    uni.showToast({ title: '请输入投票问题', icon: 'none' })
    return
  }
  const options = form.options.map((item) => String(item || '').trim()).filter(Boolean)
  if (options.length < 2) {
    uni.showToast({ title: '请至少填写 2 个投票选项', icon: 'none' })
    return
  }
  creating.value = true
  try {
    const payload = { title, options }
    const chosen = postIndex.value > 0 ? myPosts.value[postIndex.value - 1] : null
    if (chosen) payload.postId = Number(chosen.id)
    const created = await createVote(payload)
    uni.showToast({ title: '投票已创建', icon: 'none' })
    showCreate.value = false
    form.title = ''
    form.options = ['', '']
    await load()
    if (created && created.id) {
      goDetail(created.id)
    }
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '创建失败，请稍后重试', icon: 'none' })
  } finally {
    creating.value = false
  }
}

function goDetail(id) {
  if (!id) return
  uni.navigateTo({ url: `/pages/votes/detail?id=${encodeURIComponent(String(id))}` })
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

onPullDownRefresh(async () => {
  await load()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss">
@import '../../uni.scss';

.page-votes {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 84px);
  padding-bottom: 72px;
}

.votes-hero {
  padding-top: 24px;

  &__title {
    display: block;
    margin-top: 14px;
  }

  &__desc {
    display: block;
    margin-top: 14px;
    max-width: 34em;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 20px;
  }
}

.votes-body {
  padding-top: 24px;
}

.panel {
  &__bezel {
    @include cf-bezel-outer('lg');
  }

  &__inner {
    @include cf-bezel-inner('lg');
    padding: 20px 18px;
  }

  &__title {
    display: block;
    font-family: var(--cf-font-serif);
    font-size: 19px;
    font-weight: 600;
    color: var(--cf-ink);
  }
}

.create-panel {
  max-width: 680px;
  margin-bottom: 22px;
}

.create-field {
  margin-top: 18px;
}

.create-options {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.create-option {
  display: flex;
  align-items: center;
  gap: 8px;

  &__input {
    flex: 1;
    min-width: 0;
  }

  &__remove {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    flex-shrink: 0;
  }
}

.create-option-add {
  margin-top: 10px;
}

.create-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 18px;
}

.votes-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.poll-card {
  &__bezel {
    @include cf-bezel-outer('sm');
  }

  &__inner {
    @include cf-bezel-inner('sm');
    padding: 18px;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__time {
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__title {
    display: block;
    margin-top: 12px;
    font-family: var(--cf-font-serif);
    font-size: 19px;
    font-weight: 600;
    color: var(--cf-ink);
    line-height: 1.4;
  }

  &__meta {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__options {
    margin-top: 14px;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  &__more {
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid var(--cf-hairline);
    font-size: 13px;
  }

  &__status {
    color: var(--cf-clay);
  }
}

.poll-preview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--cf-paper-deep);
  font-size: 13px;

  &__text {
    color: var(--cf-ink-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__count {
    color: var(--cf-ink-3);
    font-size: 12px;
    flex-shrink: 0;
  }
}

.picker-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  padding: 0 14px;
  border: 1px solid var(--cf-hairline);
  border-radius: $cf-radius-inner-sm;
  background: var(--cf-surface-soft);
  font-size: 15px;
  color: var(--cf-ink);
}

.votes-state {
  padding: 60px 0;
  text-align: center;
  font-size: 14px;
  color: var(--cf-ink-3);
}
</style>
