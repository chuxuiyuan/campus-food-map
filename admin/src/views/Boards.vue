<template>
  <div class="boards-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">POST BOARDS</div>
        <h1>帖子板块</h1>
        <p>管理社区发帖板块的名称、简介、图标与排序。停用后板块不再出现在发帖选项与公开筛选，历史帖子保留发帖时的板块名称快照；正在使用的板块只能停用，不能删除。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="新增板块" icon="plus" variant="primary" @click="openCreate" />
        <CfButton label="刷新" icon="refresh" variant="ghost" :loading="loading" @click="load" />
      </div>
    </div>

    <div class="boards-layout">
      <div class="panel boards-list">
        <div class="panel__inner">
          <div class="toolbar">
            <div class="toolbar__filters">
              <el-input
                v-model="filters.keyword"
                class="toolbar__search"
                placeholder="搜索板块名称或简介"
                clearable
                @keyup.enter="load"
                @clear="load"
              >
                <template #prefix><AppIcon name="search" :size="16" /></template>
              </el-input>
              <el-select v-model="filters.status" placeholder="全部状态" clearable style="width: 128px" @change="load">
                <el-option label="启用中" value="active" />
                <el-option label="已停用" value="inactive" />
              </el-select>
              <CfButton label="筛选" icon="filter" variant="soft" size="sm" @click="load" />
            </div>
            <span class="toolbar__count num">共 {{ list.length }} 个板块</span>
          </div>

          <div v-loading="loading" class="board-cards">
            <article
              v-for="(board, index) in list"
              :key="board.id"
              class="board-card"
              :class="{ 'is-inactive': board.status === 'inactive' }"
            >
              <div class="board-card__bezel">
                <div class="board-card__inner">
                  <div class="board-card__head">
                    <span class="board-card__icon">
                      <AppIcon :name="board.icon || 'chat'" :size="17" />
                    </span>
                    <div class="board-card__title">
                      <strong>{{ board.name }}</strong>
                      <span class="board-card__meta num">
                        排序 {{ board.sortOrder }} · {{ board.publishedPostCount }} 篇公开帖 / 共 {{ board.postCount }} 篇
                      </span>
                    </div>
                    <span class="board-status" :class="board.status === 'active' ? 'board-status--on' : 'board-status--off'">
                      {{ board.status === 'active' ? '启用中' : '已停用' }}
                    </span>
                  </div>
                  <p class="board-card__desc">{{ board.description || '暂无板块简介' }}</p>
                  <div class="board-card__foot">
                    <div class="board-order">
                      <button type="button" class="order-btn" :disabled="index === 0" @click="move(index, -1)">
                        <AppIcon name="arrowUp" :size="13" />
                      </button>
                      <button
                        type="button"
                        class="order-btn"
                        :disabled="index === list.length - 1"
                        @click="move(index, 1)"
                      >
                        <AppIcon name="arrowDown" :size="13" />
                      </button>
                    </div>
                    <div class="board-actions">
                      <button type="button" class="op-btn" @click="openEdit(board)">编辑</button>
                      <button
                        type="button"
                        class="op-btn"
                        :class="board.status === 'active' ? 'op-btn--warn' : 'op-btn--soft'"
                        @click="toggleStatus(board)"
                      >{{ board.status === 'active' ? '停用' : '启用' }}</button>
                      <button type="button" class="op-btn op-btn--danger" @click="openDelete(board)">删除</button>
                    </div>
                  </div>
                </div>
              </div>
            </article>

            <el-empty v-if="!loading && !list.length" description="暂无板块，先新增一个吧" :image-size="80" />
          </div>
        </div>
      </div>

      <aside class="boards-aside">
        <div class="aside-card">
          <span class="aside-card__eyebrow">DISPLAY RULE</span>
          <h3>历史帖子显示规则</h3>
          <p>帖子发布时会把当时的板块名称写入 <code>board_name_snapshot</code>。板块改名后，历史帖子继续显示<strong>发帖时的原名</strong>，新帖子使用新名称；板块停用不影响历史帖子的展示与访问。</p>
        </div>
        <div class="aside-card aside-card--soft">
          <span class="aside-card__eyebrow">SAFE DELETE</span>
          <h3>删除与停用</h3>
          <p>板块下存在任意帖子（含已隐藏）时禁止删除，接口返回 400，只能停用；删除空板块需要填写原因并二次确认，删除的是板块配置，不会影响任何帖子数据。</p>
        </div>
      </aside>
    </div>

    <!-- 新增 / 编辑板块 -->
    <el-dialog
      v-model="formVisible"
      width="640px"
      :close-on-click-modal="false"
      class="board-dialog"
      append-to-body
    >
      <template #header>
        <div class="board-dialog__head">
          <span class="board-dialog__eyebrow">{{ formMode === 'create' ? 'NEW BOARD' : 'EDIT BOARD' }}</span>
          <h3>{{ formMode === 'create' ? '新增帖子板块' : `编辑板块「${form.originalName}」` }}</h3>
          <p>板块名称用于发帖选择与社区筛选；改名后历史帖子仍显示发帖时的原名。</p>
        </div>
      </template>

      <div class="board-form">
        <div class="board-form__row">
          <label class="board-form__label">板块名称（1–20 字）</label>
          <el-input v-model="form.name" maxlength="20" show-word-limit placeholder="例如：食堂测评" />
        </div>
        <div class="board-form__row">
          <label class="board-form__label">板块简介（≤200 字）</label>
          <el-input v-model="form.description" type="textarea" :rows="3" maxlength="200" show-word-limit placeholder="一句话说明这个板块适合发什么" />
        </div>
        <div class="board-form__grid">
          <div class="board-form__row">
            <label class="board-form__label">图标（线性 SVG）</label>
            <el-select v-model="form.icon" placeholder="选择图标" style="width: 100%">
              <el-option v-for="item in iconOptions" :key="item" :label="item" :value="item">
                <span class="icon-option"><AppIcon :name="item" :size="14" /><span>{{ item }}</span></span>
              </el-option>
            </el-select>
          </div>
          <div class="board-form__row">
            <label class="board-form__label">排序值（越大越靠前）</label>
            <el-input-number v-model="form.sortOrder" :min="0" :max="999" :step="10" controls-position="right" style="width: 100%" />
          </div>
        </div>
        <div class="board-form__grid">
          <div class="board-form__row">
            <label class="board-form__label">状态</label>
            <el-select v-model="form.status" style="width: 100%">
              <el-option label="启用中（出现在发帖选项）" value="active" />
              <el-option label="停用（不对外展示）" value="inactive" />
            </el-select>
          </div>
          <div class="board-form__row board-form__row--switch">
            <label class="board-form__label">发帖需要审核</label>
            <el-switch v-model="form.requireApproval" />
            <span class="board-form__hint">预留配置，当前不改变发帖状态</span>
          </div>
        </div>
        <div v-if="formMode === 'edit'" class="board-form__row">
          <label class="board-form__label">操作说明（写入管理员操作日志，选填）</label>
          <el-input v-model="form.reason" maxlength="200" placeholder="例如：按学期主题调整板块名称" />
        </div>
      </div>

      <template #footer>
        <div class="board-dialog__footer">
          <button type="button" class="board-cancel" @click="formVisible = false">取消</button>
          <button type="button" class="board-submit" :disabled="saving" @click="save">
            {{ saving ? '正在保存…' : formMode === 'create' ? '确认新增' : '保存修改' }}
          </button>
        </div>
      </template>
    </el-dialog>

    <!-- 删除板块 -->
    <el-dialog
      v-model="deleteVisible"
      width="640px"
      :close-on-click-modal="false"
      class="board-delete-dialog"
      append-to-body
    >
      <template #header>
        <div class="board-dialog__head">
          <span class="board-dialog__eyebrow">DELETE BOARD</span>
          <h3>删除板块{{ deleteTarget ? `「${deleteTarget.name}」` : '' }}</h3>
          <p>先检查关联帖子数量；正在使用的板块只能停用，删除仅适用于空板块。</p>
        </div>
      </template>

      <div v-if="impactLoading" class="board-delete-loading">正在统计关联帖子…</div>
      <template v-else-if="impact">
        <div class="board-impact">
          <div class="board-impact__head">
            <span class="board-impact__icon"><AppIcon name="tag" :size="16" /></span>
            <div class="board-impact__meta">
              <strong>{{ impact.board.name }}</strong>
              <span class="num">排序 {{ impact.board.sortOrder }} · {{ impact.board.status === 'active' ? '启用中' : '已停用' }}</span>
            </div>
            <span class="board-impact__badge" :class="impact.canDelete ? 'is-ok' : 'is-block'">
              {{ impact.canDelete ? '可删除' : '不可删除' }}
            </span>
          </div>
          <div class="board-impact__grid">
            <div class="board-impact__box"><span>关联帖子</span><strong class="num">{{ impact.counts.posts }}</strong></div>
            <div class="board-impact__box"><span>公开帖子</span><strong class="num">{{ impact.counts.publishedPosts }}</strong></div>
          </div>
          <div class="board-impact__note" :class="{ 'is-block': !impact.canDelete }">
            <AppIcon name="shield" :size="14" />
            <span>{{ impact.canDelete ? impact.note : impact.blockReason }}</span>
          </div>
        </div>

        <div class="board-form">
          <label class="board-form__label">删除原因（必填，写入操作日志）</label>
          <el-input v-model="deleteReason" type="textarea" :rows="3" maxlength="200" show-word-limit placeholder="例如：板块合并后不再使用" />
          <label class="board-confirm">
            <el-checkbox v-model="deleteConfirmed" :disabled="!impact.canDelete" />
            <span>我已知晓：删除的是板块配置，不可恢复；不会删除任何帖子、评论与投票数据。</span>
          </label>
        </div>
      </template>

      <template #footer>
        <div class="board-dialog__footer">
          <button type="button" class="board-cancel" @click="deleteVisible = false">取消</button>
          <button
            type="button"
            class="board-delete"
            :disabled="!canConfirmDelete"
            @click="confirmDelete"
          >{{ deleting ? '正在删除…' : '确认删除板块' }}</button>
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
  createAdminBoard,
  deleteAdminBoard,
  getBoardDeleteImpact,
  listAdminBoards,
  reorderAdminBoards,
  updateAdminBoard
} from '../api/boards.js'

