<template>
  <view class="cf-image" :class="{ 'is-loaded': loaded, 'is-failed': failed }">
    <view v-if="!loaded && !failed" class="cf-image__ph">
      <cf-icon name="image" :size="18" color="var(--cf-ink-4)" />
    </view>

    <view v-if="failed" class="cf-image__err">
      <cf-icon name="image" :size="16" color="var(--cf-ink-4)" />
      <text class="cf-image__err-text">图片加载失败</text>
    </view>

    <!-- #ifdef H5 -->
    <img
      v-if="!failed"
      class="cf-image__el"
      :src="currentSrc"
      :loading="lazy ? 'lazy' : 'eager'"
      decoding="async"
      @load="onLoad"
      @error="onError"
      @click="onClick"
    />
    <!-- #endif -->

    <!-- #ifndef H5 -->
    <image
      v-if="!failed"
      class="cf-image__el"
      :src="currentSrc"
      :mode="mode"
      :lazy-load="lazy"
      @load="onLoad"
      @error="onError"
      @click="onClick"
    />
    <!-- #endif -->
  </view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import CfIcon from '../cf-icon/cf-icon.vue'
import { resolveImageUrl, thumbUrlOf } from '../../utils/storage.js'

/**
 * 通用图片：列表默认用缩略图 + 懒加载 + 占位/失败提示，点击再加载原图预览。
 * - src：原图地址（相对 /uploads/ 会自动补全）
 * - thumb：可选自定义缩略图地址，默认按 _v1 -> _v1_thumb 规则推导
 */
const props = defineProps({
  src: { type: String, default: '' },
  thumb: { type: String, default: '' },
  mode: { type: String, default: 'aspectFill' },
  lazy: { type: Boolean, default: true },
  preview: { type: Boolean, default: true },
  useThumb: { type: Boolean, default: true }
})

const loaded = ref(false)
const failed = ref(false)
const useOriginal = ref(false)
const retryTick = ref(0)

const originalSrc = computed(() => resolveImageUrl(props.src))
const thumbSrc = computed(() => {
  if (!props.useThumb) return originalSrc.value
  return props.thumb ? resolveImageUrl(props.thumb) : thumbUrlOf(props.src)
})
const currentSrc = computed(() => {
  const base = useOriginal.value || !thumbSrc.value ? originalSrc.value : thumbSrc.value
  if (!base) return ''
  return retryTick.value ? `${base}${base.includes('?') ? '&' : '?'}r=${retryTick.value}` : base
})

watch(
  () => [props.src, props.thumb],
  () => {
    loaded.value = false
    failed.value = false
    useOriginal.value = false
    retryTick.value = 0
  }
)

function onLoad() {
  loaded.value = true
  failed.value = false
}

function onError() {
  // 缩略图不可用时回退原图（旧图片没有缩略图）
  if (!useOriginal.value && thumbSrc.value && thumbSrc.value !== originalSrc.value) {
    useOriginal.value = true
    return
  }
  failed.value = true
}

function onClick(event) {
  if (!props.preview) return
  if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
  onPreview()
}

function onPreview() {
  if (!originalSrc.value) return
  uni.previewImage({ urls: [originalSrc.value], current: originalSrc.value })
}
</script>

<style lang="scss">
@import '../../uni.scss';

.cf-image {
  position: relative;
  overflow: hidden;
  background: var(--cf-paper-deep);

  &__ph,
  &__err {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    background: var(--cf-paper-deep);
  }

  &__err {
    flex-direction: column;
    text-align: center;
    padding: 0 6px;
  }

  &__err-text {
    font-size: 10px;
    line-height: 1.4;
    color: var(--cf-ink-4);
  }

  &__el {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    display: block;
    object-fit: cover;
    opacity: 0;
    transition: opacity 0.28s ease;
  }

  &.is-loaded &__el {
    opacity: 1;
  }
}
</style>
