<template>
  <view class="cf-tabbar-wrap">
    <view class="cf-tabbar">
      <view class="cf-tabbar__inner">
        <view
          v-for="item in items"
          :key="item.key"
          class="cf-tabbar__item"
          :class="{ 'is-active': item.key === active, 'is-pulse': item.key === 'messages' && pulsing }"
          @click="go(item)"
        >
          <view class="cf-tabbar__icon">
            <cf-icon :name="item.icon" :size="20" :stroke-width="1.5" />
            <view
              v-if="item.key === 'messages' && totalUnreadCount > 0"
              class="cf-tabbar__badge"
              :class="{ 'is-bump': bumping }"
            >
              <text class="cf-tabbar__badge-text cf-num">{{ badgeText }}</text>
            </view>
          </view>
          <text class="cf-tabbar__label">{{ item.label }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import CfIcon from '../cf-icon/cf-icon.vue'
import {
  pulseTick,
  totalUnreadCount
} from '../../utils/realtime.js'

const props = defineProps({
  active: { type: String, default: 'home' }
})

const items = [
  { key: 'home', label: '首页', icon: 'home', url: '/pages/index/index' },
  { key: 'community', label: '社区', icon: 'chat', url: '/pages/community/index' },
  { key: 'messages', label: '消息', icon: 'bell', url: '/pages/messages/index' },
  { key: 'profile', label: '我的', icon: 'user', url: '/pages/profile/index' }
]

const animatedCount = ref(Number(totalUnreadCount.value || 0))
const bumping = ref(false)
const pulsing = ref(false)
let tweenTimer = null
let bumpTimer = null
let pulseTimer = null

const badgeText = computed(() => {
  if (Number(totalUnreadCount.value || 0) > 99) return '99+'
  return String(Math.max(0, animatedCount.value))
})

watch(totalUnreadCount, (next, prev) => {
  const target = Number(next || 0)
  const start = Number(prev || 0)
  if (target === start) return
  bumping.value = true
  if (bumpTimer) clearTimeout(bumpTimer)
  bumpTimer = setTimeout(() => {
    bumping.value = false
  }, 460)
  if (tweenTimer) clearInterval(tweenTimer)
  if (target > 99) {
    animatedCount.value = target
    return
  }
  const from = Math.min(Math.max(0, Number(animatedCount.value || 0)), 99)
  const delta = target - from
  const steps = 12
  let step = 0
  animatedCount.value = from
  tweenTimer = setInterval(() => {
    step += 1
    const progress = Math.min(1, step / steps)
    const eased = 1 - Math.pow(1 - progress, 3)
    animatedCount.value = Math.round(from + delta * eased)
    if (progress >= 1) {
      clearInterval(tweenTimer)
      tweenTimer = null
      animatedCount.value = target
    }
  }, 28)
})

watch(pulseTick, () => {
  pulsing.value = true
  if (pulseTimer) clearTimeout(pulseTimer)
  pulseTimer = setTimeout(() => {
    pulsing.value = false
  }, 920)
})

function go(item) {
  if (item.key === props.active) return
  uni.reLaunch({ url: item.url })
}
</script>

<style lang="scss">
@import '../../uni.scss';

.cf-tabbar-wrap {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 760;
  display: flex;
  justify-content: center;
  padding: 0 16px calc(12px + env(safe-area-inset-bottom));
  pointer-events: none;
}

.cf-tabbar {
  pointer-events: auto;
  width: min(520px, 100%);
  padding: 6px;
  border-radius: $cf-radius-pill;
  background: rgba(239, 231, 216, 0.72);
  border: 1px solid $cf-hairline;
  box-shadow: $cf-shadow-island;
  -webkit-backdrop-filter: blur(18px) saturate(1.4);
  backdrop-filter: blur(18px) saturate(1.4);

  &__inner {
    display: flex;
    align-items: stretch;
    justify-content: space-between;
    gap: 4px;
    padding: 4px;
    border-radius: $cf-radius-pill;
    background: rgba(255, 253, 248, 0.94);
    box-shadow: $cf-shadow-inner;
  }

  &__item {
    position: relative;
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-height: 50px;
    border-radius: $cf-radius-pill;
    color: var(--cf-ink-3);
    transition: color 0.24s ease, background-color 0.24s ease, transform 0.32s $cf-ease-out;

    &.is-active {
      color: var(--cf-clay);
      background: var(--cf-clay-tint);
    }

    &:active {
      transform: scale(0.97);
    }
  }

  &__icon {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 22px;
  }

  &__label {
    font-size: 11px;
    line-height: 1;
    letter-spacing: 0.04em;
    color: inherit;
  }

  &__item.is-active &__label {
    font-weight: 600;
  }

  &__badge {
    position: absolute;
    top: -5px;
    left: 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 17px;
    height: 17px;
    padding: 0 4px;
    border-radius: 9px;
    background: var(--cf-clay);
    color: #fff8f0;
    border: 1.5px solid #fffdf8;
    box-shadow: 0 4px 10px -4px rgba(181, 70, 44, 0.65);
    transition: transform 0.32s $cf-ease-spring;

    &.is-bump {
      transform: scale(1.14);
    }
  }

  &__badge-text {
    font-size: 10px;
    font-weight: 600;
    line-height: 1;
    color: #fff8f0;
  }

  &__item.is-pulse &__icon {
    animation: cf-tab-pulse 0.86s $cf-ease-out;
  }
}

@keyframes cf-tab-pulse {
  0% {
    transform: rotate(0deg) scale(1);
  }
  20% {
    transform: rotate(-9deg) scale(1.06);
  }
  42% {
    transform: rotate(7deg) scale(1.04);
  }
  64% {
    transform: rotate(-4deg) scale(1.02);
  }
  100% {
    transform: rotate(0deg) scale(1);
  }
}

.cf-tabbar-space {
  height: calc(78px + env(safe-area-inset-bottom));
}
</style>
