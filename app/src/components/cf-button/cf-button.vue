<template>
  <view
    class="cf-btn"
    :class="[`is-${variant}`, `is-${size}`, { 'is-block': block, 'is-disabled': disabled }]"
    :hover-stay-time="60"
    @click="onTap"
  >
    <text class="cf-btn__label">{{ label }}</text>
    <view class="cf-btn__pod">
      <cf-icon :name="icon" :size="iconSize" :color="podIconColor" />
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import CfIcon from '../cf-icon/cf-icon.vue'

/**
 * 按钮内嵌图标（Button-in-Button）：
 * 大圆角药丸造型 + 右侧内嵌独立圆形图标底托；
 * 悬停时内部图标轻微位移缩放，点击时按钮轻度缩放反馈。
 */
const props = defineProps({
  label: { type: String, default: '' },
  icon: { type: String, default: 'arrowRight' },
  variant: { type: String, default: 'primary' }, // primary | olive | ghost | danger
  size: { type: String, default: 'md' }, // sm | md | lg
  block: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false }
})

const emit = defineEmits(['tap'])

const iconSize = computed(() => (props.size === 'lg' ? 20 : props.size === 'sm' ? 16 : 18))

const podIconColor = computed(() => {
  if (props.variant === 'ghost') return 'var(--cf-ink)'
  if (props.variant === 'danger') return 'var(--cf-danger)'
  return 'var(--cf-ink-on-dark)'
})

function onTap() {
  if (props.disabled) return
  emit('tap')
}
</script>

<style lang="scss">
@import '../../uni.scss';

.cf-btn {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  height: $cf-control-md;
  padding: 0 6px 0 20px;
  border-radius: $cf-radius-pill;
  background: var(--cf-surface);
  color: var(--cf-ink);
  font-family: var(--cf-font-sans);
  font-size: 14px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  transition: transform 0.28s $cf-ease-out, background-color 0.24s ease, box-shadow 0.28s ease;

  &__label {
    font-size: inherit;
    font-weight: inherit;
    color: inherit;
    letter-spacing: 0.01em;
  }

  /* 内嵌圆形图标底托 */
  &__pod {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: rgba(255, 248, 240, 0.16);
    transition: transform 0.42s $cf-ease-spring, background-color 0.24s ease;
  }

  &.is-sm {
    height: $cf-control-sm;
    padding: 0 4px 0 14px;
    gap: 10px;
    font-size: 13px;

    .cf-btn__pod {
      width: 24px;
      height: 24px;
    }
  }

  &.is-lg {
    height: $cf-control-lg;
    padding: 0 8px 0 26px;
    gap: 18px;
    font-size: 15px;

    .cf-btn__pod {
      width: 36px;
      height: 36px;
    }
  }

  &.is-primary {
    background: var(--cf-clay);
    color: var(--cf-ink-on-dark);
    box-shadow: 0 14px 28px -16px rgba(181, 70, 44, 0.72);

    &:active {
      background: var(--cf-clay-active);
    }
  }

  &.is-olive {
    background: var(--cf-olive);
    color: var(--cf-ink-on-dark);
    box-shadow: 0 14px 28px -16px rgba(95, 107, 58, 0.7);

    &:active {
      background: var(--cf-olive-hover);
    }
  }

  &.is-danger {
    background: var(--cf-danger-tint);
    color: var(--cf-danger);

    .cf-btn__pod {
      background: rgba(142, 42, 32, 0.1);
    }
  }

  &.is-ghost {
    background: transparent;
    color: var(--cf-ink);
    box-shadow: inset 0 0 0 1px var(--cf-hairline-strong);

    .cf-btn__pod {
      background: var(--cf-paper-deep);
    }

    &:active {
      background: var(--cf-paper-deep);
    }
  }

  &.is-block {
    display: flex;
    width: 100%;
  }

  &.is-disabled {
    opacity: 0.45;
    pointer-events: none;
  }

  &:active {
    transform: scale(0.975);
  }

  /* 悬停：内部图标轻微位移缩放（仅在支持悬停的指针设备生效） */
  @media (hover: hover) {
    &:hover .cf-btn__pod {
      transform: translateX(3px) scale(1.08);
    }

    &.is-primary:hover {
      background: var(--cf-clay-hover);
    }

    &.is-olive:hover {
      background: var(--cf-olive-hover);
    }

    &.is-ghost:hover .cf-btn__pod {
      background: var(--cf-clay-tint);
    }
  }
}
</style>
