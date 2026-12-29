<template>
  <div class="poll-reports-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">POLL REPORTS</div>
        <h1>投票举报</h1>
        <p>查看社区投票、投票选项、所属帖子与投票评论的举报工单。支持受理、驳回、隐藏 / 恢复投票、删除投票、删除单个选项与删除所属帖子；处理结果会在同一事务内通过站内短信通知举报人，所有操作写入管理员操作记录。</p>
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
              class="toolbar__search"
              placeholder="搜索投票 / 选项 / 帖子 / 评论 / 举报人"
              clearable
              @keyup.enter="search"
              @clear="search"
            >
              <template #prefix><AppIcon name="search" :size="16" /></template>
            </el-input>
            <el-select v-model="filters.status" placeholder="全部状态" clearable style="width: 132px" @change="search">
              <el-option label="待受理" value="pending" />
              <el-option label="已受理" value="accepted" />
              <el-option label="已处理" value="resolved" />
              <el-option label="已驳回" value="rejected" />
            </el-select>
            <el-select v-model="filters.targetType" placeholder="全部对象" clearable style="width: 132px" @change="search">
              <el-option label="整个投票" value="poll" />
              <el-option label="投票选项" value="option" />
              <el-option label="所属帖子" value="post" />
              <el-option label="投票评论" value="comment" />
            </el-select>
            <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="search" />
            <button v-if="hasFilters" type="button" class="link-reset" @click="resetFilters">重置筛选</button>
          </div>
          <span class="toolbar__count num">共 {{ total }} 条举报</span>
        </div>

        <div class="panel-body">
          <el-table
            v-loading="loading"
            :data="list"
            row-key="id"
            style="width: 100%"
            :header-cell-style="{ padding: '10px 0' }"
            :cell-style="{ padding: '12px 0' }"
          >
            <el-table-column type="expand" width="38">
              <template #default="{ row }">
                <div class="expand-grid">
                  <div class="expand-card">
                    <span class="expand-label">投票与选项</span>
                    <strong>{{ row.poll?.title || '投票已删除' }}</strong>
                    <div class="expand-tags">
                      <span class="status-pill" :class="pollStatusClass(row.poll?.status)">
                        {{ pollStatusLabel(row.poll?.status) }}
                      </span>
                      <span v-if="row.poll?.deleted" class="muted">已物理删除，历史举报保留</span>
                    </div>
                    <div v-if="row.poll?.options?.length" class="poll-options-list">
                      <div v-for="opt in row.poll.options" :key="opt.id" class="poll-option-line">
                        <span class="poll-option-line__text">{{ opt.text }}</span>
                        <span class="num muted">{{ opt.count }} 票</span>
                        <button
                          type="button"
                          class="mini-danger"
                          @click.stop="openDelete(row, 'option', opt)"
                        >删除选项</button>
                      </div>
                    </div>
                    <span v-else-if="row.poll && !row.poll.deleted" class="muted">暂无选项</span>
                  </div>
                  <div class="expand-card">
                    <span class="expand-label">所属帖子</span>
                    <strong>{{ row.post?.title || '未关联帖子' }}</strong>
                    <span v-if="row.post" class="muted">{{ postStatusLabel(row.post?.status) }} · 帖子 ID {{ row.post.id }}</span>
                    <span v-else class="muted">该投票未关联帖子</span>
                  </div>
                  <div class="expand-card">
                    <span class="expand-label">举报与处理</span>
                    <span>举报人：{{ row.reporter?.nickname || '未设置昵称' }}（{{ shortId(row.reporter?.id) }}）</span>
                    <span>举报说明：{{ row.reason || row.reasonLabel }}</span>
                    <span>处理说明：{{ row.handleNote || '暂未填写' }}</span>
                    <span v-if="row.handledAt">
                      处理人：{{ row.handlerNickname || '管理员' }} · {{ formatTime(row.handledAt) }}
                    </span>
                    <span v-if="row.targetType === 'comment' && row.target?.content" class="clamp">
                      评论节选：{{ row.target.content }}
                    </span>
                  </div>
                </div>
              </template>
            </el-table-column>

            <el-table-column prop="id" label="ID" width="52">
              <template #default="{ row }"><span class="num">#{{ row.id }}</span></template>
            </el-table-column>

            <el-table-column label="举报原因" min-width="160">
              <template #default="{ row }">
                <div class="reason-cell">
                  <span class="reason-pill">{{ row.reasonLabel }}</span>
                  <span v-if="row.reason" class="clamp reason-text">{{ row.reason }}</span>
                  <span v-else class="muted">未填写补充说明</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="被举报对象" min-width="200">
              <template #default="{ row }">
                <div class="target-cell">
                  <span class="target-type">{{ targetTypeLabel(row.targetType) }}</span>
                  <strong class="clamp">{{ row.targetLabel }}</strong>
                  <span v-if="row.targetType === 'option' && row.target?.content" class="muted clamp">
                    选项内容：{{ row.target.content }}
                  </span>
                  <span v-else-if="row.targetType === 'comment' && row.target?.content" class="muted clamp">
                    {{ row.target.content }}
                  </span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="投票与所属帖子" min-width="218">
              <template #default="{ row }">
                <div class="target-cell">
                  <strong class="clamp">{{ row.poll?.title || '投票已删除' }}</strong>
                  <div class="inline-tags">
                    <span class="status-pill" :class="pollStatusClass(row.poll?.status)">
                      {{ pollStatusLabel(row.poll?.status) }}
                    </span>
                    <span v-if="row.poll && !row.poll.deleted" class="muted num">
                      {{ row.poll.options?.length || 0 }} 个选项
                    </span>
                  </div>
                  <span v-if="row.post" class="muted clamp post-line">
                    帖子：{{ row.post.title }} · {{ postStatusLabel(row.post.status) }}
                  </span>
                  <span v-else class="muted">未关联帖子</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="举报人" width="96">
              <template #default="{ row }">
                <div class="target-cell">
                  <span>{{ row.reporter?.nickname || '未设置昵称' }}</span>
                  <span class="muted num">{{ shortId(row.reporter?.id) }}</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="状态" width="80">
              <template #default="{ row }">
                <span class="status-pill" :class="`status-pill--${row.status}`">{{ statusLabel(row.status) }}</span>
              </template>
            </el-table-column>

            <el-table-column label="举报时间" width="118">
              <template #default="{ row }">
                <span class="num muted time-cell">{{ formatTime(row.createdAt) }}</span>
              </template>
            </el-table-column>

            <el-table-column label="操作" width="222" fixed="right">
              <template #default="{ row }">
                <div class="row-actions">
                  <button
                    v-if="row.status === 'pending'"
                    type="button"
                    class="op-btn op-btn--primary"
                    @click.stop="onAccept(row)"
                  >受理</button>
                  <button
                    v-if="row.status === 'pending' || row.status === 'accepted'"
                    type="button"
                    class="op-btn op-btn--ghost"
                    @click.stop="onReject(row)"
                  >驳回</button>
                  <button
                    v-if="row.poll && !row.poll.deleted && row.poll.status === 'published'"
                    type="button"
                    class="op-btn op-btn--ghost"
                    @click.stop="onHide(row)"
                  >隐藏投票</button>
                  <button
                    v-if="row.poll && !row.poll.deleted && row.poll.status === 'hidden'"
                    type="button"
                    class="op-btn op-btn--soft"
                    @click.stop="onRestore(row)"
                  >恢复投票</button>
                  <button
                    v-if="row.poll && !row.poll.deleted"
                    type="button"
                    class="op-btn op-btn--danger"
                    @click.stop="openDelete(row, 'poll')"
                  >删除投票</button>
                  <button
                    v-if="row.targetType === 'option' && row.optionId && row.poll && !row.poll.deleted"
                    type="button"
                    class="op-btn op-btn--danger"
                    @click.stop="openDelete(row, 'option', { id: row.optionId, text: row.target?.optionText })"
                  >删除选项</button>
                  <button
                    v-if="row.post && row.poll && !row.poll.deleted && row.post.status === 'published'"
                    type="button"
                    class="op-btn op-btn--danger"
                    @click.stop="openDelete(row, 'post')"
                  >删除帖子</button>
                </div>
              </template>
            </el-table-column>
          </el-table>

          <el-empty v-if="!loading && !list.length" description="暂无投票举报" :image-size="80" />

          <div v-if="total > pageSize" class="pager">
            <el-pagination
              layout="prev, pager, next"
              :total="total"
              :page-size="pageSize"
              :current-page="page"
              background
              @current-change="onPageChange"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- 删除确认弹窗 -->
    <el-dialog
      v-model="deleteDialogVisible"
      width="760px"
      :close-on-click-modal="false"
      class="poll-delete-dialog"
      append-to-body
    >
      <template #header>
        <div class="poll-delete-dialog__head">
          <span class="poll-delete-dialog__eyebrow">POLL CLEANUP</span>
          <h3>{{ deleteTitle }}</h3>
          <p>删除前请核对影响范围；操作将写入管理员操作记录，关联待处理举报将同步处理并通过站内短信通知举报人。</p>
        </div>
      </template>

      <div v-if="impactLoading" class="poll-delete-loading">正在汇总删除影响范围…</div>
      <template v-else-if="deleteImpact">
        <div class="poll-delete-card">
          <div class="poll-delete-card__head">
            <span class="poll-delete-icon"><AppIcon name="flag" :size="16" /></span>
            <div class="poll-delete-card__meta">
              <strong>{{ deleteTargetTitle }}</strong>
              <span class="muted">{{ deleteTargetSubtitle }}</span>
            </div>
            <span class="poll-delete-ok">可删除</span>
          </div>

          <div class="poll-impact-grid">
            <div class="poll-impact-box">
              <span>{{ deleteTarget.type === 'option' ? '删除选项' : '投票选项' }}</span>
              <strong class="num">{{ deleteImpact.counts.options }}</strong>
            </div>
            <div class="poll-impact-box">
              <span>投票记录</span>
              <strong class="num">{{ deleteImpact.counts.votes }}</strong>
            </div>
            <div class="poll-impact-box">
              <span>待处理举报</span>
              <strong class="num">{{ deleteImpact.counts.pendingReports }}</strong>
            </div>
            <div class="poll-impact-box">
              <span>关联举报</span>
              <strong class="num">{{ deleteImpact.counts.totalReports }}</strong>
            </div>
            <div class="poll-impact-box">
              <span>{{ deleteTarget.type === 'post' ? '下架帖子' : '关联帖子' }}</span>
              <strong class="num">{{ deleteImpact.counts.posts }}</strong>
            </div>
            <div class="poll-impact-box">
              <span>帖子评论</span>
              <strong class="num">{{ deleteImpact.counts.comments }}</strong>
            </div>
          </div>

          <div class="poll-delete-note">
            <AppIcon name="shield" :size="14" />
            <span>{{ deleteImpact.note }}</span>
          </div>
        </div>

        <div class="poll-delete-form">
          <label class="poll-delete-form__label">删除原因（必填，写入管理员操作记录并作为站内短信原因通知举报人）</label>
          <el-input
            v-model="deleteReason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            :placeholder="deleteReasonPlaceholder"
          />
          <label class="poll-delete-confirm">
            <el-checkbox v-model="deleteConfirmed" />
            <span>{{ deleteConfirmText }}</span>
          </label>
        </div>
      </template>

      <template #footer>
        <div class="poll-delete-dialog__footer">
          <button type="button" class="poll-delete-cancel" @click="deleteDialogVisible = false">取消</button>
          <button
            type="button"
            class="poll-delete-submit"
            :disabled="!canConfirmDelete"
            @click="confirmDelete"
          >{{ deleting ? '正在删除…' : deleteSubmitLabel }}</button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import CfButton from '../components/CfButton.vue'
