<template>
  <view class="pc-nav">
    <view class="pc-nav__brand" @click="goHome">
      <text class="pc-nav__eyebrow">CAMPUS EATS</text>
      <text class="pc-nav__title">校园食集</text>
    </view>
    <view
      v-for="item in items"
      :key="item.key"
      class="pc-nav__item"
      :class="{ 'is-active': active === item.key }"
      @click="onSelect(item.key)"
    >
      <cf-icon :name="item.icon" :size="16" />
      <text>{{ item.label }}</text>
    </view>
    <view class="pc-nav__foot">
      <text class="pc-nav__foot-link" @click="toMobile">切换到手机版</text>
      <text v-if="loggedIn" class="pc-nav__foot-user">{{ nickname || '我的账号' }}</text>
      <text v-else class="pc-nav__foot-link" @click="login">登录</text>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import CfIcon from '../cf-icon/cf-icon.vue'
import { isLoggedIn, currentUser } from '../../utils/auth.js'
import { goMobile } from '../../utils/layout-mode.js'

const props = defineProps({
  active: { type: String, default: 'home' }
})

const items = [
  { key: 'home', label: '首页', icon: 'home' },
  { key: 'community', label: '社区', icon: 'chat' },
  { key: 'rankings', label: '榜单', icon: 'spark' },
  { key: 'favorites', label: '收藏', icon: 'heart' },
  { key: 'messages', label: '消息', icon: 'bell' },
  { key: 'my-ratings', label: '我的评价', icon: 'star' }
]

const loggedIn = computed(() => isLoggedIn())
const nickname = computed(() => (currentUser() && currentUser().nickname) || '')

const routes = {
  home: '/pages/pc/index',
  community: '/pages/pc/community',
  rankings: '/pages/pc/rankings',
  favorites: '/pages/pc/favorites',
  messages: '/pages/pc/messages',
  'my-ratings': '/pages/pc/my-ratings'
}

function onSelect(key) {
  if (key === props.active) return
  const url = routes[key]
  if (!url) return
  if (key === 'home') {
    uni.reLaunch({ url })
    return
  }
  uni.redirectTo({ url })
}

function goHome() {
  uni.reLaunch({ url: '/pages/pc/index' })
}

function login() {
  uni.navigateTo({ url: '/pages/login/index?from=pc' })
}

function toMobile() {
  goMobile()
}
</script>

<style lang="scss">
@import '../../uni.scss';

.pc-nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 18px 12px;
  border-radius: 20px;
  background: var(--cf-surface);
  border: 1px solid rgba(42, 36, 32, 0.08);
  height: fit-content;
  position: sticky;
  top: 20px;

  &__brand {
    padding: 0 10px 14px;
    cursor: pointer;
  }

  &__eyebrow {
    display: block;
    font-size: 9px;
    letter-spacing: 0.18em;
    color: var(--cf-ink-3);
  }

  &__title {
    display: block;
    margin-top: 2px;
    @include cf-serif;
    font-size: 17px;
    color: var(--cf-ink);
  }

  &__item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 12px;
    font-size: 13px;
    color: var(--cf-ink-2);
    cursor: pointer;

    &.is-active {
      background: rgba(181, 70, 44, 0.1);
      color: var(--cf-terracotta);
    }
  }

  &__foot {
    margin-top: 14px;
    padding: 12px 10px 0;
    border-top: 1px solid rgba(42, 36, 32, 0.08);
  }

  &__foot-link {
    display: block;
    font-size: 12px;
    color: var(--cf-ink-3);
    cursor: pointer;
  }

  &__foot-user {
    display: block;
    margin-top: 8px;
    font-size: 12px;
    color: var(--cf-olive);
    @include cf-ellipsis;
  }
}
</style>
