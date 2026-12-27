<template>
  <div class="shops-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">CATALOG</div>
        <h1>店铺管理</h1>
        <p>维护店铺资料、菜品、图片与上下架状态。新建店铺默认「待审核」，上架后才会出现在用户端。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新型录" icon="refresh" variant="ghost" :loading="loading" @click="load" />
        <CfButton label="新增店铺" icon="plus" variant="primary" @click="openCreate" />
      </div>
    </div>

    <div class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-input
              v-model="filters.keyword"
              class="toolbar__search"
              placeholder="搜索店名 / 位置 / 菜品 / 标签"
              clearable
              @keyup.enter="applySearch"
              @clear="applySearch"
            >
              <template #prefix>
                <AppIcon name="search" :size="16" />
              </template>
            </el-input>

            <el-select
              v-model="filters.categoryId"
              placeholder="全部分类"
              clearable
              style="width: 140px"
              @change="applySearch"
            >
              <el-option
                v-for="cat in categories"
                :key="cat.id"
                :label="cat.name"
                :value="cat.id"
              />
            </el-select>

            <el-select
              v-model="filters.status"
              placeholder="全部状态"
              clearable
              style="width: 132px"
              @change="applySearch"
            >
              <el-option label="待审核" value="pending" />
              <el-option label="已上架" value="published" />
              <el-option label="已下架" value="offline" />
            </el-select>

            <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="applySearch" />
            <button v-if="hasActiveFilter" type="button" class="link-reset" @click="resetFilters">
              重置筛选
            </button>
          </div>

          <span class="toolbar__count num">共 {{ total }} 家店铺</span>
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
            <el-table-column label="店铺" min-width="200">
              <template #default="{ row }">
                <div class="shop-cell">
                  <strong>{{ row.name }}</strong>
                  <span>{{ row.location || '未填写位置' }}</span>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="分类" width="112">
              <template #default="{ row }">
                <span class="cat-chip">{{ row.category?.name || '未分类' }}</span>
              </template>
            </el-table-column>

            <el-table-column label="人均" width="92">
              <template #default="{ row }">
                <span class="num">¥{{ row.price }}</span>
              </template>
            </el-table-column>

            <el-table-column label="评分" width="88">
              <template #default="{ row }">
                <span class="rating num">
                  <AppIcon name="star" :size="13" />
                  {{ Number(row.rating).toFixed(1) }}
                </span>
              </template>
            </el-table-column>

            <el-table-column label="状态" width="104">
              <template #default="{ row }">
                <span class="status-tag" :class="`status-tag--${row.status}`">{{ statusLabel(row.status) }}</span>
              </template>
            </el-table-column>

            <el-table-column label="更新时间" width="148">
              <template #default="{ row }">
                <span class="time-cell num">{{ formatTime(row.updatedAt) }}</span>
              </template>
            </el-table-column>

            <el-table-column label="操作" width="140" fixed="right">
              <template #default="{ row }">
                <div class="row-actions">
                  <button type="button" class="cf-icon-btn" title="编辑" @click="openEdit(row)">
                    <AppIcon name="edit" :size="15" />
                  </button>
                  <button
                    type="button"
                    class="cf-icon-btn"
                    :title="row.status === 'published' ? '下架' : '上架'"
                    @click="toggleStatus(row)"
                  >
                    <AppIcon :name="row.status === 'published' ? 'arrowDown' : 'arrowUp'" :size="15" />
                  </button>
                  <button type="button" class="cf-icon-btn cf-icon-btn--danger" title="删除" @click="removeShop(row)">
                    <AppIcon name="trash" :size="15" />
                  </button>
                </div>
              </template>
            </el-table-column>

            <template #empty>
              <div class="empty-tip">
                {{ hasActiveFilter ? '没有符合条件的店铺，试试调整筛选条件。' : '还没有店铺，点击右上角「新增店铺」开始。' }}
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

    <!-- 新增 / 编辑抽屉 -->
    <el-drawer
      v-model="drawerVisible"
      :title="editingId ? '编辑店铺' : '新增店铺'"
      size="min(640px, 94vw)"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-position="top"
        class="shop-form"
        v-loading="detailLoading"
      >
        <div class="form-grid">
          <el-form-item label="店铺名称" prop="name" class="span-2">
            <el-input v-model="form.name" maxlength="100" placeholder="例如：一食堂黄焖鸡" />
          </el-form-item>

          <el-form-item label="所属分类" prop="categoryId">
            <el-select v-model="form.categoryId" placeholder="选择分类" style="width: 100%">
              <el-option
                v-for="cat in categories"
                :key="cat.id"
                :label="cat.status === 'inactive' ? `${cat.name}（已停用）` : cat.name"
                :value="cat.id"
              />
            </el-select>
          </el-form-item>

          <el-form-item label="状态" prop="status">
            <el-select v-model="form.status" style="width: 100%">
              <el-option label="待审核（公开不可见）" value="pending" />
              <el-option label="已上架（用户端可见）" value="published" />
              <el-option label="已下架（用户端不可见）" value="offline" />
            </el-select>
          </el-form-item>

          <el-form-item label="位置" prop="location">
            <el-input v-model="form.location" maxlength="200" placeholder="例如：一食堂一楼 3 号窗口" />
          </el-form-item>

          <el-form-item label="营业时间" prop="businessHours">
            <el-input v-model="form.businessHours" maxlength="100" placeholder="例如：10:00-20:00" />
          </el-form-item>

          <el-form-item label="人均价格（元）" prop="price">
            <el-input-number
              v-model="form.price"
              :min="0"
              :max="999999.99"
              :precision="2"
              :step="1"
              controls-position="right"
              style="width: 100%"
            />
          </el-form-item>

          <el-form-item label="评分（0–5）" prop="rating">
            <el-input-number
              v-model="form.rating"
              :min="0"
              :max="5"
              :precision="1"
              :step="0.1"
              controls-position="right"
              style="width: 100%"
            />
          </el-form-item>

          <el-form-item label="标签（逗号分隔，最多 20 个）" class="span-2">
            <el-input v-model="form.tagsText" placeholder="例如：下饭, 鸡肉, 学生党" />
          </el-form-item>

          <el-form-item label="店铺简介" class="span-2">
            <el-input
              v-model="form.description"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-word-limit
              placeholder="介绍招牌口味、分量、排队情况等"
            />
          </el-form-item>

          <el-form-item label="封面图片" class="span-2">
            <div class="cover-field">
              <div class="cover-preview" :class="{ 'is-empty': !form.imageUrl }">
                <img v-if="form.imageUrl" :src="form.imageUrl" alt="店铺封面预览" />
                <template v-else>
                  <AppIcon name="image" :size="26" />
                  <span>暂无图片</span>
                </template>
              </div>
              <div class="cover-actions">
                <el-input
                  v-model="form.imageUrl"
                  class="cover-url-input"
                  placeholder="粘贴外链图片 URL（https://...），或使用下方上传"
                  maxlength="500"
                  clearable
                />
                <input
                  ref="fileInputRef"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  @change="onPickFile"
                />
                <CfButton
                  label="上传图片"
                  icon="upload"
                  variant="soft"
                  size="sm"
                  :loading="uploading"
                  @click="triggerPick"
                />
                <button v-if="form.imageUrl" type="button" class="link-reset" @click="form.imageUrl = ''">
                  移除图片
                </button>
                <p class="field-hint">
                  测试阶段建议填写 HTTPS 外链图片；也支持上传 jpg / jpeg / png / webp（≤5MB）。
                  Render 免费实例磁盘不持久化，重启后本地上传的文件可能丢失。
                </p>
              </div>
            </div>
          </el-form-item>

          <div class="span-2 dishes-block">
            <div class="dishes-block__head">
              <div>
                <strong>推荐菜品</strong>
                <span class="field-hint">按顺序展示在用户端店铺详情，可填写价格与介绍。</span>
              </div>
              <CfButton label="添加菜品" icon="plus" variant="ghost" size="sm" @click="addDish" />
            </div>

            <div v-if="form.dishes.length === 0" class="dishes-empty">还没有菜品，点击「添加菜品」补充招牌菜。</div>

            <div v-for="(dish, index) in form.dishes" :key="dish.uid" class="dish-row">
              <el-input v-model="dish.name" placeholder="菜名" maxlength="100" class="dish-row__name" />
              <el-input-number
                v-model="dish.price"
                :min="0"
                :max="999999.99"
                :precision="2"
                :step="1"
                :controls="false"
                placeholder="价格"
                class="dish-row__price"
              />
              <el-input v-model="dish.description" placeholder="介绍（可选）" maxlength="500" class="dish-row__desc" />
              <button type="button" class="cf-icon-btn cf-icon-btn--danger" title="移除菜品" @click="removeDish(index)">
                <AppIcon name="close" :size="14" />
              </button>
            </div>
          </div>
        </div>
      </el-form>

      <template #footer>
        <div class="drawer-footer">
          <CfButton label="取消" icon="close" variant="ghost" @click="drawerVisible = false" />
          <CfButton
            :label="editingId ? '保存修改' : '创建店铺'"
            icon="check"
            variant="primary"
            :loading="saving"
            @click="submitForm"
          />
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import { listCategories } from '../api/categories.js'
import {
  createShop,
  deleteShop,
  getShop,
  listShops,
  updateShop,
  updateShopStatus
} from '../api/shops.js'
import { uploadImage } from '../api/data.js'