const loading = ref(false)
const saving = ref(false)
const list = ref([])
const filters = reactive({ keyword: '', status: '' })

const iconOptions = ['chat', 'bowl', 'shop', 'star', 'tag', 'bell', 'award', 'edit', 'sparkles', 'user', 'shield', 'file']

const formVisible = ref(false)
const formMode = ref('create')
const form = reactive({
  id: null,
  originalName: '',
  name: '',
  description: '',
  icon: 'chat',
  sortOrder: 10,
  status: 'active',
  requireApproval: false,
  reason: ''
})

const deleteVisible = ref(false)
const impactLoading = ref(false)
const impact = ref(null)
const deleteTarget = ref(null)
const deleteReason = ref('')
const deleteConfirmed = ref(false)
const deleting = ref(false)

const canConfirmDelete = computed(
  () => Boolean(impact.value?.canDelete) && deleteReason.value.trim().length > 0 && deleteConfirmed.value && !deleting.value
)

async function load() {
  loading.value = true
  try {
    const data = await listAdminBoards({
      status: filters.status || undefined,
      keyword: filters.keyword || undefined
    })
    list.value = Array.isArray(data) ? data : []
  } catch (error) {
    ElMessage.error(error?.message || '板块列表加载失败')
  } finally {
    loading.value = false
  }
}

