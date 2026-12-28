<template>
  <view class="page-index">
    <cf-nav active="home" />

    <!-- ── 首屏：左核心大字 + 右定制视觉（非对称构图）── -->
    <view class="cf-container hero">
      <view class="hero__grid">
        <view class="hero__lead">
          <text class="cf-eyebrow hero__eyebrow">CAMPUS FOOD MAP · 线上版</text>
          <text class="cf-display hero__title">把校园里的好味道，排成一张地图</text>
          <text class="cf-lead hero__desc">
            收录食堂窗口、校内小吃与周边小馆。数据来自线上接口并缓存到本机，搜索、筛选、收藏，或者干脆交给「今天吃什么」替你决定。
          </text>

          <!-- 搜索：双层边框 + 内嵌图标 -->
          <view class="search">
            <view class="search__bezel">
              <view class="search__inner">
                <cf-icon name="search" :size="18" color="var(--cf-ink-3)" />
                <input
                  v-model="keyword"
                  class="search__input"
                  type="text"
                  placeholder="搜索店名、位置、推荐菜或标签"
                  confirm-type="search"
                  placeholder-class="search__placeholder"
                />
                <view v-if="keyword" class="search__clear" @click="keyword = ''">
                  <cf-icon name="close" :size="16" color="var(--cf-ink-3)" />
                </view>
              </view>
            </view>
          </view>

          <view class="hero__actions">
            <cf-button label="今天吃什么" icon="shuffle" variant="primary" size="lg" @tap="onRandom" />
            <cf-button label="上传店铺" icon="upload" variant="olive" size="lg" @tap="goSubmitShop" />
            <cf-button
              :label="syncing ? '同步中…' : '刷新数据'"
              icon="refresh"
              variant="ghost"
              size="lg"
              :disabled="syncing"
              @tap="onRefreshTap"
            />
          </view>
        </view>

        <!-- 定制视觉：餐盘 + 碗筷线性插画 + 数据脚注 -->
        <view class="hero__visual">
          <view class="plate">
            <view class="plate__bezel">
              <view class="plate__inner">
                <svg
                  class="plate__art"
                  viewBox="0 0 320 320"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="160" cy="160" r="128" stroke="rgba(42,36,32,0.12)" />
                  <circle cx="160" cy="160" r="96" stroke="rgba(42,36,32,0.16)" />
                  <circle cx="160" cy="160" r="60" fill="rgba(181,70,44,0.12)" stroke="none" />
                  <!-- 碗 -->
                  <path d="M92 168h136a68 68 0 0 1-136 0z" />
                  <path d="M124 168h72" stroke="rgba(42,36,32,0.28)" />
                  <!-- 热气 -->
                  <path d="M136 132c0 12 12 12 12 24" />
                  <path d="M160 124c0 12 12 12 12 24" />
                  <path d="M184 132c0 12 12 12 12 24" />
                  <!-- 筷子 -->
                  <path d="M196 96L268 228" />
                  <path d="M212 92L284 224" />
                  <!-- 碗底 -->
                  <path d="M140 236h40" />
                </svg>

                <view class="plate__caption">
                  <text class="plate__caption-num cf-num">{{ shops.length }}</text>
                  <text class="plate__caption-label">家店铺在册</text>
                </view>
              </view>
            </view>
          </view>

          <view class="hero__note">
            <view class="hero__note-dot" :class="`is-${sourceTone}`" />
            <text class="hero__note-text">{{ sourceText }}</text>
          </view>
        </view>
      </view>
    </view>

    <!-- ── 校园榜单：热门 / 最新 / 入口 ── -->
    <view class="cf-container cf-section home-rankings">
      <view class="home-rankings__head">
        <view class="home-rankings__title-block">
          <text class="cf-eyebrow">RANKINGS</text>
          <text class="cf-title home-rankings__title">校园榜单</text>
        </view>
        <view class="home-rankings__entry" @click="goRankings">
          <text>全部榜单</text>
          <cf-icon name="arrowRight" :size="15" color="var(--cf-clay)" />
        </view>
      </view>

      <template v-if="hotRankings.length || latestRankings.length">
        <view v-if="hotRankings.length" class="home-rankings__block">
          <view class="home-rankings__block-head">
            <text class="home-rankings__block-title">热门榜单</text>
            <text class="home-rankings__block-sub">按推荐权重</text>
          </view>
          <scroll-view class="home-rankings__cards" scroll-x :show-scrollbar="false">
            <view class="home-rankings__cards-inner">
              <view
                v-for="(item, index) in hotRankings"
                :key="`hot-${item.id}`"
                class="mini-ranking"
                @click="goRanking(item.id)"
              >
                <view class="mini-ranking__bezel">
                  <view class="mini-ranking__inner">
                    <view class="mini-ranking__cover" :class="{ 'is-empty': !item.coverImage }">
                      <image
                        v-if="item.coverImage"
                        class="mini-ranking__img"
                        :src="item.coverImage"
                        mode="aspectFill"
                      />
                      <text v-else class="mini-ranking__mark">榜</text>
                      <text class="mini-ranking__rank cf-num">{{ String(index + 1).padStart(2, '0') }}</text>
                    </view>
                    <text class="mini-ranking__title">{{ item.title }}</text>
                    <text class="mini-ranking__count cf-num">{{ item.itemCount }} 家店铺</text>
                  </view>
                </view>
              </view>
            </view>
          </scroll-view>
        </view>

        <view v-if="latestRankings.length" class="home-rankings__block">
          <view class="home-rankings__block-head">
            <text class="home-rankings__block-title">最新榜单</text>
            <text class="home-rankings__block-sub">刚刚更新</text>
          </view>
          <view class="home-rankings__list">
            <view
              v-for="item in latestRankings"
              :key="`latest-${item.id}`"
              class="latest-ranking"
              @click="goRanking(item.id)"
            >
              <view class="latest-ranking__body">
                <text class="latest-ranking__title">{{ item.title }}</text>
                <text class="latest-ranking__desc">
                  {{ item.description || '点击查看完整榜单与推荐理由' }}
                </text>
              </view>
              <view class="latest-ranking__side">
                <text class="latest-ranking__count cf-num">{{ item.itemCount }} 家</text>
                <cf-icon name="arrowRight" :size="15" color="var(--cf-clay)" />
              </view>
            </view>
          </view>
        </view>
      </template>

      <view v-else class="home-rankings__empty" @click="goRankings">
        <view class="home-rankings__empty-inner">
          <view class="home-rankings__empty-mark">
            <cf-icon name="spark" :size="20" color="var(--cf-ink-3)" />
          </view>
          <view class="home-rankings__empty-text">
            <text class="home-rankings__empty-title">榜单即将上线</text>
            <text class="home-rankings__empty-desc">管理员发布的校园榜单会出现在这里，点此前往榜单页看看</text>
          </view>
          <cf-icon name="arrowRight" :size="16" color="var(--cf-ink-3)" />
        </view>
      </view>
    </view>

    <!-- ── 目录区：分类 + 排序 + 重点大卡 / 次级卡片 ── -->
    <view class="cf-container cf-section catalog">
      <view class="catalog__head">
        <view class="catalog__title-block">
          <text class="cf-eyebrow">DIRECTORY</text>
          <text class="cf-title catalog__title">店铺目录</text>
        </view>
        <text class="catalog__count cf-num">共 {{ filteredShops.length }} 家</text>
      </view>

      <category-tabs :options="categoryOptions" :current="category" @change="onCategoryChange" />

      <view class="catalog__sort">
        <sort-bar
          :options="sortOptions"
          :current="sort"
          @change="onSortChange"
          @random="onRandom"
        />
      </view>

      <view v-if="filteredShops.length" class="catalog__grid">
        <view
          v-for="(shop, index) in filteredShops"
          :key="shop.id"
          class="catalog__cell"
          :class="rhythmClass(index)"
        >
          <shop-card
            :shop="shop"
            :variant="index === 0 ? 'feature' : 'default'"
            @select="goDetail"
            @favorite-change="onToggleFavorite"
          />
        </view>
      </view>

      <empty-state
        v-else
        :icon="shops.length === 0 ? 'bowl' : 'search'"
        :title="shops.length === 0 ? '还没有店铺数据' : '没有找到匹配的店铺'"
        :description="
          shops.length === 0
            ? '点击刷新从线上获取店铺，或在设置中检查接口地址'
            : '试试更换关键词或分类筛选'
        "
        action-text="刷新线上数据"
        @action="onRefreshTap"
      />
    </view>

    <!-- ── 随机推荐弹层：双层边框面板 ── -->
    <view v-if="modalVisible" class="modal" @click="modalVisible = false">
      <view class="modal__bezel" @click.stop>
        <view class="modal__inner">
          <view class="modal__head">
            <text class="cf-eyebrow">TODAY · 今天吃什么</text>
            <view class="modal__close" @click="modalVisible = false">
              <cf-icon name="close" :size="18" color="var(--cf-ink-3)" />
            </view>
          </view>

          <template v-if="pickedShop">
            <text class="modal__shop">{{ pickedShop.name }}</text>
            <view class="modal__stats">
              <view class="modal__stat">
                <text class="modal__stat-value cf-num">{{ Number(pickedShop.rating).toFixed(1) }}</text>
                <text class="modal__stat-label">评分</text>
              </view>
              <view class="modal__stat">
                <text class="modal__stat-value cf-num">¥{{ pickedShop.price }}</text>
                <text class="modal__stat-label">人均</text>
              </view>
              <view class="modal__stat">
                <text class="modal__stat-value modal__stat-value--text">{{ pickedShop.category }}</text>
                <text class="modal__stat-label">分类</text>
              </view>
            </view>
            <text class="modal__line">{{ pickedShop.location }}</text>
            <text
              v-if="pickedShop.recommendedDishes && pickedShop.recommendedDishes.length"
              class="modal__line"
            >
              推荐菜：{{ pickedShop.recommendedDishes.join('、') }}
            </text>
          </template>
          <text v-else class="modal__empty">当前筛选结果为空，无法随机推荐</text>

          <view class="modal__actions">
            <cf-button label="再抽一次" icon="shuffle" variant="ghost" size="md" @tap="onRandom" />
            <cf-button
              v-if="pickedShop"
              label="查看详情"
              icon="arrowRight"
              variant="primary"
              size="md"
              @tap="goDetail(pickedShop.id)"
            />
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfButton from '../../components/cf-button/cf-button.vue'
import ShopCard from '../../components/shop-card/shop-card.vue'
import CategoryTabs from '../../components/category-tabs/category-tabs.vue'
import SortBar from '../../components/sort-bar/sort-bar.vue'
import EmptyState from '../../components/empty-state/empty-state.vue'
import { SORT_OPTIONS, SYNC_STALE_MS } from '../../utils/constants.js'
import { getShops, getMeta, getCategories, toggleFavorite } from '../../utils/storage.js'
import { syncShops } from '../../utils/sync.js'
import { formatShortTime } from '../../utils/format.js'
import { filterAndSortShops } from '../../utils/filter.js'
import { pickRandomShop } from '../../utils/random.js'
import { rhythmClass } from '../../utils/rhythm.js'
import { getHomeRankings, getRankingsMeta, syncRankingsCache } from '../../utils/rankings.js'

