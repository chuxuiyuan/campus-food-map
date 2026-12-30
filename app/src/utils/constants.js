export const STORAGE_KEY = 'campus_food_shops'
export const FAVORITES_KEY = 'campus_food_favorites'
export const META_KEY = 'campus_food_meta'
export const CATEGORIES_KEY = 'campus_food_categories'
export const CATEGORY_DETAIL_KEY = 'campus_food_categories_full'
export const SUBMISSIONS_KEY = 'campus_food_submissions'
export const API_BASE_KEY = 'campus_food_api_base'
export const RANKINGS_KEY = 'campus_food_rankings'
export const RANKINGS_META_KEY = 'campus_food_rankings_meta'
export const RANKING_DETAIL_PREFIX = 'campus_food_ranking_detail_'
export const REVIEWS_PREFIX = 'campus_food_reviews_'
export const MY_VOTES_KEY = 'campus_food_my_votes'
export const AUTH_SESSION_KEY = 'campus_food_auth_session'
export const FAVORITES_DIRTY_KEY = 'campus_food_favorites_dirty'
export const FAVORITES_SYNCED_KEY = 'campus_food_favorites_synced_at'

export const APP_VERSION = 'v0.9.7'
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
