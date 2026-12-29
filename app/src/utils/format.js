function pad(n) {
  return String(n).padStart(2, '0')
}

/** 例如 2026-12-28 00:45 */
export function formatDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 例如 12-28 00:45 */
export function formatShortTime(value) {
  const full = formatDateTime(value)
  return full ? full.slice(5) : ''
}

/** 店铺评分展示：无有效用户评分时显示「暂无评分」，不显示 0.0 */
export function formatShopRating(shop) {
  if (!shop) return '暂无评分'
  const raw = shop.rating === null || shop.rating === undefined || shop.rating === '' ? NaN : Number(shop.rating)
  const summary = shop.ratingSummary && typeof shop.ratingSummary === 'object' ? shop.ratingSummary : null
  const count = summary && summary.ratingCount !== undefined && summary.ratingCount !== null
    ? Number(summary.ratingCount)
    : null
  if (!Number.isFinite(raw) || raw <= 0) return '暂无评分'
  if (count !== null && (!Number.isFinite(count) || count <= 0)) return '暂无评分'
  return raw.toFixed(1)
}
