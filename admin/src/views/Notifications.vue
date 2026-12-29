<template>
  <div class="notifications-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">ANNOUNCEMENTS &amp; NOTIFICATIONS</div>
        <h1>公告与通知</h1>
        <p>发布社区公告并查看站内通知发送记录。通知记录仅展示用户昵称与通知内容，不展示手机号、邮箱、密码或登录凭证；管理员不能查看普通用户私信。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新" icon="refresh" variant="ghost" :loading="loading" @click="loadAll" />
      </div>
    </div>

    <div class="notif-grid">
      <section class="panel publish-panel">
        <div class="panel__inner">
          <div class="panel-head">
            <div>
              <span class="eyebrow">PUBLISH</span>
              <h2>发布社区公告</h2>
              <p>公告会作为站内短信发送给全部普通用户（站内短信不可关闭），同一公告对同一用户只生成一条通知。</p>
            </div>
          </div>
          <div class="publish-form">
            <label class="field">
              <span class="field__label">公告标题</span>
              <el-input
                v-model="form.title"
                maxlength="120"
                show-word-limit
                placeholder="例如：期末周食堂夜宵窗口延长营业"
              />
            </label>
            <label class="field">
              <span class="field__label">公告正文</span>
              <el-input
                v-model="form.content"
                type="textarea"
                :rows="5"
                maxlength="1000"
                show-word-limit
                placeholder="填写面向全校同学的公告内容"
              />
            </label>
            <div class="publish-form__foot">
              <span class="hint">发布后将自动生成站内短信并实时推送给在线用户。</span>
              <CfButton
                label="发布公告"
                icon="bell"
                variant="primary"
                :loading="publishing"
                @click="onPublish"
              />
            </div>
          </div>
        </div>
      </section>

      <section class="panel records-panel">
        <div class="panel__inner">
          <div class="panel-head">
            <div>
              <span class="eyebrow">ANNOUNCEMENT LOG</span>
              <h2>公告发布记录</h2>
            </div>
            <span class="count num">共 {{ announcementTotal }} 条</span>
          </div>
          <el-table v-loading="announcementsLoading" :data="announcements" row-key="id" style="width: 100%">
            <el-table-column prop="id" label="ID" width="60" />
            <el-table-column label="标题" min-width="180">
              <template #default="{ row }"><strong>{{ row.title }}</strong></template>
            </el-table-column>
            <el-table-column prop="content" label="正文" min-width="240" show-overflow-tooltip />
            <el-table-column label="发布人" width="110">
              <template #default="{ row }">{{ row.creatorNickname || '管理员' }}</template>
            </el-table-column>
            <el-table-column label="送达" width="86">
              <template #default="{ row }"><span class="num">{{ row.recipientCount }} 人</span></template>
            </el-table-column>
            <el-table-column label="发布时间" width="150">
              <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
            </el-table-column>
            <template #empty><div class="empty-tip">暂无公告发布记录</div></template>
          </el-table>
        </div>
      </section>
    </div>

    <section class="panel">
      <div class="panel__inner">
        <div class="panel-head">
          <div>
            <span class="eyebrow">DELIVERY LOG</span>
            <h2>通知与站内短信发送记录</h2>
            <p>可查看通知类型、接收用户昵称、标题、已读状态与发送时间；管理员操作记录单独保存在操作日志中。</p>
          </div>
        </div>

        <div class="toolbar">
          <div class="toolbar__filters">
            <el-input
              v-model="filters.keyword"
              placeholder="搜索标题 / 内容 / 昵称"
              clearable
              style="width: 220px"
              @keyup.enter="searchNotifications"
              @clear="searchNotifications"
            />
            <el-select
              v-model="filters.type"
              placeholder="全部类型"
              clearable
              style="width: 170px"
              @change="searchNotifications"
            >
              <el-option v-for="t in typeOptions" :key="t.value" :label="t.label" :value="t.value" />
            </el-select>
            <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="searchNotifications" />
          </div>
          <span class="count num">共 {{ total }} 条通知</span>
        </div>

        <el-table v-loading="loading" :data="list" row-key="id" style="width: 100%">
          <el-table-column prop="id" label="ID" width="64" />
          <el-table-column label="类型" width="100">
            <template #default="{ row }">
              <span class="status-tag status-tag--offline">{{ typeLabel(row.type) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="接收用户" width="150">
            <template #default="{ row }">
              <div class="user-cell">
                <strong>{{ row.user?.nickname || '未设置昵称' }}</strong>
                <span class="num muted">{{ shortId(row.userId) }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="title" label="标题" min-width="170" show-overflow-tooltip />
          <el-table-column prop="content" label="内容" min-width="240" show-overflow-tooltip />
          <el-table-column label="状态" width="86">
            <template #default="{ row }">
              <span class="status-tag" :class="row.isRead ? 'status-tag--published' : 'status-tag--pending'">
                {{ row.isRead ? '已读' : '未读' }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="创建时间" width="150">
            <template #default="{ row }"><span class="num">{{ formatTime(row.createdAt) }}</span></template>
          </el-table-column>
          <template #empty><div class="empty-tip">暂无通知发送记录</div></template>
        </el-table>

        <el-pagination
          v-if="total > pageSize"
          background
          layout="total, prev, pager, next"
          :total="total"
          :page-size="pageSize"
          :current-page="page"
          @current-change="(p) => { page = p; loadNotifications() }"
        />
      </div>
    </section>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import CfButton from '../components/CfButton.vue'
import {
  listAdminAnnouncements,
  listAdminNotifications,
  publishAnnouncement
} from '../api/notifications.js'

const typeOptions = [
  { value: 'comment', label: '评论' },
  { value: 'like', label: '点赞' },
  { value: 'reply', label: '回复' },
  { value: 'follow', label: '关注' },
  { value: 'shop_review', label: '店铺上传' },
  { value: 'merchant_claim', label: '商家认领' },
  { value: 'report_result', label: '举报处理' },
  { value: 'rating_review', label: '评价处理' },
  { value: 'rating_appeal', label: '评价申诉' },
  { value: 'poll_report_result', label: '投票举报' },
  { value: 'account_penalty', label: '账号处罚' },
  { value: 'announcement', label: '社区公告' }
]

const typeLabels = typeOptions.reduce((acc, item) => {
  acc[item.value] = item.label
  return acc
}, {})
typeLabels.follow_post = '关注'
typeLabels.shop_claim = '商家认领'
typeLabels.rating_moderation = '评价处理'

const form = reactive({ title: '', content: '' })
const publishing = ref(false)
const loading = ref(false)
const announcementsLoading = ref(false)
const list = ref([])
const announcements = ref([])
const total = ref(0)
const announcementTotal = ref(0)
const page = ref(1)
const pageSize = ref(20)
const filters = reactive({ keyword: '', type: '' })

function typeLabel(type) {
  return typeLabels[type] || type || '通知'
}

function shortId(id) {
  return id ? String(id).slice(0, 8) : '—'
}

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function loadNotifications() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize: pageSize.value }
    if (filters.keyword.trim()) params.keyword = filters.keyword.trim()
    if (filters.type) params.type = filters.type
    const data = await listAdminNotifications(params)
    list.value = data.list || []
    total.value = data.total || 0
  } finally {
    loading.value = false
  }
}

async function loadAnnouncements() {
  announcementsLoading.value = true
  try {
    const data = await listAdminAnnouncements({ page: 1, pageSize: 20 })
    announcements.value = data.list || []
    announcementTotal.value = data.total || 0
  } finally {
    announcementsLoading.value = false
  }
}

function searchNotifications() {
  page.value = 1
  loadNotifications()
}

async function loadAll() {
  await Promise.all([loadNotifications(), loadAnnouncements()])
}

async function onPublish() {
  const title = form.title.trim()
  const content = form.content.trim()
  if (!title) {
    ElMessage.warning('请填写公告标题')
    return
  }
  if (!content) {
    ElMessage.warning('请填写公告正文')
    return
  }
  try {
    await ElMessageBox.confirm(
      '公告将发送给未关闭公告通知的用户，确认发布吗？',
      '发布社区公告',
      {
        confirmButtonText: '确认发布',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
  } catch {
    return
  }
  publishing.value = true
  try {
    const result = await publishAnnouncement({ title, content })
    ElMessage.success(`公告已发布，送达 ${result?.recipientCount ?? 0} 位用户`)
    form.title = ''
    form.content = ''
    page.value = 1
    await loadAll()
  } finally {
    publishing.value = false
  }
}

onMounted(loadAll)
</script>

<style scoped>
.notif-grid {
  display: grid;
  grid-template-columns: minmax(320px, 0.9fr) minmax(0, 1.1fr);
  gap: 18px;
  margin-bottom: 18px;
}

@media (max-width: 1080px) {
  .notif-grid {
    grid-template-columns: 1fr;
  }
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 16px;
}

.panel-head h2 {
  margin: 4px 0 0;
  font-family: var(--cf-font-serif);
  font-size: 20px;
  color: var(--cf-ink);
}

.panel-head p {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--cf-ink-3);
}

.panel__inner {
  padding: 20px;
}

.publish-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.field__label {
  font-size: 12px;
  font-weight: 600;
  color: var(--cf-ink-2);
}

.publish-form__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.hint,
.muted {
  font-size: 11px;
  color: var(--cf-ink-3);
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 12px;
}

.toolbar__filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.count {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.user-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.user-cell strong {
  font-size: 13px;
  font-weight: 600;
  color: var(--cf-ink);
}
</style>
