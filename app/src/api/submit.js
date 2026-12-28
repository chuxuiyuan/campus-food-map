import { get, request, upload } from './request.js'

/**
 * 用户端上传店铺：提交后固定进入 pending（待审核），不会出现在公开接口。
 * 字段：deviceId / name / categoryId / location / price / businessHours / description / imageUrl
 */
export function submitShop(payload) {
  return request('/shops', { method: 'POST', data: payload })
}

/** 我的提交记录（含审核状态与驳回原因），失败时由调用方回退本地缓存 */
export function fetchMySubmissions(deviceId, params) {
  return get('/shops/my-submissions', Object.assign({ deviceId }, params || {}))
}

/** 公开上传封面图片（无需登录，接口侧有频率限制） */
export function uploadCoverImage(filePath) {
  return upload('/upload/public', filePath, 'file')
}
