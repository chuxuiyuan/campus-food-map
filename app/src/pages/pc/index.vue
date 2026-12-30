<template>
  <view class="pc">
    <view class="pc__frame">
      <view class="pc-top">
        <view class="pc-top__brand">
          <text class="pc-top__eyebrow">CAMPUS EATS</text>
          <text class="pc-top__title">校园食集</text>
        </view>
        <view class="pc-search">
          <cf-icon name="search" :size="16" color="var(--cf-ink-3)" />
          <input
            v-model="keyword"
            class="pc-search__input"
            type="text"
            placeholder="搜索店铺、窗口或菜品"
            confirm-type="search"
            @confirm="doSearch"
          />
          <view class="pc-search__btn" @click="doSearch">搜索</view>
        </view>
        <view class="pc-top__actions">
          <text class="pc-top__link" @click="toCommunity">社区</text>
          <text class="pc-top__link" @click="toMobile">切换到手机版</text>
          <text v-if="loggedIn" class="pc-top__user">{{ nickname || '我的账号' }}</text>
          <view v-else class="pc-top__login" @click="login">登录</view>
        </view>
      </view>

      <view class="pc-body">
        <view class="pc-left">
          <view
            v-for="item in navItems"
            :key="item.key"
            class="pc-nav"
            :class="{ 'is-active': item.key === 'home' }"
            @click="onNav(item.key)"
          >
            <cf-icon :name="item.icon" :size="16" />
            <text>{{ item.label }}</text>
          </view>
          <view class="pc-left__note">
            <text class="pc-left__note-title">高分店铺</text>
            <text class="pc-left__note-text">按学生评分排序，无有效评分不进榜。</text>
          </view>
        </view>

        <view class="pc-main">
          <view class="pc-block">
            <view class="pc-block__head">
              <view>
                <text class="pc-eyebrow">TOP RATED</text>
                <text class="pc-block__title">高分店铺</text>
              </view>
              <text class="pc-block__more" @click="toRankings">全部榜单</text>
            </view>

            <view v-if="loading" class="pc-empty">正在加载店铺…</view>
            <view v-else-if="!shopList.length" class="pc-empty">暂无店铺数据</view>
            <view v-else class="pc-shops">
              <view
                v-for="shop in shopList"
                :key="shop.id"
                class="pc-shop"
                @click="openShop(shop.id)"
              >
                <view class="pc-shop__head">
                  <text class="pc-shop__name">{{ shop.name }}</text>
                  <text class="pc-shop__score cf-num">{{ scoreText(shop) }}</text>
                </view>
                <text class="pc-shop__meta">{{ categoryText(shop) }} · {{ priceText(shop) }}</text>
                <text class="pc-shop__desc">{{ shop.description || shop.location || '暂无简介' }}</text>
              </view>
            </view>
          </view>

          <view v-if="keyword" class="pc-block">
            <view class="pc-block__head">
              <view>
                <text class="pc-eyebrow">SEARCH</text>
                <text class="pc-block__title">搜索「{{ keyword }}」</text>
              </view>
              <text class="pc-block__more" @click="clearSearch">清除</text>
            </view>
            <view v-if="!searchResults.length" class="pc-empty">没有匹配的店铺</view>
            <view v-else class="pc-shops">
              <view v-for="shop in searchResults" :key="shop.id" class="pc-shop" @click="openShop(shop.id)">
                <view class="pc-shop__head">
                  <text class="pc-shop__name">{{ shop.name }}</text>
                  <text class="pc-shop__score cf-num">{{ scoreText(shop) }}</text>
                </view>
                <text class="pc-shop__meta">{{ categoryText(shop) }} · {{ priceText(shop) }}</text>
              </view>
            </view>
          </view>

          <view class="pc-block">
            <view class="pc-block__head">
              <view>
                <text class="pc-eyebrow">COMMUNITY</text>
                <text class="pc-block__title">社区新鲜事</text>
              </view>
              <text class="pc-block__more" @click="toCommunity">进入社区</text>
            </view>
            <view v-if="!posts.length" class="pc-empty">暂无社区帖子</view>
            <view v-else class="pc-posts">
              <view v-for="post in posts" :key="post.id" class="pc-post" @click="openPost(post.id)">
                <text class="pc-post__title">{{ post.title }}</text>
                <text class="pc-post__meta">{{ post.authorName || post.author || '同学' }} · {{ boardName(post) }}</text>
              </view>
            </view>
          </view>
        </view>

        <view class="pc-right">
          <view class="pc-side">
            <text class="pc-side__title">当前选择</text>
            <text class="pc-side__text">电脑版 · 1200–1280 内容区</text>
            <view class="pc-side__action" @click="toMobile">切换到手机版</view>
          </view>
          <view class="pc-side">
            <text class="pc-side__title">快捷入口</text>
            <text class="pc-side__link" @click="toRankings">全部榜单</text>
            <text class="pc-side__link" @click="toCommunity">社区帖子</text>
            <text class="pc-side__link" @click="toCreate">发帖</text>
            <text class="pc-side__link" @click="toFavorites">我的收藏</text>
            <text class="pc-side__link" @click="toMessages">消息</text>
            <text class="pc-side__link" @click="toMyRatings">我的评价</text>
          </view>
          <view class="pc-side">
            <text class="pc-side__title">关于评分</text>
            <text class="pc-side__text">评分 1–5 整数，同一店铺每人一条有效评分；删除后恢复为暂无评分。</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import { fetchAllShops } from '../../api/shop.js'
