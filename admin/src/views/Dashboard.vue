<template>
  <div class="dashboard">
    <div class="page-head">
      <div>
        <div class="eyebrow">OVERVIEW</div>
        <h1>数据概览</h1>
        <p>店铺、分类与审核状态的实时汇总。所有数据均来自后端管理接口，用户端仅能看到已上架店铺。</p>
      </div>
      <div class="page-head__actions">
        <CfButton
          label="刷新数据"
          icon="refresh"
          variant="ghost"
          :loading="loading"
          @click="load"
        />
        <CfButton label="管理店铺" icon="chevronRight" variant="primary" @click="router.push('/shops')" />
      </div>
    </div>

    <div v-if="error" class="dashboard-error panel">
      <div class="panel__inner">
        <AppIcon name="shield" :size="20" />
        <span>{{ error }}</span>
        <button type="button" class="dashboard-retry" @click="load">重试</button>
      </div>
    </div>

    <template v-else>
      <section class="stat-grid" v-loading="loading">
        <div class="stat-main panel">
          <div class="stat-main__inner panel__inner">
            <div class="stat-main__top">
              <span class="eyebrow">PUBLISHED</span>
              <span class="status-tag status-tag--published">已上架</span>
            </div>
            <div class="stat-main__value num">{{ stats.published }}</div>
            <div class="stat-main__meta">
              <div class="stat-main__ratio">
                <div class="stat-main__bar">
                  <span :style="{ width: publishRatio + '%' }" />
                </div>
                <span class="num">{{ publishRatio }}% 已上架占比</span>
              </div>
              <p>
                共 {{ stats.shopTotal }} 家店铺，其中 {{ stats.pending }} 家待审核、{{ stats.rejected }} 家已驳回、{{ stats.offline }} 家已下架。
                待审核、已驳回与已下架店铺不会出现在用户端。
              </p>
            </div>
            <button type="button" class="stat-main__link" @click="router.push('/shops?status=published')">
              <span>查看已上架店铺</span>
              <AppIcon name="chevronRight" :size="15" />
            </button>
          </div>
        </div>

        <div
          v-for="card in statCards"
          :key="card.label"
          class="stat-card panel"
          :class="{ 'is-clickable': card.to }"
          @click="card.to && router.push(card.to)"
        >
          <div class="stat-card__inner panel__inner">
            <div class="stat-card__head">
              <span class="stat-card__icon" :class="`stat-card__icon--${card.tone}`">
                <AppIcon :name="card.icon" :size="17" />
              </span>
              <span class="stat-card__label">{{ card.label }}</span>
            </div>
            <div class="stat-card__value num">{{ card.value }}</div>
            <div class="stat-card__hint">{{ card.hint }}</div>
          </div>
        </div>
      </section>

      <section class="recent panel">
        <div class="recent__inner panel__inner">
          <div class="recent__head">
            <div>
              <span class="eyebrow">RECENTLY ADDED</span>
              <h2>最近新增的店铺</h2>
            </div>
            <button type="button" class="recent__more" @click="router.push('/shops')">
              <span>全部店铺</span>
              <AppIcon name="chevronRight" :size="14" />
            </button>
          </div>

          <div v-if="stats.recentShops.length === 0" class="empty-tip">暂无店铺数据，前往「店铺管理」新增第一家店铺。</div>
          <ul v-else class="recent__list">
            <li v-for="shop in stats.recentShops" :key="shop.id" class="recent-item">
              <div class="recent-item__main">
                <strong>{{ shop.name }}</strong>
                <span>{{ shop.categoryName || '未分类' }}</span>
              </div>
              <div class="recent-item__metrics num">
                <span class="recent-item__price">¥{{ shop.price }}</span>
                <span class="recent-item__rating">
                  <AppIcon name="star" :size="13" />
                  {{ shop.rating }}
                </span>
              </div>
              <span class="status-tag" :class="`status-tag--${shop.status}`">{{ statusLabel(shop.status) }}</span>
              <span class="recent-item__time num">{{ formatTime(shop.createdAt || shop.updatedAt) }}</span>
            </li>
          </ul>
        </div>
      </section>

      <section class="community panel">
        <div class="community__inner panel__inner">
          <div class="recent__head">
            <div>
              <span class="eyebrow">COMMUNITY</span>
              <h2>评价与投票</h2>
            </div>
            <button type="button" class="recent__more" @click="router.push('/community')">
              <span>进入评价与投票</span>
              <AppIcon name="chevronRight" :size="14" />
            </button>
          </div>
          <div class="community__stats">
            <div class="community__stat">
              <span>评价总数</span>
              <strong class="num">{{ stats.reviewTotal }}</strong>
              <small>展示中 {{ stats.reviewTotal - stats.hiddenReviews }} 条</small>
            </div>
            <div class="community__stat">
              <span>已隐藏评价</span>
              <strong class="num">{{ stats.hiddenReviews }}</strong>
              <small>用户端不可见</small>
            </div>
            <div class="community__stat">
              <span>累计投票</span>
              <strong class="num">{{ stats.voteTotal }}</strong>
              <small>每设备每日每店 1 票</small>
            </div>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import { fetchDashboard } from '../api/data.js'

