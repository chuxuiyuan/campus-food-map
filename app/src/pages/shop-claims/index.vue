<template>
  <view class="ce-page">
    <cf-nav :back="true" active="" />

    <view class="ce-container claim-head">
      <text class="claim-head__title">商家认领</text>
    </view>

    <view class="ce-container claim-body">
      <view v-if="!loggedIn" class="ce-card ce-state">
        <text class="ce-state__title">登录后提交认领申请</text>
        <view class="ce-state__action">
          <view class="ce-btn ce-btn--primary ce-btn--sm" @click="goLogin">去登录</view>
        </view>
      </view>

      <template v-else>
        <view class="ce-card claim-form">
          <text class="claim-form__title">申请认领店铺</text>

          <view class="ce-field">
            <text class="ce-field__label">选择已有店铺</text>
            <picker
              mode="selector"
              :range="shopNames"
              :value="shopIndex"
              @change="onShopChange"
            >
              <view class="picker-box">
                <text class="picker-box__text">{{ shopNames[shopIndex] || '暂无可认领店铺' }}</text>
                <cf-icon name="chevronDown" :size="16" color="#6B7280" />
              </view>
            </picker>
          </view>

          <view class="ce-field">
            <text class="ce-field__label">联系方式</text>
            <input
              v-model="form.contact"
              class="ce-input"
              type="text"
              maxlength="100"
              placeholder="手机号 / 微信号 / 邮箱"
            />
          </view>

          <view class="ce-field">
            <text class="ce-field__label">申请人说明</text>
            <textarea
              v-model="form.reason"
              class="ce-textarea"
              maxlength="1000"
              placeholder="说明你与店铺的关系，以及希望维护的店铺信息…"
            />
          </view>

          <view class="claim-form__notice">
            <cf-icon name="info" :size="14" color="#6B7280" />
            <text>认领通过后可维护店铺基础信息，公开状态仍由管理员控制。</text>
          </view>

          <view
            class="ce-btn ce-btn--primary ce-btn--lg ce-btn--block"
            :class="{ 'is-disabled': submitting || !shops.length }"
            @click="onSubmit"
          >{{ submitting ? '提交中…' : '提交认领申请' }}</view>
        </view>

        <view class="claim-section-title">
          <text>我的认领申请</text>
          <text class="cf-num">{{ claims.length }} 条</text>
        </view>

        <view v-if="loading && !claims.length" class="ce-state-plain">
          <text>正在加载我的申请…</text>
        </view>
        <view v-else-if="!claims.length" class="ce-card ce-state">
          <text class="ce-state__title">还没有认领申请</text>
        </view>
        <view v-else class="claim-list">
          <view
            v-for="item in claims"
            :key="item.id"
            class="ce-card claim-item"
            :class="{ 'is-highlight': String(item.id) === highlightClaimId }"
          >
            <view class="claim-item__head">
              <text class="claim-item__shop">{{ item.shop?.name || `店铺 #${item.shopId}` }}</text>
              <text class="ce-tag" :class="statusTagClass(item.status)">{{ statusLabel(item.status) }}</text>
            </view>
            <text class="claim-item__meta cf-num">{{ item.shop?.categoryName || '未分类' }} · {{ item.shop?.location || '未填写位置' }}</text>
            <text class="claim-item__line">联系方式：{{ item.contact }}</text>
            <text class="claim-item__line">申请说明：{{ item.reason }}</text>
            <view v-if="item.reviewNote" class="claim-item__review">
              <text>审核说明：{{ item.reviewNote }}</text>
              <text v-if="item.reviewedAt" class="cf-num">{{ formatTime(item.reviewedAt) }}</text>
            </view>
            <view v-if="item.status === 'approved'" class="claim-item__actions">
              <view class="ce-btn ce-btn--primary ce-btn--sm" @click="goManage(item.shopId)">
                <cf-icon name="edit" :size="13" color="#FFFFFF" />
                <text>维护店铺信息</text>
              </view>
            </view>
          </view>
        </view>
      </template>
    </view>
  </view>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import { fetchAllShops } from '../../api/shop.js'
import { createShopClaim, fetchMyShopClaims } from '../../api/social.js'
import { hasSession } from '../../utils/session.js'
import { getCurrentPageUrl, requireLogin } from '../../utils/auth-guard.js'

const loggedIn = ref(false)
const loading = ref(false)
const submitting = ref(false)
const shops = ref([])
const shopNames = ref([])
const shopIndex = ref(0)
const preferredShopId = ref('')
const highlightClaimId = ref('')
const claims = ref([])
const form = reactive({ contact: '', reason: '' })

