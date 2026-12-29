<template>
  <div class="ranking-detail-page">
    <div class="detail-top">
      <button type="button" class="back-link" @click="router.push('/rankings')">
        <AppIcon name="arrowLeft" :size="15" />
        <span>返回榜单列表</span>
      </button>
    </div>

    <div v-if="!detail && loading" class="panel">
      <div class="panel__inner detail-state">正在加载榜单信息…</div>
    </div>

    <div v-else-if="!detail" class="panel">
      <div class="panel__inner detail-state">
        <span>榜单不存在或加载失败</span>
        <CfButton label="返回榜单列表" icon="arrowLeft" variant="primary" @click="router.push('/rankings')" />
      </div>
    </div>

    <template v-else>
      <div class="page-head">
        <div>
          <div class="eyebrow">RANKING DETAIL</div>
          <h1 class="detail-title">
            {{ detail.title }}
            <span class="status-tag" :class="`status-tag--${detail.status}`">{{ rankingStatusLabel(detail.status) }}</span>
            <span class="status-tag status-tag--published">{{ rankingTypeLabel(detail.type) }}</span>
          </h1>
          <p>{{ detail.description || '暂无榜单简介' }}</p>
        </div>
        <div class="page-head__actions">
          <CfButton label="刷新" icon="refresh" variant="ghost" :loading="loading" @click="load" />
          <CfButton label="编辑信息" icon="edit" variant="soft" @click="openEdit" />
          <CfButton
            v-if="detail.status !== 'published'"
            label="发布榜单"
            icon="check"
            variant="primary"
            @click="openPublish"
          />
          <CfButton v-else label="下线" icon="arrowDown" variant="soft" @click="offlineRanking" />
          <CfButton label="删除" icon="trash" variant="ghost" @click="removeRanking" />
        </div>
      </div>

      <div class="detail-grid">
        <div class="panel cover-panel">
          <div class="panel__inner">
            <div class="detail-cover" :class="{ 'is-empty': !detail.coverImage }">
              <img v-if="detail.coverImage" :src="detail.coverImage" alt="榜单封面" />
              <template v-else>
                <AppIcon name="image" :size="28" />
                <span>暂无封面</span>
              </template>
            </div>
          </div>
        </div>

        <div class="panel info-panel">
          <div class="panel__inner">
            <div class="info-grid">
              <div>
                <span>类型</span>
                <strong>{{ rankingTypeLabel(detail.type) }}</strong>
              </div>
              <div>
                <span>店铺数量</span>
                <strong class="num">{{ detail.itemCount }} 家</strong>
              </div>
              <div>
                <span>数量上限</span>
                <strong class="num">{{ detail.ruleConfig?.limit ?? 10 }}</strong>
              </div>
              <div>
                <span>最少评分人数</span>
                <strong class="num">{{ detail.ruleConfig?.minRatingCount ?? 0 }}</strong>
              </div>
              <div>
                <span>排序值</span>
                <strong class="num">{{ detail.sort }}</strong>
              </div>
              <div>
                <span>更新时间</span>
                <strong class="num">{{ formatTime(detail.updatedAt) }}</strong>
              </div>
            </div>
            <p class="info-desc">{{ detail.description || '暂无榜单简介' }}</p>
            <p v-if="detail.calculationNote" class="info-desc">
              <strong>公开计算方式：</strong>{{ detail.calculationNote }}
            </p>
            <p v-if="detail.status === 'published' && invalidItems.length" class="info-warning">
              <AppIcon name="info" :size="14" />
              <span>当前有 {{ invalidItems.length }} 个店铺未通过审核或已下架，用户端榜单详情不会展示这些店铺；重新发布或调整后才能全部展示。</span>
            </p>
          </div>
        </div>
      </div>

      <div class="panel items-panel">
        <div class="panel__inner">
          <div class="items-head">
            <div>
              <span class="eyebrow">{{ isAuto ? 'AUTO RANKING PREVIEW' : 'SHOPS IN RANKING' }}</span>
              <h2>{{ isAuto ? '自动榜单预览' : '榜单店铺' }}（{{ detail.items.length }}）</h2>
              <p class="items-head__hint">
                {{ isAuto
                  ? '排名由后端按榜单规则实时计算，仅展示 status=published 的店铺，管理员不能手动指定第一名；评分或店铺状态变化后自动更新。'
                  : '仅可选择已通过审核（published）的店铺；按顺序展示，支持上移 / 下移调整顺序。' }}
              </p>
            </div>
            <CfButton v-if="!isAuto" label="添加店铺" icon="plus" variant="primary" @click="openAddShop" />
          </div>

          <div class="panel-body">
            <el-table
              :data="detail.items"
              row-key="id"
              style="width: 100%"
              :header-cell-style="{ padding: '10px 0' }"
              :cell-style="{ padding: '12px 0' }"
            >
              <el-table-column label="排名" width="78">
                <template #default="{ row, $index }">
                  <div class="order-cell">
                    <span class="order-cell__no num">{{ String(row.rank ?? $index + 1).padStart(2, '0') }}</span>
                    <small v-if="isAuto" class="num">score {{ row.score }}</small>
                    <small v-else class="num">sort {{ row.sort }}</small>
                  </div>
                </template>
              </el-table-column>

              <el-table-column label="店铺" min-width="200">
                <template #default="{ row }">
                  <div class="shop-cell">
                    <strong>{{ row.shop?.name || '店铺已删除' }}</strong>
                    <span>{{ row.shop?.category?.name || '未分类' }} · {{ row.shop?.location || '未填写位置' }}</span>
                  </div>
                </template>
              </el-table-column>

              <el-table-column label="价格 / 评分" width="118">
                <template #default="{ row }">
                  <div class="metrics num">
                    <span>¥{{ row.shop?.price ?? 0 }}</span>
                    <span class="rating"><AppIcon name="star" :size="13" /> {{ Number(row.shop?.rating ?? 0).toFixed(1) }}</span>
                  </div>
                </template>
              </el-table-column>

              <el-table-column label="店铺状态" width="104">
                <template #default="{ row }">
                  <span class="status-tag" :class="`status-tag--${row.shop?.status || 'offline'}`">
                    {{ shopStatusLabel(row.shop?.status) }}
                  </span>
                </template>
              </el-table-column>

              <el-table-column label="推荐理由" min-width="190">
                <template #default="{ row }">
                  <span class="reason-cell" :title="row.reason">{{ row.reason || '—' }}</span>
                </template>
              </el-table-column>

              <el-table-column v-if="!isAuto" label="操作" width="244" fixed="right">
                <template #default="{ row, $index }">
                  <div class="row-actions row-actions--review">
                    <button type="button" class="act" :disabled="sorting || $index === 0" @click="moveItem($index, -1)">上移</button>
                    <button type="button" class="act" :disabled="sorting || $index === detail.items.length - 1" @click="moveItem($index, 1)">下移</button>
                    <button type="button" class="act" @click="openReason(row)">理由</button>
                    <button type="button" class="act act--danger" @click="removeItem(row)">移除</button>
                  </div>
                </template>
              </el-table-column>

              <template #empty>
                <div class="empty-tip">榜单还没有店铺，点击右上角「添加店铺」加入已通过审核的店铺。</div>
              </template>
            </el-table>
          </div>
        </div>
      </div>
    </template>

    <!-- 编辑榜单信息 -->
    <el-dialog
      v-model="editVisible"
      title="编辑榜单信息"
      width="min(560px, 94vw)"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form ref="editFormRef" :model="editForm" :rules="editRules" label-position="top">
        <el-form-item label="榜单标题" prop="title">
          <el-input v-model="editForm.title" maxlength="100" show-word-limit placeholder="例如：本周校园美食榜" />
        </el-form-item>
        <el-form-item label="榜单简介（可选）">
          <el-input v-model="editForm.description" type="textarea" :rows="3" maxlength="2000" show-word-limit />
        </el-form-item>
        <el-form-item label="榜单类型">
          <el-select v-model="editForm.type" style="width: 100%" :disabled="editForm.type === 'manual'">
            <el-option label="高分榜" value="high_score" />
            <el-option label="人气榜" value="popular" />
            <el-option label="好评榜" value="recent_good" />
            <el-option label="编辑推荐榜" value="editor_pick" />
            <el-option v-if="editForm.type === 'manual'" label="历史手工榜单" value="manual" />
          </el-select>
        </el-form-item>
        <div class="rule-grid">
          <el-form-item label="限定分类 ID（可选）">
            <el-input-number v-model="editForm.categoryId" :min="1" :max="99999" controls-position="right" style="width: 100%" />
          </el-form-item>
          <el-form-item label="榜单数量">
            <el-input-number v-model="editForm.limit" :min="1" :max="50" controls-position="right" style="width: 100%" />
          </el-form-item>
          <el-form-item label="最少评分人数">
            <el-input-number v-model="editForm.minRatingCount" :min="0" :max="10000" controls-position="right" style="width: 100%" />
          </el-form-item>
          <el-form-item label="时间范围（天）">
            <el-input-number v-model="editForm.timeRangeDays" :min="1" :max="3650" controls-position="right" style="width: 100%" />
          </el-form-item>
        </div>
        <el-form-item v-if="editForm.type === 'high_score'" label="综合分计入平台测评">
          <el-switch v-model="editForm.includeAdminRating" active-text="计入" inactive-text="仅学生评分" />
        </el-form-item>
        <el-form-item label="公开计算方式说明">
          <el-input v-model="editForm.calculationNote" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="排序值（越大越靠前）">
          <el-input-number v-model="editForm.sort" :min="0" :max="9999" :step="1" controls-position="right" style="width: 100%" />
        </el-form-item>
        <el-form-item label="封面图（可选）">
          <div class="cover-field">
            <div class="cover-preview" :class="{ 'is-empty': !editForm.coverImage }">
              <img v-if="editForm.coverImage" :src="editForm.coverImage" alt="榜单封面预览" />
              <template v-else>
                <AppIcon name="image" :size="26" />
                <span>暂无封面</span>
              </template>
            </div>
            <div class="cover-actions">
              <el-input v-model="editForm.coverImage" placeholder="粘贴外链图片 URL，或使用下方上传" maxlength="500" clearable />
              <input ref="editFileInputRef" type="file" accept="image/jpeg,image/png,image/webp" hidden @change="onPickEditFile" />
              <CfButton label="上传封面" icon="upload" variant="soft" size="sm" :loading="editUploading" @click="editFileInputRef?.click()" />
              <p class="field-hint">支持 jpg / jpeg / png / webp，单张不超过 5MB。</p>
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="dialog-footer">
          <CfButton label="取消" icon="close" variant="ghost" @click="editVisible = false" />
          <CfButton label="保存修改" icon="check" variant="primary" :loading="editSaving" @click="submitEdit" />
        </div>
      </template>
    </el-dialog>

    <!-- 添加店铺 -->
    <el-dialog
      v-model="addVisible"
      title="添加店铺"
      width="min(540px, 94vw)"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form label-position="top">
        <el-form-item label="选择店铺（仅显示已通过审核的店铺）" required>
          <el-select
            v-model="addForm.shopId"
            filterable
            placeholder="搜索并选择已通过审核的店铺"
            style="width: 100%"
            :loading="shopsLoading"
          >
            <el-option
              v-for="shop in publishedShops"
              :key="shop.id"
              :label="`${shop.name} · ${shop.category?.name || '未分类'} · ¥${shop.price}`"
              :value="shop.id"
            />
          </el-select>
          <p v-if="!shopsLoading && publishedShops.length === 0" class="field-hint">
            暂无已通过审核的店铺，请先到「店铺审核」通过店铺后再添加。
          </p>
        </el-form-item>

        <div v-if="selectedShop" class="selected-shop">
          <div class="selected-shop__head">
            <strong>{{ selectedShop.name }}</strong>
            <span class="status-tag status-tag--published">已通过</span>
          </div>
          <p>
            {{ selectedShop.category?.name || '未分类' }} · {{ selectedShop.location || '未填写位置' }} ·
            ¥{{ selectedShop.price }} · 评分 {{ Number(selectedShop.rating).toFixed(1) }}
          </p>
        </div>

        <el-form-item label="推荐理由（可选）">
          <el-input
            v-model="addForm.reason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="例如：分量足、出餐快，学生党首选"
          />
        </el-form-item>

        <el-form-item label="排序值（升序，数值越小越靠前）">
          <el-input-number v-model="addForm.sort" :min="0" :max="9999" :step="1" controls-position="right" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="dialog-footer">
          <CfButton label="取消" icon="close" variant="ghost" @click="addVisible = false" />
          <CfButton label="添加店铺" icon="plus" variant="primary" :loading="addSaving" @click="submitAdd" />
        </div>
      </template>
    </el-dialog>

    <!-- 修改推荐理由 -->
    <el-dialog
      v-model="reasonVisible"
      title="修改推荐理由"
      width="min(460px, 94vw)"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <p class="reason-dialog__shop">店铺：<strong>{{ reasonTarget?.shop?.name || '' }}</strong></p>
      <el-form label-position="top">
        <el-form-item label="推荐理由">
          <el-input
            v-model="reasonText"
            type="textarea"
            :rows="4"
            maxlength="500"
            show-word-limit
            placeholder="填写推荐理由（可留空）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="dialog-footer">
          <CfButton label="取消" icon="close" variant="ghost" @click="reasonVisible = false" />
          <CfButton label="保存理由" icon="check" variant="primary" :loading="reasonSaving" @click="submitReason" />
        </div>
      </template>
    </el-dialog>

    <RankingPublishDialog
      v-model="publishVisible"
      :ranking="detail"
      :loading="publishing"
      @confirm="confirmPublish"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import RankingPublishDialog from '../components/RankingPublishDialog.vue'