const router = useRouter()
const loading = ref(false)
const error = ref('')

const stats = reactive({
  shopTotal: 0,
  published: 0,
  pending: 0,
  rejected: 0,
  offline: 0,
  categoryTotal: 0,
  rankingTotal: 0,
  publishedRankings: 0,
  reviewTotal: 0,
  hiddenReviews: 0,
  voteTotal: 0,
  recentShops: []
})

const publishRatio = computed(() => {
  if (!stats.shopTotal) return 0
  return Math.round((stats.published / stats.shopTotal) * 100)
})

const statCards = computed(() => [
  {
    label: '待审核',
    value: stats.pending,
    hint: '点击进入店铺审核',
    icon: 'clock',
    tone: 'amber',
    to: '/review'
  },
  {
    label: '已驳回',
    value: stats.rejected,
    hint: '需修改后重新提交审核',
    icon: 'shield',
    tone: 'clay',
    to: '/shops?status=rejected'
  },
  {
    label: '店铺总数',
    value: stats.shopTotal,
    hint: '含全部状态',
    icon: 'shop',
    tone: 'clay'
  },
  {
    label: '已下架',
    value: stats.offline,
    hint: '用户端不可见，可重新提交',
    icon: 'arrowDown',
    tone: 'ink'
  },
  {
    label: '分类总数',
    value: stats.categoryTotal,
    hint: '含启用与停用分类',
    icon: 'tag',
    tone: 'olive'
  },
  {
    label: '榜单总数',
    value: stats.rankingTotal,
    hint: `已发布 ${stats.publishedRankings} 个`,
    icon: 'award',
    tone: 'amber'
  }
])

function statusLabel(status) {
  return { published: '已通过', pending: '待审核', rejected: '已驳回', offline: '已下架' }[status] || status
}

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await fetchDashboard()
    Object.assign(stats, {
      shopTotal: data.shopTotal,
      published: data.published,
      pending: data.pending,
      rejected: data.rejected || 0,
      offline: data.offline,
      categoryTotal: data.categoryTotal,
      rankingTotal: data.rankingTotal || 0,
      publishedRankings: data.publishedRankings || 0,
      reviewTotal: data.reviewTotal || 0,
      hiddenReviews: data.hiddenReviews || 0,
      voteTotal: data.voteTotal || 0,
      recentShops: data.recentShops || []
    })
  } catch (e) {
    error.value = e.message || '数据加载失败，请确认后端服务已启动'
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.dashboard-error .panel__inner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 24px;
  color: var(--cf-danger);
}

.dashboard-retry {
  margin-left: auto;
  border: 1px solid var(--cf-danger);
  background: transparent;
  color: var(--cf-danger);
  border-radius: 999px;
  padding: 6px 16px;
  cursor: pointer;
}

.stat-grid {
  display: grid;
  grid-template-columns: 1.22fr 1fr 1fr;
  grid-template-rows: repeat(3, minmax(140px, auto));
  gap: 18px;
  margin-bottom: 28px;
}

.stat-main {
  grid-row: span 3;
}

.stat-main__inner {
  height: 100%;
  padding: 26px 28px 24px;
  display: flex;
  flex-direction: column;
}

