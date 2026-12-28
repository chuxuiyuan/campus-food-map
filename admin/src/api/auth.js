import request from './request.js'

/** 登录（Supabase Auth 邮箱 + 密码，用户与管理员共用） */
export function login(data) {
  return request.post('/auth/login', data)
}

/** 当前登录用户资料（profiles：昵称、头像、角色） */
export function profile() {
  return request.get('/auth/profile')
}

/** 更新昵称 / 头像 */
export function updateProfile(data) {
  return request.patch('/auth/profile', data)
}

/** 退出登录（撤销 Supabase 云端会话） */
export function logout() {
  return request.post('/auth/logout', null, { silent: true })
}

/** 修改密码（Supabase Auth 管理密码） */
export function changePassword(data) {
  return request.post('/auth/change-password', data)
}
