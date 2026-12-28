import { get, request, upload } from './request.js'

/**
 * 用户端上传店铺（需登录）：提交后固定进入 pending（待审核），不会出现在公开接口。
 * 字段：name / categoryId / location / price / businessHours / description / imageUrl
 * 登录凭证由 request.js 自动附带 Supabase access token。
 */
export function submitShop(payload) {
  return request('/shops', { method: 'POST', data: payload })
}

/** 我的提交记录（按当前登录账号返回，含审核状态、驳回原因与审核记录），失败时由调用方回退本地缓存 */
export function fetchMySubmissions(params) {
  return get('/shops/my-submissions', params || {})
}

/** 公开上传封面图片（接口侧有频率限制） */
export function uploadCoverImage(filePath) {
  return upload('/upload/public', filePath, 'file')
}
