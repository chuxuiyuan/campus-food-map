import { createRouter, createWebHashHistory } from 'vue-router'
import AdminLayout from '../layout/AdminLayout.vue'
import { useAuthStore } from '../store/auth.js'

const routes = [
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/Login.vue'),
    meta: { public: true, title: '登录' }
  },
  {
    path: '/',
    component: AdminLayout,
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'dashboard',
        component: () => import('../views/Dashboard.vue'),
        meta: { title: '数据概览', requiresAuth: true }
      },
      {
        path: 'shops',
        name: 'shops',
        component: () => import('../views/Shops.vue'),
        meta: { title: '店铺管理', requiresAuth: true }
      },
      {
        path: 'review',
        name: 'review',
        component: () => import('../views/ShopReview.vue'),
        meta: { title: '店铺审核', requiresAuth: true }
      },
      {
        path: 'rankings',
        name: 'rankings',
        component: () => import('../views/Rankings.vue'),
        meta: { title: '榜单管理', requiresAuth: true }
      },
      {
        path: 'rankings/:id',
        name: 'rankingDetail',
        component: () => import('../views/RankingDetail.vue'),
        meta: { title: '榜单详情', requiresAuth: true }
      },
      {
        path: 'community',
        name: 'community',
        component: () => import('../views/Community.vue'),
        meta: { title: '评价与投票', requiresAuth: true }
      },
      {
        path: 'moderation',
        name: 'moderation',
        component: () => import('../views/Moderation.vue'),
        meta: { title: '社区管理', requiresAuth: true }
      },
      {
        path: 'categories',
        name: 'categories',
        component: () => import('../views/Categories.vue'),
        meta: { title: '分类管理', requiresAuth: true }
      },
      {
        path: 'data',
        name: 'data',
        component: () => import('../views/DataPage.vue'),
        meta: { title: '数据与备份', requiresAuth: true }
      },
      {
        path: 'password',
        name: 'password',
        component: () => import('../views/Password.vue'),
        meta: { title: '修改密码', requiresAuth: true }
      },
      {
        path: 'admin-info',
        name: 'adminInfo',
        component: () => import('../views/AdminInfo.vue'),
        meta: { title: '管理员信息', requiresAuth: true }
      }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  document.title = to.meta.title
    ? `${to.meta.title} · 校园食集（Campus Eats）管理后台`
    : '校园食集（Campus Eats） · 管理后台'

  if (to.meta.public) {
    if (auth.token && to.path === '/login') return '/dashboard'
    return true
  }
  if (!auth.token) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (!auth.admin) {
    try {
      await auth.fetchProfile()
    } catch {
      auth.clear()
      return { path: '/login', query: { redirect: to.fullPath } }
    }
  }
  return true
})

export default router
