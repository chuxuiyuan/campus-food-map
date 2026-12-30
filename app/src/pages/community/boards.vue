<template>
  <view class="page-boards">
    <cf-nav :back="true" active="community" />

    <view class="boards-hero cf-container">
      <view class="boards-hero__bezel">
        <view class="boards-hero__inner">
          <text class="boards-hero__eyebrow">BOARD CATEGORIES</text>
          <text class="boards-hero__title">板块分类</text>
          <text class="boards-hero__desc">按板块浏览帖子，找到你关心的校园味道</text>
          <view class="boards-hero__meta">
            <text class="cf-num">共 {{ boards.length }} 个板块</text>
          </view>
        </view>
      </view>
    </view>

    <view class="cf-container boards-body">
      <view v-if="loading && !boards.length" class="boards-state">正在加载板块…</view>

      <view v-else-if="failed && !boards.length" class="boards-state">
        <text>板块加载失败，请检查网络后重试</text>
        <view class="boards-state__btn" @click="load">
          <text>重试</text>
        </view>
      </view>

      <empty-state
        v-else-if="!boards.length"
        icon="chat"
        title="暂无板块"
        description="板块还在整理中，先去社区看看帖子吧"
        action-text="返回社区"
        @action="goCommunity"
      />

      <template v-else>
        <view class="boards-head">
          <text class="boards-head__eyebrow">ALL BOARDS</text>
          <text class="boards-head__count cf-num">共 {{ boards.length }} 个</text>
        </view>

        <view
          v-for="board in boards"
          :key="board.id"
          class="boards-card"
          @click="openBoard(board.id)"
        >
          <view class="boards-card__icon">
            <cf-icon :name="board.icon || 'chat'" :size="18" color="var(--cf-clay)" />
          </view>
          <view class="boards-card__body">
            <view class="boards-card__title-row">
              <text class="boards-card__name">{{ board.name }}</text>
              <text class="boards-card__count cf-num">{{ board.postCount || 0 }} 帖</text>
            </view>
            <text class="boards-card__desc">{{ board.description || '该板块暂无简介' }}</text>
          </view>
          <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
        </view>

        <view class="boards-foot" @click="goCommunity">
          <text>返回社区首页</text>
          <cf-icon name="arrowRight" :size="13" />
        </view>
      </template>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onPullDownRefresh, onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import EmptyState from '../../components/empty-state/empty-state.vue'
import { fetchPostBoards } from '../../api/community-posts.js'

const boards = ref([])
const loading = ref(false)
const failed = ref(false)

onShow(() => {
  load()
})

onPullDownRefresh(async () => {
  await load()
  uni.stopPullDownRefresh()
})

async function load() {
  loading.value = true
  try {
    const data = await fetchPostBoards()
    boards.value = (Array.isArray(data) ? data : []).filter(
      (item) => !item.status || item.status === 'active'
    )
    failed.value = false
  } catch (error) {
    failed.value = true
  } finally {
    loading.value = false
  }
}

function openBoard(id) {
  if (!id) return
  uni.navigateTo({ url: `/pages/community/board?id=${encodeURIComponent(String(id))}` })
}

function goCommunity() {
  uni.reLaunch({ url: '/pages/community/index' })
}
</script>

<style lang="scss">
@import '../../uni.scss';

.page-boards {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 84px);
  padding-bottom: 80px;
}

.boards-hero {
  &__bezel {
    @include cf-bezel-outer('lg');
  }

  &__inner {
    @include cf-bezel-inner('lg');
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 22px 20px;
  }

  &__eyebrow {
    font-size: 10px;
    letter-spacing: 0.14em;
    font-weight: 600;
    color: var(--cf-clay);
  }

  &__title {
    @include cf-serif;
    font-size: 26px;
    line-height: 1.3;
    color: var(--cf-ink);
  }

  &__desc {
    font-size: 12px;
    line-height: 1.7;
    color: var(--cf-ink-2);
  }

  &__meta {
    margin-top: 4px;
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}

.boards-body {
  margin-top: 20px;
}

.boards-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 10px;

  &__eyebrow {
    font-size: 10px;
    letter-spacing: 0.14em;
    font-weight: 600;
    color: var(--cf-clay);
  }

  &__count {
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}

.boards-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 15px 16px;
  margin-bottom: 10px;
  border: 1px solid var(--cf-hairline);
  border-radius: 18px;
  background: var(--cf-surface);
  box-shadow: 0 14px 28px -26px rgba(72, 46, 24, 0.36);

  &__icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: 13px;
    background: var(--cf-clay-tint);
    flex-shrink: 0;
  }

  &__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  &__title-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__name {
    @include cf-serif;
    font-size: 17px;
    line-height: 1.3;
    color: var(--cf-ink);
  }

  &__count {
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__desc {
    font-size: 12px;
    line-height: 1.6;
    color: var(--cf-ink-2);
    @include cf-ellipsis(2);
  }
}

.boards-foot {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 44px;
  margin-top: 8px;
  border-radius: 999px;
  border: 1px solid var(--cf-hairline);
  background: var(--cf-surface-soft);
  color: var(--cf-ink-2);
  font-size: 13px;
}

.boards-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 60px 0;
  font-size: 13px;
  color: var(--cf-ink-3);

  &__btn {
    padding: 8px 18px;
    border-radius: 999px;
    border: 1px solid var(--cf-hairline);
    background: var(--cf-surface);
    color: var(--cf-clay);
    font-size: 12px;
  }
}
</style>
