<template>
  <view class="page-favorite">
    <cf-nav active="favorite" />

    <view class="cf-container favorite-head">
      <text class="cf-eyebrow">COLLECTION</text>
      <text class="cf-display favorite-head__title">我的收藏</text>
      <text class="cf-lead favorite-head__desc">把想再吃一次的店铺收在这里，随时翻出来。</text>
      <text class="favorite-head__count cf-num">{{ favorites.length }} 家店铺</text>
      <view class="favorite-head__sync">
        <text class="cf-muted">{{ syncHint }}</text>
        <text v-if="!loggedIn" class="favorite-head__login" @click="goLogin">去登录同步</text>
      </view>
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
import { getFavoriteShops } from '../../utils/storage.js'
import { getSession } from '../../utils/session.js'
import { syncFavoritesFromCloud, toggleFavoriteSynced } from '../../utils/favorites.js'
import { rhythmClass } from '../../utils/rhythm.js'
import { requireLogin } from '../../utils/auth-guard.js'

const favorites = ref([])
const loggedIn = ref(Boolean(getSession()))
const syncHint = ref('')

function load() {
  favorites.value = getFavoriteShops()
}

async function refreshFromCloud() {
  loggedIn.value = Boolean(getSession())
  if (!loggedIn.value) {
    syncHint.value = '本地收藏：登录后会与云端同步，当前离线也可查看'
    return
  }
  syncHint.value = '正在同步云端收藏…'
  const result = await syncFavoritesFromCloud({ force: true })
  if (result.synced) {
    const now = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    syncHint.value = `已与云端同步 · ${pad(now.getHours())}:${pad(now.getMinutes())}`
  } else {
    syncHint.value = result.error
      ? '离线模式：正在读取本机收藏缓存'
      : '本地收藏：登录后会与云端同步'
  }
}

onShow(async () => {
  // 查看我的收藏必须登录；未登录记录返回页并跳转登录
  if (!getSession()) {
    favorites.value = []
    requireLogin({ redirect: '/pages/favorite/favorite' })
    return
  }
  loggedIn.value = true
  load()
  await refreshFromCloud()
  load()
})

async function onToggleFavorite(id) {
  const result = await toggleFavoriteSynced(id)
  load()
  if (result && !result.synced && !result.guest) {
    uni.showToast({ title: '已保存在本地，联网后自动同步', icon: 'none' })
  }
}

function goLogin() {
  const redirect = encodeURIComponent('/pages/favorite/favorite')
  uni.navigateTo({ url: `/pages/login/index?redirect=${redirect}` })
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

  &__sync {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 6px;
  }

  &__login {
    font-size: 13px;
    color: var(--cf-clay);
    font-weight: 500;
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
