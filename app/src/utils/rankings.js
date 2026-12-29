import {
  RANKINGS_KEY,
  RANKINGS_META_KEY,
  RANKING_DETAIL_PREFIX
} from './constants.js'
import { formatNow, resolveImageUrl, normalizeShop } from './storage.js'
import { getApiBase } from '../api/request.js'
import { fetchRankings } from '../api/ranking.js'

let lastRankingId = 0

function clone(data) {
  return JSON.parse(JSON.stringify(data))
}

function normalizeId(raw) {
  if (raw === undefined || raw === null || raw === '') return ''
  return String(raw)
}

export function normalizeRanking(raw) {
  const source = raw || {}
  const itemCountRaw = Number(source.itemCount)
  return {
    id: normalizeId(source.id),
    title: String(source.title || '').trim(),
    coverImage: resolveImageUrl(source.coverImage || source.coverUrl || ''),
    description: String(source.description || '').trim(),
    sort: Number(source.sort) || 0,
    type: source.type || 'manual',
    isAuto: Boolean(source.isAuto),
    calculationNote: String(source.calculationNote || source.calculationRule || '').trim(),
    itemCount: Number.isFinite(itemCountRaw)
      ? itemCountRaw
      : Array.isArray(source.items)
        ? source.items.length
        : 0,
    status: source.status || 'published',
    createdAt: source.createdAt || '',
    updatedAt: source.updatedAt || ''
  }
}

export function normalizeRankingItem(raw) {
  const source = raw || {}
  return {
    id: normalizeId(source.id),
    rankingId: normalizeId(source.rankingId),
    shopId: normalizeId(source.shopId),
    rank: Number(source.rank) || 0,
    score: source.score === null || source.score === undefined ? null : Number(source.score),
    averageScore: source.averageScore === null || source.averageScore === undefined ? null : Number(source.averageScore),
    ratingCount: Number(source.ratingCount) || 0,
    reason: String(source.reason || '').trim(),
    sort: Number(source.sort) || 0,
    shop: source.shop ? normalizeShop(source.shop) : null
  }
}

/** 公开榜单详情：只保留 status=published 的店铺，按后端返回的 sort 顺序 */
export function normalizeRankingDetail(raw) {
  const source = raw || {}
  const base = normalizeRanking(source)
  const items = Array.isArray(source.items)
    ? source.items
        .filter((item) => item && item.shop && item.shop.status === 'published')
        .map(normalizeRankingItem)
        .sort((a, b) => {
          // 仅展示后端返回的排名：优先 rank，其次 sort
          const ra = a.rank || a.sort || 0
          const rb = b.rank || b.sort || 0
          return ra - rb
        })
    : []
  return {
    ...base,
    itemCount: items.length,
    items
  }
}

/* ── 榜单列表缓存 ─────────────────────────────────────────── */

export function getRankingsMeta() {
  let raw = null
  try {
    raw = uni.getStorageSync(RANKINGS_META_KEY)
  } catch (e) {
    raw = null
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return {
      source: raw.source || '',
      syncedAt: raw.syncedAt || '',
      apiBase: raw.apiBase || ''
    }
  }
  return { source: '', syncedAt: '', apiBase: '' }
}

export function getCachedRankings() {
  let raw = null
  try {
    raw = uni.getStorageSync(RANKINGS_KEY)
  } catch (e) {
    raw = null
  }
  return Array.isArray(raw) ? raw.map(normalizeRanking).filter((item) => item.id) : []
}

export function saveRankingsCache(list, meta) {
  const normalized = Array.isArray(list)
    ? list.map(normalizeRanking).filter((item) => item.id)
    : []
  uni.setStorageSync(RANKINGS_KEY, normalized)
  if (meta) {
    uni.setStorageSync(RANKINGS_META_KEY, {
      source: meta.source || 'api',
      syncedAt: meta.syncedAt || formatNow(),
      apiBase: meta.apiBase || getApiBase()
    })
  }
  return normalized
}

/** 首页热门 / 最新榜单：基于缓存列表计算 */
export function getHomeRankings() {
  const list = getCachedRankings()
  const hot = list
    .slice()
    .sort((a, b) => {
      if (b.sort !== a.sort) return b.sort - a.sort
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    })
    .slice(0, 3)
  const latest = list
    .slice()
    .sort((a, b) => {
      const diff = new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      if (diff !== 0) return diff
      return b.sort - a.sort
    })
    .slice(0, 3)
  return { hot, latest, list }
}

/** 拉取第一页已发布榜单并写入缓存；失败返回缓存列表 */
export async function syncRankingsCache(pageSize = 20) {
  try {
    const data = await fetchRankings({ page: 1, pageSize, sortBy: 'sort' })
    const rawList = data && Array.isArray(data.list) ? data.list : []
    const list = saveRankingsCache(rawList, {
      source: 'api',
      syncedAt: formatNow(),
      apiBase: getApiBase()
    })
    return { ok: true, list, message: '' }
  } catch (error) {
    return {
      ok: false,
      list: getCachedRankings(),
      message: error && error.message ? error.message : '榜单加载失败'
    }
  }
}

/* ── 榜单详情缓存 ─────────────────────────────────────────── */

function detailKey(id) {
  return `${RANKING_DETAIL_PREFIX}${String(id)}`
}

export function getCachedRankingDetail(id) {
  const key = String(id)
  if (!key) return null
  let raw = null
  try {
    raw = uni.getStorageSync(detailKey(key))
  } catch (e) {
    raw = null
  }
  if (raw && raw.data) {
    return {
      data: normalizeRankingDetail(raw.data),
      syncedAt: raw.syncedAt || ''
    }
  }
  if (raw && raw.id) {
    return { data: normalizeRankingDetail(raw), syncedAt: raw.syncedAt || '' }
  }
  return null
}

export function saveRankingDetailCache(detail) {
  if (!detail || !detail.id) return detail
  const normalized = normalizeRankingDetail(detail)
  uni.setStorageSync(detailKey(normalized.id), {
    data: clone(normalized),
    syncedAt: formatNow()
  })
  return normalized
}

export function removeRankingDetailCache(id) {
  const key = String(id)
  if (!key) return
  try {
    uni.removeStorageSync(detailKey(key))
  } catch (e) {
    // ignore
  }
}

export function generateRankingKey(raw) {
  lastRankingId += 1
  return `ranking_${Date.now()}_${lastRankingId}_${String(raw || '')}`
}
