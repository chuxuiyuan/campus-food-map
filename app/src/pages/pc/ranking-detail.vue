<template>
  <view class="pc-shell">
    <view class="pc-frame">
      <view class="pc-topbar">
        <view class="pc-brand" @click="goRankings">
          <text class="pc-eyebrow">RANKING DETAIL</text>
          <text class="pc-h1">{{ ranking.title || '榜单详情' }}</text>
        </view>
        <view class="pc-topbar__links">
          <text class="pc-link" @click="goRankings">全部榜单</text>
          <text class="pc-link" @click="toMobile">切换到手机版</text>
        </view>
      </view>

      <view v-if="error" class="pc-panel" style="margin-top: 20px">{{ error }}</view>

      <view v-else class="pc-grid2">
        <view class="pc-col">
          <view class="pc-panel">
            <view class="pc-panel__head">
              <view>
                <text class="pc-eyebrow">{{ typeLabel(ranking.type) }}</text>
                <text class="pc-panel__title">{{ ranking.title }}</text>
              </view>
              <text class="pc-link cf-num">{{ items.length }} 家入选</text>
            </view>
            <text v-if="ranking.description" class="rk-desc">{{ ranking.description }}</text>
            <text v-if="ranking.calculationNote" class="rk-rule">计算规则：{{ ranking.calculationNote }}</text>
          </view>

          <view class="pc-panel">
            <view v-if="loading" class="pc-empty">正在加载榜单条目…</view>
            <view v-else-if="!items.length" class="pc-empty">该榜单暂无已上架店铺</view>
            <view v-else class="rk-items">
              <view
                v-for="(item, index) in items"
                :key="item.id || index"
                class="rk-item"
                @click="openShop(item.shopId)"
              >
                <text class="rk-item__rank cf-num">{{ item.rank || index + 1 }}</text>
                <view class="rk-item__main">
                  <text class="rk-item__name">{{ item.shop && item.shop.name }}</text>
                  <text class="rk-item__meta">{{ metaText(item) }}</text>
                </view>
                <text class="rk-item__score cf-num">{{ scoreText(item) }}</text>
              </view>
            </view>
          </view>
        </view>

        <view class="pc-col">
          <view class="pc-panel">
            <text class="pc-side__title">榜单说明</text>
            <text class="pc-side__text">排名由后端实时计算，不支持手动指定；只展示已上架且分类启用的店铺。</text>
          </view>
          <view class="pc-panel">
            <text class="pc-side__title">手机浏览</text>
            <view class="pc-side__action" @click="toMobile">切换到手机版</view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { fetchRankingDetail } from '../../api/ranking.js'
import { normalizeRankingDetail } from '../../utils/rankings.js'
import { goMobile, preferredLayout } from '../../utils/layout-mode.js'

const ranking = ref({})
const loading = ref(false)
const error = ref('')

const items = computed(() => (Array.isArray(ranking.value.items) ? ranking.value.items : []))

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

function metaText(item) {
  const shop = item.shop || {}
  const category = shop.category && typeof shop.category === 'object' ? shop.category.name : shop.category
  const price = Number(shop.price)
  return `${category || '校园餐饮'} · ${price > 0 ? `人均 ¥${price.toFixed(2)}` : '暂无人均'}`
}

function scoreText(item) {
  if (item.score !== null && item.score !== undefined && Number.isFinite(Number(item.score))) {
    return `${Number(item.score).toFixed(1)} 分`
  }
  if (item.ratingCount) return `${Number(item.averageScore || 0).toFixed(1)} 分`
  return '暂无评分'
}

async function load() {
  loading.value = true
  try {
    const data = await fetchRankingDetail(ranking.value.id)
    ranking.value = normalizeRankingDetail(data)
  } catch (err) {
    error.value = (err && err.message) || '榜单不存在或已下架'
  } finally {
    loading.value = false
  }
}

function openShop(shopId) {
  if (!shopId) return
  uni.navigateTo({ url: `/pages/pc/detail?id=${encodeURIComponent(String(shopId))}` })
}

function goRankings() {
  uni.navigateTo({ url: '/pages/pc/rankings' })
}

function toMobile() {
  goMobile()
}

onLoad((options) => {
  if (preferredLayout() === 'mobile') {
    goMobile()
    return
  }
  ranking.value = { id: Number(options && options.id) || 0 }
  if (!ranking.value.id) {
    error.value = '缺少榜单参数'
    return
  }
  load()
})
</script>

<style lang="scss">
@import '../../styles/pc.scss';

.rk-desc {
  display: block;
  font-size: 13px;
  line-height: 1.8;
  color: var(--cf-ink-2);
}

.rk-rule {
  display: block;
  margin-top: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(246, 241, 231, 0.7);
  font-size: 12px;
  line-height: 1.7;
  color: var(--cf-ink-3);
}

.rk-items {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rk-item {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  border-radius: 14px;
  background: rgba(246, 241, 231, 0.58);
  border: 1px solid rgba(42, 36, 32, 0.06);
  cursor: pointer;

  &:hover {
    border-color: rgba(181, 70, 44, 0.22);
  }

  &__rank {
    width: 26px;
    font-size: 18px;
    color: var(--cf-terracotta);
    text-align: center;
  }

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__name {
    display: block;
    font-size: 15px;
    color: var(--cf-ink);
  }

  &__meta {
    display: block;
    margin-top: 4px;
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__score {
    font-size: 14px;
    color: var(--cf-amber);
    white-space: nowrap;
  }
}
</style>
