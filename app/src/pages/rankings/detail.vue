<template>
  <view class="page-ranking-detail">
    <cf-nav :back="true" active="rankings" />

    <!-- ── 加载中（无缓存时） ── -->
    <view v-if="!ranking && loading" class="cf-container ranking-detail-loading">
      <view class="ranking-detail-loading__bezel">
        <view class="ranking-detail-loading__inner">
          <text>正在加载榜单…</text>
        </view>
      </view>
    </view>

    <!-- ── 无缓存且失败 / 榜单不存在 ── -->
    <empty-state
      v-else-if="!ranking"
      icon="spark"
      :title="failed ? '榜单加载失败' : '榜单不存在或已下线'"
      :description="
        failed
          ? '网络开小差了，当前也没有该榜单的本地缓存，请稍后重试'
          : '该榜单可能已下线或尚未发布，去看看其他榜单吧'
      "
      action-text="重新加载"
      @action="retry"
    />

    <template v-else>
      <!-- ── 榜单头图与信息 ── -->
      <view class="cf-container ranking-hero">
        <view class="ranking-hero__cover" :class="{ 'is-empty': !ranking.coverImage }">
          <cf-image
            v-if="ranking.coverImage"
            class="ranking-hero__img"
            :src="ranking.coverImage"
            :use-thumb="false"
          />
          <view v-else class="ranking-hero__placeholder">
            <text class="ranking-hero__mark">榜</text>
            <text class="ranking-hero__sub">CAMPUS RANKING</text>
          </view>
          <view class="ranking-hero__badge">
            <cf-icon name="star" :size="13" color="var(--cf-clay)" />
            <text class="cf-num">{{ ranking.items.length }} 家入选</text>
          </view>
        </view>

        <view class="ranking-hero__info">
          <text class="ranking-hero__title">{{ ranking.title }}</text>
          <text v-if="ranking.description" class="ranking-hero__desc">{{ ranking.description }}</text>
          <text v-if="ranking.calculationNote" class="ranking-hero__rule">
            计算规则：{{ ranking.calculationNote }}
          </text>

          <view class="ranking-hero__meta">
            <view class="ranking-hero__meta-item">
              <cf-icon name="clock" :size="14" color="var(--cf-ink-3)" />
              <text class="cf-num">更新于 {{ formatShortTime(ranking.updatedAt) || '—' }}</text>
            </view>
            <view class="ranking-hero__source">
              <view
                class="ranking-hero__dot"
                :class="{ 'is-offline': failed, 'is-idle': !syncedAt }"
              />
              <text>{{ sourceText }}</text>
            </view>
          </view>
        </view>
      </view>

      <!-- ── 店铺条目 ── -->
      <view class="cf-container cf-section ranking-items">
        <view class="ranking-items__head">
          <view class="ranking-items__title-block">
            <text class="cf-eyebrow">LIST · 榜单店铺</text>
            <text class="cf-title ranking-items__title">按推荐顺序排列</text>
          </view>
          <text class="ranking-items__count cf-num">共 {{ ranking.items.length }} 家</text>
        </view>

        <view v-if="ranking.items.length" class="ranking-items__list">
          <view
            v-for="(item, index) in ranking.items"
            :key="item.id"
            class="rank-item"
            @click="goShop(item.shopId)"
          >
            <view class="rank-item__bezel">
              <view class="rank-item__inner">
                <view class="rank-item__order">
                  <text class="rank-item__num cf-num">{{ String(item.rank || index + 1).padStart(2, '0') }}</text>
                  <view v-if="(item.rank || index + 1) === 1" class="rank-item__crown">
                    <cf-icon name="star" :size="12" color="var(--cf-clay)" />
                  </view>
                </view>

                <view class="rank-item__body">
                  <view class="rank-item__top">
                    <text class="rank-item__name">{{ item.shop.name }}</text>
                    <view class="rank-item__arrow">
                      <cf-icon name="arrowRight" :size="16" color="var(--cf-clay)" />
                    </view>
                  </view>

                  <view class="rank-item__meta">
                    <text class="rank-item__category">{{ item.shop.category }}</text>
                    <view class="rank-item__meta-item">
                      <cf-icon name="pin" :size="13" color="var(--cf-ink-3)" />
                      <text>{{ item.shop.location || '位置待补充' }}</text>
                    </view>
                  </view>

                  <view class="rank-item__stats">
                    <text class="rank-item__price cf-num">¥{{ item.shop.price }}/人</text>
                    <view class="rank-item__rating">
                      <cf-icon name="star" :size="13" color="var(--cf-amber)" />
                      <text class="cf-num">{{ formatShopRating(item.shop) }}</text>
                    </view>
                    <text v-if="item.score !== null" class="rank-item__score cf-num">榜单得分 {{ Number(item.score).toFixed(2) }}</text>
                  </view>

                  <view v-if="item.reason" class="rank-item__reason">
                    <text class="rank-item__reason-label">推荐理由</text>
                    <text class="rank-item__reason-text">{{ item.reason }}</text>
                  </view>
                </view>
              </view>
            </view>
          </view>
        </view>

        <empty-state
          v-else
          icon="bowl"
          title="榜单暂无可展示的店铺"
          description="榜单里的店铺可能已下架，去看看其他榜单吧"
          action-text="返回榜单列表"
          @action="goRankings"
        />
      </view>
    </template>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onPullDownRefresh } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfImage from '../../components/cf-image/cf-image.vue'
