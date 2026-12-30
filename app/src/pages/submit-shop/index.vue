<template>
  <view class="page-submit">
    <cf-nav :back="true" />

    <!-- ── 页头 ─────────────────────────────────────────── -->
    <view class="cf-container submit-hero">
      <text class="submit-hero__title">上传店铺</text>
    </view>


    <!-- ── 未登录提示 ───────────────────────────────────── -->
    <view v-if="!loggedIn" class="cf-container submit-form">
      <view class="cf-bezel submit-guest">
        <view class="cf-bezel__inner submit-guest__inner">
          <text class="cf-title">登录后才能上传店铺</text>
          <view class="submit-guest__actions">
            <cf-button label="去登录" icon="check" variant="primary" size="md" @tap="goLogin" />
            <cf-button label="先逛逛" icon="arrowLeft" variant="ghost" size="md" @tap="goHome" />
          </view>
        </view>
      </view>
    </view>

    <!-- ── 提交结果提示 ─────────────────────────────────── -->
    <view v-if="loggedIn && submitSuccess" class="cf-container submit-success">
      <cf-icon name="check" :size="16" color="var(--cf-olive)" />
      <text class="submit-success__text">提交成功，等待审核</text>
    </view>

    <!-- ── 表单 ─────────────────────────────────────────── -->
    <view v-if="loggedIn" class="cf-container submit-form">
      <view class="cf-field">
        <text class="cf-field__label">店铺名称 *</text>
        <input
          class="cf-input"
          v-model="form.name"
          placeholder="如：一食堂黄焖鸡"
          maxlength="100"
        />
        <text v-if="errors.name" class="cf-field__error">{{ errors.name }}</text>
      </view>

      <view class="cf-field">
        <text class="cf-field__label">分类 *</text>
        <picker
          mode="selector"
          :range="categoryNames"
          :value="categoryIndex < 0 ? 0 : categoryIndex"
          @change="onPickCategory"
        >
          <view class="submit-picker" :class="{ 'is-empty': categoryIndex < 0 }">
            <text class="submit-picker__value">
              {{ categoryIndex >= 0 ? categoryNames[categoryIndex] : '请选择店铺分类' }}
            </text>
            <cf-icon name="chevronDown" :size="15" color="var(--cf-ink-3)" />
          </view>
        </picker>
        <text v-if="errors.categoryId" class="cf-field__error">{{ errors.categoryId }}</text>
        <text v-else-if="!categories.length" class="cf-field__hint">
          暂时拿不到分类列表（可能是网络问题），点下方「重新加载分类」重试
        </text>
      </view>

      <view class="cf-field">
        <text class="cf-field__label">位置 *</text>
        <input
          class="cf-input"
          v-model="form.location"
          placeholder="如：一食堂一楼 3 号窗口"
          maxlength="200"
        />
        <text v-if="errors.location" class="cf-field__error">{{ errors.location }}</text>
      </view>

      <view class="submit-row">
        <view class="cf-field submit-row__item">
          <text class="cf-field__label">人均价格（元）</text>
          <input
            class="cf-input"
            type="digit"
            v-model="form.price"
            placeholder="如 12"
          />
          <text v-if="errors.price" class="cf-field__error">{{ errors.price }}</text>
        </view>

        <view class="cf-field submit-row__item">
          <text class="cf-field__label">营业时间</text>
          <input
            class="cf-input"
            v-model="form.businessHours"
            placeholder="如 10:00-20:00"
            maxlength="100"
          />
          <text v-if="errors.businessHours" class="cf-field__error">{{ errors.businessHours }}</text>
        </view>
      </view>

      <view class="cf-field">
        <text class="cf-field__label">简介</text>
        <textarea
          class="cf-textarea"
          v-model="form.description"
          placeholder="推荐菜、分量、口味……最多 500 字"
          maxlength="500"
        />
        <text v-if="errors.description" class="cf-field__error">{{ errors.description }}</text>
      </view>

      <view class="cf-field">
        <text class="cf-field__label">店铺图片</text>
        <view class="submit-cover">
          <image
            v-if="form.imageUrl"
            class="submit-cover__img"
            :src="form.imageUrl"
            mode="aspectFill"
          />
          <view v-else class="submit-cover__empty">
            <cf-icon name="upload" :size="20" color="var(--cf-ink-3)" />
            <text class="submit-cover__empty-text">还没有图片</text>
          </view>
          <view class="submit-cover__actions">
            <cf-button
              label="选择图片"
              icon="upload"
              variant="primary"
              size="sm"
              :disabled="uploading"
              @tap="chooseImage"
            />
            <cf-button
              v-if="form.imageUrl"
              label="移除"
              icon="trash"
              variant="ghost"
              size="sm"
              @tap="clearImage"
            />
          </view>
        </view>
        <text class="cf-field__hint">也可以直接填写图片链接（https:// 开头）</text>
        <input
          class="cf-input submit-cover__url"
          v-model="form.imageUrl"
          placeholder="https://example.com/shop.jpg"
        />
        <text v-if="errors.imageUrl" class="cf-field__error">{{ errors.imageUrl }}</text>
      </view>

      <cf-button
        class="submit-submit"
        label="提交店铺，等待审核"
        icon="check"
        variant="primary"
        size="lg"
        block
        :disabled="submitting"
        @tap="onSubmit"
      />
      <text class="submit-note">
        提交后状态为「待审核」，同一账号 10 分钟内最多提交 5 次。
      </text>
    </view>

    <!-- ── 我的提交 ─────────────────────────────────────── -->
    <view v-if="loggedIn" class="cf-container submit-records">
      <view class="cf-between submit-records__head">
        <text class="cf-title submit-records__title">我的提交</text>
        <text class="cf-muted cf-num">{{ submissions.length }} 条记录</text>
      </view>

      <view v-if="recordsLoading" class="submit-records__loading">
        <text class="cf-muted">正在加载提交记录…</text>
      </view>

      <empty-state
        v-else-if="!submissions.length"
        icon="clipboard"
        title="还没有提交记录"
        description="提交店铺后可以在这里查看审核进度与驳回原因"
      />

      <view v-else class="submit-records__list">
        <view v-for="item in submissions" :key="item.id" class="submit-record">
          <view class="submit-record__head">
            <text class="submit-record__name">{{ item.name }}</text>
            <text class="cf-tag" :class="statusClass(item.status)">{{ statusText(item.status) }}</text>
          </view>
          <view class="submit-record__meta">
            <text class="cf-muted cf-num">
              {{ item.category ? item.category.name : '未分类' }} · {{ item.location || '位置待补充' }}
            </text>
            <text class="cf-muted cf-num">{{ formatTime(item.createdAt) }}</text>
          </view>
          <view v-if="item.reviewNote" class="submit-record__note">
            <text class="submit-record__note-label">驳回原因</text>
            <text class="submit-record__note-text">{{ item.reviewNote }}</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfButton from '../../components/cf-button/cf-button.vue'
