<template>
  <view class="pc-shell">
    <view class="pc-frame">
      <view class="pc-topbar">
        <view class="pc-brand" @click="goCommunity">
          <text class="pc-eyebrow">BOARDS</text>
          <text class="pc-h1">板块分类</text>
        </view>
        <view class="pc-topbar__links">
          <text class="pc-link" @click="goCommunity">返回社区</text>
          <text class="pc-link" @click="toMobile">切换到手机版</text>
        </view>
      </view>

      <view class="pc-grid2 pc-grid-nav">
        <pc-nav active="community" />

        <view class="pc-panel">
          <view class="pc-panel__head">
            <view>
              <text class="pc-eyebrow">ALL BOARDS</text>
              <text class="pc-panel__title">全部板块</text>
            </view>
            <text class="pc-link cf-num">共 {{ boards.length }} 个</text>
          </view>

          <view v-if="loading" class="pc-empty">正在加载板块…</view>
          <view v-else-if="!boards.length" class="pc-empty">暂无板块</view>
          <view v-else class="board-grid">
            <view
              v-for="board in boards"
              :key="board.id"
              class="board-card"
              @click="openBoard(board.id)"
            >
              <view class="board-card__head">
                <text class="board-card__name">{{ board.name }}</text>
                <text class="board-card__count cf-num">{{ board.postCount || 0 }} 帖</text>
              </view>
              <text class="board-card__desc">{{ board.description || '该板块暂无简介' }}</text>
              <text class="board-card__enter">进入板块 →</text>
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
import { fetchPostBoards } from '../../api/community-posts.js'
import { goMobile, preferredLayout } from '../../utils/layout-mode.js'

const boards = ref([])
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    const data = await fetchPostBoards()
    boards.value = (Array.isArray(data) ? data : []).filter((item) => !item.status || item.status === 'active')
  } catch (error) {
    boards.value = []
  } finally {
    loading.value = false
  }
}

function openBoard(id) {
  uni.navigateTo({ url: `/pages/pc/board?id=${encodeURIComponent(String(id))}` })
}

function goCommunity() {
  uni.redirectTo({ url: '/pages/pc/community' })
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

.board-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.board-card {
  padding: 18px;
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
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }

  &__name {
    @include cf-serif;
    font-size: 17px;
    color: var(--cf-ink);
  }

  &__count {
    font-size: 11px;
    color: var(--cf-ink-3);
    white-space: nowrap;
  }

  &__desc {
    display: block;
    margin-top: 8px;
    font-size: 12px;
    line-height: 1.7;
    color: var(--cf-ink-2);
    min-height: 40px;
  }

  &__enter {
    display: block;
    margin-top: 12px;
    font-size: 12px;
    color: var(--cf-terracotta);
  }
}
</style>
