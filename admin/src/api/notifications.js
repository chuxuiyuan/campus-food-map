import request from './request.js'

export function listAdminNotifications(params) {
  return request.get('/admin/notifications', { params })
}

export function listAdminAnnouncements(params) {
  return request.get('/admin/notifications/announcements', { params })
}

export function publishAnnouncement(data) {
  return request.post('/admin/notifications/announcements', data)
}
