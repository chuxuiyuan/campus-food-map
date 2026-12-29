<template>
  <div class="platform-ratings-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">PLATFORM REVIEWS</div>
        <h1>平台测评</h1>
        <p>管理员平台测评与用户评分分开存储；可设置 / 修改 / 删除当前管理员对店铺的平台测评，用于「编辑推荐榜」。所有操作必须填写原因并写入审计表，不影响普通用户评分。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新" icon="refresh" variant="ghost" :loading="loading" @click="load" />
      </div>
    </div>

    <div class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-input v-model="keyword" placeholder="搜索店铺名称 / 位置" clearable style="width: 240px" @keyup.enter="search" @clear="search" />
            <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="search" />
          </div>
          <span class="toolbar__count num">共 {{ total }} 家店铺</span>
        </div>

        <el-table v-loading="loading" :data="list" row-key="id" style="width: 100%">
          <el-table-column prop="id" label="ID" width="64" />
          <el-table-column label="店铺" min-width="200">
            <template #default="{ row }">
              <strong>{{ row.name }}</strong>
              <div class="sub">{{ row.category?.name || '未分类' }} · {{ row.location || '未填写位置' }}</div>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="96">
            <template #default="{ row }">
              <span class="status-tag" :class="`status-tag--${row.status}`">{{ shopStatusLabel(row.status) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="店铺评分" width="120">
            <template #default="{ row }">
              <span class="num">{{ shopRatingText(row) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="200" fixed="right">
            <template #default="{ row }">
              <div class="row-actions">
                <button type="button" class="act act--soft" @click="openShop(row)">平台测评</button>
              </div>
            </template>
          </el-table-column>
          <template #empty><div class="empty-tip">暂无店铺</div></template>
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

    <el-dialog v-model="dialogVisible" :title="`平台测评 · ${currentShop?.name || ''}`" width="min(620px, 94vw)" destroy-on-close>
      <div v-if="currentShop">
        <div class="current-block">
          <p v-if="platform.score !== null">
            当前平台测评均分：<strong class="num">{{ Number(platform.score).toFixed(2) }}</strong>
            （{{ platform.count }} 位管理员测评）
          </p>
          <p v-else>该店铺暂无平台测评</p>
          <p v-if="platform.currentAdminRating">
            我的测评：<strong class="num">{{ scoreText(platform.currentAdminRating.score) }}</strong> 星
            <span v-if="platform.currentAdminRating.comment"> · {{ platform.currentAdminRating.comment }}</span>
          </p>
        </div>

        <el-form label-position="top">
          <el-form-item label="平台测评评分（1–5 整数）" required>
            <el-select v-model="form.score" placeholder="选择评分" style="width: 180px">
              <el-option v-for="s in scoreOptions" :key="s" :label="`${s} 星`" :value="s" />
            </el-select>
          </el-form-item>
          <el-form-item label="测评说明（可选）">
            <el-input v-model="form.comment" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="编辑实地探访后的推荐理由" />
          </el-form-item>
          <el-form-item label="操作原因（必填，写入审计表）" required>
            <el-input v-model="form.reason" maxlength="500" show-word-limit placeholder="例如：编辑实地探访后评分" />
          </el-form-item>
        </el-form>

        <div class="dialog-actions">
          <CfButton
            v-if="!platform.currentAdminRating"
            label="提交平台测评"
            icon="check"
            variant="primary"
            :loading="saving"
            @click="save"
          />
          <CfButton
            v-else
            label="修改平台测评"
            icon="edit"
            variant="primary"
            :loading="saving"
            @click="save"
          />
          <CfButton
            v-if="platform.currentAdminRating"
            label="删除我的平台测评"
            icon="trash"
            variant="ghost"
            :loading="saving"
            @click="remove"
          />
        </div>

        <h3 class="list-title">全部平台测评</h3>
        <el-table :data="platform.ratings || []" size="small" style="width: 100%">
          <el-table-column prop="adminName" label="管理员" width="120" />
          <el-table-column label="评分" width="90">
            <template #default="{ row }"><span class="num">{{ scoreText(row.score) }} 星</span></template>
          </el-table-column>
          <el-table-column prop="comment" label="说明" min-width="160" />
          <el-table-column label="更新时间" width="150">
            <template #default="{ row }"><span class="num">{{ formatTime(row.updatedAt) }}</span></template>
          </el-table-column>
        </el-table>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import CfButton from '../components/CfButton.vue'
import { listShops } from '../api/shops.js'
import {
  createPlatformRating,
  deletePlatformRating,
  getPlatformRating,
  updatePlatformRating
} from '../api/ratings.js'

const scoreOptions = [1, 2, 3, 4, 5]
const loading = ref(false)
const saving = ref(false)
const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const keyword = ref('')
const dialogVisible = ref(false)
const currentShop = ref(null)
const platform = reactive({ score: null, count: 0, ratings: [], currentAdminRating: null })
const form = reactive({ score: 4, comment: '', reason: '' })

function shopStatusLabel(status) {
  return { published: '已上架', pending: '待审核', rejected: '已驳回', offline: '已下架' }[status] || status
}

function scoreText(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  return String(Math.min(5, Math.max(1, Math.round(n))))
}

function shopRatingText(shop) {
  const count = Number(shop?.ratingSummary?.ratingCount || 0)
  const avg = shop?.ratingSummary?.averageScore ?? shop?.rating
  if (!count || avg === null || avg === undefined || !Number.isFinite(Number(avg))) return '暂无评分'
  return `${Number(avg).toFixed(2)} 星`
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
    if (keyword.value.trim()) params.keyword = keyword.value.trim()
    const data = await listShops(params)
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

async function openShop(row) {
  currentShop.value = row
  Object.assign(platform, { score: null, count: 0, ratings: [], currentAdminRating: null })
  Object.assign(form, { score: 4, comment: '', reason: '' })
  dialogVisible.value = true
  const data = await getPlatformRating(row.id)
  Object.assign(platform, data)
  if (data.currentAdminRating) {
    form.score = Math.min(5, Math.max(1, Math.round(Number(data.currentAdminRating.score) || 4)))
    form.comment = data.currentAdminRating.comment || ''
  }
}

async function save() {
  if (saving.value) return
  if (!form.reason.trim()) {
    ElMessage.error('必须填写操作原因')
    return
  }
  saving.value = true
  try {
    const payload = { score: form.score, comment: form.comment.trim(), reason: form.reason.trim() }
    if (platform.currentAdminRating) {
      await updatePlatformRating(currentShop.value.id, payload)
      ElMessage.success('平台测评已修改')
    } else {
      await createPlatformRating(currentShop.value.id, payload)
      ElMessage.success('平台测评已提交')
    }
    const data = await getPlatformRating(currentShop.value.id)
    Object.assign(platform, data)
    form.reason = ''
  } finally {
    saving.value = false
  }
}

async function remove() {
  try {
    await ElMessageBox.confirm('删除平台测评后，编辑推荐榜将不再计入该测评。确定删除吗？', '删除平台测评', {
      confirmButtonText: '确认删除',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }
  if (!form.reason.trim()) {
    ElMessage.error('必须填写操作原因')
    return
  }
  saving.value = true
  try {
    await deletePlatformRating(currentShop.value.id, form.reason.trim())
    ElMessage.success('平台测评已删除并记录审计')
    const data = await getPlatformRating(currentShop.value.id)
    Object.assign(platform, data)
    form.score = 4
    form.comment = ''
    form.reason = ''
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.toolbar__count { font-size: 12px; color: var(--cf-ink-3); }
.sub { font-size: 12px; color: var(--cf-ink-3); margin-top: 2px; }
.current-block { margin-bottom: 12px; padding: 10px 12px; background: var(--cf-paper-2); border-radius: var(--cf-radius-sm); }
.current-block p { margin: 4px 0; font-size: 13px; color: var(--cf-ink-2); }
.dialog-actions { display: flex; gap: 8px; margin: 8px 0 16px; }
.list-title { margin: 12px 0 8px; font-size: 14px; }
</style>
