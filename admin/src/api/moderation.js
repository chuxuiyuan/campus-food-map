import request from './request.js'

export function listAdminPosts(params) {
  return request.get('/admin/posts', { params })
}

export function deleteAdminPost(id) {
  return request.delete(`/admin/posts/${id}`)
}

export function restoreAdminPost(id) {
  return request.patch(`/admin/posts/${id}/restore`)
}

export function pinAdminPost(id, pinned, extra = {}) {
  if (pinned) return request.post(`/admin/posts/${id}/pin`, { reason: extra.reason || '', ...extra })
  return request.delete(`/admin/posts/${id}/pin`, { params: extra.reason ? { reason: extra.reason } : {} })
}

export function featureAdminPost(id, featured, extra = {}) {
  if (featured) return request.post(`/admin/posts/${id}/feature`, { reason: extra.reason || '' })
  return request.delete(`/admin/posts/${id}/feature`, { params: extra.reason ? { reason: extra.reason } : {} })
}

export function hideAdminPost(id, reason = '') {
  return request.patch(`/admin/posts/${id}/hide`, null, { params: reason ? { reason } : {} })
}

export function deleteAdminMessage(id) {
  return request.delete(`/admin/messages/${id}`)
}

export function listAdminComments(params) {
  return request.get('/admin/comments', { params })
}

export function deleteAdminComment(id) {
  return request.delete(`/admin/comments/${id}`)
}

export function listAdminReports(params) {
  return request.get('/admin/reports', { params })
}

export function updateAdminReport(id, status, reason = '') {
  return request.patch(`/admin/reports/${id}`, { status, reason })
}

export function reviewAdminPost(id, action, reason = '') {
  return request.patch(`/admin/posts/${id}/review`, { action, reason })
}