const shops = ref([])
const keyword = ref('')
const category = ref('全部')
const sort = ref('default')
const categories = ref(getCategories())
const categoryOptions = computed(() => ['全部', ...categories.value])
const sortOptions = SORT_OPTIONS

const modalVisible = ref(false)
const pickedShop = ref(null)

const meta = ref(getMeta())
const offline = ref(false)
const syncing = ref(false)

const hotRankings = ref([])
const latestRankings = ref([])
const rankingsMeta = ref(getRankingsMeta())

let lastAttemptAt = 0
let offlineNotified = false

const filteredShops = computed(() =>
  filterAndSortShops(shops.value, {
    keyword: keyword.value,
    category: category.value,
    sort: sort.value
  })
)

const sourceTone = computed(() => (meta.value.source === 'api' && !offline.value ? 'online' : 'offline'))

const sourceText = computed(() => {
  const current = meta.value
  const time = formatShortTime(current.syncedAt)
  if (current.source === 'api') {
    if (offline.value) return time ? `离线缓存 · 最后同步 ${time}` : '离线缓存'
    return time ? `线上数据 · 同步于 ${time}` : '线上数据'
  }
  if (current.source === 'import') return time ? `本地导入 · ${time}` : '本地导入'
  return '内置示例数据 · 尚未连接线上'
})

