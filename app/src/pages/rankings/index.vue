<template>
  <view class="page-rankings">
    <cf-nav active="rankings" />

    <view class="cf-container rankings-hero">
      <text class="cf-eyebrow rankings-hero__eyebrow">RANKINGS · 校园榜单</text>
      <text class="cf-display rankings-hero__title">跟着榜单吃，少走弯路</text>
      <text class="cf-lead rankings-hero__desc">
        由管理员挑选并审核通过的校园好味，按推荐顺序排列。数据同步到本机，断网也能翻看上次加载的榜单。
      </text>
      <view class="rankings-hero__meta">
        <text class="rankings-hero__count cf-num">共 {{ total || rankings.length }} 个榜单</text>
        <view class="rankings-hero__source">
          <view
            class="rankings-hero__dot"
            :class="{ 'is-offline': failed, 'is-idle': !meta.syncedAt }"
          />
          <text>{{ sourceText }}</text>
        </view>
      </view>
    </view>

    <view class="cf-container cf-section rankings-body">
      <view class="rankings-tabs">
        <view
          class="rankings-tab"
          :class="{ 'is-active': activeTab === 'all' }"
          @click="switchTab('all')"
        >
          <text>全部榜单</text>
        </view>
        <view
          class="rankings-tab"
          :class="{ 'is-active': activeTab === 'latest' }"
          @click="switchTab('latest')"
        >
          <text>最新榜单</text>
        </view>
      </view>

      <view v-if="rankings.length" class="rankings-list">
        <view
          v-for="(item, index) in rankings"
          :key="item.id"
          class="ranking-card"
          @click="goDetail(item.id)"
        >
          <view class="ranking-card__bezel">
            <view class="ranking-card__inner">
              <view class="ranking-card__cover" :class="{ 'is-empty': !item.coverImage }">
                <image
                  v-if="item.coverImage"
                  class="ranking-card__img"
                  :src="item.coverImage"
                  mode="aspectFill"
                />
                <view v-else class="ranking-card__placeholder">
                  <text class="ranking-card__mark">榜</text>
                  <text class="ranking-card__sub">RANKING</text>
                </view>
                <text class="ranking-card__index cf-num">{{ String(index + 1).padStart(2, '0') }}</text>
              </view>

              <view class="ranking-card__body">
                <text class="ranking-card__title">{{ item.title }}</text>
                <text class="ranking-card__desc">
                  {{ item.description || '点击查看完整榜单与推荐理由' }}
                </text>
                <view class="ranking-card__meta">
                  <view class="ranking-card__meta-item">
                    <cf-icon name="bowl" :size="14" color="var(--cf-ink-3)" />
                    <text class="cf-num">{{ item.itemCount }} 家店铺</text>
                  </view>
                  <view v-if="item.updatedAt" class="ranking-card__meta-item">
                    <cf-icon name="clock" :size="14" color="var(--cf-ink-3)" />
                    <text class="cf-num">{{ formatShortTime(item.updatedAt) }}</text>
                  </view>
                  <view class="ranking-card__arrow">
                    <cf-icon name="arrowRight" :size="16" color="var(--cf-clay)" />
                  </view>
                </view>
              </view>
            </view>
          </view>
        </view>

        <view v-if="loadingMore" class="rankings-more">
          <text>正在加载更多…</text>
        </view>
        <view v-else-if="!hasMore && rankings.length >= pageSize" class="rankings-more">
          <text>已经到底啦</text>
        </view>
      </view>

      <view v-else-if="loading" class="rankings-loading">
        <view class="rankings-loading__bezel">
          <view class="rankings-loading__inner">
            <text>正在加载榜单…</text>
          </view>
        </view>
      </view>

      <empty-state
        v-else
        icon="spark"
        :title="failed ? '榜单加载失败' : '暂无榜单'"
        :description="
          failed
            ? '网络开小差了，当前也没有本地缓存，请稍后重试'
            : '还没有已发布的榜单，先去看看店铺目录吧'
        "
        action-text="重新加载"
        @action="retry"
      />
    </view>
  </view>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { onLoad, onPullDownRefresh, onReachBottom } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import EmptyState from '../../components/empty-state/empty-state.vue'