import EmptyState from '../../components/empty-state/empty-state.vue'
import { fetchRankingDetail } from '../../api/ranking.js'
import { formatShortTime, formatShopRating } from '../../utils/format.js'
import {
  getCachedRankingDetail,
  normalizeRankingDetail,
  saveRankingDetailCache
} from '../../utils/rankings.js'

const rankingId = ref('')
const ranking = ref(null)
const syncedAt = ref('')
const loading = ref(false)
const failed = ref(false)

let inFlight = false

const sourceText = computed(() => {
  const time = formatShortTime(syncedAt.value)
  if (!time) return '尚未同步'
  if (failed.value) return `离线缓存 · 最后同步 ${time}`
  return `线上数据 · 同步于 ${time}`
})

function loadCache() {
  const cached = getCachedRankingDetail(rankingId.value)
  if (cached && cached.data && cached.data.id) {
    ranking.value = cached.data
    syncedAt.value = cached.syncedAt || ''
    failed.value = false
    return true
  }
  return false
}

async function loadRemote(isRetry = false) {
  if (!rankingId.value || inFlight) return
  inFlight = true
  loading.value = true
  try {
    const data = await fetchRankingDetail(rankingId.value)
    if (data && data.id !== undefined) {
      const saved = saveRankingDetailCache(data)
      ranking.value = saved
      syncedAt.value = saved.updatedAt || ''
      failed.value = false
      return
    }
    if (!ranking.value) failed.value = true
  } catch (error) {
    const hasCache = loadCache()
    failed.value = true
    if (hasCache) {
      uni.showToast({ title: '榜单加载失败，已显示缓存', icon: 'none' })
    } else if (isRetry) {
      uni.showToast({ title: '加载失败，请稍后重试', icon: 'none' })
    }
  } finally {
    inFlight = false
    loading.value = false
  }
}

function retry() {
  if (inFlight) return
  loadRemote(true)
}

function goShop(shopId) {
  if (!shopId) return
  uni.navigateTo({ url: `/pages/detail/detail?id=${encodeURIComponent(String(shopId))}` })
}

function goRankings() {
  uni.navigateTo({ url: '/pages/rankings/index' })
}

onLoad((options) => {
  rankingId.value = options && options.id ? decodeURIComponent(String(options.id)) : ''
  if (!rankingId.value) {
    failed.value = false
    return
  }
  const hasCache = loadCache()
  if (!hasCache) loading.value = true
  loadRemote()
})

