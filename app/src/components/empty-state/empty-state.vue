<template>
  <view class="empty-state">
    <view class="empty-state__bezel">
      <view class="empty-state__inner">
        <view class="empty-state__mark">
          <cf-icon :name="icon" :size="28" color="var(--cf-ink-3)" />
        </view>
        <text class="empty-state__title">{{ title }}</text>
        <text v-if="description" class="empty-state__desc">{{ description }}</text>
        <view v-if="actionText" class="empty-state__action">
          <cf-button :label="actionText" icon="plus" variant="primary" size="md" @tap="emit('action')" />
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import CfIcon from '../cf-icon/cf-icon.vue'
import CfButton from '../cf-button/cf-button.vue'

defineProps({
  icon: { type: String, default: 'bowl' },
  title: { type: String, default: '暂无数据' },
  description: { type: String, default: '' },
  actionText: { type: String, default: '' }
})
const emit = defineEmits(['action'])
</script>

<style lang="scss">
@import '../../uni.scss';

.empty-state {
  &__bezel {
    @include cf-bezel-outer('lg');
  }

  &__inner {
    @include cf-bezel-inner('lg');
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    padding: 48px 28px 44px;
  }

  &__mark {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 64px;
    height: 64px;
    margin-bottom: 20px;
    border-radius: 50%;
    background: var(--cf-paper-deep);
  }

  &__title {
    @include cf-serif;
    font-size: 20px;
    color: var(--cf-ink);
  }

  &__desc {
    max-width: 320px;
    margin-top: 10px;
    font-size: 14px;
    line-height: 1.75;
    color: var(--cf-ink-3);
  }

  &__action {
    margin-top: 24px;
  }
}
</style>
