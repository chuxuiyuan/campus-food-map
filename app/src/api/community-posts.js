import { request } from './request.js'

/** 启用中的帖子板块（公开，用于社区筛选与发帖选择） */
export function fetchPostBoards() {
  return request('/post-boards', { method: 'GET' })
}

/** 社区帖子列表（公开，仅返回正常状态） */
export function fetchPosts(params) {
  return request('/posts', { method: 'GET', data: params })
}

/** 我的帖子（需登录） */
export function fetchMyPosts(params) {
  return request('/posts/mine', { method: 'GET', data: params })
}

/** 帖子详情（公开） */
export function fetchPostDetail(id) {
  return request(`/posts/${id}`, { method: 'GET' })
}

/** 发布帖子（需登录） */
export function createPost(data) {
  return request('/posts', { method: 'POST', data })
}

/** 编辑自己的帖子（需登录） */
export function updatePost(id, data) {
  return request(`/posts/${id}`, { method: 'PATCH', data })
}

/** 删除自己的帖子（需登录） */
export function deletePost(id) {
  return request(`/posts/${id}`, { method: 'DELETE' })
}

/** 点赞帖子（需登录） */
export function likePost(id) {
  return request(`/posts/${id}/like`, { method: 'POST' })
}

/** 取消点赞（需登录） */
export function unlikePost(id) {
  return request(`/posts/${id}/like`, { method: 'DELETE' })
}

/** 帖子评论列表（公开） */
export function fetchPostComments(id, params) {
  return request(`/posts/${id}/comments`, { method: 'GET', data: params })
}

/** 发布评论（需登录） */
export function createPostComment(id, data) {
  return request(`/posts/${id}/comments`, { method: 'POST', data })
}

/** 删除自己的评论（需登录） */
export function deleteComment(id) {
  return request(`/comments/${id}`, { method: 'DELETE' })
}

/** 投票列表（公开） */
export function fetchVotes(params) {
  return request('/votes', { method: 'GET', data: params })
}

/** 投票详情与结果（公开） */
export function fetchVoteDetail(id) {
  return request(`/votes/${id}`, { method: 'GET' })
}

/** 创建投票（需登录） */
export function createVote(data) {
  return request('/votes', { method: 'POST', data })
}

/** 为投票选项投票（需登录） */
export function voteOption(voteId, optionId) {
  return request(`/votes/${voteId}/options/${optionId}`, { method: 'POST' })
}

/** 举报帖子 / 评论（需登录） */
export function createReport(data) {
  return request('/reports', { method: 'POST', data })
}

/** 举报投票 / 投票选项 / 所属帖子 / 投票评论（需登录，不提交状态或管理员字段） */
export function createPollReport(data) {
  return request('/votes/reports', { method: 'POST', data })
}

/** 我的投票举报记录（仅返回当前登录用户自己的举报） */
export function fetchMyPollReports(params) {
  return request('/votes/reports/mine', { method: 'GET', data: params || {} })
}

/** 管理员下架违规帖子（需管理员角色，沿用现有管理接口） */
export function adminRemovePost(id) {
  return request(`/admin/posts/${id}`, { method: 'DELETE' })
}
