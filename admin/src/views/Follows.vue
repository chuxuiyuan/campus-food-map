<template>
  <div class="follows-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">FOLLOW RELATIONS</div>
        <h1>关注关系</h1>
        <p>查看全站用户的关注关系（只读）。普通用户的关注/取关只能操作自己的关注关系，管理端仅用于查看与运营分析。</p>
      </div>
      <div class="page-head__actions">
        <CfButton label="刷新列表" icon="refresh" variant="ghost" :loading="loading" @click="load" />
      </div>
    </div>

    <div class="panel">
      <div class="panel__inner">
        <div class="toolbar">
          <div class="toolbar__filters">
            <el-input
              v-model="keyword"
              class="toolbar__search"
              placeholder="搜索关注人或被关注人昵称"
              clearable
              @keyup.enter="search"
              @clear="search"
            >
              <template #prefix><AppIcon name="search" :size="16" /></template>
            </el-input>
            <CfButton label="搜索" icon="search" variant="soft" size="sm" @click="search" />
            <button v-if="keyword" type="button" class="follow-link" @click="reset">重置筛选</button>
          </div>
          <span class="toolbar__count num">共 {{ total }} 条关注关系</span>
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
            <el-table-column prop="id" label="ID" width="72">
              <template #default="{ row }"><span class="num">{{ row.id }}</span></template>
            </el-table-column>
            <el-table-column label="关注人（粉丝）" min-width="200">
              <template #default="{ row }">
                <div class="user-cell">
                  <span class="user-avatar">{{ (row.follower?.nickname || '同').slice(0, 1) }}</span>
                  <div class="user-cell__text">
                    <strong>{{ row.follower?.nickname || '未设置昵称' }}</strong>
                    <span class="num uuid-cell">{{ shortId(row.follower?.id) }}</span>
                  </div>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="被关注人" min-width="200">
              <template #default="{ row }">
                <div class="user-cell">
                  <span class="user-avatar user-avatar--following">{{ (row.following?.nickname || '同').slice(0, 1) }}</span>
                  <div class="user-cell__text">
                    <strong>{{ row.following?.nickname || '未设置昵称' }}</strong>
                    <span class="num uuid-cell">{{ shortId(row.following?.id) }}</span>
                  </div>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="关注时间" width="160">
              <template #default="{ row }"><span class="time-cell num">{{ formatTime(row.createdAt) }}</span></template>
            </el-table-column>
            <template #empty>
              <div class="empty-tip">{{ keyword ? '没有符合条件的关注关系。' : '当前还没有用户关注关系。' }}</div>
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
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import { listAdminFollows } from '../api/social.js'

const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = 20
const keyword = ref('')
const loading = ref(false)

function shortId(id) {
  return String(id || '').slice(0, 8)
}

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function load() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize }
    if (keyword.value.trim()) params.keyword = keyword.value.trim()
    const data = await listAdminFollows(params)
    list.value = Array.isArray(data?.list) ? data.list : []
    total.value = Number(data?.total) || 0
  } finally {
    loading.value = false
  }
}

function search() {
  page.value = 1
  load()
}

function reset() {
  keyword.value = ''
  search()
}

function onPageChange(value) {
  page.value = value
  load()
}

onMounted(load)
</script>

<style scoped>
.user-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}

.user-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--cf-paper-2);
  color: var(--cf-clay);
  font-size: 13px;
  font-weight: 600;
  flex-shrink: 0;
}

.user-avatar--following {
  background: var(--cf-olive-soft, #eef3e2);
  color: var(--cf-olive, #5b7439);
}

.user-cell__text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.user-cell__text strong {
  font-size: 13px;
  color: var(--cf-ink);
}

.uuid-cell {
  font-size: 11px;
  color: var(--cf-ink-3);
}

.follow-link {
  border: none;
  background: transparent;
  color: var(--cf-ink-3);
  font-size: 12px;
  cursor: pointer;
  text-decoration: underline;
}
</style>
