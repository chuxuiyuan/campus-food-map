<template>
  <div class="rankings-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">RANKING RULES & PUBLISH</div>
        <h1>榜单规则与发布管理</h1>
        <p>创建自动榜单（高分榜 / 人气榜 / 好评榜 / 编辑推荐榜），配置分类、时间范围、最少评分人数与榜单数量；排名由后端按规则实时计算，管理员不能直接指定第一名。只有「已发布」榜单会出现在用户端。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新榜单" icon="refresh" variant="ghost" :loading="loading" @click="load" />
        <CfButton label="新建榜单" icon="plus" variant="primary" @click="openCreate" />
      </div>
    </div>

    <div class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-input
              v-model="filters.keyword"
              class="toolbar__search"
              placeholder="按标题 / 简介搜索"
              clearable
              @keyup.enter="applySearch"
              @clear="applySearch"
            >
              <template #prefix>
                <AppIcon name="search" :size="16" />
              </template>
            </el-input>

            <el-select
              v-model="filters.status"
              placeholder="全部状态"
              clearable
              style="width: 140px"
              @change="applySearch"
            >
              <el-option label="草稿" value="draft" />
              <el-option label="已发布" value="published" />
              <el-option label="已下线" value="offline" />
            </el-select>

            <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="applySearch" />
            <button v-if="hasActiveFilter" type="button" class="link-reset" @click="resetFilters">重置筛选</button>
          </div>
          <span class="toolbar__count num">共 {{ total }} 个榜单</span>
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
            <el-table-column label="封面" width="92">
              <template #default="{ row }">
                <div class="cover-thumb" :class="{ 'is-empty': !row.coverImage }">
                  <img v-if="row.coverImage" :src="row.coverImage" alt="榜单封面" />
                  <AppIcon v-else name="image" :size="18" />
                </div>
              </template>
            </el-table-column>

            <el-table-column label="榜单" min-width="230">
              <template #default="{ row }">
                <div class="ranking-cell">
                  <router-link :to="`/rankings/${row.id}`" class="ranking-cell__title">{{ row.title }}</router-link>
                  <span class="ranking-cell__desc">{{ row.description || '暂无简介' }}</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="类型" width="110">
              <template #default="{ row }">
                <span class="status-tag status-tag--published">{{ typeLabel(row.type) }}</span>
              </template>
            </el-table-column>

            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <span class="status-tag" :class="`status-tag--${row.status}`">{{ statusLabel(row.status) }}</span>
              </template>
            </el-table-column>

            <el-table-column label="店铺数量" width="96">
              <template #default="{ row }">
                <span class="num">{{ row.itemCount ?? 0 }} 家</span>
              </template>
            </el-table-column>

            <el-table-column label="排序值" width="82">
              <template #default="{ row }">
                <span class="num">{{ row.sort ?? 0 }}</span>
              </template>
            </el-table-column>

            <el-table-column label="更新时间" width="148">
              <template #default="{ row }">
                <span class="time-cell num">{{ formatTime(row.updatedAt) }}</span>
              </template>
            </el-table-column>

            <el-table-column label="操作" width="296" fixed="right">
              <template #default="{ row }">
                <div class="row-actions row-actions--review">
                  <button type="button" class="act" @click="router.push(`/rankings/${row.id}`)">管理</button>
                  <button type="button" class="act" @click="openEdit(row)">编辑</button>
                  <button
                    v-if="row.status !== 'published'"
                    type="button"
                    class="act act--ok"
                    @click="openPublish(row)"
                  >发布</button>
                  <button
                    v-if="row.status === 'published'"
                    type="button"
                    class="act act--soft"
                    @click="offlineRanking(row)"
                  >下线</button>
                  <button type="button" class="cf-icon-btn cf-icon-btn--danger" title="删除榜单" @click="removeRanking(row)">
                    <AppIcon name="trash" :size="15" />
                  </button>
                </div>
              </template>
            </el-table-column>

            <template #empty>
              <div class="empty-tip">
                {{ hasActiveFilter ? '没有符合条件的榜单，试试调整筛选条件。' : '还没有榜单，点击右上角「新建榜单」创建第一个榜单。' }}
              </div>
            </template>
          </el-table>

          <el-pagination
            v-if="total > pageSize"
            background
            layout="total, prev, pager, next"
            :total="total"
            :page-size="pageSize"
            :current-page="page"
            @current-change="onPageChange"
          />
        </div>
      </div>
    </div>

    <!-- 新建 / 编辑榜单 -->
    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '编辑榜单' : '新建榜单'"
      width="min(560px, 94vw)"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" class="ranking-form">
        <el-form-item label="榜单标题" prop="title">
          <el-input v-model="form.title" maxlength="100" show-word-limit placeholder="例如：本周校园美食榜" />
        </el-form-item>

        <el-form-item label="榜单简介（可选）">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="介绍榜单主题、评选方式或适合人群"
          />
        </el-form-item>

        <el-form-item label="榜单类型" prop="type">
          <el-select v-model="form.type" style="width: 100%" :disabled="editingId && form.type === 'manual'">
            <el-option label="高分榜（按学生有效评分均分）" value="high_score" />
            <el-option label="人气榜（按收藏 / 浏览 / 评价）" value="popular" />
            <el-option label="好评榜（按近期评分）" value="recent_good" />
            <el-option label="编辑推荐榜（按平台测评）" value="editor_pick" />
            <el-option v-if="editingId && form.type === 'manual'" label="历史手工榜单（仅存量）" value="manual" />
          </el-select>
        </el-form-item>

        <div class="rule-grid">
          <el-form-item label="限定分类 ID（可选）">
            <el-input-number v-model="form.categoryId" :min="1" :max="99999" :step="1" controls-position="right" style="width: 100%" placeholder="全部分类" />
          </el-form-item>
          <el-form-item label="榜单数量（1–50）">
            <el-input-number v-model="form.limit" :min="1" :max="50" :step="1" controls-position="right" style="width: 100%" />
          </el-form-item>
          <el-form-item label="最少评分人数">
            <el-input-number v-model="form.minRatingCount" :min="0" :max="10000" :step="1" controls-position="right" style="width: 100%" />
          </el-form-item>
          <el-form-item label="时间范围（天，好评榜）">
            <el-input-number v-model="form.timeRangeDays" :min="1" :max="3650" :step="1" controls-position="right" style="width: 100%" />
          </el-form-item>
        </div>

        <el-form-item v-if="form.type === 'high_score'" label="综合分是否计入平台测评">
          <el-switch v-model="form.includeAdminRating" active-text="计入" inactive-text="仅学生评分" />
          <span class="field-hint">计入时必须公开计算方式（下方说明，未填将自动生成并公开展示）</span>
        </el-form-item>

        <el-form-item label="公开计算方式说明（可选）">
          <el-input v-model="form.calculationNote" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="默认按榜单类型自动生成并公开给用户" />
        </el-form-item>

        <el-form-item label="操作原因（写入操作日志）">
          <el-input v-model="form.reason" maxlength="500" placeholder="例如：调整榜单规则" />
        </el-form-item>

        <el-form-item label="排序值（越大越靠前）">
          <el-input-number v-model="form.sort" :min="0" :max="9999" :step="1" controls-position="right" style="width: 100%" />
        </el-form-item>

        <el-form-item label="封面图（可选）">
          <div class="cover-field">
            <div class="cover-preview" :class="{ 'is-empty': !form.coverImage }">
              <img v-if="form.coverImage" :src="form.coverImage" alt="榜单封面预览" />
              <template v-else>
                <AppIcon name="image" :size="26" />
                <span>暂无封面</span>
              </template>
            </div>
            <div class="cover-actions">
              <el-input
                v-model="form.coverImage"
                placeholder="粘贴外链图片 URL（https://...），或使用下方上传"
                maxlength="500"
                clearable
              />
              <input ref="fileInputRef" type="file" accept="image/jpeg,image/png,image/webp" hidden @change="onPickFile" />
              <CfButton label="上传封面" icon="upload" variant="soft" size="sm" :loading="uploading" @click="triggerPick" />
              <button v-if="form.coverImage" type="button" class="link-reset" @click="form.coverImage = ''">移除封面</button>
              <p class="field-hint">支持 jpg / jpeg / png / webp，单张不超过 5MB；也可直接填写 HTTPS 外链图片。</p>
            </div>
          </div>
        </el-form-item>
      </el-form>

      <template #footer>
        <div class="dialog-footer">
          <CfButton label="取消" icon="close" variant="ghost" @click="dialogVisible = false" />
          <CfButton
            :label="editingId ? '保存修改' : '创建草稿榜单'"
            icon="check"
            variant="primary"
            :loading="saving"
            @click="submitForm"
          />
        </div>
      </template>
    </el-dialog>

    <!-- 发布前检查 -->
    <RankingPublishDialog
      v-model="publishVisible"
      :ranking="publishTarget"
      :loading="publishing"
      @confirm="confirmPublish"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import RankingPublishDialog from '../components/RankingPublishDialog.vue'
