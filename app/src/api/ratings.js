import { get, request } from './request.js'

/** 店铺评分与评价列表（公开，仅 status=active） */
export function fetchShopRatings(shopId, params) {
  return get(`/shops/${encodeURIComponent(String(shopId))}/ratings`, params)
}

/** 店铺评分汇总：平均分 / 评分人数 / 星级分布 / 当前用户评分 */
export function fetchRatingSummary(shopId) {
  return get(`/shops/${encodeURIComponent(String(shopId))}/rating-summary`)
}

/** 平台测评（公开，与普通用户评分分开存储） */
export function fetchPlatformRating(shopId) {
  return get(`/shops/${encodeURIComponent(String(shopId))}/admin-rating`)
}

/**
 * 提交评分与评价（需登录）
 * 注意：仅提交 score 与 review；不提交 rating / ranking / author_name 等字段，
 * 发送者身份由后端根据登录 Token 生成。
 */
export function submitShopRating(shopId, payload) {
  return request(`/shops/${encodeURIComponent(String(shopId))}/ratings`, {
    method: 'POST',
    data: { score: payload.score, review: payload.review || '' }
  })
}

/** 修改自己的评分与评价（需登录，PATCH /shops/:id/ratings/me） */
export function updateShopRating(shopId, payload) {
  return request(`/shops/${encodeURIComponent(String(shopId))}/ratings/me`, {
    method: 'PATCH',
    data: { score: payload.score, review: payload.review || '' }
  })
}

/** 删除自己的评分与评价（需登录，DELETE /shops/:id/ratings/me） */
export function deleteShopRating(shopId) {
  return request(`/shops/${encodeURIComponent(String(shopId))}/ratings/me`, {
    method: 'DELETE'
  })
}
