<template>
  <view class="shop-card" :class="[`is-${variant}`]" @click="onTap">
    <view class="shop-card__bezel">
      <view class="shop-card__inner">
        <!-- 头部：分类 + 收藏 -->
        <view class="shop-card__head">
          <view class="shop-card__cat">
            <text class="shop-card__cat-text">{{ shop.category }}</text>
          </view>
          <view class="shop-card__fav" :class="{ 'is-active': shop.isFavorite }" @click.stop="onFavorite">
            <cf-icon
              name="heart"
              :size="18"
              :color="shop.isFavorite ? 'var(--cf-clay)' : 'var(--cf-ink-3)'"
            />
          </view>
        </view>

        <!-- 标题 -->
        <text class="shop-card__name">{{ shop.name }}</text>

        <!-- 重点大卡：展示简介 -->
        <text v-if="variant === 'feature' && shop.description" class="shop-card__desc">
          {{ shop.description }}
        </text>

        <!-- 数据行：位置 / 评分 / 人均 -->
        <view class="shop-card__meta">
          <view class="shop-card__meta-item">
            <cf-icon name="pin" :size="15" color="var(--cf-ink-3)" />
            <text class="shop-card__location">{{ shop.location }}</text>
          </view>
          <view class="shop-card__meta-item">
            <cf-icon name="star" :size="15" color="var(--cf-amber)" />
            <text class="shop-card__rating cf-num">{{ ratingText }}</text>
          </view>
          <view class="shop-card__meta-item">
            <text class="shop-card__price cf-num">{{ priceText }}</text>
            <text v-if="hasPrice" class="shop-card__unit">人均</text>
          </view>
        </view>

        <!-- 推荐菜 -->
        <view v-if="dishes.length" class="shop-card__dishes">
          <view v-for="(dish, idx) in dishes" :key="idx" class="shop-card__dish">
            <text>{{ dish }}</text>
          </view>
          <text v-if="overflow > 0" class="shop-card__more cf-num">+{{ overflow }}</text>
        </view>

        <!-- 重点大卡：标签 + 营业时间 -->
        <view v-if="variant === 'feature'" class="shop-card__foot">
          <view v-if="shop.tags && shop.tags.length" class="shop-card__tags">
            <view v-for="(tag, idx) in shop.tags.slice(0, 3)" :key="idx" class="shop-card__tag">
              <text># {{ tag }}</text>
            </view>
          </view>
          <view v-if="shop.businessHours" class="shop-card__hours">
            <cf-icon name="clock" :size="14" color="var(--cf-ink-3)" />
            <text class="cf-num">{{ shop.businessHours }}</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import CfIcon from '../cf-icon/cf-icon.vue'
import { formatShopRating } from '../../utils/format.js'

const props = defineProps({
  shop: { type: Object, required: true },
  variant: { type: String, default: 'default' } // feature | default
})

const emit = defineEmits(['select', 'favorite-change'])

const ratingText = computed(() => formatShopRating(props.shop))
/** 人均：0 或缺失显示「暂无人均」 */
const hasPrice = computed(() => {
  const price = Number(props.shop && props.shop.price)
  return Number.isFinite(price) && price > 0
})
const priceText = computed(() => {
  const price = Number(props.shop && props.shop.price)
  return hasPrice.value ? `¥${price.toFixed(2)}` : '暂无人均'
})
const maxDishes = computed(() => (props.variant === 'feature' ? 4 : 2))
const dishes = computed(() => (props.shop.recommendedDishes || []).slice(0, maxDishes.value))
const overflow = computed(() =>
  Math.max(0, (props.shop.recommendedDishes || []).length - maxDishes.value)
)

function onTap() {
  emit('select', props.shop.id)
}

function onFavorite() {
  emit('favorite-change', props.shop.id)
}
</script>

<style lang="scss">
@import '../../uni.scss';

.shop-card {
  display: block;

  /* 外层：浅底细描边大圆角 */
  &__bezel {
    @include cf-bezel-outer('sm');
    transition: transform 0.4s $cf-ease-out, background-color 0.3s ease;
  }

  /* 内层：主卡片同心圆角 + 柔和阴影 */
  &__inner {
    @include cf-bezel-inner('sm');
    padding: 18px;
  }

  &.is-feature &__bezel {
    @include cf-bezel-outer('lg');
  }

  &.is-feature &__inner {
    @include cf-bezel-inner('lg');
    padding: 26px 24px 24px;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }

  &__cat {
    display: inline-flex;
    align-items: center;
    height: 24px;
    padding: 0 10px;
    border-radius: $cf-radius-pill;
    background: var(--cf-olive-tint);
  }

  &__cat-text {
    font-size: 11px;
    letter-spacing: 0.08em;
    color: var(--cf-olive);
  }

  &__fav {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    margin: -8px -8px -8px 0;
    border-radius: 50%;
    transition: background-color 0.22s ease, transform 0.3s $cf-ease-spring;

    &:active {
      transform: scale(0.88);
      background: var(--cf-clay-tint);
    }

    &.is-active {
      background: var(--cf-clay-tint);
    }
  }

  &__name {
    display: block;
    @include cf-serif;
    font-size: 19px;
    line-height: 1.4;
    color: var(--cf-ink);
    @include cf-ellipsis(1);
  }

  &.is-feature &__name {
    font-size: 28px;
    line-height: 1.26;
    letter-spacing: -0.01em;
    @include cf-ellipsis(2);
  }

  &__desc {
    display: block;
    margin-top: 10px;
    font-size: 14px;
    line-height: 1.75;
    color: var(--cf-ink-2);
    @include cf-ellipsis(2);
  }

  &__meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 16px;
    margin-top: 14px;
  }

  &__meta-item {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 13px;
    color: var(--cf-ink-2);
  }

  &__location {
    color: var(--cf-ink-2);
    max-width: 150px;
    @include cf-ellipsis(1);
  }

  &.is-feature &__location {
    max-width: 260px;
  }

  &__rating {
    font-weight: 500;
    color: var(--cf-ink);
  }

  &__price {
    font-size: 15px;
    font-weight: 500;
    color: var(--cf-clay);
  }

  &.is-feature &__price {
    font-size: 18px;
  }

  &__unit {
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__dishes {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 14px;
  }

  &__dish {
    display: inline-flex;
    align-items: center;
    height: 26px;
    padding: 0 11px;
    border-radius: $cf-radius-pill;
    background: var(--cf-paper-deep);
    font-size: 12px;
    color: var(--cf-ink-2);
  }

  &__more {
    font-size: 12px;
    color: var(--cf-ink-3);
    padding-left: 2px;
  }

  &__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 16px;
    margin-top: 18px;
    padding-top: 16px;
    border-top: 1px solid var(--cf-hairline);
  }

  &__tags {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
  }

  &__tag {
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__hours {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &:active &__bezel {
    transform: scale(0.988);
  }

  @media (hover: hover) {
    &:hover &__bezel {
      background: var(--cf-clay-tint);
      transform: translateY(-2px);
    }
  }
}
</style>