import { uploadImage } from '../api/data.js'
import { listShops } from '../api/shops.js'
import {
  addRankingItem,
  deleteRanking,
  deleteRankingItem,
  getRanking,
  offlineRanking as offlineRankingApi,
  publishRanking,
  updateRanking,
  updateRankingItem,
  updateRankingItemsSort
} from '../api/rankings.js'

const route = useRoute()
const router = useRouter()
const id = Number(route.params.id)

const loading = ref(false)
const detail = ref(null)
const sorting = ref(false)

const publishedShops = ref([])
const shopsLoading = ref(false)

const editVisible = ref(false)
const editSaving = ref(false)
const editUploading = ref(false)
const editFormRef = ref()
const editFileInputRef = ref()
const editForm = reactive({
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
  calculationNote: ''
})
const editRules = { title: [{ required: true, message: '请输入榜单标题', trigger: 'blur' }] }

const addVisible = ref(false)
const addSaving = ref(false)
const addForm = reactive({ shopId: null, reason: '', sort: 0 })

const reasonVisible = ref(false)
const reasonSaving = ref(false)
const reasonTarget = ref(null)
const reasonText = ref('')

const publishVisible = ref(false)
const publishing = ref(false)

const isAuto = computed(() => Boolean(detail.value?.isAuto ?? (detail.value?.type && detail.value.type !== 'manual')))
const selectedShop = computed(() =>
  publishedShops.value.find((shop) => shop.id === addForm.shopId) || null
)
const invalidItems = computed(() =>
  (detail.value?.items || []).filter((item) => !item.shop || item.shop.status !== 'published')
)