import EmptyState from '../../components/empty-state/empty-state.vue'
import { fetchCategories } from '../../api/shop.js'
import { fetchMySubmissions, submitShop, uploadCoverImage } from '../../api/submit.js'
import { compressForUpload, isAllowedImage } from '../../utils/image-upload.js'
import { hasSession } from '../../utils/session.js'
import {
  getCachedSubmissions,
  getCategoryDetails,
  saveCachedSubmissions,
  saveCategoryDetails
} from '../../utils/storage.js'

const loggedIn = ref(hasSession())
const categories = ref([])
const categoryIndex = ref(-1)
const submitting = ref(false)
const uploading = ref(false)
const recordsLoading = ref(false)
const submitSuccess = ref(false)
const submissions = ref([])
const errors = reactive({})

const form = reactive({
  name: '',
  location: '',
  price: '',
  businessHours: '',
  description: '',
  imageUrl: ''
})

const categoryNames = computed(() => categories.value.map((item) => item.name))

const STATUS_TEXT = {
  pending: '待审核',
  published: '已通过',
  rejected: '已驳回',
  offline: '已下架'
}

function statusText(status) {
  return STATUS_TEXT[status] || '审核中'
}

function statusClass(status) {
  if (status === 'published') return 'is-olive'
  if (status === 'rejected') return 'is-clay'
  return ''
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function resetErrors() {
  Object.keys(errors).forEach((key) => {
    delete errors[key]
  })
}

/** 加载分类：优先线上，失败回退本地缓存（含 id） */
async function loadCategories() {
  try {
    const list = await fetchCategories()
    if (Array.isArray(list) && list.length) {
      const details = list
        .filter((item) => item && item.id && item.name)
        .map((item) => ({ id: Number(item.id), name: String(item.name), icon: item.icon || '' }))
      if (details.length) {
        categories.value = details
        saveCategoryDetails(details)
        if (categoryIndex.value < 0) categoryIndex.value = 0
        return
      }
    }
    throw new Error('分类列表为空')
  } catch (e) {
    const cached = getCategoryDetails()
    if (cached.length) {
      categories.value = cached
      if (categoryIndex.value < 0) categoryIndex.value = 0
    }
  }
}

function onPickCategory(event) {
  const index = Number(event && event.detail ? event.detail.value : -1)
  if (index >= 0 && index < categories.value.length) {
    categoryIndex.value = index
    delete errors.categoryId
  }
}

async function chooseImage() {
  try {
    const picked = await new Promise((resolve, reject) => {
      uni.chooseImage({
        count: 1,
        sizeType: ['compressed'],
        success: (res) => resolve(res),
        fail: (err) => reject(err)
      })
    })
    const path = picked && picked.tempFilePaths && picked.tempFilePaths[0]
    if (!path) return
    const file = picked && picked.tempFiles && picked.tempFiles[0] ? picked.tempFiles[0].file : null
    if (!isAllowedImage(file, path)) {
      uni.showToast({ title: '仅支持 JPG / PNG / WebP 图片', icon: 'none' })
      return
    }
    uploading.value = true
    const prepared = await compressForUpload(path, file)
    const saved = await uploadCoverImage(prepared)
    if (saved && saved.url) {
      form.imageUrl = saved.url
      delete errors.imageUrl
      uni.showToast({ title: '图片已上传', icon: 'none' })
    }
  } catch (e) {
    const message = e && e.message ? e.message : '图片上传失败'
    uni.showToast({ title: message, icon: 'none' })
  } finally {
    uploading.value = false
  }
}

function clearImage() {
  form.imageUrl = ''
}

function validate() {
  resetErrors()
  const name = String(form.name || '').trim()
  const location = String(form.location || '').trim()
  const price = String(form.price || '').trim()
  const businessHours = String(form.businessHours || '').trim()
  const description = String(form.description || '').trim()
  const imageUrl = String(form.imageUrl || '').trim()

  if (!name) errors.name = '请填写店铺名称'
  if (!categories.value.length) errors.categoryId = '请先加载分类列表'
  else if (categoryIndex.value < 0) errors.categoryId = '请选择店铺分类'
  if (!location) errors.location = '请填写店铺位置'
  if (price && (!/^\d+(\.\d{1,2})?$/.test(price) || Number(price) > 999999)) {
    errors.price = '请输入不高于 999999 的金额，最多两位小数'
  }
  if (businessHours.length > 100) errors.businessHours = '营业时间最多 100 个字符'
  if (description.length > 500) errors.description = '简介最多 500 个字符'
  if (imageUrl && !/^(https?:\/\/|\/uploads\/)/i.test(imageUrl)) {
    errors.imageUrl = '图片链接需以 https:// 或 /uploads/ 开头'
  }
  return Object.keys(errors).length === 0
}

async function onSubmit() {
  if (submitting.value) return
  if (!loggedIn.value) {
    promptLogin()
    return
  }
  if (!validate()) {
    uni.showToast({ title: '请先补全标红的内容', icon: 'none' })
    return
  }
  submitting.value = true
  try {
    const payload = {
      name: String(form.name).trim(),
      categoryId: categories.value[categoryIndex.value].id,
      location: String(form.location).trim(),
      price: String(form.price).trim() ? Number(form.price) : 0,
      businessHours: String(form.businessHours).trim(),
      description: String(form.description).trim(),
      imageUrl: String(form.imageUrl).trim()
    }
    await submitShop(payload)
    uni.showToast({ title: '提交成功，等待审核', icon: 'none' })
    form.name = ''
    form.location = ''
    form.price = ''
    form.businessHours = ''
    form.description = ''
    form.imageUrl = ''
    resetErrors()
    submitSuccess.value = true
    // 停留在提交页并刷新「我的提交」，方便用户查看审核进度
    await loadSubmissions()
  } catch (e) {
    const message = e && e.message ? e.message : '提交失败，请稍后重试'
    uni.showToast({ title: message, icon: 'none' })
  } finally {
    submitting.value = false
  }
}

/** 我的提交记录（需登录）：优先线上，失败回退本地缓存 */
async function loadSubmissions() {
  if (!hasSession()) {
    loggedIn.value = false
    submissions.value = []
    recordsLoading.value = false
    return
  }
  loggedIn.value = true
  recordsLoading.value = true
  try {
    const data = await fetchMySubmissions({ page: 1, pageSize: 20 })
    const list = data && Array.isArray(data.list) ? data.list : []
    submissions.value = list
    saveCachedSubmissions(list)
  } catch (e) {
    if (e && (e.statusCode === 401 || e.code === 401)) {
      loggedIn.value = false
      submissions.value = []
      return
    }
    submissions.value = getCachedSubmissions()
  } finally {
    recordsLoading.value = false
  }
}

function promptLogin() {
  uni.showModal({
    title: '请先登录',
    content: '登录后才能上传店铺，游客仍可浏览公开店铺与榜单。',
    confirmText: '去登录',
    cancelText: '暂不',
    confirmColor: '#B5462C',
    success: (res) => {
      if (res.confirm) goLogin()
    }
  })
}

function goLogin() {
  const redirect = encodeURIComponent('/pages/submit-shop/index')
  uni.navigateTo({ url: `/pages/login/index?redirect=${redirect}` })
}

function goHome() {
  uni.reLaunch({ url: '/pages/index/index' })
}

onShow(() => {
  loggedIn.value = hasSession()
  loadCategories()
  if (loggedIn.value) loadSubmissions()
  else {
    submissions.value = []
    recordsLoading.value = false
  }
})
</script>

<style lang="scss">
@import '../../uni.scss';

.page-submit {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 88px);
  padding-bottom: 72px;
}