.stat-main__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.stat-main__value {
  font-family: var(--cf-font-serif);
  font-size: 86px;
  line-height: 1;
  margin: 18px 0 8px;
  color: var(--cf-ink);
}

.stat-main__ratio {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: var(--cf-ink-2);
  margin-bottom: 12px;
}

.stat-main__bar {
  flex: 1;
  height: 6px;
  border-radius: 999px;
  background: var(--cf-paper-2);
  overflow: hidden;
}

.stat-main__bar span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--cf-clay);
  transition: width 0.6s var(--cf-ease);
}

.stat-main__meta p {
  margin: 0;
  color: var(--cf-ink-2);
  font-size: 13px;
  line-height: 1.8;
  max-width: 340px;
}

.stat-main__link {
  margin-top: auto;
  padding-top: 18px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  border: 0;
  background: transparent;
  color: var(--cf-clay);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.stat-main__link:hover {
  color: var(--cf-clay-dark);
}

.stat-card.is-clickable {
  cursor: pointer;
  transition: transform 0.25s var(--cf-ease), box-shadow 0.25s ease;
}

.stat-card.is-clickable:hover {
  transform: translateY(-2px);
  box-shadow: var(--cf-shadow);
}

.stat-card__inner {
  padding: 18px 20px;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.stat-card__head {
  display: flex;
  align-items: center;
  gap: 9px;
}

.stat-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
}

.stat-card__icon--clay {
  background: var(--cf-clay-soft);
  color: var(--cf-clay);
}

.stat-card__icon--amber {
  background: var(--cf-amber-soft);
  color: var(--cf-amber);
}

.stat-card__icon--ink {
  background: var(--cf-paper-2);
  color: var(--cf-ink-2);
}

.stat-card__icon--olive {
  background: var(--cf-olive-soft);
  color: var(--cf-olive);
}

.stat-card__label {
  font-size: 12px;
  color: var(--cf-ink-2);
}

.stat-card__value {
  font-family: var(--cf-font-serif);
  font-size: 34px;
  line-height: 1.1;
  color: var(--cf-ink);
}

.stat-card__hint {
  font-size: 11px;
  color: var(--cf-ink-3);
}

.recent__inner {
  padding: 24px 26px;
}

.recent__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
}

.recent__head h2 {
  font-size: 22px;
  margin-top: 8px;
}

.recent__more {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: transparent;
  color: var(--cf-ink-2);
  font-size: 13px;
  cursor: pointer;
}

.recent__more:hover {
  color: var(--cf-clay);
}

.recent__list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.recent-item {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) 150px 88px 140px;
  align-items: center;
  gap: 14px;
  padding: 14px 4px;
  border-top: 1px solid var(--cf-line);
}

.recent-item__main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.recent-item__main strong {
  font-weight: 600;
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.recent-item__main span {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.recent-item__metrics {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 13px;
  color: var(--cf-ink-2);
}

.recent-item__rating {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--cf-amber);
}

.recent-item__time {
  font-size: 12px;
  color: var(--cf-ink-3);
  text-align: right;
}

@media (max-width: 960px) {
  .stat-grid {
    grid-template-columns: 1fr 1fr;
    grid-template-rows: auto;
  }

  .stat-main {
    grid-column: span 2;
    grid-row: auto;
  }
}

@media (max-width: 720px) {
  .stat-grid {
    grid-template-columns: 1fr;
  }

  .stat-main {
    grid-column: span 1;
  }

  .stat-main__value {
    font-size: 64px;
  }

  .recent-item {
    grid-template-columns: minmax(0, 1fr) auto;
    row-gap: 8px;
  }

  .recent-item__time {
    display: none;
  }
}

.community {
  margin-top: 22px;
}

.community__inner {
  padding: 22px 26px 24px;
}

.community__stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-top: 16px;
}

.community__stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px 18px;
  border-radius: var(--cf-radius-md);
  background: var(--cf-paper);
  border: 1px solid var(--cf-line);
}

.community__stat span {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.community__stat strong {
  font-family: var(--cf-font-serif);
  font-size: 24px;
  line-height: 1.2;
  color: var(--cf-ink);
}

.community__stat small {
  font-size: 11px;
  color: var(--cf-ink-3);
}

@media (max-width: 760px) {
  .community__stats {
    grid-template-columns: 1fr;
  }
}
</style>
