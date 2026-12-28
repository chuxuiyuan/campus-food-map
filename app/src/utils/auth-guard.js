import { hasSession } from './session.js'

export const LOGIN_REDIRECT_KEY = 'campus_food_login_redirect'
export const PENDING_ACTION_KEY = 'campus_food_pending_action'

function safeSet(key, value) {
  try {
    uni.setStorageSync(key, value)
  } catch (e) {
    // ignore
  }
}

function safeGet(key) {
  try {
    return uni.getStorageSync(key)
  } catch (e) {
    return ''
  }
}

function safeRemove(key) {
  try {
    uni.removeStorageSync(key)
  } catch (e) {
    // ignore
  }
}

/** 当前页面路径 + query，用于登录后返回原页面 */
export function getCurrentPageUrl() {
  try {
    const pages = getCurrentPages()
    const page = pages && pages.length ? pages[pages.length - 1] : null
    if (!page || !page.route) return '/pages/index/index'
    const query = page.options || {}
    const parts = Object.keys(query)
      .filter((key) => query[key] !== undefined && query[key] !== null && query[key] !== '')
      .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(String(query[key]))}`)
    return `/${page.route}${parts.length ? `?${parts.join('&')}` : ''}`
  } catch (e) {
    return '/pages/index/index'
  }
}

export function setLoginRedirect(url) {
  if (url) safeSet(LOGIN_REDIRECT_KEY, url)
}

export function getLoginRedirect() {
  return String(safeGet(LOGIN_REDIRECT_KEY) || '')
}

export function clearLoginRedirect() {
  safeRemove(LOGIN_REDIRECT_KEY)
}

export function setPendingAction(action) {
  if (!action || !action.type) return
  safeSet(PENDING_ACTION_KEY, { ...action, createdAt: Date.now() })
}

/** 读取并清除待续操作（只消费一次） */
export function consumePendingAction(type) {
  const raw = safeGet(PENDING_ACTION_KEY)
  if (!raw || typeof raw !== 'object') return null
  if (type && raw.type !== type) return null
  safeRemove(PENDING_ACTION_KEY)
  // 超过 10 分钟的操作视为过期
  if (raw.createdAt && Date.now() - Number(raw.createdAt) > 10 * 60 * 1000) return null
  return raw
}

export function clearPendingAction() {
  safeRemove(PENDING_ACTION_KEY)
}

/** 清除登录暂存状态（登录成功 / 游客进入时） */
export function clearAuthGuardState() {
  clearLoginRedirect()
  clearPendingAction()
}

/**
 * 登录拦截：已登录返回 true；未登录记录当前页面与待继续操作后跳转登录页。
 * @param {object} options
 * @param {string} [options.redirect] 登录后返回的页面；默认当前页面
 * @param {object} [options.action] 登录后要继续执行的操作
 */
export function requireLogin(options = {}) {
  if (hasSession()) return true
  const redirect = options.redirect || getCurrentPageUrl()
  setLoginRedirect(redirect)
  if (options.action) setPendingAction(options.action)
  else clearPendingAction()
  const url = `/pages/login/index?redirect=${encodeURIComponent(redirect)}`
  uni.navigateTo({ url })
  return false
}

/** 弹出登录提示，确认后跳转登录页 */
export function promptLogin(title = '请先登录', content = '登录后才能继续操作。') {
  if (hasSession()) return true
  const redirect = getCurrentPageUrl()
  setLoginRedirect(redirect)
  uni.navigateTo({ url: `/pages/login/index?redirect=${encodeURIComponent(redirect)}` })
  return false
}

export function goLoginPage(redirect) {
  const target = redirect || getCurrentPageUrl()
  setLoginRedirect(target)
  uni.navigateTo({ url: `/pages/login/index?redirect=${encodeURIComponent(target)}` })
}
