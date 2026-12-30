<template>
  <div class="admin-shell">
    <header class="island-wrap">
      <div class="island">
        <router-link to="/dashboard" class="island__brand">
          <span class="island__mark">
            <AppIcon name="sparkles" :size="17" />
          </span>
          <span class="island__brand-text">
            <strong>校园食集</strong>
            <small>CAMPUS EATS · ADMIN</small>
          </span>
        </router-link>

        <nav ref="navRef" class="island__nav" aria-label="管理后台导航">
          <router-link
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            class="island__link"
            :class="{ 'is-active': activeNav === item.key }"
          >
            <AppIcon :name="item.icon" :size="15" />
            <span>{{ item.label }}</span>
          </router-link>
        </nav>

        <div class="island__user">
          <router-link to="/admin-info" class="island__user-name" title="管理员信息">
            <AppIcon name="user" :size="15" />
            <span>{{ auth.admin?.nickname || auth.admin?.email || '管理员' }}</span>
          </router-link>
          <a class="island__switch" :href="userAppUrl" target="_blank" rel="noopener noreferrer">
            <AppIcon name="shop" :size="15" />
            <span>用户端</span>
          </a>
          <button class="island__logout" type="button" @click="onLogout">
            <AppIcon name="logout" :size="15" />
            <span>退出</span>
          </button>
        </div>

        <button
          class="island__burger"
          :class="{ 'is-open': menuOpen }"
          type="button"
          :aria-label="menuOpen ? '关闭菜单' : '打开菜单'"
          @click="menuOpen = !menuOpen"
        >
          <span class="island__burger-line" />
          <span class="island__burger-line" />
        </button>
      </div>
    </header>

    <!-- 移动端全屏毛玻璃菜单：错落入场 -->
    <div class="admin-menu" :class="{ 'is-open': menuOpen }" @click.self="menuOpen = false">
      <div class="admin-menu__panel">
        <div class="admin-menu__head">
          <span class="eyebrow">CAMPUS EATS · ADMIN</span>
          <p>校园食集 · 编辑工作台</p>
        </div>

        <nav class="admin-menu__list" aria-label="移动端管理导航">
          <router-link
            v-for="(item, index) in navItems"
            :key="`menu-${item.to}`"
            :to="item.to"
            class="admin-menu__item"
            :class="{ 'is-active': activeNav === item.key }"
            :style="{ '--stagger': `${index * 42}ms` }"
            @click="menuOpen = false"
          >
            <span class="admin-menu__index num">{{ String(index + 1).padStart(2, '0') }}</span>
            <AppIcon :name="item.icon" :size="18" />
            <span class="admin-menu__label">{{ item.label }}</span>
            <AppIcon name="chevronRight" :size="16" />
          </router-link>
        </nav>

        <div class="admin-menu__footer" :style="{ '--stagger': `${navItems.length * 42}ms` }">
          <router-link to="/admin-info" class="admin-menu__foot-link" @click="menuOpen = false">
            <AppIcon name="user" :size="15" />
            <span>{{ auth.admin?.nickname || auth.admin?.email || '管理员' }}</span>
          </router-link>
          <a class="admin-menu__foot-link" :href="userAppUrl" target="_blank" rel="noopener noreferrer">
            <AppIcon name="shop" :size="15" />
            <span>打开用户端</span>
          </a>
          <button class="admin-menu__foot-link admin-menu__foot-link--danger" type="button" @click="onLogoutFromMenu">
            <AppIcon name="logout" :size="15" />
            <span>退出登录</span>
          </button>
        </div>
      </div>
    </div>

    <main class="admin-main">
      <router-view />
    </main>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import { useAuthStore } from '../store/auth.js'
import { resolveUserAppUrl } from '../utils/userApp.js'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const userAppUrl = resolveUserAppUrl()
const menuOpen = ref(false)
const navRef = ref(null)