function rankingStatusLabel(status) {
  return { draft: '草稿', published: '已发布', offline: '已下线' }[status] || status
}

function rankingTypeLabel(type) {
  return {
    high_score: '高分榜',
    popular: '人气榜',
    recent_good: '好评榜',
    editor_pick: '编辑推荐榜',
    manual: '历史手工榜'
  }[type] || '高分榜'
}

function shopStatusLabel(status) {
  return { published: '已通过', pending: '待审核', rejected: '已驳回', offline: '已下架' }[status] || (status || '未知')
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
    detail.value = await getRanking(id)
  } catch {
    detail.value = null
  } finally {
    loading.value = false
  }
}

function openEdit() {
  if (!detail.value) return
  const cfg = detail.value.ruleConfig || {}
  Object.assign(editForm, {
    title: detail.value.title || '',
    description: detail.value.description || '',
    coverImage: detail.value.coverImage || '',
    sort: Number(detail.value.sort) || 0,
    type: detail.value.type || 'high_score',
    categoryId: cfg.categoryId ?? null,
    minRatingCount: cfg.minRatingCount ?? 1,
    limit: cfg.limit ?? 10,
    timeRangeDays: cfg.timeRangeDays ?? 30,
    includeAdminRating: Boolean(cfg.includeAdminRating),
    calculationNote: detail.value.calculationNote || ''
  })
  editVisible.value = true
}

