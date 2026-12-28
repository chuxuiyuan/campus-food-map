import { defineStore } from 'pinia'
import {
  login as loginApi,
  logout as logoutApi,
  profile as profileApi
} from '../api/auth.js'
import { TOKEN_KEY, clearTokens, saveTokens } from '../api/request.js'

const ADMIN_ROLES = ['admin', 'super_admin']

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem(TOKEN_KEY) || '',
    admin: null
  }),
  getters: {
    isLoggedIn: (state) => Boolean(state.token),
    isAdmin: (state) => Boolean(state.admin && ADMIN_ROLES.includes(state.admin.role))
  },
  actions: {
    async login(payload) {
      const data = await loginApi(payload)
      saveTokens(data.session)
      this.token = data.session.accessToken
      this.admin = data.user
      return data
    },
    async fetchProfile() {
      if (!this.token) return null
      const profile = await profileApi()
      if (!ADMIN_ROLES.includes(profile.role)) {
        this.clear()
        throw new Error('当前账号不是管理员，无法访问管理后台')
      }
      this.admin = profile
      return profile
    },
    clear() {
      this.token = ''
      this.admin = null
      clearTokens()
    },
    async logout() {
      if (this.token) {
        try {
          await logoutApi()
        } catch {
          // 云端会话失效或网络异常时仍清理本地登录状态
        }
      }
      this.clear()
    }
  }
})