const navItems = [
  { key: 'dashboard', to: '/dashboard', label: '数据概览', icon: 'dashboard' },
  { key: 'review', to: '/review', label: '店铺审核', icon: 'shield' },
  { key: 'reviewCenter', to: '/review-center', label: '统一审核中心', icon: 'file' },
  { key: 'shops', to: '/shops', label: '店铺管理', icon: 'shop' },
  { key: 'rankings', to: '/rankings', label: '榜单管理', icon: 'award' },
  { key: 'ratings', to: '/ratings', label: '评分审核', icon: 'star' },
  { key: 'platformRatings', to: '/platform-ratings', label: '平台测评', icon: 'edit' },
  { key: 'notifications', to: '/notifications', label: '公告与通知', icon: 'bell' },
  { key: 'users', to: '/users', label: '用户管理', icon: 'user' },
  { key: 'operationLogs', to: '/operation-logs', label: '操作日志', icon: 'file' },
  { key: 'community', to: '/community', label: '评价与投票', icon: 'chat' },
  { key: 'moderation', to: '/moderation', label: '社区管理', icon: 'file' },
  { key: 'boards', to: '/boards', label: '帖子板块', icon: 'tag' },
  { key: 'pollReports', to: '/poll-reports', label: '投票举报', icon: 'flag' },
  { key: 'messageReports', to: '/message-reports', label: '私信举报', icon: 'chat' },
  { key: 'shopClaims', to: '/shop-claims', label: '商家认领', icon: 'shop' },
  { key: 'follows', to: '/follows', label: '关注关系', icon: 'user' },
  { key: 'categories', to: '/categories', label: '分类管理', icon: 'tag' },
  { key: 'data', to: '/data', label: '数据与备份', icon: 'database' },
  { key: 'adminInfo', to: '/admin-info', label: '管理员信息', icon: 'user' },
  { key: 'password', to: '/password', label: '修改密码', icon: 'lock' }
]

const activeNav = computed(() => (route.name === 'rankingDetail' ? 'rankings' : route.name))

function centerActiveNav() {
  const nav = navRef.value
  if (!nav) return
  const active = nav.querySelector('.island__link.is-active')
  if (!active) return
  nav.scrollLeft = Math.max(0, active.offsetLeft - nav.clientWidth / 2 + active.offsetWidth / 2)
}

watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false
    nextTick(centerActiveNav)
  }
)

onMounted(() => {
  nextTick(centerActiveNav)
})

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
  router.replace('/login')
}

function onLogoutFromMenu() {
  menuOpen.value = false
  onLogout()
}
</script>

<style scoped>
.admin-shell {
  min-height: 100vh;
}

.island-wrap {
  position: fixed;
  top: 18px;
  left: 0;
  right: 0;
  z-index: 50;
  display: flex;
  justify-content: center;
  padding: 0 16px;
  pointer-events: none;
}

.island {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 18px;
  width: min(1180px, 100%);
  padding: 8px 10px 8px 14px;
  border-radius: 999px;
  background: rgba(255, 253, 248, 0.78);
  border: 1px solid var(--cf-line);
  box-shadow: 0 18px 36px -24px rgba(42, 36, 32, 0.35);
  backdrop-filter: blur(20px) saturate(140%);
  -webkit-backdrop-filter: blur(20px) saturate(140%);
}

.island__brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.island__mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--cf-clay);
  color: #fffdf8;
}

.island__brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.island__brand-text strong {
  font-family: var(--cf-font-serif);
  font-size: 15px;
  color: var(--cf-ink);
}

.island__brand-text small {
  font-size: 9px;
  letter-spacing: 0.16em;
  color: var(--cf-ink-3);
}

.island__nav {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
  min-width: 0;
  justify-content: flex-start;
  overflow-x: auto;
  scroll-behavior: smooth;
  padding: 0 12px;
  scrollbar-width: none;
  -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%);
  mask-image: linear-gradient(90deg, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%);
}

.island__nav::-webkit-scrollbar {
  display: none;
}

.island__link {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  color: var(--cf-ink-2);
  white-space: nowrap;
  transition: background-color 0.22s ease, color 0.22s ease;
}

.island__link:hover {
  color: var(--cf-ink);
  background: rgba(239, 231, 216, 0.7);
}

.island__link.is-active {
  background: var(--cf-ink);
  color: #fffdf8;
}

.island__user {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.island__user-name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--cf-ink-2);
  padding-right: 4px;
}

.island__switch {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--cf-line);
  background: var(--cf-surface);
  color: var(--cf-ink-2);
  font-size: 12px;
  white-space: nowrap;
  transition: all 0.2s ease;
}

.island__switch:hover {
  color: var(--cf-clay);
  border-color: var(--cf-clay);
}

