<template>
  <div class="admin-info-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">ADMIN PROFILE</div>
        <h1>管理员信息</h1>
        <p>当前登录账号来自 Supabase Auth，管理员角色由 profiles.role 配置；所有管理接口仍会由后端再次校验角色。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新资料" icon="refresh" variant="ghost" :loading="loading" @click="loadProfile" />
        <CfButton label="切换到用户端" icon="chevronRight" variant="primary" @click="openUserApp" />
      </div>
    </div>

    <div class="info-grid">
      <section class="panel info-card">
        <div class="panel__inner">
          <div class="info-identity">
            <div class="info-avatar">
              <span>{{ initial }}</span>
            </div>
            <div class="info-identity__text">
              <h2>{{ admin?.nickname || '未设置昵称' }}</h2>
              <p>{{ admin?.email || '—' }}</p>
              <span class="info-role" :class="isSuperAdmin ? 'is-super' : 'is-admin'">{{ roleLabel }}</span>
            </div>
          </div>

          <dl class="info-list">
            <div class="info-row">
              <dt>账号 ID</dt>
              <dd class="num">{{ admin?.id || '—' }}</dd>
            </div>
            <div class="info-row">
              <dt>邮箱</dt>
              <dd>{{ admin?.email || '—' }}</dd>
            </div>
            <div class="info-row">
              <dt>昵称</dt>
              <dd>{{ admin?.nickname || '未设置' }}</dd>
            </div>
            <div class="info-row">
              <dt>角色</dt>
              <dd>{{ roleLabel }}（{{ admin?.role || '—' }}）</dd>
            </div>
            <div class="info-row">
              <dt>创建时间</dt>
              <dd class="num">{{ formatTime(admin?.createdAt) }}</dd>
            </div>
            <div class="info-row">
              <dt>最近更新</dt>
              <dd class="num">{{ formatTime(admin?.updatedAt) }}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section class="panel info-actions">
        <div class="panel__inner">
          <span class="eyebrow">ACTIONS</span>
          <h2>账号操作</h2>
          <p class="info-actions__desc">管理员不开放注册；如需新增管理员，请在 Supabase Auth 创建账号后执行 SQL 配置 profiles.role。</p>

          <div class="action-list">
            <button type="button" class="action-item" @click="openUserApp">
              <span class="action-item__icon"><AppIcon name="shop" :size="17" /></span>
              <span class="action-item__text">
                <strong>切换到用户端</strong>
                <small>在新窗口打开校园食集用户端首页</small>
              </span>
              <AppIcon name="chevronRight" :size="16" />
            </button>

            <button type="button" class="action-item" @click="router.push('/password')">
              <span class="action-item__icon"><AppIcon name="lock" :size="17" /></span>
              <span class="action-item__text">
                <strong>修改密码</strong>
                <small>通过 Supabase Auth 更新登录密码</small>
              </span>
              <AppIcon name="chevronRight" :size="16" />
            </button>

            <button type="button" class="action-item action-item--danger" @click="onLogout">
              <span class="action-item__icon"><AppIcon name="logout" :size="17" /></span>
              <span class="action-item__text">
                <strong>退出登录</strong>
                <small>撤销 Supabase 云端会话并返回登录页</small>
              </span>
              <AppIcon name="chevronRight" :size="16" />
            </button>
          </div>

          <p class="info-actions__hint">
            角色配置 SQL：<code>UPDATE profiles SET role = 'admin' WHERE id = '&lt;auth user uuid&gt;';</code>
          </p>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import { useAuthStore } from '../store/auth.js'
import { resolveUserAppUrl } from '../utils/userApp.js'

const auth = useAuthStore()
const router = useRouter()
const loading = ref(false)
const admin = computed(() => auth.admin)

const isSuperAdmin = computed(() => admin.value?.role === 'super_admin')
const roleLabel = computed(() => (isSuperAdmin.value ? '超级管理员' : admin.value?.role === 'admin' ? '管理员' : '非管理员'))
const initial = computed(() => {
  const text = String(admin.value?.nickname || admin.value?.email || '管').trim()
  return text.slice(0, 1).toUpperCase()
})

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function loadProfile() {
  if (loading.value) return
  loading.value = true
  try {
    await auth.fetchProfile()
  } catch {
    // 错误提示由请求拦截器或路由守卫统一处理
  } finally {
    loading.value = false
  }
}

function openUserApp() {
  const target = resolveUserAppUrl()
  window.open(target, '_blank', 'noopener,noreferrer')
}

async function onLogout() {
  try {
    await ElMessageBox.confirm('确定要退出管理后台吗？', '退出登录', {
      confirmButtonText: '退出',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }
  await auth.logout()
  ElMessage.success('已退出登录')
  router.replace('/login')
}

onMounted(() => {
  if (!auth.admin) loadProfile()
})
</script>

<style scoped>
.info-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
  gap: 20px;
  margin-top: 22px;
}

.info-card :deep(.panel__inner),
.info-actions :deep(.panel__inner) {
  padding: 24px;
}

.info-identity {
  display: flex;
  align-items: center;
  gap: 16px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--cf-line);
}

.info-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 58px;
  height: 58px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--cf-clay);
  color: #fffdf8;
  font-family: var(--cf-font-serif);
  font-size: 24px;
  font-weight: 600;
}

.info-identity__text h2 {
  margin: 0;
  font-family: var(--cf-font-serif);
  font-size: 22px;
  color: var(--cf-ink);
}

.info-identity__text p {
  margin: 4px 0 8px;
  font-size: 13px;
  color: var(--cf-ink-2);
  word-break: break-all;
}

.info-role {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
}

.info-role.is-admin {
  background: var(--cf-olive-soft, rgba(95, 107, 58, 0.12));
  color: var(--cf-olive);
}

.info-role.is-super {
  background: var(--cf-clay-soft, rgba(181, 70, 44, 0.12));
  color: var(--cf-clay);
}

.info-list {
  margin: 18px 0 0;
}

.info-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid var(--cf-line);
  font-size: 13px;
}

.info-row:last-child {
  border-bottom: none;
}

.info-row dt {
  flex-shrink: 0;
  color: var(--cf-ink-3);
}

.info-row dd {
  margin: 0;
  color: var(--cf-ink);
  text-align: right;
  word-break: break-all;
}

.info-actions h2 {
  margin: 8px 0 8px;
  font-family: var(--cf-font-serif);
  font-size: 20px;
  color: var(--cf-ink);
}

.info-actions__desc {
  margin: 0 0 18px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--cf-ink-2);
}

.action-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.action-item {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  border: 1px solid var(--cf-line);
  border-radius: 16px;
  background: var(--cf-surface);
  color: var(--cf-ink-2);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.2s ease, background-color 0.2s ease;
}

.action-item:hover {
  border-color: var(--cf-line-strong);
  background: var(--cf-paper);
}

.action-item__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--cf-paper-deep);
}

.action-item__text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.action-item__text strong {
  font-size: 13px;
  font-weight: 600;
  color: var(--cf-ink);
}

.action-item__text small {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.action-item--danger {
  border-color: rgba(142, 42, 32, 0.25);
}

.action-item--danger strong,
.action-item--danger .action-item__icon {
  color: var(--cf-danger);
}

.info-actions__hint {
  margin: 18px 0 0;
  padding-top: 14px;
  border-top: 1px solid var(--cf-line);
  font-size: 12px;
  line-height: 1.7;
  color: var(--cf-ink-3);
  word-break: break-all;
}

.info-actions__hint code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--cf-ink-2);
}

@media (max-width: 960px) {
  .info-grid {
    grid-template-columns: 1fr;
  }
}
</style>