onPullDownRefresh(async () => {
  await loadRemote(true)
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss">
@import '../../uni.scss';

.page-ranking-detail {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 84px);
  padding-bottom: 64px;
}

.ranking-detail-loading {
  padding-top: 28px;

  &__bezel {
    @include cf-bezel-outer('lg');
  }

  &__inner {
    @include cf-bezel-inner('lg');
    padding: 48px 24px;
    text-align: center;
    font-size: 14px;
    color: var(--cf-ink-3);
  }
}

/* ── 榜单头图 ───────────────────────────────────────────── */
.ranking-hero__rule {
  display: block;
  margin-top: 10px;
  padding: 8px 12px;
  border-left: 2px solid var(--cf-olive);
  background: var(--cf-surface);
  font-size: 12px;
  line-height: 1.7;
  color: var(--cf-ink-2);
}

.rank-item__score {
  font-size: 11px;
  color: var(--cf-clay);
}

.ranking-hero {
  padding-top: 28px;

  &__cover {
    position: relative;
    width: 100%;
    height: 190px;
    border-radius: $cf-radius-inner;
    overflow: hidden;
    background: var(--cf-paper-deep);
    box-shadow: $cf-shadow-inner;
  }

  &__img {
    display: block;
    width: 100%;
    height: 100%;
  }

  &__placeholder {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    background:
      radial-gradient(circle at 28% 22%, rgba(181, 70, 44, 0.18), transparent 60%),
      radial-gradient(circle at 78% 82%, rgba(111, 122, 78, 0.14), transparent 55%),
      var(--cf-paper-deep);
  }

  &__mark {
    @include cf-serif;
    font-size: 56px;
    line-height: 1;
    color: var(--cf-clay);
  }

  &__sub {
    margin-top: 8px;
    font-size: 9px;
    letter-spacing: 0.24em;
    color: var(--cf-ink-3);
  }

  &__badge {
    position: absolute;
    left: 12px;
    bottom: 12px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 11px;
    border-radius: $cf-radius-pill;
    background: rgba(255, 253, 248, 0.9);
    font-size: 11px;
    color: var(--cf-ink-2);
  }

  &__info {
    margin-top: 24px;
  }

  &__title {
    display: block;
    @include cf-serif;
    font-size: 24px;
    line-height: 1.35;
    color: var(--cf-ink);
    max-width: 15em;
  }

  &__desc {
    display: block;
    max-width: 34em;
    margin-top: 16px;
    font-size: 15px;
    line-height: 1.8;
    color: var(--cf-ink-2);
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 22px;
    margin-top: 20px;
  }

  &__meta-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__source {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--cf-olive);

    &.is-offline {
      background: var(--cf-amber);
    }

    &.is-idle {
      background: var(--cf-ink-4);
    }
  }

  @media (min-width: 768px) {
    padding-top: 52px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
    gap: 56px;
    align-items: center;

    &__cover {
      height: 280px;
    }

    &__info {
      margin-top: 0;
    }
  }
}

/* ── 榜单条目 ───────────────────────────────────────────── */
.ranking-items {
  padding-top: 32px;

  &__head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 22px;
  }

  &__title {
    display: block;
    margin-top: 8px;
  }

  &__count {
    font-size: 13px;
    color: var(--cf-ink-3);
    padding-bottom: 4px;
  }

  &__list {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  @media (min-width: 768px) {
    padding-top: 48px;

    &__head {
      margin-bottom: 28px;
    }
  }
}

.rank-item {
  display: block;

  &__bezel {
    @include cf-bezel-outer('sm');
    transition: transform 0.4s $cf-ease-out;
  }

  &:active &__bezel {
    transform: scale(0.994);
  }

  &__inner {
    @include cf-bezel-inner('sm');
    display: flex;
    align-items: flex-start;
    gap: 16px;
    padding: 18px 16px;
  }

  &__order {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 46px;
    height: 46px;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--cf-paper-deep);
  }

  &__num {
    @include cf-serif;
    font-size: 20px;
    line-height: 1;
    color: var(--cf-clay);
  }

  &__crown {
    position: absolute;
    top: -6px;
    right: -4px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--cf-surface);
    box-shadow: 0 2px 6px rgba(42, 36, 32, 0.12);
  }

  &__body {
    flex: 1;
    min-width: 0;
  }

  &__top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  &__name {
    @include cf-serif;
    font-size: 19px;
    line-height: 1.35;
    color: var(--cf-ink);
  }

  &__arrow {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--cf-clay-tint);
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    margin-top: 8px;
  }

  &__category {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 9px;
    border-radius: $cf-radius-pill;
    background: var(--cf-clay-tint);
    font-size: 11px;
    color: var(--cf-clay-deep, var(--cf-clay));
  }

  &__meta-item {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__stats {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-top: 10px;
  }

  &__price {
    font-size: 13px;
    color: var(--cf-ink-2);
  }

  &__rating {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
    color: var(--cf-ink-2);
  }

  &__reason {
    margin-top: 12px;
    padding: 10px 12px;
    border-radius: $cf-radius-inner-sm;
    background: var(--cf-paper-deep);
  }

  &__reason-label {
    display: block;
    font-size: 10px;
    letter-spacing: 0.14em;
    color: var(--cf-ink-3);
    margin-bottom: 4px;
  }

  &__reason-text {
    display: block;
    font-size: 13px;
    line-height: 1.75;
    color: var(--cf-ink-2);
  }

  @media (min-width: 768px) {
    &__inner {
      padding: 22px 24px;
      gap: 22px;
    }

    &__order {
      width: 56px;
      height: 56px;
    }

    &__num {
      font-size: 24px;
    }

    &__name {
      font-size: 22px;
    }
  }
}
</style>