async function onPickEditFile(event) {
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
  editUploading.value = true
  try {
    const data = await uploadImage(file)
    editForm.coverImage = data.url
    ElMessage.success('封面上传成功')
  } catch {
    // 拦截器已提示
  } finally {
    editUploading.value = false
  }
}

async function submitEdit() {
  if (editSaving.value) return
  const valid = await editFormRef.value.validate().catch(() => false)
  if (!valid) return
  const cover = editForm.coverImage.trim()
  if (cover && !/^(https?:\/\/|\/uploads\/)/i.test(cover)) {
    ElMessage.error('封面图片地址需以 https://、http:// 或 /uploads/ 开头')
    return
  }
  const payload = {
    title: editForm.title.trim(),
    description: editForm.description.trim(),
    coverImage: cover,
    sort: Number(editForm.sort) || 0,
    type: editForm.type,
    ruleConfig: {
      minRatingCount: Number(editForm.minRatingCount) || 0,
      limit: Number(editForm.limit) || 10,
      timeRangeDays: Number(editForm.timeRangeDays) || 30,
      includeAdminRating: editForm.type === 'editor_pick' ? true : Boolean(editForm.includeAdminRating),
      calculationNote: editForm.calculationNote.trim()
    },
    calculationNote: editForm.calculationNote.trim()
  }
  if (editForm.categoryId) payload.ruleConfig.categoryId = Number(editForm.categoryId)
  editSaving.value = true
  try {
    detail.value = await updateRanking(id, payload)
    ElMessage.success('榜单信息已更新')
    editVisible.value = false
  } catch {
    // 拦截器已提示
  } finally {
    editSaving.value = false
  }
}

