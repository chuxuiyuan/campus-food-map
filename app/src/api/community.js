import { get, request } from './request.js'

/** 已上架店铺评价列表（分页，仅展示中的评价） */
export function fetchShopReviews(shopId, params) {
  return get(`/shops/${encodeURIComponent(String(shopId))}/reviews`, params)
}

/** 提交评价（同设备同店每天 1 条） */
export function submitShopReview(shopId, payload) {
  return request(`/shops/${encodeURIComponent(String(shopId))}/reviews`, {
    method: 'POST',
    data: payload
  })
}

/** 为店铺投票（同设备同店每天 1 票） */
export function submitVote(shopId, deviceId) {
  return request(`/shops/${encodeURIComponent(String(shopId))}/vote`, {
    method: 'POST',
    data: { deviceId }
  })
}

/** 取消今日投票 */
export function cancelVote(shopId, deviceId) {
  const query = `deviceId=${encodeURIComponent(String(deviceId))}`
  return request(`/shops/${encodeURIComponent(String(shopId))}/vote?${query}`, {
    method: 'DELETE'
  })
}
