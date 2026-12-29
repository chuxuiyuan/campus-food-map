import request from './request.js'

export function getRatingStats() {
  return request.get('/admin/ratings/stats')
}

export function listAdminRatings(params) {
  return request.get('/admin/ratings', { params })
}

export function getAdminRating(id) {
  return request.get(`/admin/ratings/${id}`)
}

export function hideAdminRating(id, reason) {
  return request.patch(`/admin/ratings/${id}/hide`, { reason })
}

export function restoreAdminRating(id, reason) {
  return request.patch(`/admin/ratings/${id}/restore`, { reason })
}

export function deleteAdminRating(id, reason) {
  return request.delete(`/admin/ratings/${id}`, { data: { reason } })
}

export function getRuntimeAudit(id) {
  return request.get(`/admin/ratings/${id}/audit`)
}

export function getShopRatingAudit(shopId, params) {
  return request.get(`/admin/shops/${shopId}/rating-audit`, { params })
}

export function getPlatformRating(shopId) {
  return request.get(`/admin/shops/${shopId}/admin-rating`)
}

export function createPlatformRating(shopId, data) {
  return request.post(`/admin/shops/${shopId}/admin-rating`, data)
}

export function updatePlatformRating(shopId, data) {
  return request.patch(`/admin/shops/${shopId}/admin-rating`, data)
}

export function deletePlatformRating(shopId, reason) {
  return request.delete(`/admin/shops/${shopId}/admin-rating`, { data: { reason } })
}

export function updateUserRatingPermission(userId, data) {
  return request.patch(`/admin/users/${userId}/rating-permission`, data)
}

export function listOperationLogs(params) {
  return request.get('/admin/operation-logs', { params })
}

export function listRatingAppeals(params) {
  return request.get('/admin/rating-appeals', { params })
}

export function handleRatingAppeal(id, data) {
  return request.patch(`/admin/rating-appeals/${id}`, data)
}
