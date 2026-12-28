<template>
  <view class="cf-island" :class="{ 'is-open': open, 'has-back': back }">
    <view class="cf-island__bar">
      <!-- 返回按钮（详情 / 编辑页） -->
      <view v-if="back" class="cf-island__icon-btn" @click="goBack">
        <cf-icon name="arrowLeft" :size="18" />
      </view>

      <!-- 品牌 -->
      <view class="cf-island__brand" @click="go('home')">
        <view class="cf-island__mark">
          <cf-icon name="bowl" :size="18" />
        </view>
        <text class="cf-island__name">校园食集</text>
      </view>

      <!-- 桌面端内联导航 -->
      <view class="cf-island__links">
        <view
          v-for="item in items"
          :key="item.key"
          class="cf-island__link"
          :class="{ 'is-active': item.key === active }"
          @click="go(item.key)"
        >
          <text>{{ item.label }}</text>
        </view>
      </view>

      <!-- 手机端汉堡按钮：点击后流畅变形为 X -->
      <view
        class="cf-island__burger"
        :class="{ 'is-open': open }"
        role="button"
        :aria-label="open ? '关闭菜单' : '打开菜单'"
        @click="toggle"
      >
        <view class="cf-island__burger-line" />
        <view class="cf-island__burger-line" />
      </view>
    </view>

    <!-- 全屏毛玻璃菜单：错落入场 -->
    <view class="cf-menu" :class="{ 'is-open': open }" @click.self="close">
      <view class="cf-menu__panel">
        <text class="cf-eyebrow cf-menu__eyebrow">CAMPUS EATS</text>

        <view
          v-for="(item, index) in items"
          :key="item.key"
          class="cf-menu__item"
          :class="{ 'is-active': item.key === active }"
          :style="{ '--stagger': `${index * 70}ms` }"
          @click="go(item.key)"
        >
          <text class="cf-menu__index cf-num">0{{ index + 1 }}</text>
          <text class="cf-menu__label">{{ item.label }}</text>
          <view class="cf-menu__arrow">
            <cf-icon name="arrowUpRight" :size="20" />
          </view>
        </view>

        <view class="cf-menu__footer" :style="{ '--stagger': `${items.length * 70}ms` }">
          <text class="cf-menu__note">线上数据 · 离线缓存 · {{ version }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import CfIcon from '../cf-icon/cf-icon.vue'
import { APP_VERSION } from '../../utils/constants.js'

/**
 * 悬浮导航栏（Fluid Island）：
 * 顶部居中悬浮毛玻璃胶囊条，非通栏吸顶；
 * 手机端汉堡图标点击后变形为 X，展开全屏毛玻璃菜单并错落入场。
 */
const props = defineProps({
  active: { type: String, default: 'home' },
  back: { type: Boolean, default: false }
})

const open = ref(false)
const version = APP_VERSION

const items = [
  { key: 'home', label: '首页' },
  { key: 'rankings', label: '榜单' },
  { key: 'community', label: '社区' },
  { key: 'votes', label: '投票' },
  { key: 'favorite', label: '收藏' },
  { key: 'profile', label: '我的' },
  { key: 'settings', label: '设置' }
]

const ROUTES = {
  home: '/pages/index/index',
  rankings: '/pages/rankings/index',
  community: '/pages/community/index',
  votes: '/pages/votes/index',
  favorite: '/pages/favorite/favorite',
  profile: '/pages/profile/index',
  settings: '/pages/settings/settings'
}

function toggle() {
  open.value = !open.value
}

function close() {
  open.value = false
}

function go(key) {
  close()
  if (key === props.active) return
  uni.reLaunch({ url: ROUTES[key] })
}

function goBack() {
  close()
  const pages = getCurrentPages()
  if (pages.length > 1) {
    uni.navigateBack()
  } else {
    uni.reLaunch({ url: ROUTES.home })
  }
}
</script>

<style lang="scss">
@import '../../uni.scss';

.cf-island {
  position: fixed;
  top: calc(var(--status-bar-height, 0px) + 14px);
  left: 0;
  right: 0;
  z-index: 800;
  display: flex;
  justify-content: center;
  pointer-events: none;

  &__bar {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: calc(100vw - 32px);
    height: 52px;
    padding: 0 6px 0 8px;
    border-radius: $cf-radius-pill;
    background: rgba(255, 253, 248, 0.72);
    border: 1px solid rgba(42, 36, 32, 0.08);
    box-shadow: $cf-shadow-island;
    -webkit-backdrop-filter: blur(20px) saturate(1.5);
    backdrop-filter: blur(20px) saturate(1.5);
    transition: background-color 0.3s ease, box-shadow 0.3s ease;
  }

  &.has-back &__bar {
    padding-left: 6px;
  }

  &__icon-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    color: var(--cf-ink);
    transition: background-color 0.22s ease, transform 0.28s $cf-ease-out;

    &:active {
      background: var(--cf-paper-deep);
      transform: scale(0.94);
    }
  }

  &__brand {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 40px;
    padding: 0 12px 0 6px;
    border-radius: $cf-radius-pill;
    transition: background-color 0.22s ease;

    &:active {
      background: var(--cf-paper-deep);
    }
  }

  &__mark {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    background: var(--cf-clay-tint);
    color: var(--cf-clay);
  }

  &__name {
    @include cf-serif;
    font-size: 15px;
    color: var(--cf-ink);
    white-space: nowrap;
  }

  &__links {
    display: none;
    align-items: center;
    gap: 2px;
    margin-left: 10px;
  }

  &__link {
    display: flex;
    align-items: center;
    height: 34px;
    padding: 0 14px;
    border-radius: $cf-radius-pill;
    font-size: 14px;
    color: var(--cf-ink-2);
    transition: color 0.22s ease, background-color 0.22s ease;

    &.is-active {
      color: var(--cf-ink);
      background: var(--cf-paper-deep);
    }

    @media (hover: hover) {
      &:hover {
        color: var(--cf-ink);
      }
    }
  }

  /* 汉堡：两条细线，展开时旋转为 X */
  &__burger {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    transition: background-color 0.22s ease;

    &:active {
      background: var(--cf-paper-deep);
    }
  }

  &__burger-line {
    width: 18px;
    height: 1.5px;
    border-radius: 2px;
    background: var(--cf-ink);
    transition: transform 0.46s $cf-ease-spring, opacity 0.24s ease;
    transform-origin: center;
  }

  &__burger.is-open {
    .cf-island__burger-line:first-child {
      transform: translateY(3.75px) rotate(45deg);
    }

    .cf-island__burger-line:last-child {
      transform: translateY(-3.75px) rotate(-45deg);
    }
  }

  /* ── 全屏毛玻璃菜单 ───────────────────────────────────── */
  .cf-menu {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: -1;
    pointer-events: none;
    opacity: 0;
    background: rgba(246, 241, 231, 0.62);
    -webkit-backdrop-filter: blur(28px) saturate(1.6);
    backdrop-filter: blur(28px) saturate(1.6);
    transition: opacity 0.42s $cf-ease-out;

    &.is-open {
      opacity: 1;
      pointer-events: auto;
    }

    &__panel {
      display: flex;
      flex-direction: column;
      width: 100%;
      max-width: 560px;
      height: 100%;
      margin: 0 auto;
      padding: calc(var(--status-bar-height, 0px) + 108px) 28px 40px;
    }

    &__eyebrow {
      margin-bottom: 20px;
    }

    &__item {
      display: flex;
      align-items: baseline;
      gap: 16px;
      padding: 18px 4px;
      border-bottom: 1px solid var(--cf-hairline);
      opacity: 0;
      transform: translateY(26px);
      transition: opacity 0.6s $cf-ease-out, transform 0.7s $cf-ease-out;
      transition-delay: var(--stagger, 0ms);
    }

    &.is-open .cf-menu__item {
      opacity: 1;
      transform: translateY(0);
    }

    &__index {
      font-size: 12px;
      color: var(--cf-ink-3);
      letter-spacing: 0.12em;
    }

    &__label {
      @include cf-serif;
      flex: 1;
      font-size: 32px;
      line-height: 1.2;
      color: var(--cf-ink);
    }

    &__item.is-active &__label {
      color: var(--cf-clay);
    }

    &__arrow {
      color: var(--cf-ink-3);
      transition: transform 0.4s $cf-ease-spring, color 0.22s ease;
    }

    &__item:active &__arrow {
      transform: translate(3px, -3px);
      color: var(--cf-clay);
    }

    &__footer {
      margin-top: auto;
      opacity: 0;
      transform: translateY(26px);
      transition: opacity 0.6s $cf-ease-out, transform 0.7s $cf-ease-out;
      transition-delay: var(--stagger, 0ms);
    }

    &.is-open .cf-menu__footer {
      opacity: 1;
      transform: translateY(0);
    }

    &__note {
      display: block;
      margin-top: 16px;
      font-size: 12px;
      color: var(--cf-ink-3);
      @include cf-num;
    }
  }

  &.is-open &__bar {
    background: rgba(255, 253, 248, 0.9);
  }

  /* ── 桌面端：胶囊内展开内联导航 ───────────────────────── */
  @media (min-width: 768px) {
    &__bar {
      gap: 8px;
      height: 56px;
      padding: 0 8px 0 10px;
    }

    &__links {
      display: flex;
    }

    &__burger {
      display: none;
    }

    .cf-menu {
      display: none;
    }
  }
}
</style>
