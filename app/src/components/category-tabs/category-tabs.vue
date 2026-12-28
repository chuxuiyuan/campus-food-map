<template>
  <scroll-view
    class="category-tabs"
    scroll-x
    :show-scrollbar="false"
    :scroll-into-view="scrollIntoView"
    :scroll-with-animation="true"
  >
    <view class="category-tabs__inner">
      <view
        v-for="(item, index) in options"
        :id="`cf-cat-${index}`"
        :key="item"
        class="category-tabs__item"
        :class="{ 'is-active': item === current }"
        @click="handleChange(item, index)"
      >
        <text class="category-tabs__label">{{ item }}</text>
      </view>
    </view>
  </scroll-view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  options: { type: Array, required: true },
  current: { type: String, default: '全部' }
})
const emit = defineEmits(['change'])

/**
 * 选中项自动滚动到可视区域：
 * scroll-into-view 需要元素 id（不能以数字开头），这里按顺序生成 cf-cat-{index}。
 */
const scrollIntoView = ref('')
const activeIndex = computed(() => props.options.indexOf(props.current))

watch(
  activeIndex,
  (index) => {
    if (index >= 0) scrollIntoView.value = `cf-cat-${index}`
  },
  { immediate: true }
)

function handleChange(item, index) {
  if (item === props.current) {
    // 再次点击当前项：确保它滚动到可视区域
    scrollIntoView.value = ''
    scrollIntoView.value = `cf-cat-${index}`
    return
  }
  emit('change', item)
}
</script>

<style lang="scss">
@import '../../uni.scss';

/**
 * 分类横向滚动栏
 * - scroll-view 横向滚动，内部 inline-flex 自适应内容宽度（不设固定宽度）
 * - 每个分类项独立渲染，未选中项透明背景，选中项独立胶囊背景
 * - 不使用「整条列表共用大圆角底色」，避免滑动时出现背景断层
 */
.category-tabs {
  width: 100%;
  white-space: nowrap;
  /* 抵消父级 .cf-container 的左右内边距，让滚动可视区更宽；
     内容左右留白由 __inner 的 padding 负责，保证首尾文字不被裁切 */
  margin: 0 -$cf-space-5;

  &__inner {
    display: inline-flex;
    align-items: center;
    /* scroll-view 内容容器为 flex 布局，子项需禁止收缩才能撑出可滚动宽度 */
    flex-shrink: 0;
    /* 不设固定宽度 / 不设共用背景与外框 */
    padding: 4rpx $cf-space-5;
  }

  &__item {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    box-sizing: border-box;
    height: 64rpx;
    max-width: 220rpx;
    padding: 16rpx 28rpx;
    margin-right: 16rpx;
    border-radius: 999rpx;
    background: transparent;
    border: 1px solid transparent;
    font-size: 26rpx;
    white-space: nowrap;
    color: var(--cf-ink-2);
    transition: background-color 0.26s ease, color 0.26s ease, transform 0.28s $cf-ease-out;

    &.is-active {
      /* 选中项独立胶囊背景，只包裹当前分类 */
      background: var(--cf-clay-tint);
      border-color: var(--cf-clay-tint-deep);
      color: var(--cf-clay);
      font-weight: 500;
      box-shadow: 0 8px 18px -12px rgba(72, 46, 24, 0.5);
    }

    &:active {
      transform: scale(0.96);
    }
  }

  &__label {
    display: block;
    color: inherit;
    font-size: inherit;
    font-weight: inherit;
    /* 长分类名称使用省略号，不直接裁切 */
    max-width: 160rpx;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

@media (min-width: 768px) {
  .category-tabs {
    margin: 0 -$cf-space-10;

    &__inner {
      padding: 4rpx $cf-space-10;
    }
  }
}
</style>
