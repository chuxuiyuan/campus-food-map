<template>
  <view class="page-register">
    <cf-nav :back="true" />

    <view class="cf-container register-hero">
      <text class="cf-eyebrow">CREATE ACCOUNT · 注册</text>
      <text class="cf-display register-hero__title">注册一个校园食集账号</text>
      <text class="cf-lead register-hero__desc">
        使用邮箱与密码注册普通用户账号；注册后可上传店铺、查看审核进度，并让收藏在多台设备之间同步。
      </text>
    </view>

    <view class="cf-container register-body">
      <view class="cf-bezel register-card">
        <view class="cf-bezel__inner register-card__inner">
          <view class="cf-field">
            <text class="cf-field__label">昵称（选填）</text>
            <input
              class="cf-input"
              v-model="form.nickname"
              type="text"
              placeholder="如：爱吃面的同学（不填默认使用邮箱前缀）"
              maxlength="20"
            />
            <text v-if="errors.nickname" class="cf-field__error">{{ errors.nickname }}</text>
            <text v-else class="cf-field__hint">昵称会显示在你的帖子和评论中，注册后也可以随时在个人中心修改。</text>
          </view>

          <view class="cf-field">
            <text class="cf-field__label">邮箱 *</text>
            <input
              class="cf-input"
              v-model="form.email"
              type="text"
              placeholder="name@campus.edu"
              maxlength="120"
            />
            <text v-if="errors.email" class="cf-field__error">{{ errors.email }}</text>
          </view>

          <view class="cf-field">
            <text class="cf-field__label">密码 *</text>
            <input
              class="cf-input"
              v-model="form.password"
              :password="true"
              placeholder="8–64 位，同时包含字母与数字"
              maxlength="64"
            />
            <text v-if="errors.password" class="cf-field__error">{{ errors.password }}</text>
            <text v-else class="cf-field__hint">密码由 Supabase Auth 加密保存，我们不会看到你的密码。</text>
          </view>

          <view class="cf-field">
            <text class="cf-field__label">确认密码 *</text>
            <input
              class="cf-input"
              v-model="form.confirmPassword"
              :password="true"
              placeholder="再次输入密码"
              maxlength="64"
              confirm-type="done"
              @confirm="onSubmit"
            />
            <text v-if="errors.confirmPassword" class="cf-field__error">{{ errors.confirmPassword }}</text>
          </view>

          <cf-button
            class="register-submit"
            :label="submitting ? '注册中…' : '注册并登录'"
            icon="check"
            variant="primary"
            size="lg"
            block
            :disabled="submitting"
            @tap="onSubmit"
          />

          <view class="register-links">
            <text class="register-links__text">已有账号？</text>
            <text class="register-links__action" @click="goLogin">直接登录</text>
          </view>
        </view>
      </view>

      <view class="register-notes">
        <view class="register-note">
          <cf-icon name="info" :size="15" color="var(--cf-clay)" />
          <text>注册账号默认为普通用户（role=user）；管理员不开放注册，需要由数据库单独授权。</text>
        </view>
        <view class="register-note">
          <cf-icon name="info" :size="15" color="var(--cf-clay)" />
          <text>如果站点开启了邮箱验证，注册后需要前往邮箱完成验证再登录。</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfButton from '../../components/cf-button/cf-button.vue'
import { registerUser } from '../../utils/auth.js'
import { syncFavoritesFromCloud } from '../../utils/favorites.js'
import { clearLoginRedirect, getLoginRedirect, setLoginRedirect } from '../../utils/auth-guard.js'

const form = reactive({ nickname: '', email: '', password: '', confirmPassword: '' })
const errors = reactive({})
const submitting = ref(false)
const redirect = ref('')

onLoad((options) => {
  if (options && options.redirect) {
    try {
      redirect.value = decodeURIComponent(String(options.redirect))
      setLoginRedirect(redirect.value)
    } catch (e) {
      redirect.value = ''
    }
  } else {
    redirect.value = getLoginRedirect()
  }
})

function validate() {
  Object.keys(errors).forEach((key) => delete errors[key])
  const nickname = String(form.nickname || '').trim()
  const email = String(form.email || '').trim()
  if (nickname.length > 20) errors.nickname = '昵称最多 20 个字符'
  if (!email) errors.email = '请输入邮箱'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = '请输入正确的邮箱地址'
  if (!form.password) errors.password = '请输入密码'
  else if (!/^(?=.*[A-Za-z])(?=.*\d).{8,64}$/.test(form.password)) {
    errors.password = '密码需 8–64 位，且同时包含字母与数字'
  }
  if (!form.confirmPassword) errors.confirmPassword = '请再次输入密码'
  else if (form.confirmPassword !== form.password) errors.confirmPassword = '两次输入的密码不一致'
  return Object.keys(errors).length === 0
}

async function onSubmit() {
  if (submitting.value) return
  if (!validate()) {
    uni.showToast({ title: '请检查注册信息', icon: 'none' })
    return
  }
  submitting.value = true
  try {
    const data = await registerUser({
      email: form.email,
      password: form.password,
      nickname: form.nickname
    })
    if (data.requiresEmailConfirmation) {
      uni.showModal({
        title: '注册成功',
        content: (data.message || '请前往邮箱完成验证后登录') + '。验证完成后回到登录页登录即可。',
        showCancel: false,
        confirmText: '去登录',
        success: () => {
          const query = redirect.value ? `?redirect=${encodeURIComponent(redirect.value)}` : ''
          uni.redirectTo({ url: `/pages/login/index${query}` })
        }
      })
      return
    }
    syncFavoritesFromCloud().catch(() => {})
    uni.showToast({ title: '注册成功，已自动登录', icon: 'none' })
    const target = redirect.value || getLoginRedirect()
    clearLoginRedirect()
    setTimeout(() => {
      if (target) {
        uni.redirectTo({ url: target })
        return
      }
      uni.reLaunch({ url: '/pages/index/index' })
    }, 350)
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '注册失败，请稍后重试', icon: 'none' })
  } finally {
    submitting.value = false
  }
}

function goLogin() {
  const query = redirect.value ? `?redirect=${encodeURIComponent(redirect.value)}` : ''
  uni.redirectTo({ url: `/pages/login/index${query}` })
}
</script>

<style lang="scss">
@import '../../uni.scss';

.page-register {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 88px);
  padding-bottom: 72px;
}

.register-hero {
  padding-top: 16px;

  &__title {
    display: block;
    margin: 12px 0;
  }

  &__desc {
    display: block;
    max-width: 34em;
  }
}

.register-body {
  margin-top: 28px;
}

.register-card {
  max-width: 520px;

  &__inner {
    padding: 24px 22px;
  }
}

.register-links {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-top: 20px;
  font-size: 13px;

  &__text {
    color: var(--cf-ink-3);
  }

  &__action {
    color: var(--cf-clay);
    font-weight: 500;
  }
}

.register-notes {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 22px;
  padding: 0 4px;
}

.register-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--cf-ink-3);
}

@media (min-width: 768px) {
  .register-card__inner {
    padding: 32px 30px;
  }
}
</style>
