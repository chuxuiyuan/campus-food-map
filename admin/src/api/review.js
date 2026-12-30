import request from './request.js'

/** 审核工作台概览：待审核 / 今日新增 / 高优先级 / 已超时 */
export function fetchReviewOverview() {
  return request.get('/admin/review/overview')
}

/** 统一审核队列（聚合七类审核来源） */
export function fetchReviewQueue(params) {
  return request.get('/admin/review/queue', { params })
}

/** 下一条待审核记录（审核完成后跳转） */
export function fetchNextReviewItem(params) {
  return request.get('/admin/review/next', { params })
}

/** 店铺聚合审核页 */
export function fetchReviewShop(shopId) {
  return request.get(`/admin/review/shops/${shopId}`)
}

/** 单条审核：通过 / 驳回 / 修改后通过 / 隐藏 / 删除 / 标记重复 / 合并 */
export function actReviewItem(type, id, payload) {
  return request.patch(`/admin/review/items/${type}/${id}`, payload)
}

/** 批量审核：批量通过 / 驳回 / 隐藏 / 标记重复 */
export function batchReviewItems(payload) {
  return request.post('/admin/review/batch', payload)
}

/** 常用驳回原因 */
export function fetchRejectReasons(type) {
  return request.get('/admin/review/reject-reasons', { params: type ? { type } : {} })
}

/** 读取审核草稿 */
export function fetchReviewDraft(scope = 'review_center') {
  return request.get('/admin/review/draft', { params: { scope } })
}

/** 保存审核草稿 */
export function saveReviewDraft(payload, scope = 'review_center') {
  return request.put('/admin/review/draft', { scope, payload })
}
