import { get, request } from './request.js'

/** 邮箱密码注册（Supabase Auth，角色固定 user） */
export function register(payload) {
  return request('/auth/register', {
    method: 'POST',
    data: payload,
    skipAuth: true,
    skipAuthRefresh: true
  })
}

/** 邮箱密码登录（Supabase Auth，用户与管理员共用） */
export function login(payload) {
  return request('/auth/login', {
    method: 'POST',
    data: payload,
    skipAuth: true,
    skipAuthRefresh: true
  })
}

/** 刷新登录会话 */
export function refresh(refreshToken) {
  return request('/auth/refresh', {
    method: 'POST',
    data: { refreshToken },
    skipAuth: true,
    skipAuthRefresh: true
  })
}

/** 退出登录（撤销云端会话） */
export function logout() {
  return request('/auth/logout', { method: 'POST', skipAuthRefresh: true })
}

/** 当前用户资料 */
export function fetchProfile() {
  return get('/auth/profile')
}

/** 修改昵称 / 头像 */
export function updateProfile(payload) {
  return request('/auth/profile', { method: 'PATCH', data: payload })
}

/** 修改密码 */
export function changePassword(payload) {
  return request('/auth/change-password', { method: 'POST', data: payload })
}
