import request from './request.js'

export function listShops(params) {
  return request.get('/admin/shops', { params })
}

export function getShop(id) {
  return request.get(`/admin/shops/${id}`)
}

export function createShop(data) {
  return request.post('/admin/shops', data)
}

export function updateShop(id, data) {
  return request.put(`/admin/shops/${id}`, data)
}

export function deleteShop(id) {
  return request.delete(`/admin/shops/${id}`)
}

export function updateShopStatus(id, status) {
  return request.patch(`/admin/shops/${id}/status`, { status })
}
