<template>
  <div class="users-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">USER MANAGEMENT</div>
        <h1>用户管理</h1>
        <p>查看用户资料与内容数据，支持禁止 / 恢复评分权限、禁言 / 解除禁言、封禁 / 解除封禁；物理删除仅允许明确标记且无正式内容的测试账号。所有操作必须填写原因并写入操作日志。不展示手机号、邮箱、密码及私信内容。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="删除记录" icon="file" variant="soft" @click="openDeletionLogs" />
        <CfButton
          v-if="selectedUsers.length"
          :label="`批量删除测试账号（${selectedUsers.length}）`"
          icon="trash"
          variant="danger"
          :loading="impactLoading"
          @click="openBatchDelete"
        />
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

        <el-table
          v-loading="loading"
          :data="list"
          row-key="id"
          style="width: 100%"
          @selection-change="onSelectionChange"
        >
          <el-table-column type="selection" width="44" :selectable="canSelectRow" />
          <el-table-column label="用户" min-width="230">
            <template #default="{ row }">
              <div class="user-cell">
                <el-avatar :size="34" :src="row.avatarUrl || undefined">{{ (row.nickname || '未').slice(0, 1) }}</el-avatar>
                <div class="user-cell__meta">
                  <strong>
                    {{ row.nickname || '未设置昵称' }}
                    <span v-if="row.isTestAccount" class="test-badge">测试账号</span>
                    <span v-if="isAdminRole(row.role)" class="admin-badge">{{ row.role === 'super_admin' ? '超级管理员' : '管理员' }}</span>
                  </strong>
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
              <span v-if="detail.isTestAccount" class="test-badge">测试账号</span>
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
          <CfButton
            v-if="!isAdminRole(detail.role)"
            :label="detail.isTestAccount ? '取消测试标记' : '标记为测试账号'"
            icon="tag"
            :variant="detail.isTestAccount ? 'soft' : 'ghost'"
            size="sm"
            @click="toggleTestAccount"
          />
          <CfButton
            v-if="detail.isTestAccount && !isAdminRole(detail.role)"
            label="删除测试账号"
            icon="trash"
            variant="danger"
            size="sm"
            @click="openSingleDelete"
          />
        </div>

        <div v-if="!isAdminRole(detail.role) && !detail.isTestAccount" class="delete-hint">
          正式用户默认不允许物理删除，请使用停用或注销流程；仅明确标记的测试账号可物理删除。
        </div>
        <div v-else-if="isAdminRole(detail.role)" class="delete-hint">
          管理员账号禁止删除。
        </div>
        <div v-else class="delete-hint delete-hint--test">
          该账号已标记为测试账号；物理删除前将自动备份关联数据并写入删除审计记录。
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

    <!-- 测试账号删除确认 -->
    <el-dialog
      v-model="deleteDialogVisible"
      width="760px"
      :close-on-click-modal="false"
      class="delete-dialog"
      append-to-body
    >
      <template #header>
        <div class="delete-dialog__head">
          <span class="delete-dialog__eyebrow">TEST ACCOUNT CLEANUP</span>
          <h3>{{ deleteMode === 'batch' ? `批量删除测试账号（${deleteImpacts.length}）` : '删除测试账号' }}</h3>
          <p>删除前将自动备份关联数据；物理删除不可恢复，请核对影响范围并填写原因。</p>
        </div>
      </template>

      <div v-if="impactLoading" class="delete-loading">正在汇总账号影响范围…</div>
      <template v-else>
        <div v-for="impact in deleteImpacts" :key="impact.user.id" class="delete-impact-card">
          <div class="delete-impact-card__head">
            <el-avatar :size="42" :src="impact.user.avatarUrl || undefined">
              {{ (impact.user.nickname || '未').slice(0, 1) }}
            </el-avatar>
            <div class="delete-impact-card__meta">
              <strong>
                {{ impact.user.nickname }}
                <span v-if="impact.user.isTestAccount" class="test-badge">测试账号</span>
              </strong>
              <span class="num muted">{{ impact.user.id }} · {{ impact.user.roleLabel }} · {{ impact.user.statusLabel }}</span>
            </div>
            <span v-if="impact.canDelete" class="delete-ok">可删除</span>
            <span v-else class="delete-block">不可删除</span>
          </div>

          <div class="impact-grid">
            <div class="impact-box"><span>帖子</span><strong class="num">{{ impact.counts.posts }}</strong></div>
            <div class="impact-box"><span>评论</span><strong class="num">{{ impact.counts.comments }}</strong></div>
            <div class="impact-box"><span>评分</span><strong class="num">{{ impact.counts.ratings }}</strong></div>
            <div class="impact-box"><span>通知</span><strong class="num">{{ impact.counts.notifications }}</strong></div>
            <div class="impact-box"><span>举报</span><strong class="num">{{ impact.counts.reports }}</strong></div>
            <div class="impact-box"><span>私信</span><strong class="num">{{ impact.counts.messages }}</strong></div>
            <div class="impact-box"><span>点赞</span><strong class="num">{{ impact.counts.likes }}</strong></div>
            <div class="impact-box"><span>收藏</span><strong class="num">{{ impact.counts.favorites }}</strong></div>
            <div class="impact-box"><span>关注</span><strong class="num">{{ impact.counts.follows }}</strong></div>
            <div class="impact-box"><span>提交店铺</span><strong class="num">{{ impact.counts.submittedShops }}</strong></div>
          </div>

          <div v-if="!impact.canDelete" class="impact-block-reason">
            <AppIcon name="shield" :size="14" />
            <span>{{ impact.blockReason }}</span>
          </div>
          <div v-else class="impact-ok-note">
            删除后将清理账号资料、登录账号、帖子、评论、评分、点赞、收藏、通知、举报与私信；不会删除店铺、榜单与平台正式评价。
          </div>
        </div>

        <div class="delete-form">
          <label class="delete-form__label">删除原因（必填，写入删除记录与操作日志）</label>
          <el-input
            v-model="deleteReason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="例如：测试环境遗留账号，清理测试数据"
          />
          <label class="delete-confirm-check">
            <el-checkbox v-model="deleteConfirmed" />
            <span>我已知晓：仅删除明确标记且无正式内容的测试账号，删除前自动备份，删除后不可恢复。</span>
          </label>
        </div>
      </template>

      <template #footer>
        <div class="delete-dialog__footer">
          <button type="button" class="delete-cancel" @click="deleteDialogVisible = false">取消</button>
          <button
            type="button"
            class="delete-submit"
            :disabled="!canConfirmDelete"
            @click="confirmDelete"
          >
            {{ deleting ? '正在删除…' : deleteMode === 'batch' ? '确认批量删除' : '确认删除测试账号' }}
          </button>
        </div>
      </template>
    </el-dialog>

    <!-- 删除记录 -->
    <el-drawer v-model="logsVisible" title="测试账号删除记录" size="760px" destroy-on-close>
      <div class="logs-head">
        <p>记录管理员、目标账号、处理方式、原因、影响范围与时间；不展示邮箱、手机号、登录凭证与备份快照内容。</p>
      </div>
      <el-table v-loading="logsLoading" :data="deletionLogs" row-key="id" size="small" style="width: 100%">
        <el-table-column label="时间" width="145">
          <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
        </el-table-column>
        <el-table-column label="管理员" width="110">
          <template #default="{ row }">{{ row.adminNickname }}</template>
        </el-table-column>
        <el-table-column label="目标账号" min-width="150">
          <template #default="{ row }">
            <strong>{{ row.targetNickname }}</strong>
            <div class="num muted">{{ shortId(row.targetUserId) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="方式" width="72">
          <template #default="{ row }"><span class="status-tag status-tag--offline">{{ row.mode === 'batch' ? '批量' : '单个' }}</span></template>
        </el-table-column>
        <el-table-column prop="reason" label="原因" min-width="180" show-overflow-tooltip />
        <el-table-column label="影响" min-width="190">
          <template #default="{ row }">
            <span class="num muted">{{ impactSummary(row.impact) }}</span>
          </template>
        </el-table-column>
        <template #empty><div class="empty-tip">暂无测试账号删除记录</div></template>
      </el-table>
      <el-pagination
        v-if="logsTotal > logsPageSize"
        background
        layout="total, prev, pager, next"
        :total="logsTotal"
        :page-size="logsPageSize"
        :current-page="logsPage"
        style="margin-top: 12px"
        @current-change="(p) => { logsPage = p; loadDeletionLogs() }"
      />
    </el-drawer>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import CfButton from '../components/CfButton.vue'
import AppIcon from '../components/AppIcon.vue'
import {
  banUser,
  batchDeleteTestAccounts,
  deleteTestAccount,
  getAdminUser,
  getDeleteImpact,
  listAdminUserAudit,
  listAdminUserComments,
  listAdminUserPosts,
  listAdminUserRatings,
  listAdminUserReports,
  listAdminUsers,
  listDeletionLogs,
  markTestAccount,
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

const selectedUsers = ref([])
const impactLoading = ref(false)
const deleteDialogVisible = ref(false)
const deleteMode = ref('single')
const deleteImpacts = ref([])
const deleteReason = ref('')
const deleteConfirmed = ref(false)
const deleting = ref(false)

const logsVisible = ref(false)
const logsLoading = ref(false)
const deletionLogs = ref([])
const logsTotal = ref(0)
const logsPage = ref(1)
const logsPageSize = ref(10)

function isAdminRole(role) {
  return role === 'admin' || role === 'super_admin'
}

function canSelectRow(row) {
  return Boolean(row.isTestAccount) && !isAdminRole(row.role)
}

function onSelectionChange(rows) {
  selectedUsers.value = rows || []
}

function impactSummary(impact) {
  const counts = (impact && impact.counts) || {}
  return `帖子 ${counts.posts || 0} · 评论 ${counts.comments || 0} · 评分 ${counts.ratings || 0} · 通知 ${counts.notifications || 0} · 举报 ${counts.reports || 0} · 私信 ${counts.messages || 0}`
}

const canConfirmDelete = computed(() => {
  if (!deleteImpacts.value.length || impactLoading.value || deleting.value) return false
  if (!deleteImpacts.value.every((item) => item.canDelete)) return false
  if (!String(deleteReason.value || '').trim()) return false
  return deleteConfirmed.value
})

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

async function toggleTestAccount() {
  if (!detail.value) return
  const target = detail.value
  const next = !target.isTestAccount
  try {
    await ElMessageBox.confirm(
      next
        ? `确认将「${target.nickname || '未设置昵称'}」标记为测试账号吗？标记后管理员可对其执行物理删除（仅限无正式内容时）。`
        : `确认取消「${target.nickname || '未设置昵称'}」的测试账号标记吗？取消后不允许物理删除。`,
      next ? '标记为测试账号' : '取消测试标记',
      { confirmButtonText: '确认', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  await markTestAccount(target.id, next, next ? '管理员标记为测试账号' : '管理员取消测试账号标记')
  ElMessage.success(next ? '已标记为测试账号' : '已取消测试账号标记')
  await refreshAll()
}

async function openSingleDelete() {
  if (!detail.value) return
  impactLoading.value = true
  deleteMode.value = 'single'
  deleteImpacts.value = []
  deleteReason.value = ''
  deleteConfirmed.value = false
  deleteDialogVisible.value = true
  try {
    const impact = await getDeleteImpact(detail.value.id)
    deleteImpacts.value = [impact]
  } catch {
    deleteDialogVisible.value = false
  } finally {
    impactLoading.value = false
  }
}

async function openBatchDelete() {
  if (!selectedUsers.value.length) return
  impactLoading.value = true
  deleteMode.value = 'batch'
  deleteImpacts.value = []
  deleteReason.value = ''
  deleteConfirmed.value = false
  deleteDialogVisible.value = true
  try {
    const impacts = await Promise.all(
      selectedUsers.value.map((user) => getDeleteImpact(user.id))
    )
    deleteImpacts.value = impacts
  } catch {
    deleteDialogVisible.value = false
  } finally {
    impactLoading.value = false
  }
}

async function confirmDelete() {
  if (!canConfirmDelete.value) {
    if (!deleteImpacts.value.every((item) => item.canDelete)) {
      ElMessage.warning('所选账号包含不可物理删除的账号，请先处理正式内容或使用停用 / 注销')
    } else if (!deleteReason.value.trim()) {
      ElMessage.warning('请填写删除原因')
    } else if (!deleteConfirmed.value) {
      ElMessage.warning('请勾选二次确认')
    }
    return
  }
  const reason = deleteReason.value.trim()
  try {
    await ElMessageBox.confirm(
      deleteMode.value === 'batch'
        ? `再次确认：将物理删除 ${deleteImpacts.value.length} 个测试账号，删除前自动备份，删除后不可恢复。是否继续？`
        : `再次确认：将物理删除测试账号「${deleteImpacts.value[0].user.nickname}」，删除前自动备份，删除后不可恢复。是否继续？`,
      '二次确认：永久删除',
      {
        confirmButtonText: '继续删除',
        cancelButtonText: '取消',
        type: 'warning',
        confirmButtonClass: 'el-button--danger'
      }
    )
  } catch {
    return
  }
  deleting.value = true
  try {
    if (deleteMode.value === 'batch') {
      await batchDeleteTestAccounts(deleteImpacts.value.map((item) => item.user.id), reason)
      ElMessage.success('测试账号已批量删除，已自动备份并记录删除审计')
    } else {
      await deleteTestAccount(deleteImpacts.value[0].user.id, reason)
      ElMessage.success('测试账号已删除，已自动备份并记录删除审计')
    }
    deleteDialogVisible.value = false
    selectedUsers.value = []
    if (detail.value && !detail.value.isTestAccount) {
      // no-op
    }
    if (detail.value && deleteImpacts.value.some((item) => item.user.id === detail.value.id)) {
      drawerVisible.value = false
      detail.value = null
    } else if (detail.value) {
      await refreshAll()
    }
    await load()
  } catch {
    // 请求层已提示
  } finally {
    deleting.value = false
  }
}

async function openDeletionLogs() {
  logsVisible.value = true
  logsPage.value = 1
  await loadDeletionLogs()
}

async function loadDeletionLogs() {
  logsLoading.value = true
  try {
    const data = await listDeletionLogs({ page: logsPage.value, pageSize: logsPageSize.value })
    deletionLogs.value = data.list || []
    logsTotal.value = data.total || 0
  } finally {
    logsLoading.value = false
  }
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
.test-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  margin-left: 4px;
  border-radius: 999px;
  background: var(--cf-amber-soft);
  color: var(--cf-amber);
  font-size: 10px;
  font-weight: 600;
  vertical-align: middle;
}
.admin-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  margin-left: 4px;
  border-radius: 999px;
  background: var(--cf-clay-soft);
  color: var(--cf-clay);
  font-size: 10px;
  font-weight: 600;
  vertical-align: middle;
}
.delete-hint {
  margin: 4px 0 12px;
  padding: 9px 12px;
  border: 1px solid var(--cf-line);
  border-radius: 12px;
  background: var(--cf-paper);
  color: var(--cf-ink-3);
  font-size: 12px;
  line-height: 1.6;
}
.delete-hint--test {
  border-color: rgba(142, 42, 32, 0.16);
  background: var(--cf-danger-soft);
  color: var(--cf-danger);
}
.delete-dialog__head h3 { margin: 4px 0 6px; font-family: var(--cf-font-serif); font-size: 20px; color: var(--cf-ink); }
.delete-dialog__head p { margin: 0; font-size: 12px; color: var(--cf-ink-3); line-height: 1.6; }
.delete-dialog__eyebrow { font-size: 10px; letter-spacing: 0.14em; color: var(--cf-clay); font-weight: 600; }
.delete-loading { padding: 30px 0; text-align: center; font-size: 13px; color: var(--cf-ink-3); }
.delete-impact-card {
  padding: 14px;
  margin-bottom: 14px;
  border: 1px solid var(--cf-line);
  border-radius: 16px;
  background: var(--cf-paper);
}
.delete-impact-card__head { display: flex; align-items: center; gap: 11px; margin-bottom: 12px; }
.delete-impact-card__meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.delete-impact-card__meta strong { font-size: 14px; color: var(--cf-ink); }
.delete-ok { font-size: 11px; font-weight: 600; color: var(--cf-olive); background: var(--cf-olive-soft); padding: 4px 9px; border-radius: 999px; }
.delete-block { font-size: 11px; font-weight: 600; color: var(--cf-danger); background: var(--cf-danger-soft); padding: 4px 9px; border-radius: 999px; }
.impact-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
.impact-box { display: flex; flex-direction: column; gap: 3px; padding: 8px 9px; border: 1px solid var(--cf-line); border-radius: 10px; background: var(--cf-card); }
.impact-box span { font-size: 11px; color: var(--cf-ink-3); }
.impact-box strong { font-size: 16px; color: var(--cf-ink); font-variant-numeric: tabular-nums; }
.impact-block-reason { display: flex; align-items: flex-start; gap: 6px; margin-top: 10px; padding: 8px 10px; border-radius: 10px; background: var(--cf-danger-soft); color: var(--cf-danger); font-size: 12px; line-height: 1.55; }
.impact-ok-note { margin-top: 10px; font-size: 12px; line-height: 1.6; color: var(--cf-ink-2); }
.delete-form { display: flex; flex-direction: column; gap: 8px; margin-top: 4px; }
.delete-form__label { font-size: 12px; font-weight: 600; color: var(--cf-ink-2); }
.delete-confirm-check { display: flex; align-items: flex-start; gap: 8px; margin-top: 6px; font-size: 12px; line-height: 1.55; color: var(--cf-ink-2); cursor: pointer; }
.delete-dialog__footer { display: flex; justify-content: flex-end; gap: 10px; }
.delete-cancel {
  height: 36px; padding: 0 18px; border-radius: 999px; border: 1px solid var(--cf-line);
  background: var(--cf-card); color: var(--cf-ink-2); font-size: 13px; cursor: pointer;
}
.delete-submit {
  height: 36px; padding: 0 20px; border-radius: 999px; border: 1px solid var(--cf-danger);
  background: var(--cf-danger); color: #fffdf8; font-size: 13px; font-weight: 600; cursor: pointer;
  transition: opacity 0.2s ease, background-color 0.2s ease;
}
.delete-submit:disabled { opacity: 0.42; cursor: not-allowed; background: var(--cf-danger-soft); color: var(--cf-danger); border-color: rgba(142, 42, 32, 0.2); }
.logs-head p { margin: 0 0 12px; font-size: 12px; line-height: 1.65; color: var(--cf-ink-3); }
</style>
