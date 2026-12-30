<template>
  <div class="moderation-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">COMMUNITY MODERATION</div>
        <h1>社区管理</h1>
        <p>管理社区帖子、评论与举报。违规内容下架后不会出现在用户端公开列表，举报原因与处理记录会保留在后台。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新当前列表" icon="refresh" variant="ghost" :loading="activeLoading" @click="loadActive" />
      </div>
    </div>

    <div class="moderation-tabs">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        class="moderation-tab"
        :class="{ 'is-active': activeTab === tab.value }"
        @click="switchTab(tab.value)"
      >
        <AppIcon :name="tab.icon" :size="15" />
        <span>{{ tab.label }}</span>
        <span class="moderation-tab__count num">{{ tabCount(tab.value) }}</span>
      </button>
    </div>

    <!-- 帖子管理 -->
    <div v-if="activeTab === 'posts'" class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-input
              v-model="postFilters.keyword"
              class="toolbar__search"
              placeholder="搜索标题 / 内容 / 作者"
              clearable
              @keyup.enter="searchPosts"
              @clear="searchPosts"
            >
              <template #prefix><AppIcon name="search" :size="16" /></template>
            </el-input>
            <el-select v-model="postFilters.status" placeholder="全部状态" clearable style="width: 140px" @change="searchPosts">
              <el-option label="正常展示" value="published" />
              <el-option label="已下架" value="hidden" />
              <el-option label="待审核" value="pending" />
              <el-option label="已驳回" value="rejected" />
            </el-select>
            <el-select v-model="postFilters.boardId" placeholder="全部板块" clearable style="width: 150px" @change="searchPosts">
              <el-option v-for="item in boardOptions" :key="item.id" :label="item.name" :value="item.id" />
            </el-select>
            <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="searchPosts" />
            <button v-if="postFilters.keyword || postFilters.status || postFilters.boardId" type="button" class="link-reset" @click="resetPostFilters">重置筛选</button>
          </div>
          <span class="toolbar__count num">共 {{ postState.total }} 条帖子</span>
        </div>

        <div class="panel-body">
          <el-table
            v-loading="postState.loading"
            :data="postState.list"
            row-key="id"
            style="width: 100%"
            :header-cell-style="{ padding: '10px 0' }"
            :cell-style="{ padding: '12px 0' }"
          >
            <el-table-column prop="id" label="ID" width="60">
              <template #default="{ row }"><span class="num">{{ row.id }}</span></template>
            </el-table-column>
            <el-table-column label="帖子" min-width="240">
              <template #default="{ row }">
                <div class="content-cell">
                  <strong>{{ row.title }}</strong>
                  <span>{{ row.content }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="作者" width="110">
              <template #default="{ row }">
                <span>{{ row.author?.nickname || '未设置昵称' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="板块" width="120">
              <template #default="{ row }">
                <span v-if="row.board" class="board-tag" :class="{ 'is-off': !row.board.isActive }">
                  {{ row.board.name }}
                </span>
                <span v-else class="muted">—</span>
              </template>
            </el-table-column>
            <el-table-column label="互动" width="100">
              <template #default="{ row }">
                <div class="metrics num">
                  <span>赞 {{ row.likeCount ?? 0 }}</span>
                  <span>评 {{ row.commentCount ?? 0 }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="待处理举报" width="92" align="center">
              <template #default="{ row }">
                <span v-if="row.pendingReports" class="report-count num">{{ row.pendingReports }}</span>
                <span v-else class="num muted">0</span>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="124">
              <template #default="{ row }">
                <span class="status-tag" :class="statusTagClass(row.status)">
                  {{ statusTagLabel(row.status) }}
                </span>
                <div v-if="row.status === 'rejected' && row.reviewNote" class="pin-meta">
                  驳回：{{ row.reviewNote }}
                </div>
                <div v-if="row.isPinned" class="pin-meta">
                  {{ row.pinExpiresAt ? `置顶至 ${formatTime(row.pinExpiresAt)}` : '长期置顶' }}
                </div>
                <div v-if="row.isFeatured" class="pin-meta">已加精</div>
              </template>
            </el-table-column>
            <el-table-column label="发布时间" width="140">
              <template #default="{ row }"><span class="time-cell num">{{ formatTime(row.createdAt) }}</span></template>
            </el-table-column>
            <el-table-column label="操作" width="300" fixed="right">
              <template #default="{ row }">
                <div class="row-actions">
                  <button
                    v-if="row.status === 'pending'"
                    type="button"
                    class="act act--ok"
                    @click="reviewPost(row, 'approve')"
                  >审核通过</button>
                  <button
                    v-if="row.status === 'pending'"
                    type="button"
                    class="act act--danger"
                    @click="reviewPost(row, 'reject')"
                  >驳回</button>
                  <button
                    v-if="row.status === 'rejected'"
                    type="button"
                    class="act act--ok"
                    @click="reviewPost(row, 'approve')"
                  >直接通过</button>
                  <button
                    v-if="row.status === 'published'"
                    type="button"
                    class="act act--soft"
                    @click="hidePost(row)"
                  >隐藏</button>
                  <button
                    v-if="row.status === 'published'"
                    type="button"
                    class="act act--danger"
                    @click="removePost(row)"
                  >删除违规</button>
                  <button
                    v-if="row.status === 'hidden'"
                    type="button"
                    class="act act--ok"
                    @click="restorePost(row)"
                  >恢复展示</button>
                  <button
                    v-if="row.status === 'published'"
                    type="button"
                    class="act act--soft"
                    @click="togglePin(row)"
                  >
                    {{ row.isPinned ? '取消置顶' : '置顶' }}
                  </button>
                  <button type="button" class="act act--soft" @click="toggleFeature(row)">
                    {{ row.isFeatured ? '取消加精' : '加精' }}
                  </button>
                </div>
              </template>
            </el-table-column>
            <template #empty>
              <div class="empty-tip">{{ postFilters.keyword || postFilters.status || postFilters.boardId ? '没有符合条件的帖子。' : '还没有社区帖子。' }}</div>
            </template>
          </el-table>

          <el-pagination
            v-if="postState.total > postState.pageSize"
            background
            layout="total, prev, pager, next"
            :total="postState.total"
            :page-size="postState.pageSize"
            :current-page="postState.page"
            @current-change="onPostPageChange"
          />
        </div>
      </div>
    </div>

    <!-- 评论管理 -->
    <div v-if="activeTab === 'comments'" class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-input
              v-model="commentFilters.keyword"
              class="toolbar__search"
              placeholder="搜索评论内容 / 作者 / 帖子标题"
              clearable
              @keyup.enter="searchComments"
              @clear="searchComments"
            >
              <template #prefix><AppIcon name="search" :size="16" /></template>
            </el-input>
            <el-select v-model="commentFilters.status" placeholder="全部状态" clearable style="width: 140px" @change="searchComments">
              <el-option label="正常展示" value="published" />
              <el-option label="已隐藏" value="hidden" />
            </el-select>
            <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="searchComments" />
            <button v-if="commentFilters.keyword || commentFilters.status" type="button" class="link-reset" @click="resetCommentFilters">重置筛选</button>
          </div>
          <span class="toolbar__count num">共 {{ commentState.total }} 条评论</span>
        </div>

        <div class="panel-body">
          <el-table
            v-loading="commentState.loading"
            :data="commentState.list"
            row-key="id"
            style="width: 100%"
            :header-cell-style="{ padding: '10px 0' }"
            :cell-style="{ padding: '12px 0' }"
          >
            <el-table-column prop="id" label="ID" width="60">
              <template #default="{ row }"><span class="num">{{ row.id }}</span></template>
            </el-table-column>
            <el-table-column label="评论内容" min-width="280">
              <template #default="{ row }">
                <div class="content-cell">
                  <span>{{ row.content }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="所属帖子" min-width="170">
              <template #default="{ row }">
                <span class="post-title-cell">{{ row.postTitle || `帖子 #${row.postId}` }}</span>
              </template>
            </el-table-column>
            <el-table-column label="作者" width="120">
              <template #default="{ row }">{{ row.author?.nickname || '未设置昵称' }}</template>
            </el-table-column>
            <el-table-column label="待处理举报" width="92" align="center">
              <template #default="{ row }">
                <span v-if="row.pendingReports" class="report-count num">{{ row.pendingReports }}</span>
                <span v-else class="num muted">0</span>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <span class="status-tag" :class="row.status === 'published' ? 'status-tag--published' : 'status-tag--offline'">
                  {{ row.status === 'published' ? '正常展示' : '已隐藏' }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="发布时间" width="140">
              <template #default="{ row }"><span class="time-cell num">{{ formatTime(row.createdAt) }}</span></template>
            </el-table-column>
            <el-table-column label="操作" width="150" fixed="right">
              <template #default="{ row }">
                <div class="row-actions">
                  <button
                    v-if="row.status === 'published'"
                    type="button"
                    class="act act--danger"
                    @click="removeComment(row)"
                  >删除违规</button>
                  <span v-else class="num muted">已隐藏</span>
                </div>
              </template>
            </el-table-column>
            <template #empty>
              <div class="empty-tip">{{ commentFilters.keyword || commentFilters.status ? '没有符合条件的评论。' : '还没有社区评论。' }}</div>
            </template>
          </el-table>

          <el-pagination
            v-if="commentState.total > commentState.pageSize"
            background
            layout="total, prev, pager, next"
            :total="commentState.total"
            :page-size="commentState.pageSize"
            :current-page="commentState.page"
            @current-change="onCommentPageChange"
          />
        </div>
      </div>
    </div>

    <!-- 举报管理 -->
    <div v-if="activeTab === 'reports'" class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-select v-model="reportFilters.status" placeholder="全部状态" clearable style="width: 140px" @change="searchReports">
              <el-option label="待处理" value="pending" />
              <el-option label="已处理" value="resolved" />
              <el-option label="已驳回" value="rejected" />
            </el-select>
            <el-select v-model="reportFilters.targetType" placeholder="全部对象" clearable style="width: 140px" @change="searchReports">
              <el-option label="帖子" value="post" />
              <el-option label="评论" value="comment" />
              <el-option label="私信" value="message" />
              <el-option label="评分" value="rating" />
            </el-select>
            <CfButton label="筛选" icon="filter" variant="soft" size="sm" @click="searchReports" />
            <button v-if="reportFilters.status || reportFilters.targetType" type="button" class="link-reset" @click="resetReportFilters">重置筛选</button>
          </div>
          <span class="toolbar__count num">共 {{ reportState.total }} 条举报</span>
        </div>

        <div class="panel-body">
          <el-table
            v-loading="reportState.loading"
            :data="reportState.list"
            row-key="id"
            style="width: 100%"
            :header-cell-style="{ padding: '10px 0' }"
            :cell-style="{ padding: '12px 0' }"
          >
            <el-table-column prop="id" label="ID" width="60">
              <template #default="{ row }"><span class="num">{{ row.id }}</span></template>
            </el-table-column>
            <el-table-column label="举报原因" min-width="210">
              <template #default="{ row }">
                <div class="reason-cell">{{ row.reason }}</div>
              </template>
            </el-table-column>
            <el-table-column label="被举报对象" min-width="230">
              <template #default="{ row }">
                <div class="content-cell">
                  <span class="target-type">
                    {{ targetTypeLabel(row.targetType) }} #{{ row.targetId }}
                    <span v-if="row.target?.status === 'hidden' || row.target?.status === 'deleted'" class="num muted">（已下架/删除）</span>
                  </span>
                  <strong>{{ row.target?.title || '—' }}</strong>
                  <span v-if="row.targetType === 'message'">
                    {{ row.target?.senderNickname || '未设置昵称' }} → {{ row.target?.recipientNickname || '未设置昵称' }}：（私信内容仅双方可见，管理员不可查看）
                  </span>
                  <span v-else-if="row.targetType === 'rating'">
                    {{ row.target?.userNickname || '未设置昵称' }} · {{ row.target?.shopName || '店铺' }} ·
                    {{ row.target?.score !== null && row.target?.score !== undefined ? Number(row.target.score).toFixed(1) + ' 星' : '—' }}
                    <template v-if="row.target?.review">：{{ row.target.review }}</template>
                  </span>
                  <span v-else>{{ row.target?.content || '内容已删除或不可见' }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="举报人" width="120">
              <template #default="{ row }">{{ row.reporterNickname || '未设置昵称' }}</template>
            </el-table-column>
            <el-table-column label="状态" width="96">
              <template #default="{ row }">
                <span class="status-tag" :class="reportStatusClass(row.status)">{{ reportStatusLabel(row.status) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="举报时间" width="148">
              <template #default="{ row }"><span class="time-cell num">{{ formatTime(row.createdAt) }}</span></template>
            </el-table-column>
            <el-table-column label="操作" width="270" fixed="right">
              <template #default="{ row }">
                <div class="row-actions row-actions--reports">
                  <button
                    v-if="canRemoveReportTarget(row)"
                    type="button"
                    class="act act--danger"
                    @click="removeReportedTarget(row)"
                  >删除违规内容</button>
                  <button
                    v-if="row.status === 'pending'"
                    type="button"
                    class="act act--ok"
                    @click="handleReport(row, 'resolved')"
                  >标记已处理</button>
                  <button
                    v-if="row.status === 'pending'"
                    type="button"
                    class="act act--soft"
                    @click="handleReport(row, 'rejected')"
                  >驳回举报</button>
                  <span v-if="row.status !== 'pending'" class="num muted">
                    {{ row.handlerNickname || '已处理' }}
                  </span>
                </div>
              </template>
            </el-table-column>
            <template #empty>
              <div class="empty-tip">{{ reportFilters.status || reportFilters.targetType ? '没有符合条件的举报。' : '当前没有举报记录。' }}</div>
            </template>
          </el-table>

          <el-pagination
            v-if="reportState.total > reportState.pageSize"
            background
            layout="total, prev, pager, next"
            :total="reportState.total"
            :page-size="reportState.pageSize"
            :current-page="reportState.page"
            @current-change="onReportPageChange"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import { deleteAdminRating } from '../api/ratings.js'
import { listAdminBoards } from '../api/boards.js'
import {
  deleteAdminComment,
  deleteAdminMessage,
  deleteAdminPost,
  featureAdminPost,
  hideAdminPost,
  listAdminComments,
  listAdminPosts,
  reviewAdminPost,
  listAdminReports,
  pinAdminPost,
  restoreAdminPost,
  updateAdminReport
} from '../api/moderation.js'

const tabs = [
  { value: 'posts', label: '帖子管理', icon: 'file' },
  { value: 'comments', label: '评论管理', icon: 'chat' },
  { value: 'reports', label: '举报管理', icon: 'shield' }
]

const activeTab = ref('posts')

const postFilters = reactive({ keyword: '', status: '', boardId: '' })
const boardOptions = ref([])
const postState = reactive({ list: [], total: 0, page: 1, pageSize: 10, loading: false })
const commentFilters = reactive({ keyword: '', status: '' })
const commentState = reactive({ list: [], total: 0, page: 1, pageSize: 10, loading: false })
const reportFilters = reactive({ status: 'pending', targetType: '' })
const reportState = reactive({ list: [], total: 0, page: 1, pageSize: 10, loading: false })

const activeLoading = computed(() => {
  if (activeTab.value === 'posts') return postState.loading
  if (activeTab.value === 'comments') return commentState.loading
  return reportState.loading
})

function tabCount(value) {
  if (value === 'posts') return postState.total
  if (value === 'comments') return commentState.total
  return reportState.total
}

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function reportStatusLabel(status) {
  if (status === 'pending') return '待处理'
  if (status === 'resolved') return '已处理'
  if (status === 'rejected') return '已驳回'
  return status || '—'
}

function reportStatusClass(status) {
  if (status === 'pending') return 'status-tag--pending'
  if (status === 'resolved') return 'status-tag--published'
  return 'status-tag--rejected'
}

async function loadPosts() {
  postState.loading = true
  try {
    const params = { page: postState.page, pageSize: postState.pageSize }
    if (postFilters.keyword.trim()) params.keyword = postFilters.keyword.trim()
    if (postFilters.status) params.status = postFilters.status
    if (postFilters.boardId) params.boardId = postFilters.boardId
    const data = await listAdminPosts(params)
    postState.list = Array.isArray(data?.list) ? data.list : []
    postState.total = Number(data?.total) || 0
  } finally {
    postState.loading = false
  }
}

async function loadComments() {
  commentState.loading = true
  try {
    const params = { page: commentState.page, pageSize: commentState.pageSize }
    if (commentFilters.keyword.trim()) params.keyword = commentFilters.keyword.trim()
    if (commentFilters.status) params.status = commentFilters.status
    const data = await listAdminComments(params)
    commentState.list = Array.isArray(data?.list) ? data.list : []
    commentState.total = Number(data?.total) || 0
  } finally {
    commentState.loading = false
  }
}

async function loadReports() {
  reportState.loading = true
  try {
    const params = { page: reportState.page, pageSize: reportState.pageSize }
    if (reportFilters.status) params.status = reportFilters.status
    if (reportFilters.targetType) params.targetType = reportFilters.targetType
    const data = await listAdminReports(params)
    reportState.list = Array.isArray(data?.list) ? data.list : []
    reportState.total = Number(data?.total) || 0
  } finally {
    reportState.loading = false
  }
}

function loadActive() {
  if (activeTab.value === 'posts') return loadPosts()
  if (activeTab.value === 'comments') return loadComments()
  return loadReports()
}

function switchTab(tab) {
  activeTab.value = tab
  loadActive()
}

function searchPosts() {
  postState.page = 1
  loadPosts()
}

function resetPostFilters() {
  postFilters.keyword = ''
  postFilters.status = ''
  postFilters.boardId = ''
  searchPosts()
}

async function loadBoardOptions() {
  try {
    const data = await listAdminBoards({})
    boardOptions.value = Array.isArray(data) ? data : []
  } catch (error) {
    boardOptions.value = []
  }
}

function onPostPageChange(page) {
  postState.page = page
  loadPosts()
}

function searchComments() {
  commentState.page = 1
  loadComments()
}

function resetCommentFilters() {
  commentFilters.keyword = ''
  commentFilters.status = ''
  searchComments()
}

function onCommentPageChange(page) {
  commentState.page = page
  loadComments()
}

function searchReports() {
  reportState.page = 1
  loadReports()
}

function resetReportFilters() {
  reportFilters.status = ''
  reportFilters.targetType = ''
  searchReports()
}

function onReportPageChange(page) {
  reportState.page = page
  loadReports()
}

async function removePost(row) {
  try {
    await ElMessageBox.confirm(
      `确定下架帖子《${row.title}》吗？下架后用户端公开接口不再返回，相关举报会标记为已处理。`,
      '删除违规帖子',
      { confirmButtonText: '确认下架', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  await deleteAdminPost(row.id)
  ElMessage.success('帖子已删除 / 下架')
  await loadPosts()
}

function statusTagLabel(status) {
  if (status === 'pending') return '待审核'
  if (status === 'rejected') return '已驳回'
  if (status === 'hidden') return '已隐藏 / 删除'
  return '正常展示'
}

function statusTagClass(status) {
  if (status === 'pending') return 'status-tag--pending'
  if (status === 'rejected') return 'status-tag--rejected'
  if (status === 'hidden') return 'status-tag--offline'
  return 'status-tag--published'
}

async function reviewPost(row, action) {
  let reason = ''
  try {
    const result = await ElMessageBox.prompt(
      action === 'approve'
        ? `确认通过帖子「${row.title}」的板块审核吗？通过后将公开展示并通知作者。`
        : `请填写驳回「${row.title}」的原因，作者会收到站内短信并可修改后重新提交。`,
      action === 'approve' ? '审核通过' : '驳回帖子',
      {
        confirmButtonText: action === 'approve' ? '确认通过' : '确认驳回',
        cancelButtonText: '取消',
        inputType: 'textarea',
        inputPlaceholder: action === 'approve' ? '审核说明（选填，最多 300 字）' : '驳回原因（必填，最多 300 字）',
        inputValidator: (value) => {
          const text = String(value || '').trim()
          if (action === 'reject' && !text) return '驳回帖子必须填写原因'
          if (text.length > 300) return '审核说明最多 300 个字符'
          return true
        }
      }
    )
    reason = String(result.value || '').trim()
  } catch (error) {
    return
  }
  try {
    await reviewAdminPost(row.id, action, reason)
    ElMessage.success(
      action === 'approve' ? '帖子已通过审核并公开 · 已通过站内短信通知作者' : '帖子已驳回 · 已通过站内短信通知作者'
    )
    await loadPosts()
  } catch (error) {
    ElMessage.error(error?.message || '审核失败')
  }
}

async function hidePost(row) {
  try {
    await ElMessageBox.confirm(`确定隐藏帖子《${row.title}》吗？隐藏后将自动取消置顶，用户端不再展示。`, '隐藏帖子', {
      confirmButtonText: '确认隐藏',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }
  await hideAdminPost(row.id)
  ElMessage.success('帖子已隐藏')
  await loadPosts()
}

async function togglePin(row) {
  if (row.isPinned) {
    try {
      await ElMessageBox.confirm(`确定取消《${row.title}》的置顶吗？`, '取消置顶', {
        confirmButtonText: '取消置顶',
        cancelButtonText: '返回',
        type: 'warning'
      })
    } catch {
      return
    }
    await pinAdminPost(row.id, false)
    ElMessage.success('已取消置顶')
    await loadPosts()
    return
  }
  const { value } = await ElMessageBox.prompt(
    '请输入置顶有效天数（留空表示长期置顶；过期后自动取消置顶）',
    '置顶帖子',
    {
      confirmButtonText: '确认置顶',
      cancelButtonText: '取消',
      inputPlaceholder: '例如：7',
      inputPattern: /^$|^\d+(\.\d+)?$/,
      inputErrorMessage: '请输入正数天数，或留空表示长期置顶'
    }
  ).catch(() => ({ value: null }))
  if (value === null) return
  const days = value ? Number(value) : 0
  if (value && (!Number.isFinite(days) || days <= 0)) {
    ElMessage.error('置顶有效天数必须大于 0')
    return
  }
  await pinAdminPost(row.id, true, days > 0 ? { expiresInDays: days } : {})
  ElMessage.success(days > 0 ? `帖子已置顶 ${days} 天，过期自动取消` : '帖子已长期置顶')
  await loadPosts()
}

async function toggleFeature(row) {
  await featureAdminPost(row.id, !row.isFeatured)
  ElMessage.success(row.isFeatured ? '已取消加精' : '帖子已加精')
  await loadPosts()
}

async function restorePost(row) {
  try {
    await ElMessageBox.confirm(`确定恢复帖子《${row.title}》的公开展示吗？`, '恢复帖子', {
      confirmButtonText: '恢复展示',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }
  await restoreAdminPost(row.id)
  ElMessage.success('帖子已恢复展示')
  await loadPosts()
}

async function removeComment(row) {
  try {
    await ElMessageBox.confirm('确定隐藏这条违规评论吗？隐藏后用户端不再显示，相关举报会标记为已处理。', '删除违规评论', {
      confirmButtonText: '确认隐藏',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }
  await deleteAdminComment(row.id)
  ElMessage.success('评论已隐藏')
  await loadComments()
}

async function handleReport(row, status) {
  let reason = ''
  try {
    const result = await ElMessageBox.prompt(
      status === 'resolved'
        ? '确认将该举报标记为已处理吗？可填写处理说明（选填），结果会通过站内短信通知举报人。'
        : '请填写驳回举报的原因，结果会通过站内短信通知举报人。',
      status === 'resolved' ? '处理举报' : '驳回举报',
      {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        inputPlaceholder: status === 'resolved' ? '处理说明（选填）' : '驳回原因（必填）',
        inputType: 'textarea',
        inputValidator: (value) => {
          const text = String(value || '').trim()
          if (status === 'rejected' && !text) return '驳回举报必须填写原因'
          if (text.length > 500) return '处理说明最多 500 个字符'
          return true
        }
      }
    )
    reason = String(result.value || '').trim()
  } catch {
    return
  }
  await updateAdminReport(row.id, status, reason)
  ElMessage.success(
    status === 'resolved'
      ? '举报已标记为已处理 · 已通过站内短信通知用户'
      : '举报已驳回 · 已通过站内短信通知用户'
  )
  await loadReports()
}

function targetTypeLabel(type) {
  if (type === 'post') return '帖子'
  if (type === 'comment') return '评论'
  if (type === 'message') return '私信'
  if (type === 'rating') return '评分'
  return '内容'
}

function canRemoveReportTarget(row) {
  if (row.targetType === 'rating') return row.target?.status === 'active'
  return row.target?.status === 'published'
}

async function removeReportedTarget(row) {
  const label = targetTypeLabel(row.targetType)
  try {
    await ElMessageBox.confirm(`确定删除该违规${label}吗？删除后内容不再可见，相关举报会一并处理。`, `删除违规${label}`, {
      confirmButtonText: '确认删除',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }
  if (row.targetType === 'post') {
    await deleteAdminPost(row.targetId)
  } else if (row.targetType === 'comment') {
    await deleteAdminComment(row.targetId)
  } else if (row.targetType === 'rating') {
    let reason = ''
    try {
      const result = await ElMessageBox.prompt('删除评分必须填写原因（将写入审计并通知评分用户）', '填写删除原因', {
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        inputPlaceholder: '例如：疑似恶意刷分',
        inputValidator: (value) => (String(value || '').trim() ? true : '请填写删除原因')
      })
      reason = String(result.value || '').trim()
    } catch {
      return
    }
    await deleteAdminRating(row.targetId, reason || '删除违规评分')
  } else {
    await deleteAdminMessage(row.targetId)
  }
  ElMessage.success(`违规${label}已删除`)
  await Promise.all([
    loadReports(),
    activeTab.value === 'posts' ? loadPosts() : activeTab.value === 'comments' ? loadComments() : Promise.resolve()
  ])
}

onMounted(() => {
  loadBoardOptions()
  loadPosts()
  loadComments()
  loadReports()
})
</script>

<style scoped>
.status-tag--pending { background: rgba(201, 135, 58, 0.16); color: #9a5d18; }
.status-tag--rejected { background: var(--cf-danger-soft); color: var(--cf-danger); }
.board-tag {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--cf-clay-soft);
  color: var(--cf-clay);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.board-tag.is-off {
  background: var(--cf-paper);
  color: var(--cf-ink-3);
}
.moderation-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 18px;
  flex-wrap: wrap;
}

.moderation-tab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1px solid var(--cf-line);
  background: var(--cf-surface);
  color: var(--cf-ink-2);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.moderation-tab:hover {
  color: var(--cf-ink);
  border-color: var(--cf-line-strong);
}

.moderation-tab.is-active {
  background: var(--cf-ink);
  border-color: var(--cf-ink);
  color: #fffdf8;
}

.moderation-tab__count {
  font-size: 11px;
  opacity: 0.72;
}

.content-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.content-cell strong {
  font-size: 13px;
  color: var(--cf-ink);
  line-height: 1.45;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.content-cell span {
  font-size: 12px;
  color: var(--cf-ink-2);
  line-height: 1.55;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.content-cell .target-type {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--cf-clay);
  -webkit-line-clamp: 1;
}

.metrics {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
  color: var(--cf-ink-2);
}

.report-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--cf-danger-soft);
  color: var(--cf-danger);
  font-size: 12px;
  font-weight: 600;
}

.muted {
  color: var(--cf-ink-3);
}

.time-cell {
  font-size: 12px;
  color: var(--cf-ink-2);
  white-space: nowrap;
}

.post-title-cell {
  font-size: 13px;
  color: var(--cf-ink);
}

.reason-cell {
  font-size: 13px;
  color: var(--cf-ink);
  line-height: 1.6;
  word-break: break-word;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.row-actions--reports {
  gap: 4px;
}

.link-reset {
  border: none;
  background: transparent;
  color: var(--cf-clay);
  font-size: 12px;
  cursor: pointer;
  padding: 4px 6px;
}

.row-actions .act {
  border: 1px solid var(--cf-line-strong);
  background: var(--cf-surface);
  color: var(--cf-ink-2);
  border-radius: 999px;
  height: 28px;
  padding: 0 11px;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}

.row-actions .act:hover {
  color: var(--cf-ink);
  border-color: var(--cf-ink-3);
}

.row-actions .act--ok {
  color: var(--cf-olive);
  border-color: var(--cf-olive);
}

.row-actions .act--danger {
  color: var(--cf-danger);
  border-color: var(--cf-danger);
}

.row-actions .act--soft {
  color: var(--cf-ink-2);
}

.pin-meta {
  margin-top: 4px;
  font-size: 11px;
  color: var(--cf-ink-3);
}
</style>
