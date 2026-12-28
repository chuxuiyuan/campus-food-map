/**
 * 社区本地状态（仅社区页面 UI 使用，不修改后端接口与数据库结构）
 * - 帖子分类映射：后端帖子表暂无分类字段，前端在发帖 / 编辑时记录，旧帖按内容推断
 * - 帖子浏览量：进入详情时本地累计（后端暂无浏览量字段）
 * - 帖子收藏：本地保存收藏的帖子 ID（后端暂无帖子收藏接口）
 */
const CATEGORY_MAP_KEY = 'campus_food_post_categories'
const POST_VIEWS_KEY = 'campus_food_post_views'
const POST_FAVORITES_KEY = 'campus_food_post_favorites'

export const POST_CATEGORIES = ['美食分享', '店铺讨论', '求助']

function readObject(key) {
  try {
    const raw = uni.getStorageSync(key)
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  } catch (e) {
    return {}
  }
}

function readArray(key) {
  try {
    const raw = uni.getStorageSync(key)
    return Array.isArray(raw) ? raw : []
  } catch (e) {
    return []
  }
}

function write(key, value) {
  try {
    uni.setStorageSync(key, value)
  } catch (e) {
    // ignore
  }
}

export function getPostCategoryMap() {
  return readObject(CATEGORY_MAP_KEY)
}

export function getPostCategory(postId) {
  const map = getPostCategoryMap()
  return String(map[String(postId)] || '')
}

export function setPostCategory(postId, category) {
  if (!postId || !category) return
  const map = getPostCategoryMap()
  map[String(postId)] = String(category)
  write(CATEGORY_MAP_KEY, map)
}

/** 推断帖子分类：优先本地记录，其次按关联店铺与标题 / 正文关键词判断 */
export function inferPostCategory(post) {
  if (!post) return POST_CATEGORIES[0]
  const stored = getPostCategory(post.id)
  if (stored && POST_CATEGORIES.includes(stored)) return stored
  const text = `${post.title || ''} ${post.content || ''}`
  if (/(求助|请问|求推荐|怎么|哪里|有没有|谁知道|帮问|急问)/.test(text)) return '求助'
  if (post.shop) return '店铺讨论'
  return '美食分享'
}

export function getPostViews(postId) {
  if (!postId) return 0
  const map = readObject(POST_VIEWS_KEY)
  const count = Number(map[String(postId)]) || 0
  return count > 0 ? count : 0
}

export function recordPostView(postId) {
  if (!postId) return 0
  const map = readObject(POST_VIEWS_KEY)
  const key = String(postId)
  const next = (Number(map[key]) || 0) + 1
  map[key] = next
  write(POST_VIEWS_KEY, map)
  return next
}

export function getPostFavoriteIds() {
  return readArray(POST_FAVORITES_KEY).map((id) => String(id)).filter(Boolean)
}

export function isPostFavorite(postId) {
  return getPostFavoriteIds().includes(String(postId))
}

/** 切换收藏，返回切换后的收藏状态 */
export function togglePostFavorite(postId) {
  const key = String(postId)
  const ids = getPostFavoriteIds()
  const index = ids.indexOf(key)
  let favorited = false
  if (index === -1) {
    ids.unshift(key)
    favorited = true
  } else {
    ids.splice(index, 1)
  }
  write(POST_FAVORITES_KEY, ids)
  return favorited
}
