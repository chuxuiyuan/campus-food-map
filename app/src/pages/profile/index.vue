<template>
  <view class="page-profile">
    <cf-nav active="profile" />

    <view class="cf-container profile-head">
      <text class="profile-head__title">我的</text>
    </view>

    <!-- 游客状态 -->
    <view v-if="!user" class="cf-container profile-body">
      <view class="cf-bezel profile-card">
        <view class="cf-bezel__inner profile-card__inner">
          <view class="profile-guest">
            <view class="profile-avatar profile-avatar--guest">
              <cf-icon name="spark" :size="24" color="var(--cf-clay)" />
            </view>
            <text class="cf-title profile-guest__title">当前为游客身份</text>
            <text class="cf-muted profile-guest__desc">登录后使用发帖、收藏与个人资料功能</text>
            <view class="profile-guest__actions">
              <cf-button label="登录" icon="check" variant="primary" size="md" @tap="goLogin" />
              <cf-button label="注册账号" icon="edit" variant="ghost" size="md" @tap="goRegister" />
            </view>
          </view>
        </view>
      </view>
    </view>

    <!-- 已登录状态 -->
    <view v-else class="cf-container profile-body">
      <view class="cf-bezel profile-card">
        <view class="cf-bezel__inner profile-card__inner">
          <view class="profile-user">
            <view class="profile-avatar">
              <image
                v-if="avatarPreview"
                class="profile-avatar__img"
                :src="avatarPreview"
                mode="aspectFill"
              />
              <text v-else class="profile-avatar__initial cf-serif">{{ initial }}</text>
            </view>
            <view class="profile-user__info">
              <view class="profile-user__line">
                <text class="profile-user__name">{{ user.nickname || '未设置昵称' }}</text>
                <text class="cf-tag" :class="isAdmin ? 'is-clay' : 'is-olive'">{{ roleLabel }}</text>
              </view>
              <text class="profile-user__email cf-num">{{ user.email || '—' }}</text>
              <text v-if="bio" class="profile-user__bio">{{ bio }}</text>
              <text class="profile-user__meta cf-num">收藏 {{ favoriteCount }} 家</text>
            </view>
            <view class="profile-user__edit" @click="startEdit">
              <cf-icon name="edit" :size="16" color="var(--cf-clay)" />
            </view>
          </view>

          <view v-if="!String(user.nickname || '').trim()" class="nickname-required">
            <text class="nickname-required__text">当前账号还没有设置昵称，请点击右侧编辑按钮完善昵称后再发帖或评论。</text>
          </view>

          <view v-if="editing" class="profile-edit">
            <input
              class="cf-input"
              v-model="nicknameInput"
              type="text"
              maxlength="20"
              placeholder="输入新的昵称（1–20 个字符）"
            />
            <view class="profile-edit__actions">
              <cf-button label="取消" icon="close" variant="ghost" size="sm" @tap="cancelEdit" />
              <cf-button
                label="保存昵称"
                icon="check"
                variant="primary"
                size="sm"
                :disabled="saving"
                @tap="saveNickname"
              />
            </view>
          </view>
        </view>
      </view>

      <view class="cf-bezel profile-menu">
        <view class="cf-bezel__inner profile-menu__inner">
          <view class="action-row" @click="goMySubmissions">
            <view class="action-row__icon">
              <cf-icon name="clipboard" :size="18" color="var(--cf-ink-2)" />
            </view>
            <view class="action-row__text">
              <text class="action-row__label">我的提交</text>
              <text class="action-row__desc">查看提交与审核状态</text>
            </view>
            <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
          </view>

          <view class="action-row" @click="goFavorites">
            <view class="action-row__icon">
              <cf-icon name="heart" :size="18" color="var(--cf-ink-2)" />
            </view>
            <view class="action-row__text">
              <text class="action-row__label">我的收藏</text>
              <text class="action-row__desc">收藏的店铺</text>
            </view>
            <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
          </view>

          <view class="action-row" @click="goSubmitShop">
            <view class="action-row__icon">
              <cf-icon name="upload" :size="18" color="var(--cf-ink-2)" />
            </view>
            <view class="action-row__text">
              <text class="action-row__label">上传店铺</text>
              <text class="action-row__desc">提交新店铺</text>
            </view>
            <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
          </view>

          <view class="action-row" @click="goMyPosts">
            <view class="action-row__icon">
              <cf-icon name="edit" :size="18" color="var(--cf-ink-2)" />
            </view>
            <view class="action-row__text">
              <text class="action-row__label">我的帖子</text>
              <text class="action-row__desc">管理发布的帖子</text>
            </view>
            <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
          </view>

          <view class="action-row" @click="goMyHomepage">
            <view class="action-row__icon">
              <cf-icon name="user" :size="18" color="var(--cf-ink-2)" />
            </view>
            <view class="action-row__text">
              <text class="action-row__label">我的主页</text>
              <text class="action-row__desc">公开主页</text>
            </view>
            <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
          </view>

          <view class="action-row" @click="goMyRatings">
            <view class="action-row__icon">
              <cf-icon name="star" :size="18" color="var(--cf-ink-2)" />
            </view>
            <view class="action-row__text">
              <text class="action-row__label">我的评价</text>
              <text class="action-row__desc">评分与评价</text>
            </view>
            <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
          </view>

          <view class="action-row" @click="goFollows">
            <view class="action-row__icon">
              <cf-icon name="user" :size="18" color="var(--cf-ink-2)" />
            </view>
            <view class="action-row__text">
              <text class="action-row__label">关注</text>
              <text class="action-row__desc">关注与粉丝</text>
            </view>
            <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
          </view>

          <view class="action-row" @click="goMessages">
            <view class="action-row__icon">
              <cf-icon name="chat" :size="18" color="var(--cf-ink-2)" />
            </view>
            <view class="action-row__text">
              <text class="action-row__label">消息中心</text>
              <text class="action-row__desc">
                {{ unreadCount > 0 ? `${unreadCount} 条未读` : '私信与通知' }}
              </text>
            </view>
            <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
          </view>

          <view class="action-row" @click="goShopClaims">
            <view class="action-row__icon">
              <cf-icon name="shop" :size="18" color="var(--cf-ink-2)" />
            </view>
            <view class="action-row__text">
              <text class="action-row__label">商家认领</text>
              <text class="action-row__desc">认领与维护店铺</text>
            </view>
            <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
          </view>

          <view class="action-row" @click="goSettings">
            <view class="action-row__icon">
              <cf-icon name="sliders" :size="18" color="var(--cf-ink-2)" />
            </view>
            <view class="action-row__text">
              <text class="action-row__label">设置</text>
              <text class="action-row__desc">账号资料、消息通知与隐私</text>
            </view>
            <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
          </view>

          <view class="action-row action-row--last" @click="onLogout">
            <view class="action-row__icon action-row__icon--danger">
              <cf-icon name="arrowLeft" :size="18" color="var(--cf-danger)" />
            </view>
            <view class="action-row__text">
              <text class="action-row__label action-row__label--danger">退出登录</text>
            </view>
            <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
          </view>
        </view>
      </view>
    </view>

    <view class="cf-tabbar-space" />
    <cf-tabbar active="profile" />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfButton from '../../components/cf-button/cf-button.vue'