import { fetchPosts } from '../../api/community-posts.js'
import { getShops } from '../../utils/storage.js'
import { isLoggedIn, currentUser } from '../../utils/auth.js'
import { goMobile, preferredLayout } from '../../utils/layout-mode.js'

const keyword = ref('')
const searchKeyword = ref('')
const shops = ref([])
const posts = ref([])
const loading = ref(false)
const loggedIn = ref(isLoggedIn())
const nickname = ref((currentUser() && currentUser().nickname) || '')

const navItems = [
  { key: 'home', label: '首页', icon: 'home' },
  { key: 'community', label: '社区', icon: 'chat' },
  { key: 'rankings', label: '榜单', icon: 'spark' },
  { key: 'favorites', label: '收藏', icon: 'heart' },
  { key: 'messages', label: '消息', icon: 'bell' },
  { key: 'my-ratings', label: '我的评价', icon: 'star' }
]

function normalizeScore(value) {
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? num : null
}

function scoreText(shop) {
  const score = normalizeScore(shop.rating)
  return score === null ? '暂无评分' : `${score.toFixed(1)} 分`
}

function categoryText(shop) {
  const category = shop && shop.category
  if (category && typeof category === 'object') return category.name || '校园餐饮'
  return category || shop.categoryName || '校园餐饮'
}

function priceText(shop) {
  const price = Number(shop.price)
  return price > 0 ? `人均 ¥${price.toFixed(2)}` : '暂无人均'
}

const shopList = computed(() => {
  return shops.value
    .filter((shop) => normalizeScore(shop.rating) !== null)
    .sort((a, b) => Number(b.rating) - Number(a.rating) || Number(b.ratingCount || 0) - Number(a.ratingCount || 0))
    .slice(0, 6)
})

const searchResults = computed(() => {
  const word = searchKeyword.value.trim().toLowerCase()
  if (!word) return []
  return shops.value
    .filter((shop) => `${shop.name} ${shop.category || ''} ${shop.description || ''}`.toLowerCase().includes(word))
    .slice(0, 8)
})

function doSearch() {
  searchKeyword.value = String(keyword.value || '').trim()
}

function clearSearch() {
  keyword.value = ''
  searchKeyword.value = ''
}