import { fetchRankings } from '../../api/ranking.js'
import { formatNow } from '../../utils/storage.js'
import { formatShortTime } from '../../utils/format.js'
import {
  getCachedRankings,
  getRankingsMeta,
  normalizeRanking,
  saveRankingsCache
} from '../../utils/rankings.js'

const rankings = ref([])
const meta = ref(getRankingsMeta())
const loading = ref(false)
const loadingMore = ref(false)
const failed = ref(false)
const page = ref(1)
const pageSize = 10
const total = ref(0)
const activeTab = ref('all')

let requestSeq = 0

const hasMore = computed(() => rankings.value.length < total.value)

const sourceText = computed(() => {
  const current = meta.value
  const time = formatShortTime(current.syncedAt)
  if (!time) return '尚未同步'
  if (failed.value) return `离线缓存 · 最后同步 ${time}`
  return `线上数据 · 同步于 ${time}`
})

function loadCache() {
  const cached = getCachedRankings()
  rankings.value = cached
  total.value = cached.length
  meta.value = getRankingsMeta()
  if (cached.length) failed.value = false
}

async function fetchPage(targetPage, replace = false) {
  if (replace ? loading.value : loadingMore.value) return
  const seq = ++requestSeq
  if (replace) loading.value = true
  else loadingMore.value = true
  try {
    const data = await fetchRankings({
      page: targetPage,
      pageSize,
      sortBy: activeTab.value === 'latest' ? 'latest' : 'sort'
    })
    if (seq !== requestSeq) return
    const chunk = (Array.isArray(data && data.list) ? data.list : [])
      .map(normalizeRanking)
      .filter((item) => item.id)
    const totalNum = Number(data && data.total)
    let merged
    if (replace) {
      merged = chunk
    } else {
      const map = new Map(rankings.value.map((item) => [item.id, item]))
      chunk.forEach((item) => map.set(item.id, item))
      merged = Array.from(map.values())
    }
    rankings.value = merged
    total.value = Number.isFinite(totalNum) ? totalNum : merged.length
    page.value = targetPage
    failed.value = false
    saveRankingsCache(merged, {
      source: 'api',
      syncedAt: formatNow(),
      apiBase: ''
    })
    meta.value = getRankingsMeta()
  } catch (error) {
    if (seq !== requestSeq) return
    failed.value = true
    if (targetPage === 1) {
      if (!rankings.value.length) loadCache()
      if (rankings.value.length) {
        uni.showToast({ title: '榜单加载失败，已显示缓存', icon: 'none' })
      }
    } else {
      uni.showToast({ title: '加载更多失败，请稍后重试', icon: 'none' })
    }
  } finally {
    if (replace) loading.value = false
    else loadingMore.value = false
  }
}

function retry() {
  if (loading.value) return
  fetchPage(1, true)
}

function switchTab(tab) {
  if (activeTab.value === tab) return
  activeTab.value = tab
  rankings.value = []
  total.value = 0
  failed.value = false
  fetchPage(1, true)
}

function loadNextPage() {
  if (loading.value || loadingMore.value || failed.value || !hasMore.value) return
  fetchPage(page.value + 1, false)
}

function goDetail(id) {
  if (!id) return
  uni.navigateTo({ url: `/pages/rankings/detail?id=${encodeURIComponent(String(id))}` })
}

onLoad(() => {
  loadCache()
  fetchPage(1, true)
})

onPullDownRefresh(async () => {
  await fetchPage(1, true)
  uni.stopPullDownRefresh()
})

onReachBottom(() => {
  loadNextPage()
})

// #ifdef H5
// H5 端页面滚动容器为 body，uni-app 的 onReachBottom 仅响应 window 滚动，
// 这里补充 H5 滚动监听，触发上拉加载下一页。
function onH5PageScroll() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const docEl = document.documentElement
  const body = document.body
  const scrollTop = Math.max(window.scrollY || 0, docEl.scrollTop || 0, body ? body.scrollTop : 0)
  const viewport = window.innerHeight || docEl.clientHeight || 0
  const scrollHeight = Math.max(docEl.scrollHeight || 0, body ? body.scrollHeight : 0)
  if (scrollHeight > viewport && scrollTop + viewport >= scrollHeight - 120) {
    loadNextPage()
  }
}

