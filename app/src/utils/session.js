import { AUTH_SESSION_KEY } from './constants.js'

function readRaw() {
  try {
    const raw = uni.getStorageSync(AUTH_SESSION_KEY)
    return raw && typeof raw === 'object' ? raw : null
  } catch (e) {
    return null
  }
}

/** 读取本地保存的登录会话：{ accessToken, refreshToken, expiresAt, tokenType, user } */
export function getSession() {
  const raw = readRaw()
  if (!raw || typeof raw.accessToken !== 'string' || !raw.accessToken) return null
  return {
    accessToken: raw.accessToken,
    refreshToken: typeof raw.refreshToken === 'string' ? raw.refreshToken : '',
    expiresAt: Number(raw.expiresAt) || 0,
    tokenType: raw.tokenType || 'bearer',
    user: raw.user && typeof raw.user === 'object' ? raw.user : null
  }
}

/** 保存接口返回的会话（{ session, user }） */
export function saveSession(data) {
  if (!data || !data.session || !data.session.accessToken) return null
  const session = {
    accessToken: data.session.accessToken,
    refreshToken: data.session.refreshToken || '',
    expiresAt: Number(data.session.expiresAt) || 0,
    tokenType: data.session.tokenType || 'bearer',
    user: data.user && typeof data.user === 'object' ? data.user : null
  }
  try {
    uni.setStorageSync(AUTH_SESSION_KEY, session)
  } catch (e) {
    // ignore
  }
  return session
}

export function updateSessionUser(user) {
  const session = getSession()
  if (!session || !user) return null
  const next = { ...session, user }
  try {
    uni.setStorageSync(AUTH_SESSION_KEY, next)
  } catch (e) {
    // ignore
  }
  return next
}

export function clearSession() {
  try {
    uni.removeStorageSync(AUTH_SESSION_KEY)
  } catch (e) {
    // ignore
  }
}

export function getAccessToken() {
  const session = getSession()
  return session ? session.accessToken : ''
}

export function getCurrentUser() {
  const session = getSession()
  return session ? session.user : null
}

export function hasSession() {
  return Boolean(getAccessToken())
}