function boardName(post) {
  return post.boardName || (post.board && post.board.name) || '校园闲聊'
}

async function loadShops() {
  loading.value = true
  try {
    const data = await fetchAllShops()
    shops.value = Array.isArray(data && data.list) ? data.list : getShops()
  } catch (error) {
    shops.value = getShops()
  } finally {
    loading.value = false
  }
}

async function loadPosts() {
  try {
    const data = await fetchPosts({ page: 1, pageSize: 4, sort: 'latest' })
    posts.value = Array.isArray(data && data.list) ? data.list : []
  } catch (error) {
    posts.value = []
  }
}

function openShop(id) {
  uni.navigateTo({ url: `/pages/pc/detail?id=${encodeURIComponent(String(id))}` })
}

function openPost(id) {
  uni.navigateTo({ url: `/pages/community/detail?id=${encodeURIComponent(String(id))}` })
}

function toCommunity() {
  uni.navigateTo({ url: '/pages/pc/community' })
}

function toRankings() {
  uni.navigateTo({ url: '/pages/pc/rankings' })
}

function toFavorites() {
  uni.navigateTo({ url: '/pages/pc/favorites' })
}

function toMessages() {
  uni.navigateTo({ url: '/pages/pc/messages' })
}

function toCreate() {
  uni.navigateTo({ url: '/pages/pc/create' })
}

function toMyRatings() {
  uni.navigateTo({ url: '/pages/pc/my-ratings' })
}

function login() {
  uni.navigateTo({ url: '/pages/login/index?from=pc' })
}

function onNav(key) {
  if (key === 'community') return toCommunity()
  if (key === 'rankings') return toRankings()
  if (key === 'favorites') return toFavorites()
  if (key === 'messages') return toMessages()
  if (key === 'my-ratings') return toMyRatings()
}

function toMobile() {
  goMobile()
}

onShow(() => {
  loggedIn.value = isLoggedIn()
  nickname.value = (currentUser() && currentUser().nickname) || ''
  if (preferredLayout() === 'mobile') {
    goMobile()
  }
})

onMounted(() => {
  loadShops()
  loadPosts()
})
</script>

<style lang="scss">
@import '../../uni.scss';

.pc {
  min-height: 100vh;
  background: var(--cf-canvas);
  padding: 28px 0 48px;
}

.pc__frame {
  width: 1240px;
  max-width: calc(100% - 48px);
  margin: 0 auto;
}

.pc-top {
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 18px 22px;
  border-radius: 20px;
  background: var(--cf-surface);
  border: 1px solid rgba(42, 36, 32, 0.08);
  box-shadow: 0 10px 30px rgba(42, 36, 32, 0.05);

  &__brand {
    display: flex;
    flex-direction: column;
    min-width: 150px;
  }

  &__eyebrow {
    font-size: 10px;
    letter-spacing: 0.18em;
    color: var(--cf-ink-3);
  }

  &__title {
    margin-top: 2px;
    @include cf-serif;
    font-size: 20px;
    color: var(--cf-ink);
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 18px;
    margin-left: auto;
    white-space: nowrap;
  }

  &__link {
    font-size: 13px;
    color: var(--cf-ink-2);
    cursor: pointer;
  }

  &__user {
    font-size: 13px;
    color: var(--cf-olive);
  }

  &__login {
    padding: 7px 18px;
    border-radius: 999px;
    background: var(--cf-terracotta);
    color: #fffdf8;
    font-size: 13px;
    cursor: pointer;
  }
}

.pc-search {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  max-width: 520px;
  padding: 0 6px 0 16px;
  height: 44px;
  border-radius: 999px;
  background: rgba(246, 241, 231, 0.85);
  border: 1px solid rgba(42, 36, 32, 0.08);

  &__input {
    flex: 1;
    height: 100%;
    font-size: 14px;
    color: var(--cf-ink);
  }

  &__btn {
    padding: 8px 18px;
    border-radius: 999px;
    background: var(--cf-ink);
    color: var(--cf-surface);
    font-size: 13px;
    cursor: pointer;
    white-space: nowrap;
  }
}

