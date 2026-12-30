/**
 * 电脑版 / 手机版布局选择：
 * - 优先使用用户显式选择（localStorage + Cookie，Cookie 便于根路径分流）
 * - 未选择时按屏幕宽度与 UA 判断
 */
export const LAYOUT_KEY = 'campus_food_layout'
const COOKIE_MAX_AGE = 31536000

function readCookie() {
  try {
    if (typeof document === 'undefined') return ''
    const match = document.cookie.match(new RegExp(`(?:^|; )${LAYOUT_KEY}=([^;]*)`))
    return match ? decodeURIComponent(match[1]) : ''
  } catch (e) {
    return ''
  }
}

function writeCookie(mode) {
  try {
    if (typeof document === 'undefined') return
    document.cookie = `${LAYOUT_KEY}=${encodeURIComponent(mode)}; path=/; max-age=${COOKIE_MAX_AGE}; SameSite=Lax`
  } catch (e) {
    // ignore
  }
}

export function getLayoutChoice() {
  try {
    const saved = uni.getStorageSync(LAYOUT_KEY)
    if (saved === 'pc' || saved === 'mobile') return saved
  } catch (e) {
    // ignore
  }
  const cookie = readCookie()
  return cookie === 'pc' || cookie === 'mobile' ? cookie : ''
}

export function setLayoutChoice(mode) {
  if (mode !== 'pc' && mode !== 'mobile') return
  try {
    uni.setStorageSync(LAYOUT_KEY, mode)
  } catch (e) {
    // ignore
  }
  writeCookie(mode)
}

export function isMobileUserAgent() {
  try {
    if (typeof navigator === 'undefined') return false
    return /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|MicroMessenger/i.test(navigator.userAgent || '')
  } catch (e) {
    return false
  }
}

export function isWideScreen() {
  try {
    if (typeof window === 'undefined') return false
    return Number(window.innerWidth) >= 1024
  } catch (e) {
    return false
  }
}

/** 根路径分流：显式选择优先，其次宽屏 + 非移动 UA */
export function preferredLayout() {
  const choice = getLayoutChoice()
  if (choice) return choice
  if (isWideScreen() && !isMobileUserAgent()) return 'pc'
  return 'mobile'
}

export function goPc({ replace = true } = {}) {
  setLayoutChoice('pc')
  const url = '/pages/pc/index'
  if (replace) uni.reLaunch({ url })
  else uni.navigateTo({ url })
}

export function goMobile({ replace = true } = {}) {
  setLayoutChoice('mobile')
  const url = '/pages/index/index'
  if (replace) uni.reLaunch({ url })
  else uni.navigateTo({ url })
}

export function goPcLogin() {
  setLayoutChoice('pc')
  uni.navigateTo({ url: '/pages/login/index?from=pc' })
}
