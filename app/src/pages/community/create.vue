<template>
  <view class="page-post-edit ce-page">
    <cf-nav :back="true" active="community" />

    <view class="ce-container edit-head">
      <text class="edit-head__title">{{ postId ? '编辑帖子' : '发布帖子' }}</text>
      <text class="edit-head__desc">
        {{ postId ? '修改标题、正文、分类或关联店铺' : '分享校园美食体验，与同学一起交流' }}
      </text>
    </view>

    <view class="ce-container edit-body">
      <view class="ce-card edit-card">
        <view v-if="loadingPost" class="edit-loading">
          <text>正在加载帖子…</text>
        </view>
        <template v-else>
          <view class="author-row">
            <view class="ce-avatar ce-avatar--sm">
              <text>{{ avatarText(currentNickname) }}</text>
            </view>
            <view class="author-row__info">
              <text class="author-row__label">当前账号昵称</text>
              <text class="author-row__name">{{ currentNickname || '未设置昵称' }}</text>
            </view>
            <text class="author-row__hint">来自账号资料</text>
          </view>

          <view v-if="!currentNickname" class="nickname-alert">
            <text class="nickname-alert__text">当前账号还没有昵称，请先到个人中心完善昵称后再发帖。</text>
            <view class="ce-btn ce-btn--primary ce-btn--sm" @click="goProfile">去完善资料</view>
          </view>

          <view class="ce-field">
            <text class="ce-field__label">分类</text>
            <view class="category-chips">
              <view
                v-for="item in POST_CATEGORIES"
                :key="item"
                class="ce-chip"
                :class="{ 'is-active': form.category === item }"
                @click="form.category = item"
              >{{ item }}</view>
            </view>
          </view>

          <view class="ce-field">
            <text class="ce-field__label">标题</text>
            <input
              v-model="form.title"
              class="ce-input"
              type="text"
              maxlength="120"
              placeholder="例如：二食堂新窗口测评"
            />
            <text v-if="errors.title" class="ce-field__error">{{ errors.title }}</text>
          </view>

          <view class="ce-field">
            <text class="ce-field__label">正文</text>
            <textarea
              v-model="form.content"
              class="ce-textarea edit-content"
              maxlength="5000"
              placeholder="说说菜品、分量、价格和推荐理由…"
            />
            <view class="edit-counter">
              <text v-if="errors.content" class="ce-field__error">{{ errors.content }}</text>
              <text class="edit-counter__num cf-num">{{ form.content.length }}/5000</text>
            </view>
          </view>

          <view class="ce-field">
            <text class="ce-field__label">图片（可选，最多 9 张）</text>
            <view class="post-images">
              <view v-for="(img, idx) in images" :key="idx" class="post-images__item">
                <image class="post-images__img" :src="resolveImageUrl(img)" mode="aspectFill" />
                <view class="post-images__remove" @click="removeImage(idx)">
                  <cf-icon name="close" :size="12" color="#FFFFFF" />
                </view>
              </view>
              <view
                v-if="images.length < 9"
                class="post-images__add"
                @click="chooseImages"
              >
                <cf-icon name="plus" :size="20" color="#6B7280" />
                <text class="post-images__add-text">{{ uploading ? '上传中…' : '添加图片' }}</text>
              </view>
            </view>
          </view>

          <view class="ce-field">
            <text class="ce-field__label">关联店铺（可选）</text>
            <picker
              mode="selector"
              :range="shopNames"
              :value="shopIndex"
              @change="onShopChange"
            >
              <view class="picker-box">
                <text class="picker-box__text">{{ shopNames[shopIndex] || '不关联店铺' }}</text>
                <cf-icon name="chevronDown" :size="16" color="#6B7280" />
              </view>
            </picker>
          </view>

          <view class="poll-toggle" @click="withPoll = !withPoll">
            <view class="poll-toggle__mark" :class="{ 'is-active': withPoll }">
              <cf-icon v-if="withPoll" name="check" :size="13" color="#FFFFFF" />
            </view>
            <view class="poll-toggle__text">
              <text class="poll-toggle__title">顺便发起投票</text>
              <text class="poll-toggle__desc">
                {{ postId ? '发布后仍可为帖子补充投票' : '发帖时同时创建一个投票，让同学选择' }}
              </text>
            </view>
          </view>

          <view v-if="withPoll" class="poll-form">
            <view class="ce-field">
              <text class="ce-field__label">投票问题</text>
              <input
                v-model="pollTitle"
                class="ce-input"
                type="text"
                maxlength="200"
                placeholder="例如：这周去二食堂吃哪家？"
              />
              <text v-if="errors.pollTitle" class="ce-field__error">{{ errors.pollTitle }}</text>
            </view>
            <view class="ce-field">
              <text class="ce-field__label">投票选项（2–10 个）</text>
              <view class="poll-options">
                <view v-for="(item, index) in pollOptions" :key="index" class="poll-option-row">
                  <input
                    v-model="pollOptions[index]"
                    class="ce-input poll-option-row__input"
                    type="text"
                    maxlength="200"
                    :placeholder="`选项 ${index + 1}`"
                  />
                  <view
                    v-if="pollOptions.length > 2"
                    class="poll-option-row__remove"
                    @click="removeOption(index)"
                  >
                    <cf-icon name="trash" :size="16" color="#DC2626" />
                  </view>
                </view>
              </view>
              <view v-if="pollOptions.length < 10" class="poll-option-add">
                <view class="ce-btn ce-btn--ghost ce-btn--sm" @click="addOption">
                  <cf-icon name="plus" :size="14" color="#1F2937" />
                  <text>添加选项</text>
                </view>
              </view>
              <text v-if="errors.pollOptions" class="ce-field__error">{{ errors.pollOptions }}</text>
            </view>
          </view>

          <view class="edit-actions">
            <view class="ce-btn ce-btn--ghost ce-btn--lg" @click="goBack">取消</view>
            <view
              class="ce-btn ce-btn--primary ce-btn--lg"
              :class="{ 'is-disabled': submitting }"
              @click="onSubmit"
            >{{ submitting ? '提交中…' : postId ? '保存修改' : '发布帖子' }}</view>
          </view>
        </template>
      </view>
    </view>
  </view>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import {
  createPost,
  createVote,
  fetchPostDetail,
  updatePost
} from '../../api/community-posts.js'
import { getSession, hasSession } from '../../utils/session.js'
import { refreshUserProfile } from '../../utils/auth.js'
import { getShops, resolveImageUrl } from '../../utils/storage.js'
import { getCurrentPageUrl, requireLogin } from '../../utils/auth-guard.js'
import { uploadCoverImage } from '../../api/submit.js'
import {
  POST_CATEGORIES,
  getPostCategory,
  inferPostCategory,
  setPostCategory
} from './community-store.js'

