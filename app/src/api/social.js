import { get, request } from './request.js'

/* ───────────── 私信 ───────────── */
export function fetchConversations() {
  return get('/conversations')
}

/** 创建或获取与目标用户的会话（仅传目标用户 ID，sender_id 由后端生成） */
export function createConversation(userId) {
  return request('/conversations', { method: 'POST', data: { userId } })
}

export function fetchMessages(conversationId, params) {
  return get(`/conversations/${encodeURIComponent(String(conversationId))}/messages`, params || {})
}

/** 发送文本消息（不传 sender_id / senderId，后端按当前登录账号生成） */
export function sendMessage(conversationId, content) {
  return request(`/conversations/${encodeURIComponent(String(conversationId))}/messages`, {
    method: 'POST',
    data: { content }
  })
}

export function markMessageRead(messageId) {
  return request(`/messages/${encodeURIComponent(String(messageId))}/read`, { method: 'PATCH' })
}

/* ───────────── 关注与个人主页 ───────────── */
export function fetchUserProfile(userId) {
  return get(`/users/${encodeURIComponent(String(userId))}`)
}

export function fetchUserPosts(userId, params) {
  return get(`/users/${encodeURIComponent(String(userId))}/posts`, params || {})
}

export function followUser(userId) {
  return request(`/users/${encodeURIComponent(String(userId))}/follow`, { method: 'POST' })
}

export function unfollowUser(userId) {
  return request(`/users/${encodeURIComponent(String(userId))}/follow`, { method: 'DELETE' })
}

export function fetchFollowing(userId, params) {
  return get(`/users/${encodeURIComponent(String(userId))}/following`, params || {})
}

export function fetchFollowers(userId, params) {
  return get(`/users/${encodeURIComponent(String(userId))}/followers`, params || {})
}

/* ───────────── 站内通知 ───────────── */
export function fetchNotifications(params) {
  return get('/notifications', params || {})
}

export function fetchNotificationUnreadCount() {
  return get('/notifications/unread-count')
}

export function fetchNotificationDetail(id) {
  return get(`/notifications/${encodeURIComponent(String(id))}`)
}

export function markNotificationRead(id) {
  return request(`/notifications/${encodeURIComponent(String(id))}/read`, { method: 'PATCH' })
}

export function markAllNotificationsRead() {
  return request('/notifications/read-all', { method: 'PATCH' })
}

/* ───────────── 通知设置 ───────────── */
export function fetchNotificationSettings() {
  return get('/notification-settings')
}

export function updateNotificationSettings(data) {
  return request('/notification-settings', { method: 'PATCH', data })
}

/* ───────────── 我的评价 ───────────── */
export function fetchMyRatings() {
  return get('/ratings/mine')
}

export function createRatingAppeal(ratingId, reason) {
  return request(`/ratings/${encodeURIComponent(String(ratingId))}/appeal`, {
    method: 'POST',
    data: { reason }
  })
}

export function fetchMyRatingAppeals() {
  return get('/ratings/appeals/mine')
}

/* ───────────── 商家认领 ───────────── */
/** 提交认领申请（不传 user_id / applicant_id，后端按当前登录账号生成） */
export function createShopClaim(data) {
  return request('/shop-claims', { method: 'POST', data })
}

export function fetchMyShopClaims() {
  return get('/shop-claims/mine')
}

/** 已认证商家维护店铺基础信息（不传 status / categoryId） */
export function updateMerchantShop(shopId, data) {
  return request(`/shops/${encodeURIComponent(String(shopId))}`, { method: 'PATCH', data })
}
