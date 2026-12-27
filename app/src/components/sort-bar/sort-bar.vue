<template>
  <view class="sort-bar">
    <view class="sort-bar__options">
      <view
        v-for="opt in options"
        :key="opt.value"
        class="sort-bar__item"
        :class="{ 'is-active': opt.value === current }"
        @click="emit('change', opt.value)"
      >
        <text class="sort-bar__label">{{ opt.label }}</text>
        <view class="sort-bar__dot" />
      </view>
    </view>

    <cf-button label="今天吃什么" icon="shuffle" variant="primary" size="sm" @tap="emit('random')" />
  </view>
</template>

<script setup>
import CfButton from '../cf-button/cf-button.vue'

defineProps({
  options: { type: Array, required: true },
  current: { type: String, default: 'default' }
})
const emit = defineEmits(['change', 'random'])
</script>

<style lang="scss">
@import '../../uni.scss';

.sort-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;

  &__options {
    display: flex;
    align-items: center;
    gap: 18px;
    min-width: 0;
    flex: 1 1 auto;
  }

  &__item {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    flex-shrink: 0;
    gap: 5px;
    height: 36px;
    justify-content: center;
    font-size: 13px;
    white-space: nowrap;
    color: var(--cf-ink-3);
    transition: color 0.24s ease;

    &.is-active {
      color: var(--cf-ink);
      font-weight: 500;
    }

    &:active {
      color: var(--cf-clay);
    }
  }

  &__label {
    color: inherit;
    font-size: inherit;
    font-weight: inherit;
  }

  &__dot {
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--cf-clay);
    opacity: 0;
    transform: scale(0.4);
    transition: opacity 0.24s ease, transform 0.36s $cf-ease-spring;
  }

  &__item.is-active &__dot {
    opacity: 1;
    transform: scale(1);
  }
}
</style>