const route = useRoute()

const loading = ref(false)
const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const categories = ref([])

const filters = reactive({
  keyword: '',
  categoryId: null,
  status: ''
})

const hasActiveFilter = computed(() => Boolean(filters.keyword.trim() || filters.categoryId || filters.status))

const drawerVisible = ref(false)
const saving = ref(false)
const uploading = ref(false)
const detailLoading = ref(false)
const editingId = ref(null)
const formRef = ref()
const fileInputRef = ref()

let uidSeed = 0
const emptyForm = () => ({
  name: '',
  categoryId: null,
  location: '',
  businessHours: '',
  price: 0,
  rating: 4,
  tagsText: '',
  description: '',
  imageUrl: '',
  status: 'pending',
  dishes: []
})
const form = reactive(emptyForm())

const rules = {
  name: [{ required: true, message: '请输入店铺名称', trigger: 'blur' }],
  categoryId: [{ required: true, message: '请选择所属分类', trigger: 'change' }],
  price: [{ required: true, message: '请输入人均价格', trigger: 'change' }],
  rating: [{ required: true, message: '请输入评分', trigger: 'change' }]
}

function statusLabel(status) {
  return { published: '已上架', pending: '待审核', offline: '已下架' }[status] || status
}

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function loadCategories() {
  try {
    categories.value = await listCategories()
  } catch {
    categories.value = []
  }
}