import AppIcon from '../components/AppIcon.vue'
import {
  deletePoll,
  deletePollOption,
  deletePollPost,
  getPollDeleteImpact,
  hidePoll,
  listPollReports,
  restorePoll,
  updatePollReport
} from '../api/polls.js'

const filters = reactive({ keyword: '', status: '', targetType: '' })
const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const loading = ref(false)

const deleteDialogVisible = ref(false)
const impactLoading = ref(false)
const deleting = ref(false)
const deleteImpact = ref(null)
const deleteReason = ref('')
const deleteConfirmed = ref(false)
const deleteTarget = reactive({
  type: 'poll',
  pollId: null,
  optionId: null,
  row: null,
  optionText: ''
})

const hasFilters = computed(() => !!(filters.keyword || filters.status || filters.targetType))

const deleteTitle = computed(() => {
  if (deleteTarget.type === 'option') return '删除投票选项'
  if (deleteTarget.type === 'post') return '删除所属帖子'
  return '删除投票'
})

const deleteTargetTitle = computed(() => {
  const impact = deleteImpact.value
  if (!impact) return ''
  if (deleteTarget.type === 'option') {
    return `投票「${impact.target.pollTitle || ''}」的选项「${impact.target.optionText || ''}」`
  }
  if (deleteTarget.type === 'post') {
    return `帖子「${impact.target.postTitle || ''}」`
  }
  return `投票「${impact.target.pollTitle || ''}」`
})

