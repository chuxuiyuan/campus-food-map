import request from './request.js'

export function listAdminBoards(params) {
  return request.get('/admin/post-boards', { params })
}

export function createAdminBoard(data) {
  return request.post('/admin/post-boards', data)
}

export function updateAdminBoard(id, data) {
  return request.patch(`/admin/post-boards/${id}`, data)
}

export function reorderAdminBoards(ids) {
  return request.patch('/admin/post-boards/reorder', { ids })
}

export function getBoardDeleteImpact(id) {
  return request.get(`/admin/post-boards/${id}/delete-impact`)
}

export function deleteAdminBoard(id, reason) {
  return request.delete(`/admin/post-boards/${id}`, { data: { reason, confirm: true } })
}