async function load() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize: pageSize.value }
    if (filters.keyword.trim()) params.keyword = filters.keyword.trim()
    if (filters.categoryId) params.categoryId = filters.categoryId
    if (filters.status) params.status = filters.status
    const data = await listShops(params)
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
  filters.categoryId = null
  filters.status = ''
  applySearch()
}

function onPageChange(next) {
  page.value = next
  load()
}

function resetForm(data = {}) {
  Object.assign(form, emptyForm(), data)
}

function openCreate() {
  editingId.value = null
  resetForm()
  drawerVisible.value = true
}

async function openEdit(row) {
  editingId.value = row.id
  resetForm({
    name: row.name,
    categoryId: row.categoryId ?? row.category?.id ?? null,
    location: row.location || '',
    businessHours: row.businessHours || '',
    price: Number(row.price) || 0,
    rating: Number(row.rating) || 0,
    tagsText: (row.tags || []).join(', '),
    description: row.description || '',
    imageUrl: row.imageUrl || '',
    status: row.status,
    dishes: (row.dishes || []).map((d) => ({
      uid: ++uidSeed,
      name: d.name,
      price: Number(d.price) || 0,
      description: d.description || ''
    }))
  })
  drawerVisible.value = true
  detailLoading.value = true
  try {
    const detail = await getShop(row.id)
    resetForm({
      name: detail.name,
      categoryId: detail.categoryId ?? detail.category?.id ?? null,
      location: detail.location || '',
      businessHours: detail.businessHours || '',
      price: Number(detail.price) || 0,
      rating: Number(detail.rating) || 0,
      tagsText: (detail.tags || []).join(', '),
      description: detail.description || '',
      imageUrl: detail.imageUrl || '',
      status: detail.status,
      dishes: (detail.dishes || []).map((d) => ({
        uid: ++uidSeed,
        name: d.name,
        price: Number(d.price) || 0,
        description: d.description || ''
      }))
    })
  } catch {
    // 保留列表行数据
  } finally {
    detailLoading.value = false
  }
}

function addDish() {
  form.dishes.push({ uid: ++uidSeed, name: '', price: 0, description: '' })
}

function removeDish(index) {
  form.dishes.splice(index, 1)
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
    form.imageUrl = data.url
    ElMessage.success('图片上传成功')
  } catch {
    // 拦截器已提示
  } finally {
    uploading.value = false
  }
}

function buildPayload() {
  return {
    name: form.name.trim(),
    categoryId: form.categoryId,
    location: form.location.trim(),
    price: Number(form.price) || 0,
    rating: Number(form.rating) || 0,
    businessHours: form.businessHours.trim(),
    tags: form.tagsText
      .split(/[,，]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 20),
    description: form.description.trim(),
    imageUrl: form.imageUrl.trim(),
    status: form.status,
    dishes: form.dishes.map((d, index) => ({
      name: d.name.trim(),
      price: Number(d.price) || 0,
      description: (d.description || '').trim(),
      sort: index
    }))
  }
}

