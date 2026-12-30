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
        path: 'review-center',
        name: 'reviewCenter',
        component: () => import('../views/ReviewCenter.vue'),
        meta: { title: '统一审核中心', requiresAuth: true }
      },
      {
        path: 'review/shops/:id',
        name: 'reviewShopDetail',
        component: () => import('../views/ShopReviewDetail.vue'),
        meta: { title: '店铺聚合审核', requiresAuth: true }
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
        path: 'boards',
        name: 'boards',
        component: () => import('../views/Boards.vue'),
        meta: { title: '帖子板块', requiresAuth: true }
      },
      {
        path: 'moderation',
        name: 'moderation',
        component: () => import('../views/Moderation.vue'),
        meta: { title: '社区管理', requiresAuth: true }
      },
      {
        path: 'poll-reports',
        name: 'pollReports',
        component: () => import('../views/PollReports.vue'),
        meta: { title: '投票举报管理', requiresAuth: true }
      },
      {
        path: 'message-reports',
        name: 'messageReports',
        component: () => import('../views/MessageReports.vue'),
        meta: { title: '私信举报管理', requiresAuth: true }
      },
      {
        path: 'shop-claims',
        name: 'shopClaims',
        component: () => import('../views/ShopClaims.vue'),
        meta: { title: '商家认领', requiresAuth: true }
      },
      {
        path: 'follows',
        name: 'follows',
        component: () => import('../views/Follows.vue'),
        meta: { title: '关注关系', requiresAuth: true }
      },
      {
        path: 'ratings',
        name: 'ratings',
        component: () => import('../views/Ratings.vue'),
        meta: { title: '评分审核与评价管理', requiresAuth: true }
      },
      {
        path: 'platform-ratings',
        name: 'platformRatings',
        component: () => import('../views/PlatformRatings.vue'),
        meta: { title: '平台测评', requiresAuth: true }
      },
      {
        path: 'operation-logs',
        name: 'operationLogs',
        component: () => import('../views/OperationLogs.vue'),
        meta: { title: '操作日志', requiresAuth: true }
      },
      {
        path: 'notifications',
        name: 'notifications',
        component: () => import('../views/Notifications.vue'),
        meta: { title: '公告与通知', requiresAuth: true }
      },
      {
        path: 'users',
        name: 'users',
        component: () => import('../views/Users.vue'),
        meta: { title: '用户管理', requiresAuth: true }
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
