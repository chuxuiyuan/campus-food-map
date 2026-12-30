<template>
  <view class="page-login">
    <cf-nav :back="canBack" />

    <view class="cf-container login-hero">
      <text class="login-hero__title">登录</text>
    </view>

    <view class="cf-container login-body">
      <view class="cf-bezel login-card">
        <view class="cf-bezel__inner login-card__inner">
          <view class="cf-field">
            <text class="cf-field__label">邮箱</text>
            <input
              class="cf-input"
              v-model="form.email"
              type="text"
              placeholder="name@campus.edu"
              maxlength="120"
              confirm-type="next"
            />
            <text v-if="errors.email" class="cf-field__error">{{ errors.email }}</text>
          </view>

          <view class="cf-field">
            <text class="cf-field__label">密码</text>
            <input
              class="cf-input"
              v-model="form.password"
              :password="true"
              placeholder="请输入登录密码"
              maxlength="64"
              confirm-type="done"
              @confirm="onSubmit"
            />
            <text v-if="errors.password" class="cf-field__error">{{ errors.password }}</text>
          </view>

          <cf-button
            class="login-submit"
            :label="submitting ? '登录中…' : '登录'"
            icon="check"
            variant="primary"
            size="lg"
            block
            :disabled="submitting"
            @tap="onSubmit"
          />

          <view class="login-links">
            <text class="login-links__text">还没有账号？</text>
            <text class="login-links__action" @click="goRegister">立即注册</text>
          </view>

          <view class="login-guest" @click="goGuest">
            <text class="login-guest__text">先以游客身份逛逛</text>
            <cf-icon name="arrowRight" :size="14" color="var(--cf-ink-3)" />
          </view>
        </view>
      </view>

      <view class="login-notes">
        <view class="login-note">
          <cf-icon name="info" :size="15" color="var(--cf-clay)" />
          <text>账号与密码由 Supabase Auth 管理，退出登录会同时撤销云端会话。</text>
        </view>
        <view class="login-note">
          <cf-icon name="info" :size="15" color="var(--cf-clay)" />
          <text>管理员账号与普通用户使用同一登录入口，管理员角色由数据库单独授权，不开放管理员注册。</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfButton from '../../components/cf-button/cf-button.vue'
import { loginUser } from '../../utils/auth.js'
import { syncFavoritesFromCloud } from '../../utils/favorites.js'
import { hasSession } from '../../utils/session.js'
import { getLayoutChoice, preferredLayout, setLayoutChoice } from '../../utils/layout-mode.js'
import {
  clearAuthGuardState,
  clearLoginRedirect,
  getLoginRedirect,
  setLoginRedirect
} from '../../utils/auth-guard.js'

const form = reactive({ email: '', password: '' })
const errors = reactive({})
const submitting = ref(false)
const redirect = ref('')
const canBack = ref(false)
const fromPc = ref(false)
let redirecting = false

/** 登录成功后的落地页：电脑版进 /pc 首页，手机版进首页 */
function layoutHome() {
  return getLayoutChoice() === 'pc' ? '/pages/pc/index' : '/pages/index/index'
}

onLoad((options) => {
  canBack.value = getCurrentPages().length > 1
  if (options && options.from === 'pc') {
    fromPc.value = true
    setLayoutChoice('pc')
  }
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
  // 根路径分流：未从电脑版入口进入时，宽屏 / 已选择电脑版直接进入电脑版
  if (!fromPc.value && !hasSession() && preferredLayout() === 'pc') {
    uni.reLaunch({ url: '/pages/pc/index' })
  }
})

onShow(() => {
  // 已登录用户直接进入首页（登录页是应用首页）
  if (hasSession() && !submitting.value && !redirecting) {
    redirecting = true
    syncFavoritesFromCloud().catch(() => {})
    uni.reLaunch({ url: layoutHome() })
  }
})

function validate() {
  Object.keys(errors).forEach((key) => delete errors[key])
  const email = String(form.email || '').trim()
  if (!email) errors.email = '请输入邮箱'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = '请输入正确的邮箱地址'
  if (!form.password) errors.password = '请输入密码'
  return Object.keys(errors).length === 0
}

async function onSubmit() {
  if (submitting.value) return
  if (!validate()) {
    uni.showToast({ title: '请检查邮箱与密码', icon: 'none' })
    return
  }
  submitting.value = true
  try {
    await loginUser(form.email, form.password)
    syncFavoritesFromCloud().catch(() => {})
    uni.showToast({ title: '登录成功', icon: 'none' })
    const target = redirect.value || getLoginRedirect()
    clearLoginRedirect()
    setTimeout(() => {
      if (target) {
        // 返回登录前页面，由目标页 onShow 继续执行待续操作
        uni.redirectTo({ url: target })
        return
      }
      uni.reLaunch({ url: layoutHome() })
    }, 300)
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '登录失败，请稍后重试', icon: 'none' })
  } finally {
    submitting.value = false
  }
}

function goRegister() {
  const query = redirect.value ? `?redirect=${encodeURIComponent(redirect.value)}` : ''
  uni.navigateTo({ url: `/pages/register/index${query}` })
}

function goGuest() {
  clearAuthGuardState()
  uni.reLaunch({ url: layoutHome() })
}
</script>

<style lang="scss">
@import '../../uni.scss';

.page-login {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 88px);
  padding-bottom: 72px;
}

.login-hero {
  padding-top: 16px;

  &__title {
    display: block;
    @include cf-serif;
    font-size: 24px;
    color: var(--cf-ink);
  }

  &__desc {
    display: block;
    max-width: 34em;
  }
}

.login-body {
  margin-top: 28px;
}

.login-card {
  max-width: 520px;

  &__inner {
    padding: 24px 22px;
  }
}

.login-submit {
  margin-top: 4px;
}

.login-links {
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

.login-guest {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 44px;
  margin-top: 16px;
  border-top: 1px solid var(--cf-hairline);
  font-size: 13px;
  color: var(--cf-ink-3);

  &__text {
    color: var(--cf-ink-2);
  }
}

.login-notes {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 22px;
  padding: 0 4px;
}

.login-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--cf-ink-3);
}

@media (min-width: 768px) {
  .login-card__inner {
    padding: 32px 30px;
  }
}
</style>