const deleteTargetSubtitle = computed(() => {
  const impact = deleteImpact.value
  if (!impact) return ''
  if (deleteTarget.type === 'option') {
    return `所属投票 ID ${impact.target.pollId} · 投票状态：${pollStatusLabel(impact.target.pollStatus)}`
  }
  if (deleteTarget.type === 'post') {
    return `帖子 ID ${impact.target.postId} · 关联投票 ID ${impact.target.pollId} · ${postStatusLabel(impact.target.postStatus)}`
  }
  return `投票 ID ${impact.target.pollId} · ${pollStatusLabel(impact.target.pollStatus)}${impact.target.postId ? ` · 关联帖子 ID ${impact.target.postId}` : ' · 未关联帖子'}`
})

const deleteReasonPlaceholder = computed(() => {
  if (deleteTarget.type === 'option') return '例如：选项包含垃圾广告导流内容'
  if (deleteTarget.type === 'post') return '例如：所属帖子包含违规内容，需下架处理'
  return '例如：投票包含虚假信息，影响社区秩序'
})

const deleteConfirmText = computed(() => {
  if (deleteTarget.type === 'option') {
    return '我已知晓：删除该选项会同步删除对应投票记录，不影响投票本身与其他选项；删除后不可恢复。'
  }
  if (deleteTarget.type === 'post') {
    return '我已知晓：将下架所属帖子并隐藏关联投票，不物理删除帖子、评论与其他数据；操作会记录到操作日志。'
  }
  return '我已知晓：删除投票会同步删除投票选项与投票记录，不会删除所属帖子；关联举报会同步处理并通知举报人，删除后不可恢复。'
})