async function loadPublishedShops() {
  shopsLoading.value = true
  try {
    const all = []
    let page = 1
    while (page <= 20) {
      const data = await listShops({ status: 'published', page, pageSize: 100 })
      const chunk = data.list || []
      all.push(...chunk)
      if (!chunk.length || all.length >= (data.total || 0)) break
      page += 1
    }
    publishedShops.value = all
  } catch {
    publishedShops.value = []
  } finally {
    shopsLoading.value = false
  }
}

async function openAddShop() {
  const items = detail.value?.items || []
  const nextSort = items.length
    ? Math.max(...items.map((item) => Number(item.sort) || 0)) + 1
    : 0
  Object.assign(addForm, { shopId: null, reason: '', sort: nextSort })
  addVisible.value = true
  await loadPublishedShops()
}

async function submitAdd() {
  if (addSaving.value) return
  if (!addForm.shopId) {
    ElMessage.warning('请选择要添加的店铺')
    return
  }
  addSaving.value = true
  try {
    await addRankingItem(id, {
      shopId: addForm.shopId,
      reason: addForm.reason.trim(),
      sort: Number(addForm.sort) || 0
    })
    ElMessage.success('店铺已添加到榜单')
    addVisible.value = false
    await load()
  } catch {
    // 拦截器已提示（重复添加、未上架等）
  } finally {
    addSaving.value = false
  }
}

function openReason(row) {
  reasonTarget.value = row
  reasonText.value = row.reason || ''
  reasonVisible.value = true
}

async function submitReason() {
  if (reasonSaving.value || !reasonTarget.value) return
  reasonSaving.value = true
  try {
    await updateRankingItem(id, reasonTarget.value.id, { reason: reasonText.value.trim() })
    ElMessage.success('推荐理由已保存')
    reasonVisible.value = false
    await load()
  } catch {
    // 拦截器已提示
  } finally {
    reasonSaving.value = false
  }
}

