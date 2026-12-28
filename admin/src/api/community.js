import request from './request.js'

export function listReviews(params) {
  return request.get('/admin/reviews', { params })
}

export function updateReviewStatus(id, status) {
  return request.patch(`/admin/reviews/${id}/status`, { status })
}

export function replyReview(id, reply) {
  return request.put(`/admin/reviews/${id}/reply`, { reply })
}

export function deleteReview(id) {
  return request.delete(`/admin/reviews/${id}`)
}

export function fetchVoteStats(params) {
  return request.get('/admin/votes/stats', { params })
}