const CATEGORY_TO_CODE = { 美食分享: 'food', 店铺讨论: 'shop', 求助: 'help' }
const CODE_TO_CATEGORY = { food: '美食分享', shop: '店铺讨论', help: '求助' }

const postId = ref('')
const loadingPost = ref(false)
const submitting = ref(false)
const uploading = ref(false)
const images = ref([])
const errors = reactive({})
const form = reactive({ title: '', content: '', category: POST_CATEGORIES[0] })
const currentNickname = ref(String(getSession()?.user?.nickname || '').trim())

const shops = ref([])
const shopNames = ref(['不关联店铺'])
const shopIndex = ref(0)

const withPoll = ref(false)
const pollTitle = ref('')
const pollOptions = ref(['', ''])

function loadShops() {
  try {
    const list = getShops()
    shops.value = Array.isArray(list) ? list : []
    shopNames.value = ['不关联店铺'].concat(shops.value.map((item) => item.name))
  } catch (e) {
    shops.value = []
    shopNames.value = ['不关联店铺']
  }
}

onLoad(async (options) => {
  loadShops()
  postId.value = options && options.id ? decodeURIComponent(String(options.id)) : ''
  if (!hasSession()) {
    const redirect = postId.value
      ? `/pages/community/create?id=${encodeURIComponent(postId.value)}`
      : '/pages/community/create'
    requireLogin({ redirect })
    return
  }
  await refreshNickname()
  if (postId.value) {
    loadingPost.value = true
    try {
      const data = await fetchPostDetail(postId.value)
      form.title = data.title || ''
      form.content = data.content || ''
      images.value = Array.isArray(data.images) ? data.images.slice(0, 9) : []
      const stored = getPostCategory(data.id)
      const category =
        CODE_TO_CATEGORY[data.category] ||
        (POST_CATEGORIES.includes(stored) ? stored : inferPostCategory(data))
      form.category = POST_CATEGORIES.includes(category) ? category : POST_CATEGORIES[0]
      if (data.shopId) {
        const idx = shops.value.findIndex((item) => Number(item.id) === Number(data.shopId))
        if (idx >= 0) shopIndex.value = idx + 1
      }
    } catch (error) {
      uni.showToast({ title: (error && error.message) || '帖子加载失败', icon: 'none' })
    } finally {
      loadingPost.value = false
    }
  }
})

