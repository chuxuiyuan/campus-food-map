import { get, request } from './request.js'

/** 获取云端收藏列表（含已上架店铺详情） */
export function fetchFavorites() {
  return get('/favorites')
}

/** 把本地收藏 ID 并入云端（返回合并后的完整收藏列表） */
export function syncFavoritesApi(shopIds) {
  return request('/favorites/sync', { method: 'PUT', data: { shopIds } })
}

/** 收藏店铺（写入云端） */
export function addFavoriteApi(shopId) {
  return request('/favorites', { method: 'POST', data: { shopId: Number(shopId) } })
}

/** 取消收藏（云端） */
export function removeFavoriteApi(shopId) {
  return request(`/favorites/${encodeURIComponent(String(shopId))}`, { method: 'DELETE' })
}
