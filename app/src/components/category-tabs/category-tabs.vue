<template>
  <scroll-view class="category-tabs" scroll-x :show-scrollbar="false">
    <view class="category-tabs__inner">
      <view
        v-for="item in options"
        :key="item"
        class="category-tabs__item"
        :class="{ 'is-active': item === current }"
        @click="emit('change', item)"
      >
        <text class="category-tabs__label">{{ item }}</text>
      </view>
    </view>
  </scroll-view>
</template>

<script setup>
defineProps({
  options: { type: Array, required: true },
  current: { type: String, default: '全部' }
})
const emit = defineEmits(['change'])
</script>

<style lang="scss">
@import '../../uni.scss';

.category-tabs {
  width: 100%;
  white-space: nowrap;

  &__inner {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
    border-radius: $cf-radius-pill;
    background: var(--cf-paper-deep);
    border: 1px solid var(--cf-hairline);
  }

  &__item {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    height: 36px;
    padding: 0 16px;
    border-radius: $cf-radius-pill;
    font-size: 14px;
    white-space: nowrap;
    color: var(--cf-ink-2);
    transition: background-color 0.26s ease, color 0.26s ease, transform 0.28s $cf-ease-out;

    &.is-active {
      background: var(--cf-surface);
      color: var(--cf-ink);
      font-weight: 500;
      box-shadow: 0 8px 18px -12px rgba(72, 46, 24, 0.5);
    }

    &:active {
      transform: scale(0.96);
    }
  }

  &__label {
    color: inherit;
    font-size: inherit;
  }
}
</style>