function loadShops() {
  shops.value = getShops()
  meta.value = getMeta()
  categories.value = getCategories()
  if (category.value !== '全部' && !categories.value.includes(category.value)) {
    category.value = '全部'
  }
}

function loadRankings() {
  const { hot, latest } = getHomeRankings()
  hotRankings.value = hot
  latestRankings.value = latest
  rankingsMeta.value = getRankingsMeta()
}

async function refresh(force = false) {
  if (syncing.value) return
  const now = Date.now()
  const metaTime = meta.value.syncedAt ? new Date(meta.value.syncedAt).getTime() : 0
  const recentMeta = metaTime && now - metaTime < SYNC_STALE_MS
  // 刚同步过线上数据、或刚导入本地 JSON 时，短时间内不自动覆盖
  const skipShops =
    !force &&
    (now - lastAttemptAt < SYNC_STALE_MS ||
      (recentMeta && (meta.value.source === 'api' || meta.value.source === 'import')))
  const rankingMetaTime = rankingsMeta.value.syncedAt
    ? new Date(rankingsMeta.value.syncedAt).getTime()
    : 0
  const skipRankings = !force && Boolean(rankingMetaTime) && now - rankingMetaTime < SYNC_STALE_MS

  if (skipShops && skipRankings) return

  if (skipShops) {
    // 店铺数据刚同步过，只补充榜单同步，不影响店铺状态
    await syncRankingsCache()
    loadRankings()
    return
  }

  lastAttemptAt = now
  syncing.value = true
  const [result, rankingResult] = await Promise.all([
    syncShops(),
    skipRankings ? Promise.resolve({ ok: true, skipped: true }) : syncRankingsCache()
  ])
  syncing.value = false
  offline.value = !result.ok && result.meta.source === 'api'
  loadShops()
  loadRankings()
  if (result.ok) {
    offlineNotified = false
    if (force) {
      const title = rankingResult.ok
        ? `已同步 ${result.count} 家店铺`
        : `已同步 ${result.count} 家店铺，榜单同步失败`
      uni.showToast({ title, icon: rankingResult.ok ? 'success' : 'none' })
    }
    return
  }
  if (force) {
    uni.showToast({ title: '同步失败，已使用本地数据', icon: 'none' })
    return
  }
  if (meta.value.source !== 'api' && !offlineNotified) {
    offlineNotified = true
    uni.showToast({ title: '未连接线上，当前使用内置示例数据', icon: 'none' })
  }
}

