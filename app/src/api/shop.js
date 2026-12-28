import { get } from './request.js'

/** 服务端分页上限为 100 */
export const SHOPS_PAGE_SIZE = 100

/** 拉取全部已上架店铺：按 100 条一页自动翻页 */
export async function fetchAllShops() {
  const first = await get('/shops', {
    page: 1,
    pageSize: SHOPS_PAGE_SIZE,
    sort: 'default',
    order: 'desc'
  })
  let list = Array.isArray(first && first.list) ? first.list : []
  const total = Number(first && first.total) || list.length
  let page = 1
  while (list.length < total && page < 50) {
    page += 1
    const next = await get('/shops', {
      page,
      pageSize: SHOPS_PAGE_SIZE,
      sort: 'default',
      order: 'desc'
    })
    const chunk = Array.isArray(next && next.list) ? next.list : []
    if (!chunk.length) break
    list = list.concat(chunk)
  }
  return { list, total }
}

/** 店铺详情：仅 published 店铺可访问，否则 404；传入 deviceId 时同时返回 hasVotedToday */
export function fetchShopDetail(id, deviceId) {
  const params = deviceId ? { deviceId } : undefined
  return get(`/shops/${encodeURIComponent(String(id))}`, params)
}

/** 启用中的分类列表 */
export function fetchCategories() {
  return get('/categories')
}

/** 健康检查 */
export function fetchHealth() {
  return get('/health')
}