import CfTabbar from '../../components/cf-tabbar/cf-tabbar.vue'
import { getSession, updateSessionUser } from '../../utils/session.js'
import { logoutUser, refreshUserProfile, updateUserProfile } from '../../utils/auth.js'
import { getFavoriteIds, resolveImageUrl } from '../../utils/storage.js'
import { syncFavoritesFromCloud } from '../../utils/favorites.js'
import { getProfileBio } from '../../utils/user-preferences.js'
import {
  refreshUnread,
  startRealtime,
  totalUnreadCount
} from '../../utils/realtime.js'

const user = ref(getSession()?.user || null)
const favoriteCount = ref(getFavoriteIds().length)
const unreadCount = totalUnreadCount
const bio = ref(getProfileBio())
const editing = ref(false)
const nicknameInput = ref('')
const saving = ref(false)

const ROLE_LABELS = { user: '普通用户', admin: '管理员', super_admin: '超级管理员' }
const roleLabel = computed(() => ROLE_LABELS[user.value?.role] || '普通用户')
const isAdmin = computed(() => user.value?.role === 'admin' || user.value?.role === 'super_admin')
const avatarPreview = computed(() => resolveImageUrl(user.value?.avatarUrl || ''))
const initial = computed(() => {
  const name = user.value?.nickname || user.value?.email || '同'
  return String(name).slice(0, 1).toUpperCase()
})

onShow(async () => {
  const session = getSession()
  user.value = session?.user || null
  favoriteCount.value = getFavoriteIds().length
  bio.value = getProfileBio()
  editing.value = false
  if (!session) {
    unreadCount.value = 0
    return
  }
  startRealtime()
  refreshUnread()
  syncFavoritesFromCloud()
    .then(() => {
      favoriteCount.value = getFavoriteIds().length
    })
    .catch(() => {})
  try {
    const profile = await refreshUserProfile()
    user.value = profile
  } catch (error) {
    if (error && (error.statusCode === 401 || error.code === 401)) {
      user.value = null
    }
    // 离线或网络异常时保留本地缓存的用户信息
  }
})

function startEdit() {
  nicknameInput.value = user.value?.nickname || ''
  editing.value = true
}

function cancelEdit() {
  editing.value = false
}

async function saveNickname() {
  if (saving.value) return
  const nickname = String(nicknameInput.value || '').trim()
  if (!nickname) {
    uni.showToast({ title: '请输入昵称', icon: 'none' })
    return
  }
  if (nickname.length > 20) {
    uni.showToast({ title: '昵称最多 20 个字符', icon: 'none' })
    return
  }
  saving.value = true
  try {
    const profile = await updateUserProfile({ nickname })
    user.value = profile
    updateSessionUser(profile)
    editing.value = false
    uni.showToast({ title: '昵称已更新', icon: 'none' })
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '保存失败，请稍后重试', icon: 'none' })
  } finally {
    saving.value = false
  }
}

