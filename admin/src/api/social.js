import request from './request.js'

export function listAdminShopClaims(params) {
  return request.get('/admin/shop-claims', { params })
}

export function approveAdminShopClaim(id, reviewNote = '') {
  const data = reviewNote ? { reviewNote } : {}
  return request.patch(`/admin/shop-claims/${id}/approve`, data)
}

export function rejectAdminShopClaim(id, reviewNote) {
  return request.patch(`/admin/shop-claims/${id}/reject`, { reviewNote })
}

export function revokeAdminShopClaim(id) {
  return request.patch(`/admin/shop-claims/${id}/revoke`)
}

export function listAdminFollows(params) {
  return request.get('/admin/follows', { params })
}