function onRefreshTap() {
  refresh(true)
}

function onCategoryChange(value) {
  category.value = value
}

function onSortChange(value) {
  sort.value = value
}

function onToggleFavorite(id) {
  toggleFavorite(id)
  loadShops()
}

function onRandom() {
  const currentId = pickedShop.value ? pickedShop.value.id : ''
  pickedShop.value = pickRandomShop(filteredShops.value, currentId)
  modalVisible.value = true
}

function goDetail(id) {
  if (typeof id !== 'string' || !id) return
  modalVisible.value = false
  uni.navigateTo({ url: `/pages/detail/detail?id=${encodeURIComponent(id)}` })
}

function goRankings() {
  uni.navigateTo({ url: '/pages/rankings/index' })
}

function goRanking(id) {
  if (!id) return
  uni.navigateTo({ url: `/pages/rankings/detail?id=${encodeURIComponent(String(id))}` })
}

/** 上传店铺：进入提交页，提交后进入后台审核（pending） */
function goSubmitShop() {
  uni.navigateTo({ url: '/pages/submit-shop/index' })
}

onShow(() => {
  loadShops()
  loadRankings()
  refresh(false)
})

onPullDownRefresh(async () => {
  await refresh(true)
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss">
@import '../../uni.scss';

.page-index {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 84px);
}

/* ── 首屏 ───────────────────────────────────────────────── */
.hero {
  padding-top: 28px;

  &__grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 40px;
    align-items: center;
  }

  &__eyebrow {
    margin-bottom: 18px;
  }

  &__title {
    display: block;
    max-width: 15em;
  }

  &__desc {
    display: block;
    max-width: 30em;
    margin-top: 20px;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 28px;
  }

  &__note {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    margin-top: 16px;
  }

  &__note-dot {
    width: 7px;
    height: 7px;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--cf-ink-4);

    &.is-online {
      background: var(--cf-olive);
    }

    &.is-offline {
      background: var(--cf-amber);
    }
  }

  &__note-text {
    font-size: 12px;
    color: var(--cf-ink-3);
    letter-spacing: 0.04em;
  }

  @media (min-width: 768px) {
    padding-top: 56px;

    &__grid {
      grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
      gap: 72px;
    }

    &__actions {
      margin-top: 36px;
    }
  }
}

