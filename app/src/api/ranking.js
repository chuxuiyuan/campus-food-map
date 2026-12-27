import { get } from './request.js'

/** 已发布榜单列表（仅 published），支持分页与排序 */
export function fetchRankings(params) {
  return get('/rankings', params)
}

/** 已发布榜单详情（含已通过审核的店铺条目） */
export function fetchRankingDetail(id) {
  return get(`/rankings/${encodeURIComponent(String(id))}`)
}
