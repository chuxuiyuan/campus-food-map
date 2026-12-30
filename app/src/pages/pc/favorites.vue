<template>
  <view class="pc-shell">
    <view class="pc-frame">
      <view class="pc-topbar">
        <view class="pc-brand" @click="goHome">
          <text class="pc-eyebrow">FAVORITES</text>
          <text class="pc-h1">我的收藏</text>
        </view>
        <view class="pc-topbar__links">
          <text class="pc-link" @click="goHome">首页</text>
          <text class="pc-link" @click="toMobile">切换到手机版</text>
        </view>
      </view>

      <view class="pc-grid2 pc-grid-nav">
        <pc-nav active="favorites" />
        <view class="pc-panel">
        <view class="pc-panel__head">
          <view>
            <text class="pc-eyebrow">SAVED SHOPS</text>
            <text class="pc-panel__title">收藏的店铺</text>
          </view>
          <text class="pc-link cf-num">共 {{ shops.length }} 家</text>
        </view>

        <view class="type-row">
          <text class="pc-chip is-active">店铺收藏</text>
        </view>

        <view v-if="!loggedIn" class="pc-empty">登录后可查看云端收藏</view>
        <view v-else-if="loading" class="pc-empty">正在加载收藏…</view>
        <view v-else-if="!shops.length" class="pc-empty">暂无收藏</view>
        <view v-else class="fav-grid">
          <view v-for="shop in shops" :key="shop.id" class="fav-card">
            <view class="fav-card__head" @click="openShop(shop.id)">
              <text class="fav-card__name">{{ shop.name }}</text>
              <text class="fav-card__score cf-num">{{ scoreText(shop) }}</text>
            </view>
            <text class="fav-card__meta">{{ categoryText(shop) }} · {{ priceText(shop) }}</text>
            <text class="fav-card__desc">{{ shop.description || shop.location || '暂无简介' }}</text>
            <view class="fav-card__foot">
              <text class="pc-link" @click="openShop(shop.id)">查看详情</text>
              <text class="fav-card__remove" @click="remove(shop.id)">取消收藏</text>
            </view>
          </view>
        </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import PcNav from '../../components/pc-nav/pc-nav.vue'
import { fetchFavorites, removeFavoriteApi } from '../../api/favorites.js'
import { isLoggedIn } from '../../utils/auth.js'
import { goMobile, preferredLayout } from '../../utils/layout-mode.js'

const shops = ref([])
const loading = ref(false)
const loggedIn = ref(isLoggedIn())

function categoryText(shop) {
  const category = shop && shop.category
  if (category && typeof category === 'object') return category.name || '校园餐饮'
  return category || '校园餐饮'
}

function priceText(shop) {
  const price = Number(shop.price)
  return price > 0 ? `人均 ¥${price.toFixed(2)}` : '暂无人均'
}

function scoreText(shop) {
  const score = Number(shop.rating)
  return Number.isFinite(score) && score > 0 ? `${score.toFixed(1)} 分` : '暂无评分'
}

async function load() {
  if (!loggedIn.value) return
  loading.value = true
  try {
    const data = await fetchFavorites()
    shops.value = Array.isArray(data && data.list) ? data.list : []
  } catch (error) {
    shops.value = []
  } finally {
    loading.value = false
  }
}

function openShop(id) {
  uni.navigateTo({ url: `/pages/pc/detail?id=${encodeURIComponent(String(id))}` })
}

async function remove(shopId) {
  try {
    await removeFavoriteApi(shopId)
    shops.value = shops.value.filter((item) => Number(item.id) !== Number(shopId))
    uni.showToast({ title: '已取消收藏', icon: 'none' })
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '操作失败', icon: 'none' })
  }
}

function goHome() {
  uni.reLaunch({ url: '/pages/pc/index' })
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

.type-row {
  display: flex;
  gap: 6px;
  margin-bottom: 14px;
}

.fav-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.fav-card {
  padding: 16px;
  border-radius: 16px;
  background: rgba(246, 241, 231, 0.58);
  border: 1px solid rgba(42, 36, 32, 0.06);

  &__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    cursor: pointer;
  }

  &__name {
    font-size: 16px;
    color: var(--cf-ink);
    @include cf-ellipsis;
  }

  &__score {
    font-size: 12px;
    color: var(--cf-amber);
    white-space: nowrap;
  }

  &__meta {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__desc {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--cf-ink-2);
  }

  &__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 12px;
  }

  &__remove {
    font-size: 12px;
    color: var(--cf-terracotta);
    cursor: pointer;
    white-space: nowrap;
  }
}
</style>