/* ── 搜索 ───────────────────────────────────────────────── */
.search {
  margin-top: 28px;
  max-width: 520px;

  &__bezel {
    @include cf-bezel-outer('lg');
  }

  &__inner {
    @include cf-bezel-inner('lg');
    display: flex;
    align-items: center;
    gap: 10px;
    height: 52px;
    padding: 0 18px;
  }

  &__input {
    flex: 1;
    min-width: 0;
    height: 100%;
    font-family: var(--cf-font-sans);
    font-size: 15px;
    color: var(--cf-ink);
    background: transparent;
  }

  &__placeholder {
    color: var(--cf-ink-4);
  }

  &__clear {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    margin-right: -6px;
    border-radius: 50%;

    &:active {
      background: var(--cf-paper-deep);
    }
  }
}

/* ── 定制视觉：餐盘 ─────────────────────────────────────── */
.plate {
  max-width: 380px;
  margin: 0 auto;

  &__bezel {
    @include cf-bezel-outer('lg');
  }

  &__inner {
    @include cf-bezel-inner('lg');
    position: relative;
    padding: 28px 28px 24px;
  }

  &__art {
    display: block;
    width: 100%;
    height: auto;
    color: var(--cf-ink);
  }

  &__caption {
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 8px;
    margin-top: 8px;
  }

  &__caption-num {
    @include cf-serif;
    font-size: 28px;
    color: var(--cf-clay);
  }

  &__caption-label {
    font-size: 13px;
    color: var(--cf-ink-3);
  }
}

/* ── 校园榜单 ───────────────────────────────────────────── */
.home-rankings {
  padding-top: 8px;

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

  &__entry {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 7px 14px;
    border-radius: $cf-radius-pill;
    background: var(--cf-clay-tint);
    font-size: 13px;
    color: var(--cf-clay);
    white-space: nowrap;

    &:active {
      opacity: 0.8;
    }
  }

  &__block {
    margin-bottom: 26px;

    &:last-child {
      margin-bottom: 0;
    }
  }

  &__block-head {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin-bottom: 12px;
  }

  &__block-title {
    @include cf-serif;
    font-size: 18px;
    color: var(--cf-ink);
  }

  &__block-sub {
    font-size: 11px;
    letter-spacing: 0.08em;
    color: var(--cf-ink-3);
  }

  /* 榜单入口：横向滑动卡片 */
  &__cards {
    /* 抵消父级左右内边距，让滚动可视区更宽；内容留白由 inner 的 padding 负责 */
    margin: 0 -$cf-space-5;
    white-space: nowrap;

    &-inner {
      display: inline-flex;
      align-items: stretch;
      /* scroll-view 内容容器为 flex 布局，子项需禁止收缩才能撑出可滚动宽度 */
      flex-shrink: 0;
      gap: 10px;
      padding: 4px $cf-space-5 10px;
    }
  }

  &__list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  &__empty {
    &-inner {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 18px 16px;
      border-radius: $cf-radius-inner;
      background: var(--cf-surface);
      box-shadow: $cf-shadow-inner;
    }

    &-mark {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 42px;
      height: 42px;
      flex-shrink: 0;
      border-radius: 50%;
      background: var(--cf-paper-deep);
    }

    &-text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    &-title {
      font-size: 14px;
      font-weight: 500;
      color: var(--cf-ink);
    }

    &-desc {
      font-size: 12px;
      line-height: 1.6;
      color: var(--cf-ink-3);
    }
  }

  @media (min-width: 768px) {
    padding-top: 16px;

    &__cards {
      margin: 0 -$cf-space-10;

      &-inner {
        gap: 16px;
        padding: 4px $cf-space-10 10px;
      }
    }

    &__head {
      margin-bottom: 28px;
    }

    &__block {
      margin-bottom: 34px;
    }
  }
}

