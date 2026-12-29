<template>
  <div class="login-page">
    <div class="login-grid">
      <section class="login-hero">
        <div class="login-brand">
          <span class="login-brand__mark">
            <AppIcon name="sparkles" :size="18" />
          </span>
          <span class="login-brand__text">
            <strong>校园食集</strong>
            <small>CAMPUS EATS · ADMIN CONSOLE · v0.9.0</small>
          </span>
        </div>

        <div class="login-hero__copy">
          <span class="eyebrow">CAMPUS EATS</span>
          <h1>把校园里的每一餐，<br />管理得井井有条。</h1>
          <p>
            统一维护店铺、分类与菜品，上架后同步到用户端。暖纸白与陶土红的编辑台，
            让每一次内容更新都清晰、克制、可追溯。
          </p>
        </div>

        <div class="login-hero__visual" aria-hidden="true">
          <div class="plate">
            <div class="plate__ring" />
            <div class="plate__core">
              <AppIcon name="sparkles" :size="26" />
            </div>
            <span class="plate__dot plate__dot--clay" />
            <span class="plate__dot plate__dot--olive" />
          </div>
          <div class="hero-note hero-note--top">
            <span class="hero-note__k">公开接口</span>
            <span class="hero-note__v">仅返回已上架店铺</span>
          </div>
          <div class="hero-note hero-note--bottom">
            <span class="hero-note__k">管理接口</span>
            <span class="hero-note__v">Supabase Auth · 角色校验</span>
          </div>
        </div>

        <div class="login-hero__foot">
          <span>暖调杂志编辑风</span>
          <i />
          <span>Ant Design 交互规范</span>
          <i />
          <span>测试版，仅供管理员使用</span>
        </div>
      </section>

      <section class="login-card panel">
        <div class="login-card__inner panel__inner">
          <span class="eyebrow">SIGN IN</span>
          <h2 class="login-card__title">管理员登录</h2>
          <p class="login-card__desc">使用 Supabase Auth 邮箱与密码登录；仅 profiles.role 为 admin / super_admin 的账号可进入。</p>

          <el-form
            ref="formRef"
            :model="form"
            :rules="rules"
            label-position="top"
            size="large"
            class="login-form"
          >
            <el-form-item label="管理员邮箱" prop="email">
              <el-input
                v-model="form.email"
                placeholder="请输入管理员邮箱"
                autocomplete="username"
                clearable
              >
                <template #prefix>
                  <AppIcon name="user" :size="16" />
                </template>
              </el-input>
            </el-form-item>

            <el-form-item label="密码" prop="password">
              <el-input
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                placeholder="请输入密码"
                autocomplete="current-password"
                @keyup.enter="onSubmit"
              >
                <template #prefix>
                  <AppIcon name="lock" :size="16" />
                </template>
                <template #suffix>
                  <button
                    type="button"
                    class="pw-toggle"
                    :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                    @click="showPassword = !showPassword"
                  >
                    <AppIcon :name="showPassword ? 'eyeOff' : 'eye'" :size="16" />
                  </button>
                </template>
              </el-input>
            </el-form-item>

            <CfButton
              class="login-submit"
              label="登录管理后台"
              icon="chevronRight"
              variant="primary"
              :loading="loading"
              @click="onSubmit"
            />
          </el-form>

          <div class="login-card__hint">
            <AppIcon name="shield" :size="15" />
            <span>账号由 Supabase Auth 管理，不开放管理员注册；管理员角色仅由数据库 profiles.role 配置，管理接口会在后端再次校验角色。</span>
          </div>

          <a class="login-card__switch" :href="userAppUrl">
            <AppIcon name="shop" :size="15" />
            <span>普通用户请前往用户端首页</span>
            <AppIcon name="chevronRight" :size="14" />
          </a>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import { useAuthStore } from '../store/auth.js'
import { resolveUserAppUrl } from '../utils/userApp.js'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const formRef = ref()
const loading = ref(false)
const showPassword = ref(false)
const form = reactive({ email: '', password: '' })
const userAppUrl = resolveUserAppUrl()

const rules = {
  email: [
    { required: true, message: '请输入管理员邮箱', trigger: 'blur' },
    { type: 'email', message: '请输入正确的邮箱地址', trigger: 'blur' }
  ],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

async function onSubmit() {
  if (loading.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  loading.value = true
  try {
    const data = await auth.login({ email: form.email.trim(), password: form.password })
    const role = data?.user?.role
    if (role !== 'admin' && role !== 'super_admin') {
      ElMessage.warning('该账号为普通用户，无法进入管理后台，正在前往用户端')
      await auth.logout()
      const target = resolveUserAppUrl()
      if (target) {
        setTimeout(() => {
          window.location.href = target
        }, 600)
      }
      return
    }
    ElMessage.success('登录成功，欢迎回来')
    const redirect = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
      ? route.query.redirect
      : '/dashboard'
    router.replace(redirect)
  } catch {
    // 错误提示由请求拦截器统一处理
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 24px;
}

.login-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
  gap: 56px;
  align-items: center;
  width: min(1180px, 100%);
}

.login-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 42px;
}

.login-brand__mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--cf-clay);
  color: #fffdf8;
}

