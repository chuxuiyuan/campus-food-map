import { REVIEWS_PREFIX, MY_VOTES_KEY } from './constants.js'

/** 本地自然日 YYYY-MM-DD（离线兜底判断今日是否已投票） */
export function localDateKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/* ── 评价缓存（按店铺） ─────────────────────────────────── */

export function getCachedReviews(shopId) {
  let raw = null
  try {
    raw = uni.getStorageSync(REVIEWS_PREFIX + String(shopId))
  } catch (e) {
    raw = null
  }
  if (raw && typeof raw === 'object' && Array.isArray(raw.list)) {
    return {
      list: raw.list,
      total: Number(raw.total) || raw.list.length,
      averageRating: Number(raw.averageRating) || 0,
      syncedAt: raw.syncedAt || ''
    }
  }
  return null
}

export function saveReviewsCache(shopId, data) {
  const record = {
    list: Array.isArray(data && data.list) ? data.list : [],
    total: Number(data && data.total) || 0,
    averageRating: Number(data && data.averageRating) || 0,
    syncedAt: new Date().toISOString()
  }
  try {
    uni.setStorageSync(REVIEWS_PREFIX + String(shopId), record)
  } catch (e) {
    // ignore
  }
  return record
}

export function clearReviewsCache(shopId) {
  try {
    uni.removeStorageSync(REVIEWS_PREFIX + String(shopId))
  } catch (e) {
    // ignore
  }
}

/* ── 本机今日投票记录（离线时兜底展示投票状态） ─────────── */

export function getMyTodayVotes() {
  let raw = null
  try {
    raw = uni.getStorageSync(MY_VOTES_KEY)
  } catch (e) {
    raw = null
  }
  if (raw && raw.date === localDateKey() && Array.isArray(raw.shopIds)) {
    return raw.shopIds.map(String)
  }
  return []
}

export function hasMyVoteToday(shopId) {
  return getMyTodayVotes().includes(String(shopId))
}

export function markMyVoteToday(shopId, voted) {
  const set = new Set(getMyTodayVotes())
  if (voted) set.add(String(shopId))
  else set.delete(String(shopId))
  try {
    uni.setStorageSync(MY_VOTES_KEY, { date: localDateKey(), shopIds: Array.from(set) })
  } catch (e) {
    // ignore
  }
}
