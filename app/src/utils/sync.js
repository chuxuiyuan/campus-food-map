import { fetchAllShops, fetchCategories } from '../api/shop.js'
import { getApiBase } from '../api/request.js'
import { cacheShopsFromApi, getMeta, saveCategories, saveCategoryDetails } from './storage.js'

let inflight = null

/**
 * 同步线上数据：
 * 成功 → 覆盖店铺缓存并写入 meta（source=api、syncedAt）；
 * 失败 → 返回 ok=false，调用方继续使用本地缓存或内置示例数据。
 */
export function syncShops() {
  if (inflight) return inflight
  inflight = (async () => {
    const apiBase = getApiBase()
    try {
      const [shopsResult, categoriesResult] = await Promise.allSettled([
        fetchAllShops(),
        fetchCategories()
      ])
      if (shopsResult.status !== 'fulfilled') {
        throw shopsResult.reason || new Error('同步失败')
      }
      const list = cacheShopsFromApi(shopsResult.value.list, apiBase)
      if (categoriesResult.status === 'fulfilled' && Array.isArray(categoriesResult.value)) {
        saveCategories(categoriesResult.value.map((item) => item && item.name).filter(Boolean))
        // 同时缓存含 id 的完整分类，供「上传店铺」页在离线时选择分类
        saveCategoryDetails(categoriesResult.value)
      }
      return { ok: true, count: list.length, meta: getMeta(), message: '' }
    } catch (error) {
      return {
        ok: false,
        count: 0,
        meta: getMeta(),
        message: error && error.message ? error.message : '同步失败'
      }
    } finally {
      inflight = null
    }
  })()
  return inflight
}