import { uploadImage } from '../api/data.js'
import {
  createRanking,
  deleteRanking,
  getRanking,
  listRankings,
  offlineRanking as offlineRankingApi,
  publishRanking,
  updateRanking
} from '../api/rankings.js'

const router = useRouter()

const loading = ref(false)
const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const filters = reactive({ keyword: '', status: '' })
const hasActiveFilter = computed(() => Boolean(filters.keyword.trim() || filters.status))

const dialogVisible = ref(false)
const editingId = ref(null)
const saving = ref(false)
const uploading = ref(false)
const formRef = ref()
const fileInputRef = ref()
const form = reactive({
  title: '',
  description: '',
  coverImage: '',
  sort: 0,
  type: 'high_score',
  categoryId: null,
  minRatingCount: 1,
  limit: 10,
  timeRangeDays: 30,
  includeAdminRating: false,
  calculationNote: '',
  reason: ''
})
const rules = {
  title: [{ required: true, message: '请输入榜单标题', trigger: 'blur' }],
  type: [{ required: true, message: '请选择榜单类型', trigger: 'change' }]
}

const publishVisible = ref(false)
const publishTarget = ref(null)
const publishing = ref(false)

function statusLabel(status) {
  return { draft: '草稿', published: '已发布', offline: '已下线' }[status] || status
}