onShow(() => {
  if (!hasSession()) return
  currentNickname.value = String(getSession()?.user?.nickname || '').trim()
  refreshNickname()
})

async function refreshNickname() {
  try {
    const profile = await refreshUserProfile()
    currentNickname.value = String(profile?.nickname || '').trim()
  } catch (error) {
    currentNickname.value = String(getSession()?.user?.nickname || '').trim()
  }
}

function avatarText(name) {
  const text = String(name || '').trim()
  return text ? text.slice(0, 1) : '同'
}

function goProfile() {
  uni.navigateTo({ url: '/pages/profile/index' })
}

function onShopChange(event) {
  const value = Number(event.detail.value) || 0
  shopIndex.value = value
}

async function chooseImages() {
  if (uploading.value || images.value.length >= 9) return
  let picked
  try {
    picked = await new Promise((resolve, reject) => {
      uni.chooseImage({
        count: 9 - images.value.length,
        sizeType: ['compressed'],
        success: resolve,
        fail: reject
      })
    })
  } catch (e) {
    return
  }
  const paths = (picked && picked.tempFilePaths) || []
  if (!paths.length) return
  uploading.value = true
  try {
    for (const path of paths) {
      if (images.value.length >= 9) break
      const saved = await uploadCoverImage(path)
      if (saved && saved.url) images.value.push(saved.url)
    }
    uni.showToast({ title: '图片已上传', icon: 'none' })
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '图片上传失败', icon: 'none' })
  } finally {
    uploading.value = false
  }
}

function removeImage(index) {
  images.value.splice(index, 1)
}

function addOption() {
  if (pollOptions.value.length >= 10) return
  pollOptions.value.push('')
}

function removeOption(index) {
  if (pollOptions.value.length <= 2) return
  pollOptions.value.splice(index, 1)
}

function validate() {
  Object.keys(errors).forEach((key) => delete errors[key])
  const title = String(form.title || '').trim()
  const content = String(form.content || '').trim()
  if (!title) errors.title = '请输入帖子标题'
  else if (title.length > 120) errors.title = '标题最多 120 个字'
  if (!content) errors.content = '请输入帖子内容'
  else if (content.length > 5000) errors.content = '内容最多 5000 个字'

  if (withPoll.value) {
    const t = String(pollTitle.value || '').trim()
    if (!t) errors.pollTitle = '请输入投票问题'
    const opts = pollOptions.value.map((item) => String(item || '').trim()).filter(Boolean)
    if (opts.length < 2) errors.pollOptions = '请至少填写 2 个投票选项'
    if (opts.length > 10) errors.pollOptions = '投票最多 10 个选项'
  }
  return Object.keys(errors).length === 0
}

async function onSubmit() {
  if (submitting.value) return
  if (!hasSession()) {
    requireLogin({ redirect: getCurrentPageUrl() })
    return
  }
  if (!String(currentNickname.value || '').trim()) {
    uni.showToast({ title: '请先在个人中心完善昵称后再发帖', icon: 'none' })
    return
  }
  if (!validate()) {
    const firstError = errors.title || errors.content || errors.pollTitle || errors.pollOptions || '请检查表单'
    uni.showToast({ title: firstError, icon: 'none' })
    return
  }
  submitting.value = true
  try {
    // 昵称由后端按当前登录账号的 profiles.nickname 生成；这里不提交 author_name，也不提交 sender_id
    const payload = {
      title: String(form.title).trim(),
      content: String(form.content).trim(),
      category: CATEGORY_TO_CODE[form.category] || 'food',
      images: images.value.slice(0, 9)
    }
    const chosen = shopIndex.value > 0 ? shops.value[shopIndex.value - 1] : null
    const shopId = chosen ? Number(chosen.id) : null
    let post
    if (postId.value) {
      post = await updatePost(postId.value, {
        ...payload,
        shopId: shopId && Number.isInteger(shopId) ? shopId : null
      })
    } else {
      if (shopId && Number.isInteger(shopId)) payload.shopId = shopId
      post = await createPost(payload)
    }

    if (withPoll.value && post && post.id) {
      const options = pollOptions.value.map((item) => String(item || '').trim()).filter(Boolean)
      try {
        await createVote({
          postId: post.id,
          title: String(pollTitle.value).trim(),
          options
        })
      } catch (pollError) {
        uni.showToast({
          title: (pollError && pollError.message) || '帖子已保存，但投票创建失败',
          icon: 'none'
        })
      }
    }

    if (postId.value) {
      setPostCategory(postId.value, form.category)
      uni.showToast({ title: '修改成功', icon: 'none' })
      setTimeout(() => {
        uni.redirectTo({ url: `/pages/community/detail?id=${encodeURIComponent(String(postId.value))}` })
      }, 300)
    } else {
      if (post && post.id) setPostCategory(post.id, form.category)
      uni.showToast({ title: '发布成功', icon: 'none' })
      setTimeout(() => {
        uni.reLaunch({ url: '/pages/community/index' })
      }, 400)
    }
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '提交失败，请稍后重试', icon: 'none' })
  } finally {
    submitting.value = false
  }
}

