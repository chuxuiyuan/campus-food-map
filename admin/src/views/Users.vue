<template>
  <div class="users-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">USER MANAGEMENT</div>
        <h1>用户管理</h1>
        <p>查看用户资料与内容数据，支持禁止 / 恢复评分权限、禁言 / 解除禁言、封禁 / 解除封禁；所有操作必须填写原因并写入操作日志。不展示手机号、邮箱、密码及私信内容。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新" icon="refresh" variant="ghost" :loading="loading" @click="load" />
      </div>
    </div>

    <div class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-input
              v-model="filters.keyword"
              placeholder="搜索昵称或用户 ID"
              clearable
              style="width: 230px"
              @keyup.enter="search"
              @clear="search"
            />
            <el-select v-model="filters.status" placeholder="全部账号状态" clearable style="width: 150px" @change="search">
              <el-option label="正常" value="active" />
              <el-option label="已禁言" value="muted" />
              <el-option label="已封禁" value="banned" />
            </el-select>
            <el-date-picker
              v-model="filters.dateRange"
              type="daterange"
              value-format="YYYY-MM-DD"
              range-separator="至"
              start-placeholder="注册开始日期"
              end-placeholder="注册结束日期"
              style="width: 260px"
              @change="search"
            />
            <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="search" />
            <CfButton label="重置" icon="refresh" variant="ghost" size="sm" @click="resetFilters" />
          </div>
          <span class="toolbar__count num">共 {{ total }} 位用户</span>
        </div>

        <el-table v-loading="loading" :data="list" row-key="id" style="width: 100%">
          <el-table-column label="用户" min-width="210">
            <template #default="{ row }">
              <div class="user-cell">
                <el-avatar :size="34" :src="row.avatarUrl || undefined">{{ (row.nickname || '未').slice(0, 1) }}</el-avatar>
                <div class="user-cell__meta">
                  <strong>{{ row.nickname || '未设置昵称' }}</strong>
                  <span class="num muted" :title="row.id">{{ shortId(row.id) }}</span>
                </div>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="账号状态" width="180">
            <template #default="{ row }">
              <div class="status-cell">
                <span class="status-tag" :class="statusClass(row.status)">{{ statusLabel(row.status) }}</span>
                <span v-if="!row.ratingAllowed" class="status-tag status-tag--offline">禁止评分</span>
                <span v-if="row.status === 'muted' && row.mutedUntil" class="num muted">至 {{ formatTime(row.mutedUntil) }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="注册时间" width="150">
            <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
          </el-table-column>
          <el-table-column label="最近登录" width="150">
            <template #default="{ row }"><span class="num">{{ formatTime(row.lastLoginAt) }}</span></template>
          </el-table-column>
          <el-table-column label="内容数据" width="190">
            <template #default="{ row }">
              <span class="num muted">帖子 {{ row.postCount }} · 评论 {{ row.commentCount }} · 评分 {{ row.ratingCount }} · 举报 {{ row.reportCount }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="100" fixed="right">
            <template #default="{ row }">
              <button type="button" class="row-act" @click="openDetail(row)">查看 / 管理</button>
            </template>
          </el-table-column>
          <template #empty><div class="empty-tip">没有符合条件的用户</div></template>
        </el-table>

        <el-pagination
          v-if="total > pageSize"
          background
          layout="total, prev, pager, next"
          :total="total"
          :page-size="pageSize"
          :current-page="page"
          @current-change="(p) => { page = p; load() }"
        />
      </div>
    </div>

    <el-drawer v-model="drawerVisible" title="用户详情与管理" size="920px" destroy-on-close>
      <template v-if="detail">
        <div class="detail-head">
          <el-avatar :size="52" :src="detail.avatarUrl || undefined">{{ (detail.nickname || '未').slice(0, 1) }}</el-avatar>
          <div class="detail-head__meta">
            <h3>{{ detail.nickname || '未设置昵称' }}</h3>
            <span class="num muted">用户 ID：{{ detail.id }}</span>
            <div class="status-cell">
              <span class="status-tag" :class="statusClass(detail.status)">{{ statusLabel(detail.status) }}</span>
              <span v-if="!detail.ratingAllowed" class="status-tag status-tag--offline">禁止评分</span>
              <span v-if="detail.status === 'muted' && detail.mutedUntil" class="num muted">禁言至 {{ formatTime(detail.mutedUntil) }}</span>
            </div>
          </div>
        </div>

        <div class="detail-stats">
          <div class="stat-box"><span>帖子</span><strong class="num">{{ detail.postCount }}</strong></div>
          <div class="stat-box"><span>评论</span><strong class="num">{{ detail.commentCount }}</strong></div>
          <div class="stat-box"><span>评分</span><strong class="num">{{ detail.ratingCount }}</strong></div>
          <div class="stat-box"><span>举报</span><strong class="num">{{ detail.reportCount }}</strong></div>
          <div class="stat-box"><span>违规/操作记录</span><strong class="num">{{ detail.violationCount }}</strong></div>
        </div>

        <div class="detail-actions">
          <CfButton
            v-if="detail.ratingAllowed"
            label="禁止评分"
            icon="lock"
            variant="ghost"
            size="sm"
            @click="changeRatingPermission(false)"
          />
          <CfButton
            v-else
            label="恢复评分"
            icon="check"
            variant="soft"
            size="sm"
            @click="changeRatingPermission(true)"
          />
          <CfButton
            v-if="detail.status === 'muted'"
            label="解除禁言"
            icon="check"
            variant="soft"
            size="sm"
            @click="doUnmute"
          />
          <CfButton
            v-else
            label="禁言"
            icon="lock"
            variant="ghost"
            size="sm"
            @click="doMute"
          />
          <CfButton
            v-if="detail.status === 'banned'"
            label="解除封禁"
            icon="check"
            variant="soft"
            size="sm"
            @click="doUnban"
          />
          <CfButton
            v-else
            label="封禁"
            icon="shield"
            variant="danger"
            size="sm"
            @click="doBan"
          />
        </div>

        <div class="detail-info">
          <span>注册时间：<b class="num">{{ formatTime(detail.createdAt) }}</b></span>
          <span>最近登录：<b class="num">{{ formatTime(detail.lastLoginAt) }}</b></span>
          <span>最近处理原因：{{ detail.reason || '—' }}</span>
        </div>

        <el-tabs v-model="activeTab" @tab-change="onTabChange">
          <el-tab-pane label="发布的帖子" name="posts">
            <el-table :data="posts.list" size="small" style="width: 100%">
              <el-table-column label="ID" width="64">
                <template #default="{ row }"><span class="num">{{ row.id }}</span></template>
              </el-table-column>
              <el-table-column label="内容" min-width="260">
                <template #default="{ row }">
                  <strong v-if="row.title">{{ row.title }}</strong>
                  <div class="clamp">{{ row.content }}</div>
                </template>
              </el-table-column>
              <el-table-column label="状态" width="90">
                <template #default="{ row }">
                  <span class="status-tag" :class="row.status === 'published' ? 'status-tag--ok' : 'status-tag--offline'">{{ row.status }}</span>
                </template>
              </el-table-column>
              <el-table-column label="发布时间" width="140">
                <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
              </el-table-column>
              <template #empty><div class="empty-tip">该用户暂无帖子</div></template>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="评论" name="comments">
            <el-table :data="comments.list" size="small" style="width: 100%">
              <el-table-column label="ID" width="64">
                <template #default="{ row }"><span class="num">{{ row.id }}</span></template>
              </el-table-column>
              <el-table-column label="所属帖子" min-width="160">
                <template #default="{ row }">{{ row.postTitle || `帖子 #${row.postId}` }}</template>
              </el-table-column>
              <el-table-column label="评论内容" min-width="220">
                <template #default="{ row }"><span class="clamp">{{ row.content }}</span></template>
              </el-table-column>
              <el-table-column label="时间" width="140">
                <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
              </el-table-column>
              <template #empty><div class="empty-tip">该用户暂无评论</div></template>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="评分记录" name="ratings">
            <el-table :data="ratings.list" size="small" style="width: 100%">
              <el-table-column label="ID" width="64">
                <template #default="{ row }"><span class="num">{{ row.id }}</span></template>
              </el-table-column>
              <el-table-column label="店铺" min-width="140">
                <template #default="{ row }">{{ row.shopName || `店铺 #${row.shopId}` }}</template>
              </el-table-column>
              <el-table-column label="评分" width="80">
                <template #default="{ row }"><span class="num">{{ Number(row.score).toFixed(1) }}</span></template>
              </el-table-column>
              <el-table-column label="评价" min-width="220">
                <template #default="{ row }"><span class="clamp">{{ row.review || '—' }}</span></template>
              </el-table-column>
              <el-table-column label="状态" width="90">
                <template #default="{ row }">
                  <span class="status-tag" :class="row.status === 'active' ? 'status-tag--ok' : 'status-tag--offline'">{{ ratingStatusLabel(row.status) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="时间" width="140">
                <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
              </el-table-column>
              <template #empty><div class="empty-tip">该用户暂无评分记录</div></template>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="举报记录" name="reports">
            <el-table :data="reports.list" size="small" style="width: 100%">
              <el-table-column label="ID" width="64">
                <template #default="{ row }"><span class="num">{{ row.id }}</span></template>
              </el-table-column>
              <el-table-column label="被举报对象" min-width="200">
                <template #default="{ row }">
                  <span class="target-type">{{ targetTypeLabel(row.targetType) }} #{{ row.targetId }}</span>
                  <div class="clamp">{{ row.target?.title || '—' }}</div>
                  <div class="clamp muted">{{ row.target?.content || '—' }}</div>
                </template>
              </el-table-column>
              <el-table-column label="举报原因" min-width="170">
                <template #default="{ row }"><span class="clamp">{{ row.reason }}</span></template>
              </el-table-column>
              <el-table-column label="状态" width="90">
                <template #default="{ row }">
                  <span class="status-tag" :class="row.status === 'resolved' ? 'status-tag--ok' : row.status === 'rejected' ? 'status-tag--offline' : 'status-tag--pending'">{{ reportStatusLabel(row.status) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="举报时间" width="140">
                <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
              </el-table-column>
              <template #empty><div class="empty-tip">该用户暂无举报记录</div></template>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="违规与操作日志" name="audit">
            <el-table :data="audit.list" size="small" style="width: 100%">
              <el-table-column label="操作类型" width="150">
                <template #default="{ row }"><span class="status-tag status-tag--offline">{{ row.action }}</span></template>
              </el-table-column>
              <el-table-column label="对象" width="130">
                <template #default="{ row }">{{ targetTypeLabel(row.targetType) }} #{{ row.targetId }}</template>
              </el-table-column>
              <el-table-column label="管理员" width="120">
                <template #default="{ row }">{{ row.adminName || '管理员' }}</template>
              </el-table-column>
              <el-table-column prop="reason" label="原因 / 处理说明" min-width="200" />
              <el-table-column label="时间" width="140">
                <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
              </el-table-column>
              <template #empty><div class="empty-tip">该用户暂无违规或操作记录</div></template>
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </template>
    </el-drawer>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import CfButton from '../components/CfButton.vue'
import {
  banUser,
  getAdminUser,
  listAdminUserAudit,
  listAdminUserComments,
  listAdminUserPosts,
  listAdminUserRatings,
  listAdminUserReports,
  listAdminUsers,
  muteUser,
  setUserRatingPermission,
  unbanUser,
  unmuteUser
} from '../api/users.js'

const loading = ref(false)
const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const filters = reactive({ keyword: '', status: '', dateRange: [] })

const drawerVisible = ref(false)
const detail = ref(null)
const activeTab = ref('posts')
const posts = reactive({ list: [], total: 0, loaded: false })
const comments = reactive({ list: [], total: 0, loaded: false })
const ratings = reactive({ list: [], total: 0, loaded: false })
const reports = reactive({ list: [], total: 0, loaded: false })
const audit = reactive({ list: [], total: 0, loaded: false })

function shortId(id) {
  return id ? `${String(id).slice(0, 8)}…${String(id).slice(-4)}` : '—'
}

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function statusLabel(status) {
  if (status === 'muted') return '已禁言'
  if (status === 'banned') return '已封禁'
  return '正常'
}

function statusClass(status) {
  if (status === 'banned') return 'status-tag--danger'
  if (status === 'muted') return 'status-tag--pending'
  return 'status-tag--ok'
}

function ratingStatusLabel(status) {
  if (status === 'hidden') return '已隐藏'
  if (status === 'deleted') return '已删除'
  return '正常'
}

function reportStatusLabel(status) {
  if (status === 'resolved') return '已处理'
  if (status === 'rejected') return '已驳回'
  return '待处理'
}

function targetTypeLabel(type) {
  const map = { user: '用户', post: '帖子', comment: '评论', rating: '评分', ranking: '榜单', message: '私信', shop_rating: '评分' }
  return map[type] || type || '对象'
}

async function load() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize: pageSize.value }
    if (filters.keyword.trim()) params.keyword = filters.keyword.trim()
    if (filters.status) params.status = filters.status
    if (filters.dateRange && filters.dateRange.length === 2) {
      params.createdFrom = filters.dateRange[0]
      params.createdTo = filters.dateRange[1]
    }
    const data = await listAdminUsers(params)
    list.value = data.list || []
    total.value = data.total || 0
  } finally {
    loading.value = false
  }
}

function search() {
  page.value = 1
  load()
}

function resetFilters() {
  filters.keyword = ''
  filters.status = ''
  filters.dateRange = []
  search()
}

function resetTabs() {
  for (const bucket of [posts, comments, ratings, reports, audit]) {
    bucket.list = []
    bucket.total = 0
    bucket.loaded = false
  }
}

async function loadTab(tab) {
  if (!detail.value) return
  const id = detail.value.id
  try {
    if (tab === 'posts' && !posts.loaded) {
      const data = await listAdminUserPosts(id, { page: 1, pageSize: 20 })
      posts.list = data.list || []
      posts.total = data.total || 0
      posts.loaded = true
    } else if (tab === 'comments' && !comments.loaded) {
      const data = await listAdminUserComments(id, { page: 1, pageSize: 20 })
      comments.list = data.list || []
      comments.total = data.total || 0
      comments.loaded = true
    } else if (tab === 'ratings' && !ratings.loaded) {
      const data = await listAdminUserRatings(id, { page: 1, pageSize: 20 })
      ratings.list = data.list || []
      ratings.total = data.total || 0
      ratings.loaded = true
    } else if (tab === 'reports' && !reports.loaded) {
      const data = await listAdminUserReports(id, { page: 1, pageSize: 20 })
      reports.list = data.list || []
      reports.total = data.total || 0
      reports.loaded = true
    } else if (tab === 'audit' && !audit.loaded) {
      const data = await listAdminUserAudit(id, { page: 1, pageSize: 20 })
      audit.list = data.list || []
      audit.total = data.total || 0
      audit.loaded = true
    }
  } catch {
    // 请求层已统一提示
  }
}

function onTabChange(tab) {
  loadTab(tab)
}

async function openDetail(row) {
  const data = await getAdminUser(row.id)
  detail.value = data
  activeTab.value = 'posts'
  resetTabs()
  drawerVisible.value = true
  await loadTab('posts')
}

async function refreshAll() {
  if (!detail.value) return
  const id = detail.value.id
  detail.value = await getAdminUser(id)
  await load()
  resetTabs()
  await loadTab(activeTab.value)
}

async function promptReason(title, label) {
  const res = await ElMessageBox.prompt(label, title, {
    confirmButtonText: '确认',
    cancelButtonText: '取消',
    inputValidator: (v) => (v && v.trim() ? true : '必须填写操作原因'),
    inputErrorMessage: '必须填写操作原因'
  }).catch(() => null)
  if (!res || res.value === null || res.value === undefined) return null
  const value = String(res.value).trim()
  return value || null
}

async function changeRatingPermission(ratingAllowed) {
  if (!detail.value) return
  const reason = await promptReason(
    ratingAllowed ? '恢复评分权限' : '禁止评分',
    ratingAllowed ? '恢复原因（必填）' : '禁止评分原因（必填，如多次恶意刷分）'
  )
  if (!reason) return
  await setUserRatingPermission(detail.value.id, ratingAllowed, reason)
  ElMessage.success(ratingAllowed ? '已恢复该用户评分权限' : '已禁止该用户评分')
  await refreshAll()
}

async function doMute() {
  if (!detail.value) return
  const reason = await promptReason('禁言用户', '禁言原因（必填）')
  if (!reason) return
  await muteUser(detail.value.id, { reason })
  ElMessage.success('已禁言该用户')
  await refreshAll()
}

async function doUnmute() {
  if (!detail.value) return
  const reason = await promptReason('解除禁言', '解除禁言原因（必填）')
  if (!reason) return
  await unmuteUser(detail.value.id, reason)
  ElMessage.success('已解除禁言')
  await refreshAll()
}

async function doBan() {
  if (!detail.value) return
  const reason = await promptReason('封禁用户', '封禁原因（必填，被封禁用户将无法登录）')
  if (!reason) return
  await banUser(detail.value.id, reason)
  ElMessage.success('已封禁该用户')
  await refreshAll()
}

async function doUnban() {
  if (!detail.value) return
  const reason = await promptReason('解除封禁', '解除封禁原因（必填）')
  if (!reason) return
  await unbanUser(detail.value.id, reason)
  ElMessage.success('已解除封禁')
  await refreshAll()
}

onMounted(load)
</script>

<style scoped>
.toolbar__count { font-size: 12px; color: var(--cf-ink-3); }
.toolbar__filters { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.muted { color: var(--cf-ink-3); font-size: 12px; }
.user-cell { display: flex; align-items: center; gap: 10px; }
.user-cell__meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.user-cell__meta strong { font-size: 13px; font-weight: 600; color: var(--cf-ink); }
.status-cell { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.row-act { border: 1px solid var(--cf-line); background: var(--cf-paper); color: var(--cf-ink); padding: 5px 10px; border-radius: 999px; font-size: 12px; cursor: pointer; }
.row-act:hover { border-color: var(--cf-clay); color: var(--cf-clay); }
.detail-head { display: flex; gap: 14px; align-items: center; padding-bottom: 14px; border-bottom: 1px solid var(--cf-line); }
.detail-head__meta { display: flex; flex-direction: column; gap: 5px; }
.detail-head__meta h3 { margin: 0; font-size: 20px; }
.detail-stats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin: 14px 0; }
.stat-box { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border: 1px solid var(--cf-line); border-radius: 12px; background: var(--cf-paper); }
.stat-box span { font-size: 12px; color: var(--cf-ink-3); }
.stat-box strong { font-size: 18px; color: var(--cf-ink); }
.detail-actions { display: flex; flex-wrap: wrap; gap: 10px; margin: 12px 0; }
.detail-info { display: flex; flex-wrap: wrap; gap: 16px; font-size: 12px; color: var(--cf-ink-3); margin-bottom: 8px; }
.target-type { display: inline-block; font-size: 12px; color: var(--cf-ink-3); margin-right: 6px; }
.clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; white-space: pre-wrap; word-break: break-word; }
</style>