.submit-hero {
  padding-top: 12px;

  &__title {
    display: block;
    @include cf-serif;
    font-size: 24px;
    color: var(--cf-ink);
  }

  &__desc {
    display: block;
  }
}

.submit-form {
  margin-top: 28px;
}

.submit-success {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
  padding: 14px 16px;
  border-radius: $cf-radius-inner-sm;
  background: var(--cf-olive-tint);
  border: 1px solid rgba(95, 107, 58, 0.18);

  &__text {
    font-size: 14px;
    font-weight: 500;
    color: var(--cf-olive);
  }

  &__hint {
    width: 100%;
    font-size: 12px;
    color: var(--cf-ink-3);
  }
}

.submit-row {
  display: flex;
  gap: 16px;

  &__item {
    flex: 1;
    min-width: 0;
  }
}

.submit-picker {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 48px;
  padding: 0 14px;
  border-radius: $cf-radius-inner-sm;
  background: var(--cf-surface-soft);
  border: 1px solid var(--cf-hairline);

  &.is-empty {
    color: var(--cf-ink-4);
  }

  &__value {
    flex: 1;
    min-width: 0;
    font-size: 15px;
    color: var(--cf-ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.submit-cover {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: $cf-radius-inner-sm;
  background: var(--cf-surface-soft);
  border: 1px solid var(--cf-hairline);

  &__img {
    width: 100%;
    height: 160px;
    border-radius: 10px;
    background: var(--cf-paper-deep);
  }

  &__empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 160px;
    border-radius: 10px;
    background: var(--cf-paper-deep);
  }

  &__empty-text {
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__actions {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  &__url {
    margin-top: 2px;
  }
}

.submit-submit {
  margin-top: 28px;
}

.submit-note {
  display: block;
  margin-top: 12px;
  font-size: 12px;
  color: var(--cf-ink-3);
  text-align: center;
}

.submit-records {
  margin-top: 44px;

  &__head {
    margin-bottom: 18px;
  }

  &__title {
    display: block;
  }

  &__loading {
    padding: 24px 0;
    text-align: center;
  }

  &__list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
}

.submit-record {
  padding: 16px;
  border-radius: $cf-radius-inner-sm;
  background: var(--cf-surface);
  border: 1px solid var(--cf-hairline);

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  &__name {
    flex: 1;
    min-width: 0;
    font-size: 15px;
    font-weight: 500;
    color: var(--cf-ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 8px;
  }

  &__note {
    margin-top: 12px;
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--cf-clay-tint);
  }

  &__note-label {
    display: block;
    font-size: 12px;
    font-weight: 500;
    color: var(--cf-clay);
    margin-bottom: 4px;
  }

  &__note-text {
    display: block;
    font-size: 13px;
    line-height: 1.6;
    color: var(--cf-ink-2);
  }
}

.submit-guest {
  &__inner {
    padding: 26px 20px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  &__desc {
    line-height: 1.7;
  }

  &__actions {
    display: flex;
    gap: 12px;
    margin-top: 8px;
  }
}
</style>
