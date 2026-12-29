import request from './request.js'

export function listRankings(params) {
  return request.get('/admin/rankings', { params })
}

export function getRanking(id) {
  return request.get(`/admin/rankings/${id}`)
}

export function createRanking(data) {
  return request.post('/admin/rankings', data)
}

export function updateRanking(id, data) {
  return request.put(`/admin/rankings/${id}`, data)
}

export function updateRankingStatus(id, status) {
  return request.patch(`/admin/rankings/${id}/status`, { status })
}

export function publishRanking(id, reason = '') {
  return request.post(`/admin/rankings/${id}/publish`, { reason })
}

export function offlineRanking(id, reason = '') {
  return request.post(`/admin/rankings/${id}/offline`, { reason })
}

export function previewRanking(id) {
  return request.get(`/admin/rankings/${id}/preview`)
}

export function deleteRanking(id) {
  return request.delete(`/admin/rankings/${id}`)
}

export function addRankingItem(id, data) {
  return request.post(`/admin/rankings/${id}/items`, data)
}

export function updateRankingItem(id, itemId, data) {
  return request.put(`/admin/rankings/${id}/items/${itemId}`, data)
}

export function deleteRankingItem(id, itemId) {
  return request.delete(`/admin/rankings/${id}/items/${itemId}`)
}

export function updateRankingItemsSort(id, data) {
  return request.patch(`/admin/rankings/${id}/items/sort`, data)
}
