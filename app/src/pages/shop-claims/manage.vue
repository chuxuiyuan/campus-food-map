<template>
  <view class="ce-page">
    <cf-nav :back="true" active="" />

    <view class="ce-container manage-head">
      <text class="manage-head__title">维护店铺信息</text>
      <text class="manage-head__desc">仅已通过认领的商家可维护基础信息；分类与公开状态仍由管理员控制</text>
    </view>

    <view class="ce-container manage-body">
      <view v-if="loading && !loaded" class="ce-state-plain">
        <text>正在加载店铺信息…</text>
      </view>

      <view v-else-if="!loaded" class="ce-card ce-state">
        <text class="ce-state__title">店铺信息加载失败</text>
        <text class="ce-state__desc">请确认店铺已上架，或稍后重试</text>
        <view class="ce-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="load">重试</view>
        </view>
      </view>

      <view v-else class="ce-card manage-form">
        <view class="manage-form__status">
          <text class="ce-tag ce-tag--primary">已认证商家</text>
          <text class="manage-form__status-text cf-num">当前公开状态：{{ statusLabel(shop.status) }}（不可由商家修改）</text>
        </view>

        <view class="ce-field">
          <text class="ce-field__label">店铺名称</text>
          <input v-model="form.name" class="ce-input" type="text" maxlength="100" placeholder="店铺名称" />
        </view>

        <view class="ce-field">
          <text class="ce-field__label">位置</text>
          <input v-model="form.location" class="ce-input" type="text" maxlength="200" placeholder="例如：一食堂一楼" />
        </view>

        <view class="manage-row">
          <view class="ce-field manage-row__col">
            <text class="ce-field__label">人均价格（元）</text>
            <input v-model="form.price" class="ce-input" type="digit" placeholder="例如：12" />
          </view>
          <view class="ce-field manage-row__col">
            <text class="ce-field__label">评分（0–5）</text>
            <input v-model="form.rating" class="ce-input" type="digit" placeholder="例如：4.5" />
          </view>
        </view>

        <view class="ce-field">
          <text class="ce-field__label">营业时间</text>
          <input v-model="form.businessHours" class="ce-input" type="text" maxlength="100" placeholder="例如：10:00-20:00" />
        </view>

        <view class="ce-field">
          <text class="ce-field__label">标签（用逗号分隔）</text>
          <input v-model="form.tagsText" class="ce-input" type="text" maxlength="200" placeholder="例如：下饭, 分量足" />
        </view>

        <view class="ce-field">
          <text class="ce-field__label">店铺简介</text>
          <textarea v-model="form.description" class="ce-textarea" maxlength="2000" placeholder="介绍菜品特色、分量与环境…" />
        </view>

        <view class="ce-field">
          <text class="ce-field__label">封面图片链接（可选）</text>
          <input v-model="form.imageUrl" class="ce-input" type="text" maxlength="500" placeholder="https://… 或 /uploads/…" />
        </view>

        <view
          class="ce-btn ce-btn--primary ce-btn--lg ce-btn--block"
          :class="{ 'is-disabled': saving || !form.name.trim() }"
          @click="onSave"
        >{{ saving ? '保存中…' : '保存店铺信息' }}</view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import { fetchShopDetail } from '../../api/shop.js'
import { updateMerchantShop } from '../../api/social.js'
import { hasSession } from '../../utils/session.js'
import { getCurrentPageUrl, requireLogin } from '../../utils/auth-guard.js'

const shopId = ref('')
const loading = ref(false)
const loaded = ref(false)
const saving = ref(false)
const shop = ref(null)
const form = reactive({
  name: '',
  location: '',
  price: '',
  rating: '',
  businessHours: '',
  tagsText: '',
  description: '',
  imageUrl: ''
})

onLoad((options) => {
  shopId.value = options && options.id ? decodeURIComponent(String(options.id)) : ''
})

onShow(() => {
  if (!hasSession()) {
    requireLogin({ redirect: getCurrentPageUrl() })
    return
  }
  if (shopId.value) load()
})

async function load() {
  if (!shopId.value || loading.value) return
  loading.value = true
  try {
    const data = await fetchShopDetail(shopId.value)
    shop.value = data
    form.name = data.name || ''
    form.location = data.location || ''
    form.price = data.price !== undefined && data.price !== null ? String(data.price) : ''
    form.rating = data.rating !== undefined && data.rating !== null ? String(data.rating) : ''
    form.businessHours = data.businessHours || ''
    form.tagsText = Array.isArray(data.tags) ? data.tags.join(', ') : ''
    form.description = data.description || ''
    form.imageUrl = data.imageUrl || ''
    loaded.value = true
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '店铺信息加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

function statusLabel(status) {
  if (status === 'published') return '已上架'
  if (status === 'pending') return '待审核'
  if (status === 'rejected') return '已驳回'
  if (status === 'offline') return '已下架'
  return status || '—'
}

async function onSave() {
  if (saving.value) return
  const name = String(form.name || '').trim()
  if (!name) {
    uni.showToast({ title: '请填写店铺名称', icon: 'none' })
    return
  }
  const payload = {
    name,
    location: String(form.location || '').trim(),
    businessHours: String(form.businessHours || '').trim(),
    tags: String(form.tagsText || '')
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 20),
    description: String(form.description || '').trim(),
    imageUrl: String(form.imageUrl || '').trim()
  }
  if (String(form.price || '').trim() !== '') {
    const price = Number(form.price)
    if (!Number.isFinite(price) || price < 0) {
      uni.showToast({ title: '请输入正确的人均价格', icon: 'none' })
      return
    }
    payload.price = price
  }
  if (String(form.rating || '').trim() !== '') {
    const rating = Number(form.rating)
    if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
      uni.showToast({ title: '评分需在 0–5 之间', icon: 'none' })
      return
    }
    payload.rating = rating
  }
  saving.value = true
  try {
    // 不传 status / categoryId，公开状态由管理员控制
    const updated = await updateMerchantShop(shopId.value, payload)
    shop.value = updated
    uni.showToast({ title: '店铺信息已更新', icon: 'none' })
    setTimeout(() => {
      const pages = getCurrentPages()
      if (pages.length > 1) uni.navigateBack()
      else uni.redirectTo({ url: '/pages/shop-claims/index' })
    }, 500)
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '保存失败', icon: 'none' })
  } finally {
    saving.value = false
  }
}
</script>

<style lang="scss">
@import '../community/community.scss';

.manage-head {
  padding-top: 12px;

  &__title {
    display: block;
    font-size: 20px;
    font-weight: 700;
    color: $ce-text;
  }

  &__desc {
    display: block;
    margin-top: 6px;
    font-size: 13px;
    line-height: 1.6;
    color: $ce-text-2;
  }
}

.manage-body {
  padding-top: 16px;
}

.manage-form {
  padding: 16px;

  &__status {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid $ce-border;
  }

  &__status-text {
    font-size: 12px;
    color: $ce-text-2;
  }
}

.manage-row {
  display: flex;
  gap: 12px;

  &__col {
    flex: 1;
    min-width: 0;
  }
}
</style>
