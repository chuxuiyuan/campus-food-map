export const STORAGE_KEY = 'campus_food_shops'
export const FAVORITES_KEY = 'campus_food_favorites'
export const META_KEY = 'campus_food_meta'
export const CATEGORIES_KEY = 'campus_food_categories'
export const API_BASE_KEY = 'campus_food_api_base'

export const APP_VERSION = 'v0.2.0-test'
/**
 * 不硬编码任何接口地址：接口地址统一由环境变量 VITE_API_BASE_URL 配置
 * （开发环境 app/.env.development，正式环境 app/.env.production）。
 * 未配置且设置页未填写时，请求直接失败，回退本地缓存 / 内置示例数据。
 */
export const DEFAULT_API_BASE = ''
export const API_TIMEOUT = 5000
/** 两次自动同步的最小间隔（毫秒） */
export const SYNC_STALE_MS = 60 * 1000

export const CATEGORIES = [
  '快餐',
  '面食',
  '小吃',
  '奶茶饮品',
  '烧烤',
  '早餐',
  '夜宵',
  '其他'
]

export const SORT_OPTIONS = [
  { value: 'default', label: '综合' },
  { value: 'rating', label: '评分' },
  { value: 'price_asc', label: '价格↑' },
  { value: 'price_desc', label: '价格↓' }
]
