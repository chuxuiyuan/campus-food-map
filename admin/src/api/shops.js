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

/** 兼容旧状态接口：published / offline / pending */
export function updateShopStatus(id, status) {
  return request.patch(`/admin/shops/${id}/status`, { status })
}

/** 审核通过：pending / rejected → published；reviewNote 选填，会随站内短信通知提交用户 */
export function approveShop(id, reviewNote = '') {
  const data = reviewNote ? { reviewNote } : {}
  return request.patch(`/admin/shops/${id}/approve`, data)
}

/** 审核驳回：reviewNote 必填 */
export function rejectShop(id, reviewNote) {
  return request.patch(`/admin/shops/${id}/reject`, { reviewNote })
}

/** 下架：状态变为 offline */
export function offlineShop(id) {
  return request.patch(`/admin/shops/${id}/offline`)
}

/** 重新提交审核：rejected / offline → pending */
export function resubmitShop(id) {
  return request.patch(`/admin/shops/${id}/resubmit`)
}