async function submitForm() {
  if (saving.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  const payload = buildPayload()
  if (payload.imageUrl && !/^(https?:\/\/|\/uploads\/)/i.test(payload.imageUrl)) {
    ElMessage.error('封面图片地址需以 https://、http:// 或 /uploads/ 开头')
    return
  }
  if (payload.dishes.some((d) => !d.name)) {
    ElMessage.error('请填写每道菜品的名称，或移除空白菜品')
    return
  }
  if (payload.dishes.length > 100) {
    ElMessage.error('菜品最多 100 个')
    return
  }
  saving.value = true
  try {
    if (editingId.value) {
      await updateShop(editingId.value, payload)
      ElMessage.success('店铺已更新')
    } else {
      await createShop(payload)
      ElMessage.success(editingId.value ? '店铺已更新' : `店铺已创建（${statusLabel(payload.status)}）`)
    }
    drawerVisible.value = false
    await Promise.all([load(), loadCategories()])
  } catch {
    // 拦截器已提示
  } finally {
    saving.value = false
  }
}

async function toggleStatus(row) {
  const isPublished = row.status === 'published'
  const target = isPublished ? 'offline' : 'published'
  const title = isPublished ? '下架店铺' : '上架店铺'
  const message = isPublished
    ? `下架「${row.name}」后，用户端将立即不可见。确定下架吗？`
    : `上架「${row.name}」后，用户端将立即可见。确定上架吗？`
  try {
    await ElMessageBox.confirm(message, title, {
      confirmButtonText: isPublished ? '确认下架' : '确认上架',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }
  try {
    await updateShopStatus(row.id, target)
    ElMessage.success(isPublished ? '已下架' : '已上架')
    await load()
  } catch {
    // 拦截器已提示
  }
}

async function removeShop(row) {
  try {
    await ElMessageBox.confirm(
      `删除「${row.name}」后不可恢复，其菜品也会一并删除。确定删除吗？`,
      '删除店铺',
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
    await deleteShop(row.id)
    ElMessage.success('店铺已删除')
    if (list.value.length === 1 && page.value > 1) page.value -= 1
    await Promise.all([load(), loadCategories()])
  } catch {
    // 拦截器已提示
  }
}

onMounted(async () => {
  const statusFromQuery = route.query.status
  if (typeof statusFromQuery === 'string' && ['pending', 'published', 'offline'].includes(statusFromQuery)) {
    filters.status = statusFromQuery
  }
  await Promise.all([loadCategories(), load()])
})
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
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cat-chip {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--cf-paper-2);
  color: var(--cf-ink-2);
  font-size: 12px;
  white-space: nowrap;
}

.rating {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--cf-amber);
}

.time-cell {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

/* 抽屉表单 */
.shop-form {
  padding-bottom: 10px;
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 16px;
}

.span-2 {
  grid-column: span 2;
}

.shop-form :deep(.el-form-item) {
  margin-bottom: 18px;
}

.shop-form :deep(.el-input__wrapper),
.shop-form :deep(.el-textarea__inner) {
  border-radius: 12px;
}

.cover-field {
  display: flex;
  gap: 16px;
  width: 100%;
}

.cover-preview {
  width: 148px;
  height: 104px;
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid var(--cf-line-strong);
  background: var(--cf-paper-2);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.cover-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cover-preview.is-empty {
  flex-direction: column;
  gap: 6px;
  color: var(--cf-ink-4);
  font-size: 12px;
}

.cover-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  align-content: flex-start;
  flex: 1;
  min-width: 0;
}

.cover-url-input {
  width: 100%;
}

.field-hint {
  margin: 0;
  font-size: 12px;
  color: var(--cf-ink-3);
  line-height: 1.6;
  width: 100%;
}

.dishes-block {
  margin-top: 4px;
  padding: 16px;
  border-radius: 16px;
  background: var(--cf-paper);
  border: 1px solid var(--cf-line);
}

.dishes-block__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.dishes-block__head strong {
  display: block;
  font-size: 13px;
  color: var(--cf-ink);
}

.dishes-empty {
  padding: 18px 6px;
  font-size: 12px;
  color: var(--cf-ink-3);
  text-align: center;
}

.dish-row {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) 92px minmax(0, 1.3fr) 34px;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}

.dish-row :deep(.el-input__wrapper) {
  border-radius: 10px;
}

.dish-row__price :deep(.el-input__inner) {
  text-align: right;
}

.drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 8px;
}

@media (max-width: 640px) {
  .form-grid {
    grid-template-columns: 1fr;
  }

  .span-2 {
    grid-column: span 1;
  }

  .dish-row {
    grid-template-columns: 1fr 90px 34px;
  }

  .dish-row__desc {
    grid-column: 1 / span 2;
  }

  .dish-row > .cf-icon-btn {
    grid-row: 1;
    grid-column: 3;
  }
}
</style>
