<template>
  <div class="categories-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">TAXONOMY</div>
        <h1>分类管理</h1>
        <p>分类决定用户端筛选与店铺归属。停用后的分类不在公开接口返回，其下店铺也不会展示；仍有店铺的分类不能被删除。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新分类" icon="refresh" variant="ghost" :loading="loading" @click="load" />
        <CfButton label="新增分类" icon="plus" variant="primary" @click="openCreate" />
      </div>
    </div>

    <div v-loading="loading" class="category-grid">
      <article v-for="cat in categories" :key="cat.id" class="cat-card panel">
        <div class="cat-card__inner panel__inner">
          <div class="cat-card__top">
            <span class="cat-card__sort num">{{ String(cat.sort).padStart(2, '0') }}</span>
            <span class="status-tag" :class="cat.status === 'active' ? 'status-tag--published' : 'status-tag--offline'">
              {{ cat.status === 'active' ? '启用中' : '已停用' }}
            </span>
          </div>
          <div class="cat-card__main">
            <h3>{{ cat.name }}</h3>
            <span class="cat-card__icon">
              <AppIcon name="tag" :size="14" />
              {{ cat.icon || '未设置图标' }}
            </span>
          </div>
          <div class="cat-card__foot">
            <span class="cat-card__count num">
              <strong>{{ cat.shopCount ?? 0 }}</strong> 家店铺
            </span>
            <div class="cat-card__actions">
              <button type="button" class="cf-icon-btn" title="编辑分类" @click="openEdit(cat)">
                <AppIcon name="edit" :size="15" />
              </button>
              <button type="button" class="cf-icon-btn cf-icon-btn--danger" title="删除分类" @click="removeCategory(cat)">
                <AppIcon name="trash" :size="15" />
              </button>
            </div>
          </div>
        </div>
      </article>

      <div v-if="!loading && categories.length === 0" class="empty-tip category-empty">
        还没有分类，点击右上角「新增分类」创建第一个分类。
      </div>
    </div>

    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '编辑分类' : '新增分类'"
      width="min(460px, 92vw)"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
        <el-form-item label="分类名称" prop="name">
          <el-input v-model="form.name" maxlength="50" placeholder="例如：快餐" />
        </el-form-item>
        <div class="dialog-grid">
          <el-form-item label="图标标识（可选）">
            <el-input v-model="form.icon" maxlength="255" placeholder="例如：fastfood" />
          </el-form-item>
          <el-form-item label="排序（升序）">
            <el-input-number v-model="form.sort" :min="0" :max="9999" :step="1" controls-position="right" style="width: 100%" />
          </el-form-item>
        </div>
        <el-form-item label="状态">
          <el-select v-model="form.status" style="width: 100%">
            <el-option label="启用（公开接口可见）" value="active" />
            <el-option label="停用（公开接口不返回）" value="inactive" />
          </el-select>
        </el-form-item>
      </el-form>

      <template #footer>
        <div class="dialog-footer">
          <CfButton label="取消" icon="close" variant="ghost" @click="dialogVisible = false" />
          <CfButton
            :label="editingId ? '保存修改' : '创建分类'"
            icon="check"
            variant="primary"
            :loading="saving"
            @click="submitForm"
          />
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory
} from '../api/categories.js'

const loading = ref(false)
const saving = ref(false)
const categories = ref([])

const dialogVisible = ref(false)
const editingId = ref(null)
const formRef = ref()
const form = reactive({ name: '', icon: '', sort: 0, status: 'active' })

const rules = {
  name: [{ required: true, message: '请输入分类名称', trigger: 'blur' }]
}

async function load() {
  loading.value = true
  try {
    categories.value = await listCategories()
  } catch {
    categories.value = []
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingId.value = null
  const maxSort = categories.value.reduce((max, c) => Math.max(max, Number(c.sort) || 0), 0)
  Object.assign(form, { name: '', icon: '', sort: maxSort + 1, status: 'active' })
  dialogVisible.value = true
}

function openEdit(cat) {
  editingId.value = cat.id
  Object.assign(form, {
    name: cat.name,
    icon: cat.icon || '',
    sort: Number(cat.sort) || 0,
    status: cat.status
  })
  dialogVisible.value = true
}

async function submitForm() {
  if (saving.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  const payload = {
    name: form.name.trim(),
    icon: form.icon.trim(),
    sort: Number(form.sort) || 0,
    status: form.status
  }
  try {
    if (editingId.value) {
      await updateCategory(editingId.value, payload)
      ElMessage.success('分类已更新')
    } else {
      await createCategory(payload)
      ElMessage.success('分类已创建')
    }
    dialogVisible.value = false
    await load()
  } catch {
    // 拦截器已提示
  } finally {
    saving.value = false
  }
}

async function removeCategory(cat) {
  const extra = cat.shopCount > 0
    ? `该分类下仍有 ${cat.shopCount} 家店铺，后端会拒绝删除；需先迁移或删除这些店铺。`
    : '删除后不可恢复。'
  try {
    await ElMessageBox.confirm(`确定删除分类「${cat.name}」吗？${extra}`, '删除分类', {
      confirmButtonText: '确认删除',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }
  try {
    await deleteCategory(cat.id)
    ElMessage.success('分类已删除')
    await load()
  } catch {
    // 拦截器已提示
  }
}

onMounted(load)
</script>

<style scoped>
.category-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
  min-height: 120px;
}

.cat-card__inner {
  padding: 18px 20px 16px;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cat-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.cat-card__sort {
  font-family: var(--cf-font-serif);
  font-size: 15px;
  color: var(--cf-ink-4);
}

.cat-card__main h3 {
  font-size: 22px;
  margin-bottom: 6px;
}

.cat-card__icon {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--cf-ink-3);
}

.cat-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--cf-line);
}

.cat-card__count {
  font-size: 12px;
  color: var(--cf-ink-2);
}

.cat-card__count strong {
  font-family: var(--cf-font-serif);
  font-size: 18px;
  color: var(--cf-clay);
  margin-right: 2px;
}

.cat-card__actions {
  display: flex;
  gap: 6px;
}

.category-empty {
  grid-column: 1 / -1;
}

.dialog-grid {
  display: grid;
  grid-template-columns: 1.3fr 1fr;
  gap: 0 14px;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

@media (max-width: 960px) {
  .category-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .category-grid {
    grid-template-columns: 1fr;
  }

  .dialog-grid {
    grid-template-columns: 1fr;
  }
}
</style>