function openCreate() {
  formMode.value = 'create'
  Object.assign(form, {
    id: null,
    originalName: '',
    name: '',
    description: '',
    icon: 'chat',
    sortOrder: (list.value[0]?.sortOrder || 0) + 10,
    status: 'active',
    requireApproval: false,
    reason: ''
  })
  formVisible.value = true
}

function openEdit(board) {
  formMode.value = 'edit'
  Object.assign(form, {
    id: board.id,
    originalName: board.name,
    name: board.name,
    description: board.description || '',
    icon: board.icon || 'chat',
    sortOrder: board.sortOrder,
    status: board.status,
    requireApproval: Boolean(board.requireApproval),
    reason: ''
  })
  formVisible.value = true
}

async function save() {
  if (saving.value) return
  if (!form.name.trim()) {
    ElMessage.warning('请填写板块名称')
    return
  }
  saving.value = true
  try {
    if (formMode.value === 'create') {
      await createAdminBoard({
        name: form.name.trim(),
        description: form.description?.trim() || '',
        icon: form.icon,
        sortOrder: form.sortOrder,
        status: form.status,
        requireApproval: form.requireApproval
      })
      ElMessage.success('板块已新增')
    } else {
      await updateAdminBoard(form.id, {
        name: form.name.trim(),
        description: form.description?.trim() || '',
        icon: form.icon,
        sortOrder: form.sortOrder,
        status: form.status,
        requireApproval: form.requireApproval,
        reason: form.reason?.trim() || ''
      })
      ElMessage.success('板块已保存 · 变更已写入操作日志')
    }
    formVisible.value = false
    await load()
  } catch (error) {
    ElMessage.error(error?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

async function toggleStatus(board) {
  const next = board.status === 'active' ? 'inactive' : 'active'
  const label = next === 'active' ? '启用' : '停用'
  try {
    await ElMessageBox.confirm(
      next === 'active'
        ? `确认启用板块「${board.name}」？启用后会重新出现在发帖选项与社区筛选中。`
        : `确认停用板块「${board.name}」？停用后不再出现在发帖选项与公开筛选，历史帖子仍可正常查看。`,
      `${label}板块`,
      { confirmButtonText: `确认${label}`, cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  try {
    await updateAdminBoard(board.id, { status: next, reason: `${label}板块` })
    ElMessage.success(`板块已${label} · 变更已写入操作日志`)
    await load()
  } catch (error) {
    ElMessage.error(error?.message || `${label}失败`)
  }
}

async function move(index, delta) {
  const target = index + delta
  if (target < 0 || target >= list.value.length) return
  const ids = list.value.map((item) => item.id)
  const [moved] = ids.splice(index, 1)
  ids.splice(target, 0, moved)
  try {
    const data = await reorderAdminBoards(ids)
    if (Array.isArray(data)) list.value = data
    else await load()
    ElMessage.success('排序已更新')
  } catch (error) {
    ElMessage.error(error?.message || '排序失败')
  }
}

async function openDelete(board) {
  deleteTarget.value = board
  deleteReason.value = ''
  deleteConfirmed.value = false
  impact.value = null
  deleteVisible.value = true
  impactLoading.value = true
  try {
    impact.value = await getBoardDeleteImpact(board.id)
  } catch (error) {
    ElMessage.error(error?.message || '影响范围加载失败')
    deleteVisible.value = false
  } finally {
    impactLoading.value = false
  }
}

async function confirmDelete() {
  if (!canConfirmDelete.value) return
  const reason = deleteReason.value.trim()
  try {
    await ElMessageBox.confirm(
      `请再次确认删除板块「${impact.value?.board?.name || ''}」：仅删除板块配置，不影响帖子数据，删除后不可恢复。`,
      '删除板块',
      { confirmButtonText: '确认删除', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  deleting.value = true
  try {
    await deleteAdminBoard(deleteTarget.value.id, reason)
    ElMessage.success('板块已删除')
    deleteVisible.value = false
    await load()
  } catch (error) {
    ElMessage.error(error?.message || '删除失败')
  } finally {
    deleting.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.toolbar__filters { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.toolbar__count { font-size: 12px; color: var(--cf-ink-3); white-space: nowrap; }
.boards-layout { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(280px, 0.5fr); gap: 18px; align-items: start; }
.board-cards { display: flex; flex-direction: column; gap: 14px; margin-top: 14px; }
.board-card__bezel { border: 1px solid var(--cf-line); border-radius: 20px; padding: 6px; background: var(--cf-paper); }
.board-card__inner { border: 1px solid var(--cf-line); border-radius: 15px; background: var(--cf-card); padding: 15px 16px; }
.board-card.is-inactive .board-card__inner { background: var(--cf-paper); }
.board-card__head { display: flex; align-items: center; gap: 11px; }
.board-card__icon {
  display: inline-flex; align-items: center; justify-content: center; width: 38px; height: 38px;
  border-radius: 12px; background: var(--cf-clay-soft); color: var(--cf-clay); flex-shrink: 0;
}
.board-card__title { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.board-card__title strong { font-size: 15px; color: var(--cf-ink); }
.board-card__meta { font-size: 11px; color: var(--cf-ink-3); }
.board-status { flex-shrink: 0; padding: 4px 9px; border-radius: 999px; font-size: 11px; font-weight: 600; }
.board-status--on { background: var(--cf-olive-soft); color: var(--cf-olive); }
.board-status--off { background: var(--cf-danger-soft); color: var(--cf-danger); }
.board-card__desc { margin: 10px 0 12px; font-size: 12px; line-height: 1.65; color: var(--cf-ink-2); }
.board-card__foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.board-order { display: flex; gap: 6px; }
.order-btn {
  display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px;
  border-radius: 8px; border: 1px solid var(--cf-line); background: var(--cf-card); color: var(--cf-ink-2); cursor: pointer;
}
.order-btn:disabled { opacity: 0.35; cursor: not-allowed; }
.board-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.op-btn {
  display: inline-flex; align-items: center; height: 27px; padding: 0 11px; border-radius: 999px;
  font-size: 11px; font-weight: 600; cursor: pointer; white-space: nowrap;
  border: 1px solid var(--cf-line); background: var(--cf-card); color: var(--cf-ink-2);
}
.op-btn:hover { border-color: var(--cf-clay); color: var(--cf-clay); }
.op-btn--soft { background: var(--cf-paper); }
.op-btn--warn { border-color: rgba(154, 93, 24, 0.28); color: #9a5d18; background: rgba(201, 135, 58, 0.12); }
.op-btn--danger { border-color: rgba(142, 42, 32, 0.24); background: var(--cf-danger-soft); color: var(--cf-danger); }
.boards-aside { display: flex; flex-direction: column; gap: 14px; }
.aside-card { border: 1px solid var(--cf-line); border-radius: 18px; padding: 16px; background: var(--cf-card); }
.aside-card--soft { background: var(--cf-paper); }
.aside-card__eyebrow { font-size: 10px; letter-spacing: 0.14em; color: var(--cf-clay); font-weight: 600; }
.aside-card h3 { margin: 6px 0 8px; font-family: var(--cf-font-serif); font-size: 16px; color: var(--cf-ink); }
.aside-card p { margin: 0; font-size: 12px; line-height: 1.75; color: var(--cf-ink-2); }
.aside-card code { padding: 1px 5px; border-radius: 5px; background: var(--cf-paper); font-size: 11px; }
.board-dialog__head h3 { margin: 4px 0 6px; font-family: var(--cf-font-serif); font-size: 20px; color: var(--cf-ink); }
.board-dialog__head p { margin: 0; font-size: 12px; color: var(--cf-ink-3); line-height: 1.6; }
.board-dialog__eyebrow { font-size: 10px; letter-spacing: 0.14em; color: var(--cf-clay); font-weight: 600; }
.board-form { display: flex; flex-direction: column; gap: 14px; }
.board-form__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.board-form__row { display: flex; flex-direction: column; gap: 7px; }
.board-form__row--switch { align-items: flex-start; }
.board-form__label { font-size: 12px; font-weight: 600; color: var(--cf-ink-2); }
.board-form__hint { font-size: 11px; color: var(--cf-ink-4); }
.board-dialog__footer { display: flex; justify-content: flex-end; gap: 10px; }
.board-cancel {
  height: 36px; padding: 0 18px; border-radius: 999px; border: 1px solid var(--cf-line);
  background: var(--cf-card); color: var(--cf-ink-2); font-size: 13px; cursor: pointer;
}
.board-submit {
  height: 36px; padding: 0 20px; border-radius: 999px; border: 1px solid var(--cf-clay);
  background: var(--cf-clay); color: #fffdf8; font-size: 13px; font-weight: 600; cursor: pointer;
}
.board-submit:disabled { opacity: 0.5; cursor: not-allowed; }
.board-delete-loading { padding: 26px 0; text-align: center; font-size: 13px; color: var(--cf-ink-3); }
.board-impact { border: 1px solid var(--cf-line); border-radius: 16px; padding: 14px; background: var(--cf-paper); margin-bottom: 14px; }
.board-impact__head { display: flex; align-items: center; gap: 11px; margin-bottom: 12px; }
.board-impact__icon {
  display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px;
  border-radius: 11px; background: var(--cf-danger-soft); color: var(--cf-danger);
}
.board-impact__meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.board-impact__meta strong { font-size: 14px; color: var(--cf-ink); }
.board-impact__meta span { font-size: 11px; color: var(--cf-ink-3); }
.board-impact__badge { padding: 4px 9px; border-radius: 999px; font-size: 11px; font-weight: 600; }
.board-impact__badge.is-ok { background: var(--cf-olive-soft); color: var(--cf-olive); }
.board-impact__badge.is-block { background: var(--cf-danger-soft); color: var(--cf-danger); }
.board-impact__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.board-impact__box { display: flex; flex-direction: column; gap: 3px; padding: 9px 10px; border: 1px solid var(--cf-line); border-radius: 10px; background: var(--cf-card); }
.board-impact__box span { font-size: 11px; color: var(--cf-ink-3); }
.board-impact__box strong { font-size: 17px; color: var(--cf-ink); }
.board-impact__note { display: flex; align-items: flex-start; gap: 7px; margin-top: 10px; padding: 9px 10px; border-radius: 10px; background: var(--cf-clay-soft); color: var(--cf-ink-2); font-size: 12px; line-height: 1.6; }
.board-impact__note.is-block { background: var(--cf-danger-soft); color: var(--cf-danger); }
.board-confirm { display: flex; align-items: flex-start; gap: 8px; font-size: 12px; line-height: 1.55; color: var(--cf-ink-2); cursor: pointer; }
.board-delete {
  height: 36px; padding: 0 20px; border-radius: 999px; border: 1px solid var(--cf-danger);
  background: var(--cf-danger); color: #fffdf8; font-size: 13px; font-weight: 600; cursor: pointer;
}
.board-delete:disabled { opacity: 0.42; cursor: not-allowed; background: var(--cf-danger-soft); color: var(--cf-danger); }
.icon-option { display: inline-flex; align-items: center; gap: 8px; }
@media (max-width: 1080px) {
  .boards-layout { grid-template-columns: 1fr; }
  .boards-aside { flex-direction: row; flex-wrap: wrap; }
  .aside-card { flex: 1 1 240px; }
}
</style>