.pc-body {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr) 280px;
  gap: 20px;
  margin-top: 20px;
}

.pc-left {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 12px;
  border-radius: 20px;
  background: var(--cf-surface);
  border: 1px solid rgba(42, 36, 32, 0.08);
  height: fit-content;

  &__note {
    margin-top: 14px;
    padding: 12px;
    border-radius: 14px;
    background: rgba(181, 70, 44, 0.06);
  }

  &__note-title {
    display: block;
    font-size: 12px;
    color: var(--cf-terracotta);
  }

  &__note-text {
    display: block;
    margin-top: 4px;
    font-size: 11px;
    line-height: 1.6;
    color: var(--cf-ink-3);
  }
}

.pc-nav {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 12px;
  border-radius: 12px;
  font-size: 13px;
  color: var(--cf-ink-2);
  cursor: pointer;

  &.is-active {
    background: rgba(181, 70, 44, 0.1);
    color: var(--cf-terracotta);
  }
}

.pc-main {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.pc-block {
  padding: 20px 22px;
  border-radius: 20px;
  background: var(--cf-surface);
  border: 1px solid rgba(42, 36, 32, 0.08);
}

.pc-block__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 14px;
}

.pc-eyebrow {
  display: block;
  font-size: 10px;
  letter-spacing: 0.16em;
  color: var(--cf-ink-3);
}

.pc-block__title {
  display: block;
  margin-top: 3px;
  @include cf-serif;
  font-size: 19px;
  color: var(--cf-ink);
}

.pc-block__more {
  font-size: 12px;
  color: var(--cf-terracotta);
  cursor: pointer;
  white-space: nowrap;
}

.pc-shops {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.pc-shop {
  padding: 14px;
  border-radius: 16px;
  background: rgba(246, 241, 231, 0.6);
  border: 1px solid rgba(42, 36, 32, 0.06);
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease;

  &:hover {
    transform: translateY(-2px);
    border-color: rgba(181, 70, 44, 0.24);
  }

  &__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }

  &__name {
    font-size: 15px;
    color: var(--cf-ink);
    @include cf-ellipsis;
  }

  &__score {
    font-size: 13px;
    color: var(--cf-amber);
    white-space: nowrap;
  }

  &__meta {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__desc {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--cf-ink-2);
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }
}

.pc-posts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.pc-post {
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(246, 241, 231, 0.6);
  cursor: pointer;

  &__title {
    display: block;
    font-size: 14px;
    color: var(--cf-ink);
    @include cf-ellipsis;
  }

  &__meta {
    display: block;
    margin-top: 5px;
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}

.pc-empty {
  padding: 18px 0;
  font-size: 12px;
  color: var(--cf-ink-3);
}

.pc-right {
  display: flex;
  flex-direction: column;
  gap: 14px;
  height: fit-content;
}

.pc-side {
  padding: 16px;
  border-radius: 20px;
  background: var(--cf-surface);
  border: 1px solid rgba(42, 36, 32, 0.08);

  &__title {
    display: block;
    font-size: 12px;
    letter-spacing: 0.08em;
    color: var(--cf-ink-3);
  }

  &__text {
    display: block;
    margin-top: 8px;
    font-size: 12px;
    line-height: 1.7;
    color: var(--cf-ink-2);
  }

  &__link {
    display: block;
    margin-top: 10px;
    font-size: 13px;
    color: var(--cf-ink-2);
    cursor: pointer;
  }

  &__action {
    margin-top: 12px;
    padding: 9px 0;
    border-radius: 999px;
    text-align: center;
    font-size: 12px;
    cursor: pointer;
    background: rgba(42, 36, 32, 0.06);
    color: var(--cf-ink);
  }
}
</style>
