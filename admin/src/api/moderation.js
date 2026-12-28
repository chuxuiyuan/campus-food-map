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

export function listAdminComments(params) {
  return request.get('/admin/comments', { params })
}

export function deleteAdminComment(id) {
  return request.delete(`/admin/comments/${id}`)
}

export function listAdminReports(params) {
  return request.get('/admin/reports', { params })
}

export function updateAdminReport(id, status) {
  return request.patch(`/admin/reports/${id}`, { status })
}