.island__logout {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border-radius: 999px;
  border: 1px solid var(--cf-line-strong);
  background: transparent;
  color: var(--cf-ink-2);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.island__logout:hover {
  color: var(--cf-danger);
  border-color: var(--cf-danger);
}

.admin-main {
  max-width: 1280px;
  margin: 0 auto;
  padding: 122px 24px 84px;
}

@media (max-width: 860px) {
  .island-wrap {
    top: 12px;
    padding: 0 12px;
  }

  .island {
    width: 100%;
    max-width: none;
    border-radius: 999px;
    padding: 7px 8px 7px 12px;
    gap: 8px;
  }

  .island__nav,
  .island__user {
    display: none;
  }

  .island__brand-text small {
    display: none;
  }

  .admin-main {
    padding: 96px 16px 64px;
  }
}

/* ── 移动端汉堡：两条细线展开为 X ─────────────────────── */
.island__burger {
  display: none;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 6px;
  width: 40px;
  height: 40px;
  margin-left: auto;
  flex-shrink: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.island__burger:hover {
  background: var(--cf-paper-2);
}

.island__burger-line {
  display: block;
  width: 18px;
  height: 1.5px;
  border-radius: 2px;
  background: var(--cf-ink);
  transform-origin: center;
  transition: transform 0.44s var(--cf-ease), opacity 0.22s ease;
}

.island__burger.is-open .island__burger-line:first-child {
  transform: translateY(3.75px) rotate(45deg);
}

.island__burger.is-open .island__burger-line:last-child {
  transform: translateY(-3.75px) rotate(-45deg);
}

/* ── 全屏毛玻璃菜单 ────────────────────────────────────── */
.admin-menu {
  position: fixed;
  inset: 0;
  z-index: 45;
  opacity: 0;
  pointer-events: none;
  background: rgba(246, 241, 231, 0.86);
  backdrop-filter: blur(30px) saturate(145%);
  -webkit-backdrop-filter: blur(28px) saturate(145%);
  transition: opacity 0.4s var(--cf-ease);
}

.admin-menu.is-open {
  opacity: 1;
  pointer-events: auto;
}

.admin-menu__panel {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 560px;
  min-height: 100%;
  margin: 0 auto;
  padding: 106px 24px 32px;
}

.admin-menu__head .eyebrow {
  color: var(--cf-clay);
}

.admin-menu__head p {
  margin: 8px 0 20px;
  font-family: var(--cf-font-serif);
  font-size: 26px;
  line-height: 1.25;
  color: var(--cf-ink);
}

.admin-menu__list {
  display: flex;
  flex-direction: column;
}

.admin-menu__item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 2px;
  border-bottom: 1px solid var(--cf-line);
  color: var(--cf-ink-2);
  opacity: 0;
  transform: translateY(20px);
  transition: opacity 0.5s var(--cf-ease), transform 0.56s var(--cf-ease), color 0.2s ease;
  transition-delay: var(--stagger, 0ms);
}

.admin-menu.is-open .admin-menu__item {
  opacity: 1;
  transform: translateY(0);
}

.admin-menu__item.is-active {
  color: var(--cf-clay);
}

.admin-menu__item > .app-icon:last-child {
  margin-left: auto;
  color: var(--cf-ink-4);
}

.admin-menu__index {
  width: 22px;
  flex-shrink: 0;
  font-size: 11px;
  color: var(--cf-ink-3);
  letter-spacing: 0.08em;
}

.admin-menu__label {
  flex: 1;
  font-family: var(--cf-font-serif);
  font-size: 22px;
  line-height: 1.25;
  color: inherit;
}

.admin-menu__footer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: auto;
  padding-top: 24px;
  opacity: 0;
  transform: translateY(20px);
  transition: opacity 0.5s var(--cf-ease), transform 0.56s var(--cf-ease);
  transition-delay: var(--stagger, 0ms);
}

.admin-menu.is-open .admin-menu__footer {
  opacity: 1;
  transform: translateY(0);
}

.admin-menu__foot-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 2px;
  border: 0;
  background: transparent;
  color: var(--cf-ink-2);
  font-size: 13px;
  cursor: pointer;
  text-align: left;
}

.admin-menu__foot-link--danger {
  color: var(--cf-danger);
}

@media (min-width: 861px) {
  .admin-menu {
    display: none;
  }
}

@media (max-width: 860px) {
  .island__burger {
    display: inline-flex;
  }
}
</style>
