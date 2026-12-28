import {
  addFavoriteApi,
  fetchFavorites,
  removeFavoriteApi,
  syncFavoritesApi
} from '../api/favorites.js'
import { FAVORITES_DIRTY_KEY, FAVORITES_SYNCED_KEY } from './constants.js'
import { getSession } from './session.js'
import {
  getFavoriteIds,
  saveFavoriteIds,
  toggleFavorite,
  upsertCachedShops
} from './storage.js'

function setDirty(dirty) {
  try {
    if (dirty) uni.setStorageSync(FAVORITES_DIRTY_KEY, '1')
    else uni.removeStorageSync(FAVORITES_DIRTY_KEY)
  } catch (e) {
    // ignore
  }
}

function isDirty() {
  try {
    return Boolean(uni.getStorageSync(FAVORITES_DIRTY_KEY))
  } catch (e) {
    return false
  }
}

function markSynced() {
  try {
    uni.setStorageSync(FAVORITES_SYNCED_KEY, Date.now())
  } catch (e) {
    // ignore
  }
}

/** 最近一次云端同步时间戳（0 表示未同步） */
export function getFavoritesSyncedAt() {
  try {
    return Number(uni.getStorageSync(FAVORITES_SYNCED_KEY)) || 0
  } catch (e) {
    return 0
  }
}

/**
 * 收藏云端同步（保留本地缓存）：
 * - 未登录：仅使用本地收藏；
 * - 已登录：拉取云端收藏并覆盖本地缓存；首次登录若云端为空而本地有收藏，则把本地并入云端；
 * - 离线操作标记 dirty 后，下次同步先把本地收藏并入云端（合并）；
 * - 网络失败时保留本地收藏不变，页面继续读取缓存。
 */
export async function syncFavoritesFromCloud({ force = false } = {}) {
  const session = getSession()
  const localIds = getFavoriteIds()
  if (!session || !session.accessToken) {
    return { synced: false, guest: true, ids: localIds }
  }
  try {
    let data
    if (isDirty()) {
      data = await syncFavoritesApi(localIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
      setDirty(false)
    } else {
      const cloud = await fetchFavorites()
      const cloudIds = Array.isArray(cloud?.shopIds) ? cloud.shopIds : []
      if (!cloudIds.length && localIds.length) {
        const validIds = localIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
        data = validIds.length ? await syncFavoritesApi(validIds) : cloud
      } else {
        data = cloud
      }
    }
    const ids = Array.isArray(data?.shopIds) ? data.shopIds : []
    saveFavoriteIds(ids)
    if (Array.isArray(data?.list) && data.list.length) {
      upsertCachedShops(data.list)
    }
    markSynced()
    return { synced: true, ids, list: data?.list || [] }
  } catch (error) {
    return {
      synced: false,
      guest: false,
      ids: localIds,
      error: error && error.message ? error.message : '收藏同步失败'
    }
  }
}

/**
 * 切换收藏：立即更新本地缓存并按登录状态同步云端；
 * 已登录但网络失败时标记 dirty，联网后再次同步会自动并入云端。
 */
export async function toggleFavoriteSynced(shopId) {
  const result = toggleFavorite(shopId)
  const session = getSession()
  if (!session || !session.accessToken) {
    return { ...result, guest: true, synced: false }
  }
  try {
    if (result.favorited) await addFavoriteApi(shopId)
    else await removeFavoriteApi(shopId)
    markSynced()
    return { ...result, guest: false, synced: true }
  } catch (error) {
    setDirty(true)
    return {
      ...result,
      guest: false,
      synced: false,
      error: error && error.message ? error.message : '云端同步失败'
    }
  }
}