onLoad((options) => {
  preferredShopId.value = options && options.shopId ? decodeURIComponent(String(options.shopId)) : ''
  highlightClaimId.value = options && options.claimId ? decodeURIComponent(String(options.claimId)) : ''
})

onShow(async () => {
  loggedIn.value = hasSession()
  if (!loggedIn.value) return
  await loadShops()
  await loadClaims()
})

async function loadShops() {
  try {
    const data = await fetchAllShops()
    shops.value = Array.isArray(data?.list) ? data.list : []
  } catch (error) {
    shops.value = []
  }
  shopNames.value = shops.value.map((item) => item.name)
  if (preferredShopId.value) {
    const idx = shops.value.findIndex((item) => String(item.id) === String(preferredShopId.value))
    if (idx >= 0) shopIndex.value = idx
  }
}

async function loadClaims() {
  if (loading.value) return
  loading.value = true
  try {
    const data = await fetchMyShopClaims()
    claims.value = Array.isArray(data?.list) ? data.list : []
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '加载认领申请失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

function onShopChange(event) {
  shopIndex.value = Number(event.detail.value) || 0
}

async function onSubmit() {
  if (submitting.value) return
  if (!hasSession()) {
    requireLogin({ redirect: getCurrentPageUrl() })
    return
  }
  const shop = shops.value[shopIndex.value]
  if (!shop) {
    uni.showToast({ title: '请选择要认领的店铺', icon: 'none' })
    return
  }
  if (!String(form.contact || '').trim()) {
    uni.showToast({ title: '请填写联系方式', icon: 'none' })
    return
  }
  if (!String(form.reason || '').trim()) {
    uni.showToast({ title: '请填写申请人说明', icon: 'none' })
    return
  }
  submitting.value = true
  try {
    // 不传 user_id / applicant_id，由后端按当前登录账号生成
    await createShopClaim({
      shopId: Number(shop.id),
      contact: String(form.contact).trim(),
      reason: String(form.reason).trim()
    })
    form.contact = ''
    form.reason = ''
    uni.showToast({ title: '认领申请已提交，等待管理员审核', icon: 'none' })
    await loadClaims()
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '提交失败，请稍后重试', icon: 'none' })
  } finally {
    submitting.value = false
  }
}

function statusLabel(status) {
  if (status === 'pending') return '待审核'
  if (status === 'approved') return '已通过'
  if (status === 'rejected') return '已驳回'
  if (status === 'revoked') return '已解除'
  return status || '—'
}

function statusTagClass(status) {
  if (status === 'approved') return 'ce-tag--primary'
  if (status === 'rejected' || status === 'revoked') return 'ce-tag--danger'
  return ''
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function goManage(shopId) {
  uni.navigateTo({ url: `/pages/shop-claims/manage?id=${encodeURIComponent(String(shopId))}` })
}

function goLogin() {
  uni.navigateTo({ url: `/pages/login/index?redirect=${encodeURIComponent(getCurrentPageUrl())}` })
}
</script>

<style lang="scss">
@import '../community/community.scss';

.claim-head {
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
    color: $ce-text-2;
  }
}

.claim-body {
  padding-top: 16px;
}

.claim-form {
  padding: 16px;

  &__title {
    display: block;
    font-size: 16px;
    font-weight: 700;
    color: $ce-text;
  }

  &__hint {
    display: block;
    margin: 6px 0 14px;
    font-size: 12px;
    color: $ce-text-2;
  }

  &__notice {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 4px 0 16px;
    padding: 10px 12px;
    border: 1px solid $ce-border;
    border-radius: $ce-radius-sm;
    background: #f9fafb;
    font-size: 12px;
    line-height: 1.6;
    color: $ce-text-2;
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
    font-size: 14px;
    color: $ce-text;
  }
}

.claim-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 20px 2px 10px;
  font-size: 14px;
  font-weight: 600;
  color: $ce-text;
}

.claim-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.claim-item {
  padding: 14px;

  &.is-highlight {
    box-shadow: 0 0 0 1px rgba(181, 70, 44, 0.28), $cf-shadow-inner;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  &__shop {
    font-size: 15px;
    font-weight: 600;
    color: $ce-text;
  }

  &__meta {
    display: block;
    margin-top: 4px;
    font-size: 11px;
    color: $ce-text-3;
  }

  &__line {
    display: block;
    margin-top: 6px;
    font-size: 13px;
    line-height: 1.6;
    color: $ce-text-2;
    word-break: break-word;
  }

  &__review {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-top: 10px;
    padding: 8px 10px;
    border-radius: $ce-radius-sm;
    background: #f9fafb;
    font-size: 12px;
    color: $ce-text-2;
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 12px;
  }
}
</style>