function goLogin() {
  uni.navigateTo({ url: `/pages/login/index?redirect=${encodeURIComponent('/pages/profile/index')}` })
}

function goRegister() {
  uni.navigateTo({ url: `/pages/register/index?redirect=${encodeURIComponent('/pages/profile/index')}` })
}

function goMySubmissions() {
  uni.navigateTo({ url: '/pages/my-submissions/index' })
}

function goMyPosts() {
  uni.reLaunch({ url: '/pages/community/my-posts' })
}

function goFavorites() {
  uni.reLaunch({ url: '/pages/favorite/favorite' })
}

function goSubmitShop() {
  uni.navigateTo({ url: '/pages/submit-shop/index' })
}

function goMyHomepage() {
  const id = user.value?.id
  if (!id) return
  uni.navigateTo({ url: `/pages/user/profile?id=${encodeURIComponent(String(id))}` })
}

function goMessages() {
  uni.reLaunch({ url: '/pages/messages/index' })
}

function goMyRatings() {
  uni.navigateTo({ url: '/pages/my-ratings/index' })
}

function goFollows() {
  const id = user.value?.id
  if (!id) return
  uni.navigateTo({
    url: `/pages/user/follows?id=${encodeURIComponent(String(id))}&type=following`
  })
}

function goShopClaims() {
  uni.navigateTo({ url: '/pages/shop-claims/index' })
}

function goSettings() {
  uni.navigateTo({ url: '/pages/settings/settings' })
}

function onLogout() {
  uni.showModal({
    title: '退出登录',
    content: '退出后会撤销云端会话；本机收藏缓存与已缓存数据会保留。确定退出吗？',
    confirmText: '退出登录',
    cancelText: '取消',
    confirmColor: '#B5462C',
    success: async (res) => {
      if (!res.confirm) return
      await logoutUser()
      user.value = null
      favoriteCount.value = getFavoriteIds().length
      uni.showToast({ title: '已退出登录', icon: 'none' })
      setTimeout(() => uni.reLaunch({ url: '/pages/login/index' }), 250)
    }
  })
}
</script>

<style lang="scss">
@import '../../uni.scss';

.page-profile {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 88px);
  padding-bottom: 72px;
}

.profile-head {
  max-width: 720px;
  padding-top: 10px;

  &__title {
    display: block;
    @include cf-serif;
    font-size: 24px;
    color: var(--cf-ink);
  }
}

.profile-body {
  margin-top: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.profile-card {
  max-width: 720px;

  &__inner {
    padding: 20px;
  }
}

.profile-guest {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 12px 4px;

  &__title {
    margin-top: 16px;
  }

  &__desc {
    margin-top: 10px;
    max-width: 28em;
    line-height: 1.7;
  }

  &__actions {
    display: flex;
    gap: 12px;
    margin-top: 22px;
  }
}

.profile-avatar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 60px;
  height: 60px;
  flex-shrink: 0;
  border-radius: 50%;
  overflow: hidden;
  background: var(--cf-clay-tint);
  color: var(--cf-clay);

  &--guest {
    background: var(--cf-clay-tint);
  }

  &__img {
    width: 100%;
    height: 100%;
  }

  &__initial {
    font-size: 24px;
    font-weight: 600;
  }
}

.profile-user {
  display: flex;
  align-items: center;
  gap: 14px;

  &__info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  &__line {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  &__name {
    @include cf-serif;
    font-size: 20px;
    color: var(--cf-ink);
  }

  &__email {
    font-size: 13px;
    color: var(--cf-ink-2);
    word-break: break-all;
  }

  &__bio {
    font-size: 12px;
    line-height: 1.6;
    color: var(--cf-ink-2);
  }

  &__meta {
    font-size: 12px;
    color: var(--cf-ink-3);
  }

  &__edit {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--cf-paper-deep);
  }
}

.nickname-required {
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--cf-danger-tint);

  &__text {
    font-size: 12px;
    line-height: 1.6;
    color: var(--cf-danger);
  }
}

.profile-edit {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--cf-hairline);

  &__actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 12px;
  }
}

.profile-menu {
  max-width: 720px;

  &__inner {
    padding: 8px 18px;
  }
}

.action-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 0;
  border-bottom: 1px solid var(--cf-hairline);

  &--last {
    border-bottom: none;
  }

  &__icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--cf-paper-deep);

    &--danger {
      background: var(--cf-danger-tint);
    }
  }

  &__text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  &__label {
    font-size: 15px;
    color: var(--cf-ink);
    font-weight: 500;

    &--danger {
      color: var(--cf-danger);
    }
  }

  &__desc {
    font-size: 12px;
    line-height: 1.6;
    color: var(--cf-ink-3);
  }
}
</style>