onMounted(() => {
  if (typeof window === 'undefined') return
  window.addEventListener('scroll', onH5PageScroll, true)
})

onUnmounted(() => {
  if (typeof window === 'undefined') return
  window.removeEventListener('scroll', onH5PageScroll, true)
})
// #endif
</script>

<style lang="scss">
@import '../../uni.scss';

.page-rankings {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 84px);
}

.rankings-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 20px;
  padding: 4px;
  width: fit-content;
  border-radius: 999px;
  background: var(--cf-paper-deep);
}

.rankings-tab {
  display: flex;
  align-items: center;
  height: 34px;
  padding: 0 18px;
  border-radius: 999px;
  font-size: 13px;
  color: var(--cf-ink-2);

  &.is-active {
    background: var(--cf-surface);
    color: var(--cf-clay);
    font-weight: 600;
    box-shadow: 0 4px 14px rgba(42, 36, 32, 0.08);
  }
}

.rankings-hero {
  padding-top: 28px;

  &__eyebrow {
    margin-bottom: 16px;
  }

  &__title {
    display: block;
    max-width: 14em;
  }

  &__desc {
    display: block;
    max-width: 32em;
    margin-top: 16px;
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px 22px;
    margin-top: 22px;
  }

  &__count {
    font-size: 13px;
    color: var(--cf-ink-2);
  }

  &__source {
    display: flex;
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
  }
}

.rankings-body {
  padding-top: 26px;

  @media (min-width: 768px) {
    padding-top: 38px;
  }
}

.rankings-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ranking-card {
  display: block;

  &__bezel {
    @include cf-bezel-outer('sm');
    transition: transform 0.4s $cf-ease-out;
  }

  &:active &__bezel {
    transform: scale(0.992);
  }

  &__inner {
    @include cf-bezel-inner('sm');
    display: flex;
    gap: 16px;
    padding: 14px;
  }

  &__cover {
    position: relative;
    width: 112px;
    height: 112px;
    flex-shrink: 0;
    border-radius: $cf-radius-inner-sm;
    overflow: hidden;
    background: var(--cf-paper-deep);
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
      radial-gradient(circle at 30% 20%, rgba(181, 70, 44, 0.16), transparent 62%),
      var(--cf-paper-deep);
  }

  &__mark {
    @include cf-serif;
    font-size: 34px;
    line-height: 1;
    color: var(--cf-clay);
  }

  &__sub {
    margin-top: 6px;
    font-size: 8px;
    letter-spacing: 0.18em;
    color: var(--cf-ink-3);
  }

  &__index {
    position: absolute;
    left: 8px;
    bottom: 8px;
    padding: 2px 7px;
    border-radius: $cf-radius-pill;
    background: rgba(255, 253, 248, 0.86);
    color: var(--cf-ink);
    font-size: 10px;
    letter-spacing: 0.06em;
  }

  &__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 2px 0;
  }

  &__title {
    @include cf-serif;
    font-size: 19px;
    line-height: 1.35;
    color: var(--cf-ink);
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
  }

  &__desc {
    flex: 1;
    margin-top: 7px;
    font-size: 13px;
    line-height: 1.65;
    color: var(--cf-ink-3);
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
  }

  &__meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 14px;
    margin-top: 10px;
  }

  &__meta-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__arrow {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--cf-clay-tint);
  }

  @media (min-width: 768px) {
    &__inner {
      padding: 18px;
      gap: 22px;
    }

    &__cover {
      width: 168px;
      height: 118px;
    }

    &__title {
      font-size: 23px;
    }
  }
}

.rankings-more {
  padding: 10px 0 4px;
  text-align: center;
  font-size: 12px;
  color: var(--cf-ink-3);
}

.rankings-loading {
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
</style>
