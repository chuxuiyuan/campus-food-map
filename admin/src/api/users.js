import request from './request.js'

export function listAdminUsers(params) {
  return request.get('/admin/users', { params })
}

export function getAdminUser(id) {
  return request.get(`/admin/users/${id}`)
}

export function listAdminUserPosts(id, params) {
  return request.get(`/admin/users/${id}/posts`, { params })
}

export function listAdminUserComments(id, params) {
  return request.get(`/admin/users/${id}/comments`, { params })
}

export function listAdminUserRatings(id, params) {
  return request.get(`/admin/users/${id}/ratings`, { params })
}

export function listAdminUserReports(id, params) {
  return request.get(`/admin/users/${id}/reports`, { params })
}

export function listAdminUserAudit(id, params) {
  return request.get(`/admin/users/${id}/audit`, { params })
}

export function setUserRatingPermission(id, ratingAllowed, reason) {
  return request.patch(`/admin/users/${id}/rating-permission`, { ratingAllowed, reason })
}

export function muteUser(id, payload) {
  return request.patch(`/admin/users/${id}/mute`, payload)
}

export function unmuteUser(id, reason) {
  return request.patch(`/admin/users/${id}/unmute`, { reason })
}

export function banUser(id, reason) {
  return request.patch(`/admin/users/${id}/ban`, { reason })
}

export function unbanUser(id, reason) {
  return request.patch(`/admin/users/${id}/unban`, { reason })
}

export function markTestAccount(id, isTestAccount, reason = '') {
  return request.patch(`/admin/users/${id}/test-account`, { isTestAccount, reason })
}

export function getDeleteImpact(id) {
  return request.get(`/admin/users/${id}/delete-impact`)
}

export function deleteTestAccount(id, reason) {
  return request.delete(`/admin/users/${id}`, { data: { reason, confirm: true } })
}

export function batchDeleteTestAccounts(userIds, reason) {
  return request.post('/admin/users/batch-delete', { userIds, reason, confirm: true })
}

export function listDeletionLogs(params) {
  return request.get('/admin/users/deletion-logs', { params })
}