function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/community/index' })
}
</script>

<style lang="scss">
@import './community.scss';

.edit-head {
  padding-top: 12px;

  &__title {
    display: block;
    font-size: 20px;
    font-weight: 700;
    line-height: 1.3;
    color: $ce-text;
  }

  &__desc {
    display: block;
    margin-top: 6px;
    font-size: 13px;
    color: $ce-text-2;
  }
}

.edit-body {
  padding-top: 14px;
}

.edit-card {
  max-width: 720px;
  margin: 0 auto;
  padding: 16px;
}

.edit-loading {
  padding: 30px 0;
  text-align: center;
  font-size: 13px;
  color: $ce-text-2;
}

.author-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  margin-bottom: 18px;
  border: 1px solid $ce-border;
  border-radius: $ce-radius-sm;
  background: #f9fafb;

  &__info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  &__label {
    font-size: 11px;
    color: $ce-text-2;
  }

  &__name {
    font-size: 14px;
    font-weight: 600;
    color: $ce-text;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__hint {
    flex-shrink: 0;
    font-size: 11px;
    color: $ce-text-3;
  }
}

.nickname-alert {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 12px;
  margin-bottom: 18px;
  border: 1px solid #fecaca;
  border-radius: $ce-radius-sm;
  background: #fef2f2;

  &__text {
    flex: 1;
    min-width: 180px;
    font-size: 13px;
    line-height: 1.6;
    color: $ce-danger;
  }
}

.category-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.edit-content {
  min-height: 170px;
}

.post-images {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;

  &__item {
    position: relative;
    width: 92px;
    height: 92px;
  }

  &__img {
    width: 100%;
    height: 100%;
    border-radius: $ce-radius-sm;
    background: #f3f4f6;
  }

  &__remove {
    position: absolute;
    top: 4px;
    right: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: rgba(17, 24, 39, 0.62);
  }

  &__add {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 92px;
    height: 92px;
    border: 1px dashed $ce-border;
    border-radius: $ce-radius-sm;
    background: #f9fafb;
  }

  &__add-text {
    font-size: 12px;
    color: $ce-text-2;
  }
}

.edit-counter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 6px;

  &__num {
    margin-left: auto;
    font-size: 12px;
    color: $ce-text-3;
  }
}

.picker-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 44px;
  padding: 0 12px;
  border: 1px solid $ce-border;
  border-radius: $ce-radius-sm;
  background: #ffffff;

  &__text {
    font-size: 15px;
    color: $ce-text;
  }
}

.poll-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 20px 0 10px;
  padding: 12px;
  border: 1px solid $ce-border;
  border-radius: $ce-radius-sm;
  background: #f9fafb;

  &__mark {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    flex-shrink: 0;
    border: 1.5px solid #d1d5db;
    border-radius: 4px;
    background: #ffffff;

    &.is-active {
      border-color: $ce-primary;
      background: $ce-primary;
    }
  }

  &__text {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  &__title {
    font-size: 14px;
    font-weight: 600;
    color: $ce-text;
  }

  &__desc {
    font-size: 12px;
    color: $ce-text-2;
  }
}

.poll-form {
  padding-top: 6px;
}

.poll-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.poll-option-row {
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

.poll-option-add {
  margin-top: 10px;
}

.edit-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 22px;
  padding-top: 16px;
  border-top: 1px solid $ce-border;
}
</style>