.login-brand__text {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}

.login-brand__text strong {
  font-family: var(--cf-font-serif);
  font-size: 18px;
}

.login-brand__text small {
  font-size: 10px;
  letter-spacing: 0.18em;
  color: var(--cf-ink-3);
}

.login-hero__copy h1 {
  font-size: clamp(38px, 4.2vw, 58px);
  line-height: 1.22;
  margin: 14px 0 20px;
  letter-spacing: -0.02em;
}

.login-hero__copy p {
  margin: 0;
  max-width: 470px;
  font-size: 15px;
  line-height: 1.85;
  color: var(--cf-ink-2);
}

.login-hero__visual {
  position: relative;
  width: 300px;
  height: 250px;
  margin: 46px 0 36px 22px;
}

.plate {
  position: absolute;
  left: 30px;
  top: 6px;
  width: 224px;
  height: 224px;
  border-radius: 50%;
  background: var(--cf-paper-2);
  border: 1px solid var(--cf-line);
  box-shadow: inset 0 0 0 10px rgba(255, 253, 248, 0.55), var(--cf-shadow-soft);
  display: flex;
  align-items: center;
  justify-content: center;
}

.plate__ring {
  position: absolute;
  inset: 26px;
  border-radius: 50%;
  border: 1.5px solid var(--cf-clay);
  opacity: 0.8;
}

.plate__core {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 86px;
  height: 86px;
  border-radius: 50%;
  background: var(--cf-card);
  border: 1px solid var(--cf-line);
  color: var(--cf-clay);
}

.plate__dot {
  position: absolute;
  border-radius: 50%;
}

.plate__dot--clay {
  width: 14px;
  height: 14px;
  right: 24px;
  top: 62px;
  background: var(--cf-clay);
}

.plate__dot--olive {
  width: 9px;
  height: 9px;
  left: 38px;
  bottom: 46px;
  background: var(--cf-olive);
}

.hero-note {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 11px 16px;
  border-radius: 16px;
  background: rgba(255, 253, 248, 0.86);
  border: 1px solid var(--cf-line);
  box-shadow: var(--cf-shadow-soft);
  backdrop-filter: blur(8px);
}

.hero-note--top {
  right: -8px;
  top: 10px;
}

.hero-note--bottom {
  left: -14px;
  bottom: 4px;
}

.hero-note__k {
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--cf-ink-3);
}

.hero-note__v {
  font-size: 13px;
  font-weight: 500;
  color: var(--cf-ink);
}

.login-hero__foot {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--cf-ink-3);
}

.login-hero__foot i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--cf-ink-4);
}

.login-card {
  width: 100%;
  max-width: 470px;
  justify-self: end;
}

.login-card__inner {
  padding: 34px 34px 30px;
}

.login-card__title {
  font-size: 28px;
  margin: 12px 0 8px;
}

.login-card__desc {
  margin: 0 0 26px;
  color: var(--cf-ink-2);
  font-size: 13px;
}

.login-form :deep(.el-form-item) {
  margin-bottom: 20px;
}

.login-form :deep(.el-input__wrapper) {
  height: 46px;
  border-radius: 14px;
  padding-left: 14px;
}

.pw-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 0;
  background: transparent;
  color: var(--cf-ink-3);
  cursor: pointer;
}

.pw-toggle:hover {
  color: var(--cf-clay);
}

.login-submit {
  width: 100%;
  height: 48px;
  margin-top: 6px;
  justify-content: space-between;
  padding: 0 8px 0 22px;
  font-size: 15px;
}

.login-card__hint {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px solid var(--cf-line);
  font-size: 12px;
  line-height: 1.7;
  color: var(--cf-ink-3);
}

.login-card__switch {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  font-size: 12px;
  color: var(--cf-clay);
  text-decoration: none;
}

.login-card__switch:hover {
  text-decoration: underline;
}

@media (max-width: 960px) {
  .login-grid {
    grid-template-columns: 1fr;
    gap: 32px;
  }

  .login-hero__visual,
  .login-hero__foot {
    display: none;
  }

  .login-brand {
    margin-bottom: 26px;
  }

  .login-hero__copy h1 {
    font-size: 34px;
    margin-bottom: 14px;
  }

  .login-card {
    max-width: 100%;
    justify-self: stretch;
  }
}
</style>