.mini-ranking {
  display: block;
  /* 横向滑动卡片：固定宽度 + 不压缩，保证卡片完整可点 */
  flex-shrink: 0;
  width: 420rpx;
  min-width: 0;

  &__bezel {
    height: 100%;
    @include cf-bezel-outer('sm');
    transition: transform 0.4s $cf-ease-out;
  }

  &:active &__bezel {
    transform: scale(0.98);
  }

  &__inner {
    @include cf-bezel-inner('sm');
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: 9px;
  }

  &__cover {
    position: relative;
    width: 100%;
    height: 78px;
    border-radius: $cf-radius-inner-sm;
    overflow: hidden;
    background: var(--cf-paper-deep);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  &__img {
    display: block;
    width: 100%;
    height: 100%;
  }

  &__mark {
    @include cf-serif;
    font-size: 26px;
    color: var(--cf-clay);
    opacity: 0.75;
  }

  &__rank {
    position: absolute;
    left: 5px;
    top: 5px;
    padding: 1px 6px;
    border-radius: $cf-radius-pill;
    background: rgba(255, 253, 248, 0.88);
    font-size: 9px;
    color: var(--cf-ink);
    letter-spacing: 0.04em;
  }

  &__title {
    margin-top: 9px;
    @include cf-serif;
    font-size: 13px;
    line-height: 1.4;
    color: var(--cf-ink);
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
  }

  &__count {
    margin-top: auto;
    padding-top: 6px;
    font-size: 10px;
    color: var(--cf-ink-3);
  }

  @media (min-width: 768px) {
    width: 240px;

    &__cover {
      height: 120px;
    }

    &__title {
      font-size: 15px;
    }

    &__inner {
      padding: 11px;
    }
  }
}

.latest-ranking {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  border-radius: $cf-radius-inner;
  background: var(--cf-surface);
  box-shadow: $cf-shadow-inner;
  transition: transform 0.4s $cf-ease-out;

  &:active {
    transform: scale(0.994);
  }

  &__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  &__title {
    @include cf-serif;
    font-size: 16px;
    line-height: 1.35;
    color: var(--cf-ink);
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 1;
    overflow: hidden;
  }

  &__desc {
    font-size: 12px;
    line-height: 1.6;
    color: var(--cf-ink-3);
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
  }

  &__side {
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
  }

  &__count {
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}

/* ── 目录区 ─────────────────────────────────────────────── */
.catalog {
  &__head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 24px;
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

  &__sort {
    margin-top: 20px;
  }

  &__grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 14px;
    margin-top: 28px;
  }

  &__cell {
    min-width: 0;
  }

  @media (min-width: 768px) {
    &__grid {
      grid-template-columns: repeat(12, minmax(0, 1fr));
      gap: 20px;
      margin-top: 36px;
    }

    &__cell.is-feature {
      grid-column: span 7;
    }

    &__cell.is-wide {
      grid-column: span 7;
    }

    &__cell.is-narrow {
      grid-column: span 5;
    }
  }
}

/* ── 随机推荐弹层 ───────────────────────────────────────── */
.modal {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 950;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(42, 36, 32, 0.34);
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
  animation: cf-fade 0.3s ease both;

  &__bezel {
    @include cf-bezel-outer('lg');
    width: 100%;
    max-width: 420px;
    box-shadow: $cf-shadow-float;
    animation: cf-rise 0.5s $cf-ease-out both;
  }

  &__inner {
    @include cf-bezel-inner('lg');
    padding: 26px 24px 24px;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__close {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    margin: -8px -8px 0 0;
    border-radius: 50%;

    &:active {
      background: var(--cf-paper-deep);
    }
  }

  &__shop {
    display: block;
    margin-top: 14px;
    @include cf-serif;
    font-size: 28px;
    line-height: 1.3;
    color: var(--cf-ink);
  }

  &__stats {
    display: flex;
    gap: 28px;
    margin-top: 20px;
    padding: 16px 0;
    border-top: 1px solid var(--cf-hairline);
    border-bottom: 1px solid var(--cf-hairline);
  }

  &__stat {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  &__stat-value {
    font-size: 18px;
    font-weight: 500;
    color: var(--cf-ink);

    &--text {
      font-size: 15px;
    }
  }

  &__stat-label {
    font-size: 11px;
    letter-spacing: 0.08em;
    color: var(--cf-ink-3);
  }

  &__line {
    display: block;
    margin-top: 12px;
    font-size: 14px;
    line-height: 1.7;
    color: var(--cf-ink-2);
  }

  &__empty {
    display: block;
    margin-top: 18px;
    font-size: 14px;
    color: var(--cf-ink-3);
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 24px;
  }
}

@keyframes cf-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes cf-rise {
  from {
    opacity: 0;
    transform: translateY(20px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
</style>
