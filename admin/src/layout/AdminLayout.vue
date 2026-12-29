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

        <nav class="island__nav" aria-label="管理后台导航">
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
      </div>
    </header>

    <main class="admin-main">
      <router-view />
    </main>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import { useAuthStore } from '../store/auth.js'
import { resolveUserAppUrl } from '../utils/userApp.js'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const userAppUrl = resolveUserAppUrl()

const navItems = [
  { key: 'dashboard', to: '/dashboard', label: '数据概览', icon: 'dashboard' },
  { key: 'review', to: '/review', label: '店铺审核', icon: 'shield' },
  { key: 'shops', to: '/shops', label: '店铺管理', icon: 'shop' },
  { key: 'rankings', to: '/rankings', label: '榜单管理', icon: 'award' },
  { key: 'ratings', to: '/ratings', label: '评分审核', icon: 'star' },
  { key: 'platformRatings', to: '/platform-ratings', label: '平台测评', icon: 'edit' },
  { key: 'users', to: '/users', label: '用户管理', icon: 'user' },
  { key: 'operationLogs', to: '/operation-logs', label: '操作日志', icon: 'file' },
  { key: 'community', to: '/community', label: '评价与投票', icon: 'chat' },
  { key: 'moderation', to: '/moderation', label: '社区管理', icon: 'file' },
  { key: 'messageReports', to: '/message-reports', label: '私信举报', icon: 'chat' },
  { key: 'shopClaims', to: '/shop-claims', label: '商家认领', icon: 'shop' },
  { key: 'follows', to: '/follows', label: '关注关系', icon: 'user' },
  { key: 'categories', to: '/categories', label: '分类管理', icon: 'tag' },
  { key: 'data', to: '/data', label: '数据与备份', icon: 'database' },
  { key: 'adminInfo', to: '/admin-info', label: '管理员信息', icon: 'user' },
  { key: 'password', to: '/password', label: '修改密码', icon: 'lock' }
]

const activeNav = computed(() => (route.name === 'rankingDetail' ? 'rankings' : route.name))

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
  justify-content: center;
  overflow-x: auto;
  scrollbar-width: none;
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
  max-width: 1200px;
  margin: 0 auto;
  padding: 122px 24px 84px;
}

@media (max-width: 860px) {
  .island {
    flex-wrap: wrap;
    border-radius: 26px;
    padding: 10px 12px;
    gap: 10px;
  }

  .island__nav {
    order: 3;
    flex-basis: 100%;
    justify-content: flex-start;
    padding-top: 2px;
  }

  .island__user {
    margin-left: auto;
  }

  .admin-main {
    padding: 150px 16px 64px;
  }
}
</style>