const deleteSubmitLabel = computed(() => {
  if (deleteTarget.type === 'option') return '确认删除选项'
  if (deleteTarget.type === 'post') return '确认删除帖子'
  return '确认删除投票'
})

const canConfirmDelete = computed(
  () => !!deleteReason.value.trim() && deleteConfirmed.value && !impactLoading.value && !deleting.value
)

async function load() {
  loading.value = true
  try {
    const data = await listPollReports({
      page: page.value,
      pageSize: pageSize.value,
      keyword: filters.keyword || undefined,
      status: filters.status || undefined,
      targetType: filters.targetType || undefined
    })
    list.value = Array.isArray(data?.list) ? data.list : []
    total.value = Number(data?.total) || 0
  } catch (error) {
    ElMessage.error(error?.message || '投票举报列表加载失败')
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
  filters.targetType = ''
  search()
}

function onPageChange(next) {
  page.value = next
  load()
}

async function onAccept(row) {
  let note = ''
  try {
    const result = await ElMessageBox.prompt(
      '确认受理该投票举报吗？可填写处理说明（选填），受理结果会通过站内短信通知举报人。',
      '受理举报',
      {
        confirmButtonText: '确认受理',
        cancelButtonText: '取消',
        inputPlaceholder: '处理说明（选填，最多 500 字）',
        inputType: 'textarea',
        inputValidator: (value) => (String(value || '').trim().length > 500 ? '处理说明最多 500 个字符' : true)
      }
    )
    note = String(result.value || '').trim()
  } catch {
    return
  }
  try {
    await updatePollReport(row.id, 'accepted', note)
    ElMessage.success('举报已受理 · 已通过站内短信通知举报人')
    await load()
  } catch (error) {
    ElMessage.error(error?.message || '受理失败')
  }
}

async function onReject(row) {
  let reason = ''
  try {
    const result = await ElMessageBox.prompt(
      '驳回投票举报必须填写原因，原因会写入操作记录并通过站内短信通知举报人。',
      '驳回举报',
      {
        confirmButtonText: '确认驳回',
        cancelButtonText: '取消',
        inputPlaceholder: '驳回原因（必填）',
        inputType: 'textarea',
        inputValidator: (value) => {
          const text = String(value || '').trim()
          if (!text) return '驳回举报必须填写原因'
          if (text.length > 500) return '驳回原因最多 500 个字符'
          return true
        }
      }
    )
    reason = String(result.value || '').trim()
  } catch {
    return
  }
  try {
    await updatePollReport(row.id, 'rejected', reason)
    ElMessage.success('举报已驳回 · 已通过站内短信通知举报人')
    await load()
  } catch (error) {
    ElMessage.error(error?.message || '驳回失败')
  }
}

async function onHide(row) {
  let reason = ''
  try {
    const result = await ElMessageBox.prompt(
      `确认隐藏投票「${row.poll?.title || ''}」吗？隐藏后用户端不再展示该投票，关联待处理举报会一并处理并通知举报人。`,
      '隐藏投票',
      {
        confirmButtonText: '确认隐藏',
        cancelButtonText: '取消',
        inputPlaceholder: '隐藏原因（必填）',
        inputType: 'textarea',
        inputValidator: (value) => {
          const text = String(value || '').trim()
          if (!text) return '隐藏投票必须填写原因'
          if (text.length > 500) return '原因最多 500 个字符'
          return true
        }
      }
    )
    reason = String(result.value || '').trim()
  } catch {
    return
  }
  try {
    const res = await hidePoll(row.pollId, reason)
    const count = Number(res?.resolvedReports || 0)
    ElMessage.success(
      count > 0 ? `投票已隐藏 · 已通过站内短信通知 ${count} 位举报人` : '投票已隐藏'
    )
    await load()
  } catch (error) {
    ElMessage.error(error?.message || '隐藏失败')
  }
}

async function onRestore(row) {
  let reason = ''
  try {
    const result = await ElMessageBox.prompt(
      `确认恢复投票「${row.poll?.title || ''}」的公开展示吗？可填写恢复说明（选填）。`,
      '恢复投票',
      {
        confirmButtonText: '确认恢复',
        cancelButtonText: '取消',
        inputPlaceholder: '恢复说明（选填）',
        inputType: 'textarea',
        inputValidator: (value) => (String(value || '').trim().length > 500 ? '说明最多 500 个字符' : true)
      }
    )
    reason = String(result.value || '').trim()
  } catch {
    return
  }
  try {
    await restorePoll(row.pollId, reason)
    ElMessage.success('投票已恢复展示')
    await load()
  } catch (error) {
    ElMessage.error(error?.message || '恢复失败')
  }
}

async function openDelete(row, type, option = null) {
  deleteTarget.type = type
  deleteTarget.pollId = row.pollId
  deleteTarget.optionId = type === 'option' ? option?.id || row.optionId || null : null
  deleteTarget.row = row
  deleteTarget.optionText = option?.text || row.target?.optionText || ''
  deleteReason.value = ''
  deleteConfirmed.value = false
  deleteImpact.value = null
  deleteDialogVisible.value = true
  impactLoading.value = true
  try {
    const params = { targetType: type, pollId: row.pollId }
    if (type === 'option') params.optionId = deleteTarget.optionId
    if (type === 'post' && row.post?.id) params.postId = row.post.id
    deleteImpact.value = await getPollDeleteImpact(params)
  } catch (error) {
    ElMessage.error(error?.message || '影响范围加载失败')
    deleteDialogVisible.value = false
  } finally {
    impactLoading.value = false
  }
}

async function confirmDelete() {
  if (!canConfirmDelete.value) return
  const reason = deleteReason.value.trim()
  try {
    const result = await ElMessageBox.confirm(
      `请再次确认：${deleteConfirmText.value}`,
      deleteTitle.value,
      {
        confirmButtonText: deleteSubmitLabel.value,
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
    if (result !== 'confirm' && result !== true) return
  } catch {
    return
  }
  deleting.value = true
  try {
    let res
    if (deleteTarget.type === 'option') {
      res = await deletePollOption(deleteTarget.pollId, deleteTarget.optionId, reason)
    } else if (deleteTarget.type === 'post') {
      res = await deletePollPost(deleteTarget.pollId, reason)
    } else {
      res = await deletePoll(deleteTarget.pollId, reason)
    }
    const count = Number(res?.resolvedReports || 0)
    const base = deleteTarget.type === 'option' ? '投票选项已删除' : deleteTarget.type === 'post' ? '所属帖子已删除' : '投票已删除'
    ElMessage.success(
      count > 0 ? `${base} · 已通过站内短信通知 ${count} 位举报人` : base
    )
    deleteDialogVisible.value = false
    await load()
  } catch (error) {
    ElMessage.error(error?.message || '删除失败')
  } finally {
    deleting.value = false
  }
}

function statusLabel(status) {
  if (status === 'pending') return '待受理'
  if (status === 'accepted') return '已受理'
  if (status === 'resolved') return '已处理'
  if (status === 'rejected') return '已驳回'
  return status || '—'
}

function pollStatusLabel(status) {
  if (status === 'published') return '公开展示中'
  if (status === 'hidden') return '已隐藏'
  if (status === 'deleted') return '已删除'
  return '未知状态'
}

function pollStatusClass(status) {
  if (status === 'published') return 'status-pill--published'
  if (status === 'hidden') return 'status-pill--hidden'
  return 'status-pill--deleted'
}

function postStatusLabel(status) {
  if (status === 'published') return '正常展示'
  if (status === 'hidden') return '已下架'
  return status || '未知状态'
}

function targetTypeLabel(type) {
  if (type === 'poll') return '整个投票'
  if (type === 'option') return '投票选项'
  if (type === 'post') return '所属帖子'
  if (type === 'comment') return '投票评论'
  return '投票内容'
}

function shortId(id) {
  return id ? String(id).slice(0, 8) : '—'
}

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

onMounted(load)
</script>

<style scoped>
.toolbar__count { font-size: 12px; color: var(--cf-ink-3); white-space: nowrap; }
.toolbar__filters { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.link-reset { border: none; background: transparent; color: var(--cf-clay); font-size: 12px; cursor: pointer; padding: 0 2px; }
.reason-cell { display: flex; flex-direction: column; gap: 5px; align-items: flex-start; }
.reason-pill {
  display: inline-flex; align-items: center; height: 22px; padding: 0 9px;
  border-radius: 999px; background: var(--cf-clay-soft); color: var(--cf-clay);
  font-size: 11px; font-weight: 600; white-space: nowrap;
}
.reason-text { font-size: 12px; line-height: 1.55; color: var(--cf-ink-2); }
.target-cell { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.target-cell strong { font-size: 13px; color: var(--cf-ink); line-height: 1.45; }
.target-cell span { font-size: 12px; line-height: 1.5; color: var(--cf-ink-2); }
.target-type {
  display: inline-flex; align-items: center; width: fit-content; height: 20px; padding: 0 7px;
  border-radius: 999px; border: 1px solid var(--cf-line); color: var(--cf-ink-3); font-size: 10px;
}
.inline-tags { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; white-space: pre-wrap; word-break: break-word; }
.post-line { font-size: 11px !important; line-height: 1.45; }
.time-cell { font-size: 11px; line-height: 1.45; display: inline-block; }
.muted { color: var(--cf-ink-3); font-size: 12px; }
.status-pill {
  display: inline-flex; align-items: center; justify-content: center; height: 22px; padding: 0 9px;
  border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap;
  background: var(--cf-paper); color: var(--cf-ink-2);
}
.status-pill--pending { background: var(--cf-amber-soft, rgba(201, 135, 58, 0.14)); color: #9a5d18; }
.status-pill--accepted { background: var(--cf-clay-soft); color: var(--cf-clay); }
.status-pill--resolved, .status-pill--published { background: var(--cf-olive-soft); color: var(--cf-olive); }
.status-pill--rejected { background: var(--cf-danger-soft); color: var(--cf-danger); }
.status-pill--hidden { background: var(--cf-amber-soft, rgba(201, 135, 58, 0.14)); color: #9a5d18; }
.status-pill--deleted { background: var(--cf-danger-soft); color: var(--cf-danger); }
.row-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.op-btn {
  display: inline-flex; align-items: center; justify-content: center; height: 27px; padding: 0 10px;
  border-radius: 999px; font-size: 11px; font-weight: 600; cursor: pointer; white-space: nowrap;
  border: 1px solid var(--cf-line); background: var(--cf-card); color: var(--cf-ink-2);
  transition: opacity 0.2s ease, border-color 0.2s ease;
}
.op-btn:hover { border-color: var(--cf-clay); color: var(--cf-clay); }
.op-btn--primary { background: var(--cf-clay); border-color: var(--cf-clay); color: #fffdf8; }
.op-btn--primary:hover { color: #fffdf8; opacity: 0.9; }
.op-btn--soft { background: var(--cf-paper); }
.op-btn--danger { border-color: rgba(142, 42, 32, 0.24); background: var(--cf-danger-soft); color: var(--cf-danger); }
.op-btn--danger:hover { border-color: var(--cf-danger); color: var(--cf-danger); }
.pager { display: flex; justify-content: flex-end; padding: 14px 0 2px; }
.expand-grid { display: grid; grid-template-columns: 1.1fr 1fr 1.15fr; gap: 12px; padding: 12px 8px 6px 18px; }
.expand-card { display: flex; flex-direction: column; gap: 6px; padding: 12px; border: 1px solid var(--cf-line); border-radius: 14px; background: var(--cf-paper); min-width: 0; }
.expand-card strong { font-size: 13px; color: var(--cf-ink); }
.expand-card span { font-size: 12px; line-height: 1.55; color: var(--cf-ink-2); }
.expand-label { font-size: 10px !important; letter-spacing: 0.12em; color: var(--cf-clay) !important; font-weight: 600; }
.expand-tags { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.poll-options-list { display: flex; flex-direction: column; gap: 6px; margin-top: 4px; }
.poll-option-line { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 9px; background: var(--cf-card); border: 1px solid var(--cf-line); }
.poll-option-line__text { flex: 1; min-width: 0; font-size: 12px; color: var(--cf-ink); word-break: break-word; }
.mini-danger { border: none; background: transparent; color: var(--cf-danger); font-size: 11px; font-weight: 600; cursor: pointer; white-space: nowrap; }
.poll-delete-dialog__head h3 { margin: 4px 0 6px; font-family: var(--cf-font-serif); font-size: 20px; color: var(--cf-ink); }
.poll-delete-dialog__head p { margin: 0; font-size: 12px; color: var(--cf-ink-3); line-height: 1.6; }
.poll-delete-dialog__eyebrow { font-size: 10px; letter-spacing: 0.14em; color: var(--cf-clay); font-weight: 600; }
.poll-delete-loading { padding: 30px 0; text-align: center; font-size: 13px; color: var(--cf-ink-3); }
.poll-delete-card { padding: 14px; margin-bottom: 14px; border: 1px solid var(--cf-line); border-radius: 16px; background: var(--cf-paper); }
.poll-delete-card__head { display: flex; align-items: center; gap: 11px; margin-bottom: 12px; }
.poll-delete-icon {
  display: inline-flex; align-items: center; justify-content: center; width: 38px; height: 38px; border-radius: 12px;
  background: var(--cf-danger-soft); color: var(--cf-danger); flex-shrink: 0;
}
.poll-delete-card__meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.poll-delete-card__meta strong { font-size: 14px; color: var(--cf-ink); }
.poll-delete-ok { font-size: 11px; font-weight: 600; color: var(--cf-olive); background: var(--cf-olive-soft); padding: 4px 9px; border-radius: 999px; white-space: nowrap; }
.poll-impact-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; }
.poll-impact-box { display: flex; flex-direction: column; gap: 3px; padding: 8px 9px; border: 1px solid var(--cf-line); border-radius: 10px; background: var(--cf-card); }
.poll-impact-box span { font-size: 11px; color: var(--cf-ink-3); white-space: nowrap; }
.poll-impact-box strong { font-size: 16px; color: var(--cf-ink); font-variant-numeric: tabular-nums; }
.poll-delete-note {
  display: flex; align-items: flex-start; gap: 7px; margin-top: 10px; padding: 9px 10px;
  border-radius: 10px; background: var(--cf-clay-soft); color: var(--cf-ink-2); font-size: 12px; line-height: 1.6;
}
.poll-delete-form { display: flex; flex-direction: column; gap: 8px; }
.poll-delete-form__label { font-size: 12px; font-weight: 600; color: var(--cf-ink-2); }
.poll-delete-confirm { display: flex; align-items: flex-start; gap: 8px; margin-top: 6px; font-size: 12px; line-height: 1.55; color: var(--cf-ink-2); cursor: pointer; }
.poll-delete-dialog__footer { display: flex; justify-content: flex-end; gap: 10px; }
.poll-delete-cancel {
  height: 36px; padding: 0 18px; border-radius: 999px; border: 1px solid var(--cf-line);
  background: var(--cf-card); color: var(--cf-ink-2); font-size: 13px; cursor: pointer;
}
.poll-delete-submit {
  height: 36px; padding: 0 20px; border-radius: 999px; border: 1px solid var(--cf-danger);
  background: var(--cf-danger); color: #fffdf8; font-size: 13px; font-weight: 600; cursor: pointer;
  transition: opacity 0.2s ease, background-color 0.2s ease;
}
.poll-delete-submit:disabled { opacity: 0.42; cursor: not-allowed; background: var(--cf-danger-soft); color: var(--cf-danger); border-color: rgba(142, 42, 32, 0.2); }
</style>