async function removeItem(row) {
  try {
    await ElMessageBox.confirm(
      `从榜单中移除「${row.shop?.name || '该店铺'}」？移除后不再展示在此榜单中。`,
      '移除店铺',
      { confirmButtonText: '确认移除', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  try {
    await deleteRankingItem(id, row.id)
    ElMessage.success('已从榜单移除')
    await load()
  } catch {
    // 拦截器已提示
  }
}

async function moveItem(index, direction) {
  if (sorting.value || !detail.value) return
  const target = index + direction
  const items = detail.value.items || []
  if (target < 0 || target >= items.length) return
  const next = items.slice()
  const temp = next[index]
  next[index] = next[target]
  next[target] = temp
  const payload = next.map((item, i) => ({ id: item.id, sort: i + 1 }))
  sorting.value = true
  try {
    detail.value = await updateRankingItemsSort(id, { items: payload })
    ElMessage.success('顺序已更新')
  } catch {
    await load()
  } finally {
    sorting.value = false
  }
}

async function openPublish() {
  try {
    detail.value = await getRanking(id)
    publishVisible.value = true
  } catch {
    // 拦截器已提示
  }
}

async function confirmPublish() {
  if (publishing.value) return
  publishing.value = true
  try {
    detail.value = await publishRanking(id)
    ElMessage.success('榜单已发布，用户端立即可见')
    publishVisible.value = false
  } catch {
    publishVisible.value = false
    await load()
  } finally {
    publishing.value = false
  }
}

async function offlineRanking() {
  if (!detail.value) return
  try {
    await ElMessageBox.confirm(
      `下线「${detail.value.title}」后，用户端榜单列表与首页将立即不再展示。确定下线吗？`,
      '下线榜单',
      { confirmButtonText: '确认下线', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  try {
    detail.value = await offlineRankingApi(id)
    ElMessage.success('榜单已下线')
  } catch {
    // 拦截器已提示
  }
}

async function removeRanking() {
  if (!detail.value) return
  try {
    await ElMessageBox.confirm(
      `删除「${detail.value.title}」后不可恢复，榜单内店铺条目也会一并删除。确定删除吗？`,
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
    await deleteRanking(id)
    ElMessage.success('榜单已删除')
    router.replace('/rankings')
  } catch {
    // 拦截器已提示
  }
}

onMounted(load)
</script>

<style scoped>
.detail-top {
  margin-bottom: 14px;
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  background: transparent;
  color: var(--cf-ink-2);
  font-size: 13px;
  cursor: pointer;
  padding: 4px 0;
}

.back-link:hover {
  color: var(--cf-clay);
}

.detail-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 48px 24px;
  color: var(--cf-ink-3);
  font-size: 14px;
}

.detail-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.detail-grid {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 18px;
  margin-bottom: 22px;
}

.detail-cover {
  height: 172px;
  border-radius: var(--cf-radius-md);
  overflow: hidden;
  background: var(--cf-paper-2);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--cf-ink-3);
  font-size: 12px;
}

.detail-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.rule-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 12px;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.info-grid div {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.info-grid span {
  font-size: 11px;
  letter-spacing: 0.04em;
  color: var(--cf-ink-3);
}

.info-grid strong {
  font-size: 14px;
  font-weight: 500;
  color: var(--cf-ink);
}

.info-desc {
  margin: 16px 0 0;
  padding-top: 14px;
  border-top: 1px solid var(--cf-line);
  font-size: 13px;
  line-height: 1.8;
  color: var(--cf-ink-2);
  white-space: pre-wrap;
}

.info-warning {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 12px 0 0;
  padding: 9px 12px;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-amber-soft);
  color: var(--cf-amber);
  font-size: 12px;
  line-height: 1.6;
}

.items-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding: 4px 0 18px;
}

.items-head h2 {
  margin: 8px 0 0;
  font-family: var(--cf-font-serif);
  font-size: 22px;
  color: var(--cf-ink);
}

.items-head__hint {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--cf-ink-3);
}

.order-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.order-cell__no {
  font-family: var(--cf-font-serif);
  font-size: 18px;
  color: var(--cf-clay);
}

.order-cell small {
  font-size: 10px;
  color: var(--cf-ink-3);
}

.shop-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.shop-cell strong {
  font-weight: 600;
  color: var(--cf-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shop-cell span {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.metrics {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: var(--cf-ink-2);
}

.rating {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--cf-amber);
}

.reason-cell {
  display: block;
  font-size: 12px;
  line-height: 1.6;
  color: var(--cf-ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 240px;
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

.act:hover:not(:disabled) {
  border-color: var(--cf-ink);
  color: var(--cf-ink);
}

.act:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.act--danger {
  border-color: var(--cf-danger);
  color: var(--cf-danger);
  background: var(--cf-danger-soft);
}

.act--danger:hover:not(:disabled) {
  color: #fffdf8;
  background: var(--cf-danger);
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

.selected-shop {
  margin-bottom: 16px;
  padding: 12px 14px;
  border-radius: var(--cf-radius-md);
  background: var(--cf-paper);
}

.selected-shop__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.selected-shop__head strong {
  font-size: 14px;
  color: var(--cf-ink);
}

.selected-shop p {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--cf-ink-2);
}

.reason-dialog__shop {
  margin: 0 0 14px;
  font-size: 13px;
  color: var(--cf-ink-2);
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

@media (max-width: 900px) {
  .detail-grid {
    grid-template-columns: 1fr;
  }

  .info-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
