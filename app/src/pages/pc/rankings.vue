<template>
  <view class="pc-shell">
    <view class="pc-frame">
      <view class="pc-topbar">
        <view class="pc-brand" @click="goHome">
          <text class="pc-eyebrow">RANKINGS</text>
          <text class="pc-h1">全部榜单</text>
        </view>
        <view class="pc-topbar__links">
          <text class="pc-link" @click="goHome">首页</text>
          <text class="pc-link" @click="goCommunity">社区</text>
          <text class="pc-link" @click="toMobile">切换到手机版</text>
        </view>
      </view>

      <view class="pc-grid3">
        <view class="pc-col">
          <view class="pc-panel" style="padding: 16px 12px">
            <text class="pc-side__title" style="padding: 0 8px 8px">榜单类型</text>
            <view
              v-for="item in typeTabs"
              :key="item.value"
              class="pc-navitem"
              :class="{ 'is-active': activeType === item.value }"
              @click="activeType = item.value"
            >
              <text>{{ item.label }}</text>
            </view>
          </view>
        </view>

        <view class="pc-col">
          <view class="pc-panel">
            <view class="pc-panel__head">
              <view>
                <text class="pc-eyebrow">CURATED LIST</text>
                <text class="pc-panel__title">校园榜单</text>
              </view>
              <text class="pc-link">共 {{ filtered.length }} 个</text>
            </view>

            <view v-if="loading" class="pc-empty">正在加载榜单…</view>
            <view v-else-if="!filtered.length" class="pc-empty">暂无已发布榜单</view>
            <view v-else class="rank-list">
              <view v-for="item in filtered" :key="item.id" class="rank-card" @click="openRanking(item.id)">
                <view class="rank-card__head">
                  <text class="rank-card__type">{{ typeLabel(item.type) }}</text>
                  <text class="rank-card__count cf-num">{{ item.itemCount }} 家</text>
                </view>
                <text class="rank-card__title">{{ item.title }}</text>
                <text v-if="item.description" class="rank-card__desc">{{ item.description }}</text>
                <text class="rank-card__time">更新于 {{ formatTime(item.updatedAt) || '—' }}</text>
              </view>
            </view>
          </view>
        </view>

        <view class="pc-col">
          <view class="pc-panel">
            <text class="pc-side__title">榜单说明</text>
            <text class="pc-side__text">榜单由后端按规则实时计算，只展示已上架店铺；无有效评分的店铺不进高分榜。</text>
          </view>
          <view class="pc-panel">
            <text class="pc-side__title">手机浏览</text>
            <text class="pc-side__text">手机端榜单为单列纵向卡片。</text>
            <view class="pc-side__action" @click="toMobile">切换到手机版</view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { fetchRankings } from '../../api/ranking.js'
import { normalizeRanking } from '../../utils/rankings.js'
import { goMobile, preferredLayout } from '../../utils/layout-mode.js'

const loading = ref(false)
const list = ref([])
const activeType = ref('all')

const typeTabs = [
  { value: 'all', label: '全部榜单' },
  { value: 'high_score', label: '高分榜' },
  { value: 'popular', label: '人气榜' },
  { value: 'recent_good', label: '好评榜' },
  { value: 'editor_pick', label: '编辑推荐' }
]

const filtered = computed(() => {
  if (activeType.value === 'all') return list.value
  return list.value.filter((item) => item.type === activeType.value)
})

function typeLabel(type) {
  const map = {
    high_score: '高分榜',
    popular: '人气榜',
    recent_good: '好评榜',
    editor_pick: '编辑推荐',
    manual: '精选榜'
  }
  return map[type] || '精选榜'
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

async function load() {
  loading.value = true
  try {
    const data = await fetchRankings({ page: 1, pageSize: 50 })
    list.value = (Array.isArray(data && data.list) ? data.list : [])
      .map(normalizeRanking)
      .filter((item) => item.id)
  } catch (error) {
    list.value = []
  } finally {
    loading.value = false
  }
}

function openRanking(id) {
  uni.navigateTo({ url: `/pages/pc/ranking-detail?id=${encodeURIComponent(String(id))}` })
}

function goHome() {
  uni.reLaunch({ url: '/pages/pc/index' })
}

function goCommunity() {
  uni.navigateTo({ url: '/pages/pc/community' })
}

function toMobile() {
  goMobile()
}

onLoad(() => {
  if (preferredLayout() === 'mobile') goMobile()
})

onMounted(load)
</script>

<style lang="scss">
@import '../../styles/pc.scss';

.rank-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.rank-card {
  padding: 16px;
  border-radius: 16px;
  background: rgba(246, 241, 231, 0.58);
  border: 1px solid rgba(42, 36, 32, 0.06);
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease;

  &:hover {
    transform: translateY(-2px);
    border-color: rgba(181, 70, 44, 0.22);
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__type {
    font-size: 11px;
    padding: 2px 9px;
    border-radius: 999px;
    background: rgba(181, 70, 44, 0.1);
    color: var(--cf-terracotta);
  }

  &__count {
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__title {
    display: block;
    margin-top: 8px;
    @include cf-serif;
    font-size: 17px;
    color: var(--cf-ink);
  }

  &__desc {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--cf-ink-2);
  }

  &__time {
    display: block;
    margin-top: 8px;
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}
</style>
