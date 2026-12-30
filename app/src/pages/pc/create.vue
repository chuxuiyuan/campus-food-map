<template>
  <view class="pc-create">
    <view class="pc-create__frame">
      <view class="pc-create__top">
        <view class="pc-create__brand" @click="goCommunity">
          <text class="pc-create__eyebrow">NEW POST</text>
          <text class="pc-create__title">写帖子</text>
        </view>
        <text class="pc-create__link" @click="goCommunity">返回社区</text>
      </view>

      <view class="pc-create__body">
        <view class="pc-create__main">
          <view class="pc-field">
            <text class="pc-field__label">板块</text>
            <view v-if="boards.length" class="pc-boards">
              <view
                v-for="board in boards"
                :key="board.id"
                class="pc-board-chip"
                :class="{ 'is-active': Number(form.boardId) === Number(board.id) }"
                @click="form.boardId = board.id"
              >
                <cf-icon :name="board.icon || 'chat'" :size="13" />
                <text>{{ board.name }}</text>
              </view>
            </view>
            <text v-else class="pc-field__hint">暂无可选板块，请稍后再试</text>
            <text v-if="errors.board" class="pc-field__error">{{ errors.board }}</text>
          </view>

          <view class="pc-field">
            <text class="pc-field__label">标题</text>
            <input v-model="form.title" class="pc-input" type="text" maxlength="120" placeholder="例如：二食堂新窗口测评" />
            <text v-if="errors.title" class="pc-field__error">{{ errors.title }}</text>
          </view>

          <view class="pc-field">
            <text class="pc-field__label">正文</text>
            <textarea v-model="form.content" class="pc-textarea" maxlength="5000" placeholder="说说菜品、分量、价格和推荐理由…" />
            <text v-if="errors.content" class="pc-field__error">{{ errors.content }}</text>
          </view>

          <view class="pc-create__actions">
            <view class="pc-btn is-ghost" @click="goCommunity">取消</view>
            <view class="pc-btn is-primary" :class="{ 'is-disabled': submitting }" @click="submit">
              {{ submitting ? '发布中…' : '发布帖子' }}
            </view>
          </view>
        </view>

        <view class="pc-create__right">
          <view class="pc-side">
            <text class="pc-side__title">发帖规则</text>
            <text class="pc-side__text">只选择启用中的板块，不再选择分类；板块开启审核时，新帖会进入待审核状态。</text>
          </view>
          <view class="pc-side">
            <text class="pc-side__title">当前布局</text>
            <text class="pc-side__text">电脑版发帖：三栏中的中间表单区。</text>
            <view class="pc-side__action" @click="toMobile">切换到手机版</view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import { createPost, fetchPostBoards } from '../../api/community-posts.js'
import { isLoggedIn } from '../../utils/auth.js'
import { goMobile, preferredLayout } from '../../utils/layout-mode.js'

const boards = ref([])
const submitting = ref(false)
const errors = reactive({})
const form = reactive({ title: '', content: '', boardId: null })

function toast(title) {
  uni.showToast({ title, icon: 'none' })
}

async function loadBoards() {
  try {
    const data = await fetchPostBoards()
    boards.value = Array.isArray(data) ? data : []
    if (!form.boardId && boards.value.length) form.boardId = boards.value[0].id
  } catch (error) {
    boards.value = []
  }
}

function validate() {
  Object.keys(errors).forEach((key) => delete errors[key])
  const title = String(form.title || '').trim()
  const content = String(form.content || '').trim()
  if (!title) errors.title = '请输入帖子标题'
  else if (title.length > 120) errors.title = '标题最多 120 个字'
  if (!content) errors.content = '请输入帖子内容'
  else if (content.length > 5000) errors.content = '内容最多 5000 个字'
  if (!form.boardId) errors.board = '请选择一个板块'
  else if (!boards.value.some((item) => Number(item.id) === Number(form.boardId))) {
    errors.board = '所选板块不可用，请重新选择'
  }
  return Object.keys(errors).length === 0
}

async function submit() {
  if (submitting.value) return
  if (!isLoggedIn()) {
    toast('请先登录后再发帖')
    uni.navigateTo({ url: '/pages/login/index?from=pc' })
    return
  }
  if (!validate()) {
    toast(errors.title || errors.content || errors.board || '请检查表单')
    return
  }
  submitting.value = true
  try {
    const post = await createPost({
      title: String(form.title).trim(),
      content: String(form.content).trim(),
      boardId: Number(form.boardId)
    })
    if (post && post.status === 'pending') {
      toast('已提交，等待板块审核')
    } else {
      toast('发布成功')
    }
    setTimeout(() => {
      if (post && post.id) {
        uni.navigateTo({ url: `/pages/community/detail?id=${encodeURIComponent(String(post.id))}` })
      } else {
        goCommunity()
      }
    }, 500)
  } catch (error) {
    toast((error && error.message) || '发布失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}

function goCommunity() {
  uni.reLaunch({ url: '/pages/pc/community' })
}

function toMobile() {
  goMobile()
}

onLoad((options) => {
  if (preferredLayout() === 'mobile') {
    goMobile()
    return
  }
  const preset = Number(options && options.boardId)
  if (Number.isInteger(preset) && preset > 0) form.boardId = preset
})

onMounted(loadBoards)
</script>

<style lang="scss">
@import '../../uni.scss';

.pc-create {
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

  &__link {
    font-size: 13px;
    color: var(--cf-ink-2);
    cursor: pointer;
    white-space: nowrap;
  }

  &__body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 280px;
    gap: 20px;
    margin-top: 20px;
  }

  &__main {
    padding: 22px;
    border-radius: 20px;
    background: var(--cf-surface);
    border: 1px solid rgba(42, 36, 32, 0.08);
  }

  &__right {
    display: flex;
    flex-direction: column;
    gap: 14px;
    height: fit-content;
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 18px;
    white-space: nowrap;
  }
}

.pc-field {
  margin-bottom: 18px;

  &__label {
    display: block;
    margin-bottom: 8px;
    font-size: 12px;
    letter-spacing: 0.08em;
    color: var(--cf-ink-3);
  }

  &__hint {
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__error {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    color: var(--cf-danger);
  }
}

.pc-boards {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pc-board-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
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

.pc-input {
  width: 100%;
  height: 44px;
  padding: 0 14px;
  border-radius: 12px;
  background: rgba(246, 241, 231, 0.7);
  border: 1px solid rgba(42, 36, 32, 0.08);
  font-size: 14px;
  color: var(--cf-ink);
}

.pc-textarea {
  width: 100%;
  min-height: 180px;
  padding: 12px 14px;
  border-radius: 12px;
  background: rgba(246, 241, 231, 0.7);
  border: 1px solid rgba(42, 36, 32, 0.08);
  font-size: 14px;
  line-height: 1.7;
  color: var(--cf-ink);
}

.pc-btn {
  padding: 9px 22px;
  border-radius: 999px;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;

  &.is-primary {
    background: var(--cf-terracotta);
    color: #fffdf8;
  }

  &.is-ghost {
    background: rgba(42, 36, 32, 0.06);
    color: var(--cf-ink);
  }

  &.is-disabled {
    opacity: 0.5;
    cursor: not-allowed;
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
