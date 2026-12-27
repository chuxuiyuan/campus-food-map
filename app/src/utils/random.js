/** 从给定列表随机抽取一家店铺；空列表返回 null */
export function pickRandomShop(list, excludeId = '') {
  if (!Array.isArray(list) || list.length === 0) return null
  let candidates = list
  if (excludeId) {
    const withoutCurrent = list.filter((shop) => shop.id !== excludeId)
    if (withoutCurrent.length > 0) candidates = withoutCurrent
  }
  const index = Math.floor(Math.random() * candidates.length)
  return candidates[index]
}
