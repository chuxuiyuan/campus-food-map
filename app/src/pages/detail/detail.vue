<template>
  <view class="page-detail">
    <cf-nav :back="true" active="" />

    <empty-state
      v-if="!shop && !loading"
      icon="search"
      title="店铺不存在或已下架"
      description="该店铺可能已下架或被移除，返回首页看看其他店铺"
      action-text="回到首页"
      @action="goHome"
    />

    <view v-else-if="!shop && loading" class="cf-container detail-loading">
      <text class="detail-loading__text">正在加载店铺信息…</text>
    </view>

    <template v-else>
      <!-- ── 标题区：非对称（左大字 + 右数据栏）── -->
      <view class="cf-container detail-head">
        <view class="detail-head__main">
          <text class="cf-eyebrow">SHOP · {{ shop.category }}</text>
          <text class="cf-display detail-head__name">{{ shop.name }}</text>
          <view class="detail-head__meta">
            <view class="detail-head__meta-item">
              <cf-icon name="pin" :size="16" color="var(--cf-ink-3)" />
              <text>{{ shop.location }}</text>
            </view>
            <view v-if="shop.businessHours" class="detail-head__meta-item">
              <cf-icon name="clock" :size="16" color="var(--cf-ink-3)" />
              <text class="cf-num">{{ shop.businessHours }}</text>
            </view>
          </view>
        </view>

        <view class="detail-head__stats">
          <view class="stat">
            <text class="stat__value cf-num">{{ Number(shop.rating).toFixed(1) }}</text>
            <text class="stat__label">评分</text>
          </view>
          <view class="stat__divider" />
          <view class="stat">
            <text class="stat__value cf-num">¥{{ shop.price }}</text>
            <text class="stat__label">人均</text>
          </view>
          <view class="stat__divider" />
          <view class="stat">
            <text class="stat__value stat__value--text">{{ shop.status === 'offline' ? '已下架' : '已上架' }}</text>
            <text class="stat__label">状态</text>
          </view>
        </view>
      </view>

      <!-- ── 正文区：左主栏 + 右侧栏 ── -->
      <view class="cf-container cf-section detail-body">
        <view class="detail-body__main">
          <view class="panel">
            <view class="panel__bezel">
              <view class="panel__inner">
                <text class="panel__title">推荐菜</text>
                <view v-if="detailDishes.length" class="chip-list">
                  <view v-for="(dish, idx) in detailDishes" :key="idx" class="chip">
                    <text>{{ dish.name }}</text>
                    <text v-if="dish.price !== null" class="chip__price cf-num">¥{{ dish.price }}</text>
                  </view>
                </view>
                <text v-else class="panel__empty">暂无推荐菜</text>
              </view>
            </view>
          </view>

          <view class="panel">
            <view class="panel__bezel">
              <view class="panel__inner">
                <text class="panel__title">简介</text>
                <text class="panel__text">{{ shop.description || '这家店铺还没有简介' }}</text>
              </view>
            </view>
          </view>
        </view>

        <view class="detail-body__side">
          <view class="panel">
            <view class="panel__bezel">
              <view class="panel__inner">
                <text class="panel__title">标签</text>
                <view v-if="shop.tags && shop.tags.length" class="tag-list">
                  <text v-for="(tag, idx) in shop.tags" :key="idx" class="tag-list__item"># {{ tag }}</text>
                </view>
                <text v-else class="panel__empty">暂无标签</text>
              </view>
            </view>
          </view>

          <view class="panel">
            <view class="panel__bezel">
              <view class="panel__inner">
                <text class="panel__title">档案</text>
                <view class="info-row">
                  <text class="info-row__label">分类</text>
                  <text class="info-row__value">{{ shop.category }}</text>
                </view>
                <view class="info-row">
                  <text class="info-row__label">位置</text>
                  <text class="info-row__value">{{ shop.location }}</text>
                </view>
                <view class="info-row">
                  <text class="info-row__label">营业时间</text>
                  <text class="info-row__value cf-num">{{ shop.businessHours || '未提供' }}</text>
                </view>
                <view class="info-row">
                  <text class="info-row__label">更新时间</text>
                  <text class="info-row__value cf-num">{{ formatDateTime(shop.updatedAt) || '-' }}</text>
                </view>
              </view>
            </view>
          </view>
        </view>
      </view>

      <!-- ── 行动区 ── -->
      <view class="cf-container detail-actions">
        <cf-button
          :label="shop.isFavorite ? '已收藏' : '收藏店铺'"
          icon="heart"
          :variant="shop.isFavorite ? 'olive' : 'primary'"
          size="lg"
          block
          @tap="onToggleFavorite"
        />
        <text class="detail-actions__note">
          {{ shop.isFavorite ? '已收入「我的收藏」，仅保存在本机' : '店铺信息与上下架由管理后台维护' }}
        </text>
      </view>
    </template>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfButton from '../../components/cf-button/cf-button.vue'
import EmptyState from '../../components/empty-state/empty-state.vue'
import { getShopById, toggleFavorite, isFavorite, upsertCachedShop } from '../../utils/storage.js'
import { fetchShopDetail } from '../../api/shop.js'
import { formatDateTime } from '../../utils/format.js'

