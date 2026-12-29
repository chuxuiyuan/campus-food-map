import request from './request.js'

export function listPollReports(params) {
  return request.get('/admin/poll-reports', { params })
}

export function updatePollReport(id, status, reason = '') {
  return request.patch(`/admin/poll-reports/${id}`, { status, reason })
}

export function hidePoll(id, reason) {
  return request.post(`/admin/polls/${id}/hide`, { reason })
}

export function restorePoll(id, reason = '') {
  return request.post(`/admin/polls/${id}/restore`, { reason })
}

export function deletePoll(id, reason) {
  return request.delete(`/admin/polls/${id}`, { data: { reason, confirm: true } })
}

export function deletePollOption(pollId, optionId, reason) {
  return request.delete(`/admin/polls/${pollId}/options/${optionId}`, {
    data: { reason, confirm: true }
  })
}

export function deletePollPost(pollId, reason) {
  return request.delete(`/admin/polls/${pollId}/post`, {
    data: { reason, confirm: true }
  })
}

export function getPollDeleteImpact(params) {
  return request.get('/admin/polls/delete-impact', { params })
}