function typeLabel(type) {
  return {
    high_score: '高分榜',
    popular: '人气榜',
    recent_good: '好评榜',
    editor_pick: '编辑推荐榜',
    manual: '历史手工榜'
  }[type] || '高分榜'
}

function fillRuleForm(row) {
  const cfg = row?.ruleConfig || {}
  Object.assign(form, {
    title: row?.title || '',
    description: row?.description || '',
    coverImage: row?.coverImage || '',
    sort: Number(row?.sort) || 0,
    type: row?.type || 'high_score',
    categoryId: cfg.categoryId ?? null,
    minRatingCount: cfg.minRatingCount ?? 1,
    limit: cfg.limit ?? 10,
    timeRangeDays: cfg.timeRangeDays ?? 30,
    includeAdminRating: Boolean(cfg.includeAdminRating),
    calculationNote: row?.calculationNote || cfg.calculationNote || '',
    reason: ''
  })
}

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function load() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize: pageSize.value }
    if (filters.keyword.trim()) params.keyword = filters.keyword.trim()
    if (filters.status) params.status = filters.status
    const data = await listRankings(params)
    list.value = data.list || []
    total.value = data.total || 0
  } catch {
    list.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function applySearch() {
  page.value = 1
  load()
}

function resetFilters() {
  filters.keyword = ''
  filters.status = ''
  applySearch()
}

function onPageChange(next) {
  page.value = next
  load()
}

function openCreate() {
  editingId.value = null
  fillRuleForm(null)
  dialogVisible.value = true
}

function openEdit(row) {
  editingId.value = row.id
  fillRuleForm(row)
  dialogVisible.value = true
}

function triggerPick() {
  if (uploading.value) return
  fileInputRef.value?.click()
}

async function onPickFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  const allowed = ['image/jpeg', 'image/png', 'image/webp']
  if (!allowed.includes(file.type)) {
    ElMessage.error('仅支持 jpg / jpeg / png / webp 图片')
    return
  }
  if (file.size > 5 * 1024 * 1024) {
    ElMessage.error('图片大小不能超过 5MB')
    return
  }
  uploading.value = true
  try {
    const data = await uploadImage(file)
    form.coverImage = data.url
    ElMessage.success('封面上传成功')
  } catch {
    // 拦截器已提示
  } finally {
    uploading.value = false
  }
}

