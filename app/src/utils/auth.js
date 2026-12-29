import {
  fetchProfile,
  login as loginApi,
  logout as logoutApi,
  register as registerApi,
  updateProfile as updateProfileApi
} from '../api/auth.js'
import { SUBMISSIONS_KEY } from './constants.js'
import { clearSession, getSession, saveSession, updateSessionUser } from './session.js'
import { startRealtime, stopRealtime } from './realtime.js'

/** 邮箱密码登录（Supabase Auth），成功后把会话写入本地 */
export async function loginUser(email, password) {
  const data = await loginApi({
    email: String(email || '').trim(),
    password: String(password || '')
  })
  saveSession(data)
  try {
    // 切换账号后不展示上一个账号的本地提交缓存
    uni.removeStorageSync(SUBMISSIONS_KEY)
  } catch (e) {
    // ignore
  }
  startRealtime()
  return data.user
}

/** 注册普通用户（角色固定 user）；若 Supabase 开启邮箱验证则不返回会话 */
export async function registerUser(payload) {
  const data = await registerApi({
    email: String(payload.email || '').trim(),
    password: String(payload.password || ''),
    nickname: String(payload.nickname || '').trim() || undefined
  })
  if (!data.requiresEmailConfirmation && data.session) {
    saveSession(data)
    startRealtime()
  }
  return data
}

/** 退出登录：撤销 Supabase 云端会话并清理本地登录状态（本地收藏缓存保留） */
export async function logoutUser() {
  try {
    if (getSession()) await logoutApi()
  } catch (e) {
    // 云端会话已失效或网络异常时仍清理本地
  } finally {
    clearSession()
    stopRealtime()
    try {
      uni.removeStorageSync(SUBMISSIONS_KEY)
    } catch (e) {
      // ignore
    }
  }
}

export async function refreshUserProfile() {
  const profile = await fetchProfile()
  updateSessionUser(profile)
  return profile
}

export async function updateUserProfile(patch) {
  const profile = await updateProfileApi(patch)
  updateSessionUser(profile)
  return profile
}

export function isLoggedIn() {
  return Boolean(getSession())
}

export function currentUser() {
  return getSession()?.user || null
}
