import sampleShops from '../data/sample-shops.json'
import {
  STORAGE_KEY,
  FAVORITES_KEY,
  META_KEY,
  CATEGORIES_KEY,
  CATEGORY_DETAIL_KEY,
  SUBMISSIONS_KEY,
  APP_VERSION,
  CATEGORIES
} from './constants.js'
import { getApiBase } from '../api/request.js'

let lastTimestamp = 0

/** 生成带时区偏移且严格递增的 ISO 8601 时间字符串，例如 2026-12-27T23:30:00.123+08:00 */
export function formatNow(date = new Date()) {
  let ts = date.getTime()
  if (ts <= lastTimestamp) ts = lastTimestamp + 1
  lastTimestamp = ts
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, '0')
  const ms = String(d.getMilliseconds()).padStart(3, '0')
  const local = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${ms}`
  const offsetMinutes = -d.getTimezoneOffset()
  if (offsetMinutes === 0) return `${local}Z`
  const sign = offsetMinutes > 0 ? '+' : '-'
  const abs = Math.abs(offsetMinutes)
  return `${local}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
}

function clone(data) {
  return JSON.parse(JSON.stringify(data))
}

export function generateShopId() {
  return `shop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
}

/** 接口返回的图片可能是 /uploads/... 相对路径，统一转成可访问的绝对地址 */
export function resolveImageUrl(rawUrl) {
  const url = String(rawUrl || '').trim()
  if (!url) return ''
  if (/^(https?:|data:|blob:)/i.test(url)) return url
  if (url.startsWith('/')) {
    const origin = getApiBase().replace(/\/api\/?$/i, '')
    return `${origin}${url}`
  }
  return url
}

/**
 * 列表缩略图地址：新版上传的原图为 xxx_v1.jpg，配套缩略图为 xxx_v1_thumb.jpg
 * 旧图片没有缩略图，原样返回原地址（由组件加载失败时回退原图）
 */
export function thumbUrlOf(rawUrl) {
  const url = resolveImageUrl(rawUrl)
  if (!url) return ''
  if (!/_v\d+(?:_thumb)?\.(?:jpe?g|png|webp)(?:\?.*)?$/i.test(url)) return url
  if (/_v\d+_thumb\./i.test(url)) return url
  return url.replace(/(_v\d+)(\.(?:jpe?g|png|webp))(\?.*)?$/i, '$1_thumb$2$3')
}

function resolveCategoryName(raw) {
  if (raw && typeof raw === 'object') return String(raw.name || '').trim()
  return String(raw || '').trim()
}

function resolveDishNames(raw) {
  const recommended = Array.isArray(raw.recommendedDishes) ? raw.recommendedDishes : []
  if (recommended.length) {
    return recommended
      .map((item) => String(item && typeof item === 'object' ? item.name || '' : item).trim())
      .filter(Boolean)
  }
  if (Array.isArray(raw.dishes)) {
    return raw.dishes.map((item) => String(item && item.name ? item.name : '').trim()).filter(Boolean)
  }
  return []
}

function resolveDishes(raw) {
  if (!Array.isArray(raw.dishes)) return []
  return raw.dishes
    .map((item) => {
      if (typeof item === 'string') return { name: item.trim(), price: null, description: '' }
      const price = Number(item && item.price)
      return {
        name: String((item && item.name) || '').trim(),
        price: item && item.price !== undefined && item.price !== null && Number.isFinite(price) ? price : null,
        description: String((item && item.description) || '').trim()
      }
    })
    .filter((item) => item.name)
}

/**
 * 统一店铺结构：兼容本地样例数据、导入 JSON 与后端接口返回
 * （category 可为字符串或 { id, name }；推荐菜可来自 recommendedDishes 或 dishes）
 */
export function normalizeShop(raw, now = formatNow()) {
  const source = raw || {}
  const rawId = source.id === undefined || source.id === null ? '' : String(source.id).trim()
  const price = Number(source.price)
  const rawSummary = source.ratingSummary && typeof source.ratingSummary === 'object' ? source.ratingSummary : null
  const summaryCountRaw = rawSummary && rawSummary.ratingCount !== undefined && rawSummary.ratingCount !== null
    ? Number(rawSummary.ratingCount)
    : NaN
  const summaryAvgRaw = rawSummary && rawSummary.averageScore !== null && rawSummary.averageScore !== undefined
    ? Number(rawSummary.averageScore)
    : NaN
  const ratingCount = Number.isFinite(summaryCountRaw) ? Math.max(0, summaryCountRaw) : 0
  // 只信任后端由 active 用户评分实时计算并带 ratingSummary 的评分；不使用默认或模拟评分
  const hasValidRating = ratingCount > 0 && Number.isFinite(summaryAvgRaw) && summaryAvgRaw > 0
  const ratingValue = hasValidRating ? Math.round(summaryAvgRaw * 100) / 100 : null
  const reviewCount = Number.isFinite(Number(source.reviewCount)) ? Number(source.reviewCount) : 0
  const reviewAvgRaw = Number(source.reviewAvg)
  return {
    id: rawId || generateShopId(),
    name: String(source.name || '').trim(),
    category: resolveCategoryName(source.category) || CATEGORIES[CATEGORIES.length - 1],
    location: String(source.location || '').trim(),
    price: Number.isFinite(price) ? price : 0,
    rating: ratingValue,
    ratingSummary: { averageScore: ratingValue, ratingCount: hasValidRating ? ratingCount : 0 },
    businessHours: source.businessHours || '',
    tags: Array.isArray(source.tags) ? source.tags.map((t) => String(t).trim()).filter(Boolean) : [],
    recommendedDishes: resolveDishNames(source),
    dishes: resolveDishes(source),
    description: source.description || '',
    imageUrl: resolveImageUrl(source.imageUrl),
    status: source.status === 'offline' ? 'offline' : 'published',
    voteCount: Number.isFinite(Number(source.voteCount)) ? Number(source.voteCount) : 0,
    todayVoteCount: Number.isFinite(Number(source.todayVoteCount)) ? Number(source.todayVoteCount) : 0,
    reviewCount,
    reviewAvg: reviewCount > 0 && Number.isFinite(reviewAvgRaw) ? reviewAvgRaw : null,
    createdAt: source.createdAt || now,
    updatedAt: source.updatedAt || now
  }
}

/* ── 元信息：数据来源与最后同步时间 ───────────────────────── */

export function getMeta() {
  let raw = null
  try {
    raw = uni.getStorageSync(META_KEY)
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

export function saveMeta(patch) {
  const next = { ...getMeta(), ...(patch || {}) }
  uni.setStorageSync(META_KEY, next)
  return next
}

/* ── 店铺缓存 ─────────────────────────────────────────────── */

/** 首次启动写入示例数据；已有存储（含空数组）不覆盖 */
export function ensureInitialized() {
  let stored
  try {
    stored = uni.getStorageSync(STORAGE_KEY)
  } catch (e) {
    stored = undefined
  }
  if (stored === '' || stored === null || stored === undefined) {
    const seeded = saveShops(clone(sampleShops), {
      source: 'sample',
      syncedAt: formatNow(),
      apiBase: ''
    })
    return { seeded: true, count: seeded.length }
  }
  return { seeded: false, count: 0 }
}

/** 读取店铺缓存，并根据本地收藏注入 isFavorite */
export function getShops() {
  ensureInitialized()
  let list = []
  try {
    list = uni.getStorageSync(STORAGE_KEY)
  } catch (e) {
    list = []
  }
  const favoriteIds = new Set(getFavoriteIds())
  return Array.isArray(list)
    ? list.map((item) => ({
        ...item,
        id: String(item.id),
        isFavorite: favoriteIds.has(String(item.id))
      }))
    : []
}

export function getShopById(id) {
  const target = String(id)
  return getShops().find((shop) => shop.id === target) || null
}

export function saveShops(list, meta) {
  const normalized = Array.isArray(list) ? list.map((item) => clone(normalizeShop(item))) : []
  uni.setStorageSync(STORAGE_KEY, normalized)
  if (meta) saveMeta(meta)
  return normalized
}

/** 线上拉取成功后覆盖缓存并记录同步信息 */
export function cacheShopsFromApi(list, apiBase = getApiBase()) {
  return saveShops(list, {
    source: 'api',
    syncedAt: formatNow(),
    apiBase
  })
}

/** 合并写入多张店铺到本地缓存（收藏云端同步回传的店铺详情离线可读） */
export function upsertCachedShops(rawList) {
  const list = Array.isArray(rawList) ? rawList.filter(Boolean) : []
  if (!list.length) return getShops()
  ensureInitialized()
  let current = []
  try {
    current = uni.getStorageSync(STORAGE_KEY)
  } catch (e) {
    current = []
  }
  const map = new Map(
    (Array.isArray(current) ? current : []).map((item) => [String(item.id), item])
  )
  list.forEach((raw) => {
    const normalized = normalizeShop(raw)
    map.set(String(normalized.id), normalized)
  })
  uni.setStorageSync(STORAGE_KEY, Array.from(map.values()))
  return getShops()
}

/** 详情接口成功后更新缓存中的单条店铺，返回带收藏标记的店铺 */
export function upsertCachedShop(raw) {
  const shop = normalizeShop(raw)
  const list = getShops().map((item) => {
    const { isFavorite, ...rest } = item
    return rest
  })
  const index = list.findIndex((item) => String(item.id) === shop.id)
  if (index === -1) list.unshift(shop)
  else list[index] = shop
  uni.setStorageSync(STORAGE_KEY, list)
  const favorites = new Set(getFavoriteIds())
  return { ...shop, isFavorite: favorites.has(shop.id) }
}

/* ── 分类缓存（线上分类，失败回退内置分类） ───────────────── */

export function getCategories() {
  let raw = null
  try {
    raw = uni.getStorageSync(CATEGORIES_KEY)
  } catch (e) {
    raw = null
  }
  const list = Array.isArray(raw) ? raw.map((n) => String(n).trim()).filter(Boolean) : []
  return list.length ? Array.from(new Set(list)) : CATEGORIES.slice()
}

export function saveCategories(names) {
  const list = Array.isArray(names)
    ? Array.from(new Set(names.map((n) => String(n).trim()).filter(Boolean)))
    : []
  if (list.length) uni.setStorageSync(CATEGORIES_KEY, list)
  return list.length ? list : CATEGORIES.slice()
}

/* ── 完整分类缓存（含 id，用于上传店铺时选择分类） ─────────── */

export function getCategoryDetails() {
  let raw = null
  try {
    raw = uni.getStorageSync(CATEGORY_DETAIL_KEY)
  } catch (e) {
    raw = null
  }
  const list = Array.isArray(raw)
    ? raw
        .filter((item) => item && item.id && String(item.name || '').trim())
        .map((item) => ({ id: Number(item.id), name: String(item.name).trim(), icon: item.icon || '' }))
    : []
  return list
}

export function saveCategoryDetails(list) {
  const items = Array.isArray(list)
    ? list
        .filter((item) => item && item.id && String(item.name || '').trim())
        .map((item) => ({ id: Number(item.id), name: String(item.name).trim(), icon: item.icon || '' }))
    : []
  if (items.length) {
    try {
      uni.setStorageSync(CATEGORY_DETAIL_KEY, items)
    } catch (e) {
      // ignore
    }
  }
  return items
}

/* ── 我的提交记录缓存（离线时展示最近一次提交） ─────────────── */

export function getCachedSubmissions() {
  let raw = null
  try {
    raw = uni.getStorageSync(SUBMISSIONS_KEY)
  } catch (e) {
    raw = null
  }
  return Array.isArray(raw) ? raw : []
}

export function saveCachedSubmissions(list) {
  const items = Array.isArray(list) ? list.slice(0, 50) : []
  try {
    uni.setStorageSync(SUBMISSIONS_KEY, items)
  } catch (e) {
    // ignore
  }
  return items
}

/* ── 收藏：仅保存在本地，独立于店铺缓存 ───────────────────── */

export function getFavoriteIds() {
  let raw = null
  try {
    raw = uni.getStorageSync(FAVORITES_KEY)
  } catch (e) {
    raw = null
  }
  const list = Array.isArray(raw) ? raw : []
  return list.map((id) => String(id)).filter(Boolean)
}

export function isFavorite(id) {
  return getFavoriteIds().includes(String(id))
}

/** 切换收藏，返回 { favorited, ids } */
export function toggleFavorite(id) {
  const shopId = String(id)
  const ids = getFavoriteIds()
  const index = ids.indexOf(shopId)
  let favorited = false
  if (index === -1) {
    ids.unshift(shopId)
    favorited = true
  } else {
    ids.splice(index, 1)
    favorited = false
  }
  uni.setStorageSync(FAVORITES_KEY, ids)
  return { favorited, ids }
}

/** 覆盖写入收藏 ID 列表（云端同步时使用，保留本地缓存结构） */
export function saveFavoriteIds(ids) {
  const list = Array.isArray(ids)
    ? Array.from(new Set(ids.map((id) => String(id)).filter(Boolean)))
    : []
  uni.setStorageSync(FAVORITES_KEY, list)
  return list
}

/** 收藏店铺 = 收藏 id 列表 ∩ 当前店铺缓存（已下架/不存在的店铺不会出现） */
export function getFavoriteShops() {
  const ids = new Set(getFavoriteIds())
  return getShops().filter((shop) => ids.has(shop.id))
}

/* ── 导入导出辅助 ─────────────────────────────────────────── */

/** 导入合并：重复 id 覆盖，新 id 追加；返回合并后的列表 */
export function mergeShops(imported) {
  const current = getShops().map((item) => {
    const { isFavorite, ...rest } = item
    return rest
  })
  const map = new Map(current.map((shop) => [String(shop.id), shop]))
  const now = formatNow()
  imported.forEach((raw) => {
    const normalized = normalizeShop(
      { ...raw, createdAt: raw.createdAt || now, updatedAt: raw.updatedAt || now },
      now
    )
    map.set(normalized.id, normalized)
  })
  const merged = Array.from(map.values())
  saveShops(merged, { source: 'import', syncedAt: now, apiBase: getApiBase() })
  return merged
}

export function resetSampleData() {
  return saveShops(clone(sampleShops), {
    source: 'sample',
    syncedAt: formatNow(),
    apiBase: ''
  })
}

/** 清除店铺缓存与同步信息（收藏保留） */
export function clearShopsCache() {
  try {
    uni.removeStorageSync(STORAGE_KEY)
    uni.removeStorageSync(META_KEY)
  } catch (e) {
    // ignore
  }
  return true
}

export function getVersion() {
  return APP_VERSION
}