async function submitForm() {
  if (saving.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  const cover = form.coverImage.trim()
  if (cover && !/^(https?:\/\/|\/uploads\/)/i.test(cover)) {
    ElMessage.error('封面图片地址需以 https://、http:// 或 /uploads/ 开头')
    return
  }
  saving.value = true
  const payload = {
    title: form.title.trim(),
    description: form.description.trim(),
    coverImage: cover,
    sort: Number(form.sort) || 0,
    type: form.type,
    ruleConfig: {
      minRatingCount: Number(form.minRatingCount) || 0,
      limit: Number(form.limit) || 10,
      timeRangeDays: Number(form.timeRangeDays) || 30,
      includeAdminRating: form.type === 'editor_pick' ? true : Boolean(form.includeAdminRating),
      calculationNote: form.calculationNote.trim()
    },
    calculationNote: form.calculationNote.trim(),
    reason: form.reason.trim()
  }
  if (form.categoryId) payload.ruleConfig.categoryId = Number(form.categoryId)
  try {
    if (editingId.value) {
      await updateRanking(editingId.value, payload)
      ElMessage.success('榜单规则已更新')
    } else {
      await createRanking(payload)
      ElMessage.success('草稿榜单已创建，可进入详情查看自动计算预览')
      page.value = 1
    }
    dialogVisible.value = false
    await load()
  } catch {
    // 拦截器已提示
  } finally {
    saving.value = false
  }
}

async function openPublish(row) {
  try {
    publishTarget.value = await getRanking(row.id)
    publishVisible.value = true
  } catch {
    // 拦截器已提示
  }
}

async function confirmPublish() {
  if (publishing.value || !publishTarget.value) return
  publishing.value = true
  try {
    await publishRanking(publishTarget.value.id)
    ElMessage.success('榜单已发布，用户端立即可见')
    publishVisible.value = false
    await load()
  } catch {
    publishVisible.value = false
    await load()
  } finally {
    publishing.value = false
  }
}

async function offlineRanking(row) {
  try {
    await ElMessageBox.confirm(
      `下线「${row.title}」后，用户端榜单列表与首页将立即不再展示。确定下线吗？`,
      '下线榜单',
      { confirmButtonText: '确认下线', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  try {
    await offlineRankingApi(row.id)
    ElMessage.success('榜单已下线')
    await load()
  } catch {
    // 拦截器已提示
  }
}

async function removeRanking(row) {
  try {
    await ElMessageBox.confirm(
      `删除「${row.title}」后不可恢复，榜单内的店铺条目也会一并删除。确定删除吗？`,
      '删除榜单',
      {
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        type: 'error',
        confirmButtonClass: 'el-button--danger'
      }
    )
  } catch {
    return
  }
  try {
    await deleteRanking(row.id)
    ElMessage.success('榜单已删除')
    if (list.value.length === 1 && page.value > 1) page.value -= 1
    await load()
  } catch {
    // 拦截器已提示
  }
}

onMounted(load)
</script>

<style scoped>
.toolbar__count {
  font-size: 12px;
  color: var(--cf-ink-3);
  white-space: nowrap;
}

.link-reset {
  border: 0;
  background: transparent;
  color: var(--cf-clay);
  font-size: 12px;
  cursor: pointer;
  padding: 4px 6px;
}

.link-reset:hover {
  text-decoration: underline;
}

.cover-thumb {
  width: 64px;
  height: 44px;
  border-radius: var(--cf-radius-sm);
  overflow: hidden;
  background: var(--cf-paper-2);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--cf-ink-4);
}

.cover-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.rule-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 12px;
}

.ranking-cell {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.ranking-cell__title {
  font-weight: 600;
  color: var(--cf-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ranking-cell__title:hover {
  color: var(--cf-clay);
}

.ranking-cell__desc {
  font-size: 12px;
  color: var(--cf-ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.time-cell {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.row-actions--review {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.act {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--cf-line-strong);
  background: transparent;
  color: var(--cf-ink-2);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;
}

.act:hover {
  border-color: var(--cf-ink);
  color: var(--cf-ink);
}

.act--ok {
  border-color: var(--cf-olive);
  color: var(--cf-olive);
  background: var(--cf-olive-soft);
}

.act--ok:hover {
  color: #fffdf8;
  background: var(--cf-olive);
}

.act--soft {
  border-color: var(--cf-amber);
  color: var(--cf-amber);
  background: var(--cf-amber-soft);
}

.act--soft:hover {
  color: #fffdf8;
  background: var(--cf-amber);
}

.ranking-form :deep(.el-form-item) {
  margin-bottom: 18px;
}

.cover-field {
  display: flex;
  gap: 14px;
  width: 100%;
}

.cover-preview {
  width: 136px;
  height: 92px;
  flex-shrink: 0;
  border-radius: var(--cf-radius-md);
  border: 1px dashed var(--cf-line-strong);
  background: var(--cf-paper);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  overflow: hidden;
  color: var(--cf-ink-3);
  font-size: 12px;
}

.cover-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover-actions {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.cover-actions .el-input {
  width: 100%;
}

.field-hint {
  margin: 0;
  font-size: 11px;
  line-height: 1.6;
  color: var(--cf-ink-3);
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