const shopId = ref('')
const shop = ref(null)
const loading = ref(false)

const detailDishes = computed(() => {
  const current = shop.value
  if (!current) return []
  if (Array.isArray(current.dishes) && current.dishes.length) {
    return current.dishes.map((dish) => ({ name: dish.name, price: dish.price }))
  }
  return (current.recommendedDishes || []).map((name) => ({ name, price: null }))
})

onLoad((options) => {
  shopId.value = options && options.id ? decodeURIComponent(options.id) : ''
  shop.value = getShopById(shopId.value)
  if (!shop.value) loading.value = true
  loadRemote()
})

/** 详情优先取线上最新数据；失败（离线/超时）回退本地缓存 */
async function loadRemote() {
  if (!shopId.value) {
    loading.value = false
    return
  }
  try {
    const detail = await fetchShopDetail(shopId.value)
    if (detail && detail.id !== undefined) {
      const saved = upsertCachedShop(detail)
      shop.value = { ...saved, isFavorite: isFavorite(shopId.value) }
    }
  } catch (e) {
    // 保留本地缓存；无缓存时显示空态
  } finally {
    loading.value = false
  }
}

function onToggleFavorite() {
  const result = toggleFavorite(shopId.value)
  if (shop.value) shop.value = { ...shop.value, isFavorite: result.favorited }
  uni.showToast({ title: result.favorited ? '已收藏' : '已取消收藏', icon: 'none' })
}

function goHome() {
  uni.reLaunch({ url: '/pages/index/index' })
}
</script>

<style lang="scss">
@import '../../uni.scss';

.page-detail {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 84px);
  padding-bottom: 64px;
}

.detail-head {
  padding-top: 28px;

  &__main {
    min-width: 0;
  }

  &__name {
    display: block;
    margin-top: 16px;
    max-width: 14em;
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 22px;
    margin-top: 20px;
  }

  &__meta-item {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    color: var(--cf-ink-2);
  }

  &__stats {
    display: flex;
    align-items: center;
    gap: 24px;
    margin-top: 32px;
    padding: 20px 24px;
    border-radius: $cf-radius-inner;
    background: var(--cf-surface);
    box-shadow: $cf-shadow-inner;
  }

  @media (min-width: 768px) {
    padding-top: 56px;
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    gap: 72px;
    align-items: end;

    &__stats {
      margin-top: 0;
    }
  }
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 4px;

  &__value {
    @include cf-serif;
    font-size: 26px;
    line-height: 1.2;
    color: var(--cf-ink);

    &--text {
      font-size: 18px;
      line-height: 31px;
    }
  }

  &__label {
    font-size: 11px;
    letter-spacing: 0.1em;
    color: var(--cf-ink-3);
  }

  &__divider {
    width: 1px;
    height: 34px;
    background: var(--cf-hairline);
  }
}

/* ── 正文 ───────────────────────────────────────────────── */
.detail-body {
  padding-top: 32px;

  &__main,
  &__side {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  &__side {
    margin-top: 14px;
  }

  @media (min-width: 768px) {
    padding-top: 48px;
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    gap: 24px 72px;
    align-items: start;

    &__side {
      margin-top: 0;
    }
  }
}

.panel {
  &__bezel {
    @include cf-bezel-outer('sm');
  }

  &__inner {
    @include cf-bezel-inner('sm');
    padding: 20px 20px 22px;
  }

  &__title {
    display: block;
    @include cf-serif;
    font-size: 16px;
    color: var(--cf-ink);
    margin-bottom: 14px;
  }

  &__text {
    display: block;
    font-size: 15px;
    line-height: 1.85;
    color: var(--cf-ink-2);
  }

  &__empty {
    display: block;
    font-size: 14px;
    color: var(--cf-ink-3);
  }
}

.chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 14px;
  border-radius: $cf-radius-pill;
  background: var(--cf-paper-deep);
  font-size: 13px;
  color: var(--cf-ink-2);

  &__price {
    font-size: 12px;
    color: var(--cf-clay);
  }
}

.detail-loading {
  padding-top: 120px;
  text-align: center;

  &__text {
    font-size: 14px;
    color: var(--cf-ink-3);
  }
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;

  &__item {
    font-size: 13px;
    color: var(--cf-olive);
  }
}

.info-row {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 9px 0;
  border-bottom: 1px solid var(--cf-hairline);

  &:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }

  &__label {
    width: 72px;
    flex-shrink: 0;
    font-size: 13px;
    color: var(--cf-ink-3);
  }

  &__value {
    flex: 1;
    font-size: 13px;
    color: var(--cf-ink);
    word-break: break-all;
  }
}

/* ── 行动区 ─────────────────────────────────────────────── */
.detail-actions {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 520px;

  &__note {
    font-size: 12px;
    line-height: 1.7;
    color: var(--cf-ink-3);
    text-align: center;
    letter-spacing: 0.02em;
  }

  @media (min-width: 768px) {
    margin-top: 8px;
  }
}
</style>
