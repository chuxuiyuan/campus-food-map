<template>
  <view class="page-favorite">
    <cf-nav active="favorite" />

    <view class="cf-container favorite-head">
      <text class="cf-eyebrow">COLLECTION</text>
      <text class="cf-display favorite-head__title">我的收藏</text>
      <text class="cf-lead favorite-head__desc">把想再吃一次的店铺收在这里，随时翻出来。</text>
      <text class="favorite-head__count cf-num">{{ favorites.length }} 家店铺</text>
    </view>

    <view class="cf-container cf-section favorite-body">
      <view v-if="favorites.length" class="favorite-grid">
        <view
          v-for="(shop, index) in favorites"
          :key="shop.id"
          class="favorite-grid__cell"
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
        icon="heart"
        title="还没有收藏的店铺"
        description="在首页或店铺详情点击心形图标，把喜欢的店铺收进这里"
        action-text="去逛逛"
        @action="goHome"
      />
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import ShopCard from '../../components/shop-card/shop-card.vue'
import EmptyState from '../../components/empty-state/empty-state.vue'
import { getFavoriteShops, toggleFavorite } from '../../utils/storage.js'
import { rhythmClass } from '../../utils/rhythm.js'

const favorites = ref([])

function load() {
  favorites.value = getFavoriteShops()
}

onShow(load)

function onToggleFavorite(id) {
  toggleFavorite(id)
  load()
}

function goDetail(id) {
  if (typeof id !== 'string' || !id) return
  uni.navigateTo({ url: `/pages/detail/detail?id=${encodeURIComponent(id)}` })
}

function goHome() {
  uni.reLaunch({ url: '/pages/index/index' })
}
</script>

<style lang="scss">
@import '../../uni.scss';

.page-favorite {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 84px);
}

.favorite-head {
  padding-top: 28px;

  &__title {
    display: block;
    margin-top: 16px;
  }

  &__desc {
    display: block;
    margin-top: 14px;
    max-width: 28em;
  }

  &__count {
    display: block;
    margin-top: 20px;
    font-size: 13px;
    color: var(--cf-ink-3);
  }

  @media (min-width: 768px) {
    padding-top: 56px;
  }
}

.favorite-body {
  padding-top: 32px;

  @media (min-width: 768px) {
    padding-top: 48px;
  }
}

.favorite-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;

  @media (min-width: 768px) {
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 20px;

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
</style>
