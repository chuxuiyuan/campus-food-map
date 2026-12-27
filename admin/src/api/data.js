import request from './request.js'

export function fetchDashboard() {
  return request.get('/admin/dashboard')
}

export function exportData() {
  return request.get('/admin/data/export')
}

export function importData(payload) {
  return request.post('/admin/data/import', payload)
}

export function uploadImage(file) {
  const form = new FormData()
  form.append('file', file)
  return request.post('/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000
  })
}
