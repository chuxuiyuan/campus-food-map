import axios from 'axios'
import { ElMessage } from 'element-plus'

export const TOKEN_KEY = 'campus_admin_token'
export const REFRESH_TOKEN_KEY = 'campus_admin_refresh_token'

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api'

const service = axios.create({
  baseURL,
  timeout: 20000
})

let refreshPromise = null

export function saveTokens(session) {
  if (!session) return
  if (session.accessToken) localStorage.setItem(TOKEN_KEY, session.accessToken)
  if (session.refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, session.refreshToken)
}

export function clearTokens() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
}

async function refreshAccessToken() {
  const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY)
  if (!refreshToken) return ''
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${baseURL}/auth/refresh`, { refreshToken }, { timeout: 10000 })
      .then((response) => {
        const payload = response.data
        if (payload && payload.code === 0 && payload.data?.session?.accessToken) {
          saveTokens(payload.data.session)
          return payload.data.session.accessToken
        }
        throw new Error('刷新登录状态失败')
      })
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

service.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

service.interceptors.response.use(
  (response) => {
    const payload = response.data
    if (payload && typeof payload === 'object' && 'code' in payload) {
      if (payload.code === 0) return payload.data
      ElMessage.error(payload.message || '请求失败')
      return Promise.reject(new Error(payload.message || '请求失败'))
    }
    return payload
  },
  async (error) => {
    const status = error.response?.status
    const payload = error.response?.data
    const message = payload?.message || error.message || '网络异常，请稍后重试'
    const original = error.config || {}
    const url = String(original.url || '')
    const skipRefresh =
      original.skipAuthRefresh ||
      url.includes('/auth/login') ||
      url.includes('/auth/refresh')

    // access token 过期时用 refreshToken 自动续期并重放一次请求
    if (
      status === 401 &&
      !original._retried &&
      !skipRefresh &&
      localStorage.getItem(REFRESH_TOKEN_KEY)
    ) {
      try {
        const newToken = await refreshAccessToken()
        if (newToken) {
          original._retried = true
          original.headers = { ...(original.headers || {}), Authorization: `Bearer ${newToken}` }
          return service(original)
        }
      } catch {
        // 刷新失败按未登录处理
      }
    }

    if (status === 401) {
      clearTokens()
      window.dispatchEvent(new CustomEvent('campus:unauthorized'))
      ElMessage.error(message || '登录已过期，请重新登录')
    } else if (!error.config?.silent) {
      ElMessage.error(message)
    }
    return Promise.reject(new Error(message))
  }
)

export default service
