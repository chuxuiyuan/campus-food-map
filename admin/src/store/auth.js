import { defineStore } from 'pinia'
import { login as loginApi, profile as profileApi } from '../api/auth.js'
import { TOKEN_KEY } from '../api/request.js'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem(TOKEN_KEY) || '',
    admin: null
  }),
  getters: {
    isLoggedIn: (state) => Boolean(state.token)
  },
  actions: {
    async login(payload) {
      const data = await loginApi(payload)
      this.token = data.token
      this.admin = data.admin
      localStorage.setItem(TOKEN_KEY, data.token)
      return data
    },
    async fetchProfile() {
      if (!this.token) return null
      this.admin = await profileApi()
      return this.admin
    },
    clear() {
      this.token = ''
      this.admin = null
      localStorage.removeItem(TOKEN_KEY)
    },
    logout() {
      this.clear()
    }
  }
})
