<template>
  <view class="page-settings">
    <cf-nav active="settings" />

    <view class="cf-container settings-head">
      <text class="settings-head__title">设置</text>
    </view>

    <view class="cf-container settings-body">
      <!-- 账号资料 -->
      <view class="group">
        <view class="group__bezel">
          <view class="group__inner">
            <view class="group__head">
              <text class="group__title">账号资料</text>
              <view class="group__mark">
                <cf-icon name="user" :size="17" color="var(--cf-clay)" />
              </view>
            </view>

            <view v-if="!loggedIn" class="action-row action-row--last" @click="goLogin">
              <view class="action-row__icon">
                <cf-icon name="user" :size="18" color="var(--cf-ink-2)" />
              </view>
              <view class="action-row__text">
                <text class="action-row__label">登录 / 注册</text>
                <text class="action-row__desc">登录后管理账号资料</text>
              </view>
              <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
            </view>

            <template v-else>
              <view class="account-summary">
                <view class="account-avatar">
                  <image
                    v-if="avatarPreview"
                    class="account-avatar__img"
                    :src="avatarPreview"
                    mode="aspectFill"
                  />
                  <text v-else class="account-avatar__initial cf-serif">{{ initial }}</text>
                </view>
                <view class="account-summary__info">
                  <text class="account-summary__name">{{ user.nickname || '未设置昵称' }}</text>
                  <text class="account-summary__meta cf-num">{{ user.email || '—' }}</text>
                  <text v-if="bioDisplay" class="account-summary__bio">{{ bioDisplay }}</text>
                </view>
              </view>

              <!-- 修改昵称 -->
              <view
                class="action-row"
                :class="{ 'action-row--last': !editingNickname, 'is-open': editingNickname }"
                @click="toggleNickname"
              >
                <view class="action-row__icon">
                  <cf-icon name="edit" :size="18" color="var(--cf-ink-2)" />
                </view>
                <view class="action-row__text">
                  <text class="action-row__label">修改昵称</text>
                  <text class="action-row__desc">{{ user.nickname || '未设置昵称' }}</text>
                </view>
                <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
              </view>
              <view v-if="editingNickname" class="edit-panel">
                <input
                  v-model="nicknameInput"
                  class="cf-input"
                  type="text"
                  maxlength="20"
                  placeholder="输入新的昵称（1–20 个字符）"
                />
                <view class="edit-panel__actions">
                  <cf-button label="取消" icon="close" variant="ghost" size="sm" @tap="editingNickname = false" />
                  <cf-button
                    label="保存昵称"
                    icon="check"
                    variant="primary"
                    size="sm"
                    :disabled="savingNickname"
                    @tap="saveNickname"
                  />
                </view>
              </view>

              <!-- 修改头像 -->
              <view
                class="action-row"
                :class="{ 'action-row--last': !editingAvatar, 'is-open': editingAvatar }"
                @click="toggleAvatar"
              >
                <view class="action-row__icon">
                  <cf-icon name="upload" :size="18" color="var(--cf-ink-2)" />
                </view>
                <view class="action-row__text">
                  <text class="action-row__label">修改头像</text>
                  <text class="action-row__desc">{{ user.avatarUrl ? '已设置头像' : '未设置头像' }}</text>
                </view>
                <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
              </view>
              <view v-if="editingAvatar" class="edit-panel">
                <view class="avatar-panel">
                  <view class="account-avatar account-avatar--lg">
                    <image
                      v-if="avatarPreview"
                      class="account-avatar__img"
                      :src="avatarPreview"
                      mode="aspectFill"
                    />
                    <text v-else class="account-avatar__initial cf-serif">{{ initial }}</text>
                  </view>
                  <view class="avatar-panel__actions">
                    <cf-button
                      :label="uploadingAvatar ? '上传中…' : '选择图片上传'"
                      icon="upload"
                      variant="olive"
                      size="sm"
                      :disabled="uploadingAvatar"
                      @tap="onChooseAvatar"
                    />
                    <text class="avatar-panel__hint">支持 JPG / PNG / WebP，单张不超过 5MB</text>
                  </view>
                </view>
                <input
                  v-model="avatarInput"
                  class="cf-input"
                  type="text"
                  maxlength="500"
                  placeholder="或粘贴头像图片地址 https://…"
                />
                <view class="edit-panel__actions">
                  <cf-button label="取消" icon="close" variant="ghost" size="sm" @tap="editingAvatar = false" />
                  <cf-button
                    label="保存头像"
                    icon="check"
                    variant="primary"
                    size="sm"
                    :disabled="savingAvatar"
                    @tap="saveAvatarUrl"
                  />
                </view>
              </view>

              <!-- 编辑个人简介 -->
              <view
                class="action-row"
                :class="{ 'action-row--last': !editingBio, 'is-open': editingBio }"
                @click="toggleBio"
              >
                <view class="action-row__icon">
                  <cf-icon name="edit" :size="18" color="var(--cf-ink-2)" />
                </view>
                <view class="action-row__text">
                  <text class="action-row__label">编辑个人简介</text>
                  <text class="action-row__desc">{{ bioDisplay || '尚未填写' }}</text>
                </view>
                <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
              </view>
              <view v-if="editingBio" class="edit-panel">
                <textarea
                  v-model="bioInput"
                  class="cf-textarea bio-textarea"
                  maxlength="120"
                  placeholder="用一两句话介绍你的口味偏好…"
                />
                <view class="bio-foot">
                  <text class="bio-foot__hint">简介保存在本机</text>
                  <text class="bio-foot__count cf-num">{{ bioInput.length }}/120</text>
                </view>
                <view class="edit-panel__actions">
                  <cf-button label="取消" icon="close" variant="ghost" size="sm" @tap="editingBio = false" />
                  <cf-button
                    label="保存简介"
                    icon="check"
                    variant="primary"
                    size="sm"
                    @tap="saveBio"
                  />
                </view>
              </view>
            </template>
          </view>
        </view>
      </view>

      <!-- 消息通知 -->
      <view class="group">
        <view class="group__bezel">
          <view class="group__inner">
            <view class="group__head">
              <text class="group__title">消息通知</text>
              <view class="group__mark">
                <cf-icon name="bell" :size="17" color="var(--cf-clay)" />
              </view>
            </view>

            <view v-if="!loggedIn" class="settings-lock">
              <text class="settings-lock__text">登录后管理通知开关</text>
              <cf-button label="去登录" icon="arrowRight" variant="primary" size="sm" @tap="goLogin" />
            </view>

            <view v-else class="switch-list">
              <view
                v-for="item in notificationItems"
                :key="item.key"
                class="action-row switch-row"
              >
                <view class="action-row__icon">
                  <cf-icon :name="item.icon" :size="18" color="var(--cf-ink-2)" />
                </view>
                <view class="action-row__text">
                  <text class="action-row__label">{{ item.label }}</text>
                  <text v-if="item.desc" class="action-row__desc">{{ item.desc }}</text>
                </view>
                <view
                  class="switch"
                  :class="{
                    'is-on': item.locked ? true : Boolean(notificationSettings[item.key]),
                    'is-disabled': item.locked || updatingKey === item.key
                  }"
                  role="switch"
                  :aria-checked="item.locked ? true : Boolean(notificationSettings[item.key])"
                  @click="onToggleNotification(item)"
                >
                  <view class="switch__dot" />
                </view>
              </view>
              <text class="switch-note">站内短信与账号处罚等必要消息不可关闭；互动消息可按需开关。</text>
            </view>
          </view>
        </view>
      </view>

      <!-- 隐私与安全 -->
      <view class="group">
        <view class="group__bezel">
          <view class="group__inner">
            <view class="group__head">
              <text class="group__title">隐私与安全</text>
              <view class="group__mark">
                <cf-icon name="shield" :size="17" color="var(--cf-olive)" />
              </view>
            </view>

            <view class="permission-card">
              <view class="permission-card__icon">
                <cf-icon name="shield" :size="17" color="var(--cf-olive)" />
              </view>
              <view class="permission-card__body">
                <text class="permission-card__label">账号权限说明</text>
                <text class="permission-card__text">
                  当前角色：{{ roleLabel }}。仅可查看与修改本人资料、通知、评价与私信。
                </text>
              </view>
            </view>

            <view v-if="loggedIn" class="action-row action-row--last action-row--danger" @click="onLogout">
              <view class="action-row__icon action-row__icon--danger">
                <cf-icon name="arrowLeft" :size="18" color="var(--cf-danger)" />
              </view>
              <view class="action-row__text">
                <text class="action-row__label action-row__label--danger">退出登录</text>
                <text class="action-row__desc">退出当前账号</text>
              </view>
              <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
            </view>
            <view v-else class="action-row action-row--last" @click="goLogin">
              <view class="action-row__icon">
                <cf-icon name="arrowRight" :size="18" color="var(--cf-ink-2)" />
              </view>
              <view class="action-row__text">
                <text class="action-row__label">登录账号</text>
              </view>
              <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
            </view>
          </view>
        </view>
      </view>

      <!-- 关于 -->
      <view class="group">
        <view class="group__bezel">
          <view class="group__inner">
            <view class="group__head">
              <text class="group__title">关于</text>
              <view class="group__mark">
                <cf-icon name="info" :size="17" color="var(--cf-clay)" />
              </view>
            </view>

            <view class="action-row" @click="switchToPc">
              <view class="action-row__icon">
                <cf-icon name="grid" :size="18" color="var(--cf-ink-2)" />
              </view>
              <view class="action-row__text">
                <text class="action-row__label">切换到电脑版</text>
              </view>
              <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
            </view>

            <view class="action-row">
              <view class="action-row__icon">
                <cf-icon name="info" :size="18" color="var(--cf-ink-2)" />
              </view>
              <view class="action-row__text">
                <text class="action-row__label">版本号</text>
              </view>
              <text class="action-row__value cf-num">{{ version }}</text>
            </view>

            <view class="action-row" @click="showAgreement">
              <view class="action-row__icon">
                <cf-icon name="clipboard" :size="18" color="var(--cf-ink-2)" />
              </view>
              <view class="action-row__text">
                <text class="action-row__label">用户协议</text>
              </view>
              <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
            </view>

            <view class="action-row" @click="showPrivacy">
              <view class="action-row__icon">
                <cf-icon name="shield" :size="18" color="var(--cf-ink-2)" />
              </view>
              <view class="action-row__text">
                <text class="action-row__label">隐私政策</text>
              </view>
              <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
            </view>

            <view class="action-row action-row--last" @click="showFeedback">
              <view class="action-row__icon">
                <cf-icon name="chat" :size="18" color="var(--cf-ink-2)" />
              </view>
              <view class="action-row__text">
                <text class="action-row__label">联系反馈</text>
              </view>
              <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
            </view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfButton from '../../components/cf-button/cf-button.vue'
import { getVersion, resolveImageUrl } from '../../utils/storage.js'
import { getSession } from '../../utils/session.js'
import { logoutUser, refreshUserProfile, updateUserProfile } from '../../utils/auth.js'
import {
  fetchNotificationSettings,
  updateNotificationSettings
} from '../../api/social.js'
import { uploadCoverImage } from '../../api/submit.js'
import { goPc } from '../../utils/layout-mode.js'
import {
  getProfileBio,
  setProfileBio,
  isMessageReminderEnabled,
  setMessageReminderEnabled
} from '../../utils/user-preferences.js'

const version = getVersion()

/** 切换到电脑版：记住选择并进入 /pc 首页 */
function switchToPc() {
  goPc()
}
const user = ref(getSession()?.user || null)
const loggedIn = computed(() => Boolean(user.value))
const roleLabel = computed(() => {
  const role = user.value?.role
  if (role === 'super_admin') return '超级管理员'
  if (role === 'admin') return '管理员'
  return '普通用户'
})
const initial = computed(() => {
  const name = user.value?.nickname || user.value?.email || '同'
  return String(name).slice(0, 1).toUpperCase()
})
const avatarPreview = computed(() => resolveImageUrl(user.value?.avatarUrl || ''))

/* 账号资料 */
const editingNickname = ref(false)
const nicknameInput = ref('')
const savingNickname = ref(false)
const editingAvatar = ref(false)
const avatarInput = ref('')
const savingAvatar = ref(false)
const uploadingAvatar = ref(false)
const editingBio = ref(false)
const bioInput = ref('')
const savedBio = ref('')
const bioDisplay = computed(() => savedBio.value)

/* 消息通知 */
const notificationSettings = ref({
  commentEnabled: true,
  likeEnabled: true,
  replyEnabled: true,
  followEnabled: true,
  merchantClaimEnabled: true,
  announcementEnabled: true,
  messageEnabled: isMessageReminderEnabled()
})
const updatingKey = ref('')
const notificationItems = [
  { key: 'commentEnabled', label: '评论通知', icon: 'chat' },
  { key: 'likeEnabled', label: '点赞通知', icon: 'heart' },
  { key: 'replyEnabled', label: '回复通知', icon: 'send' },
  { key: 'followEnabled', label: '关注通知', icon: 'user' },
  { key: 'merchantClaimEnabled', label: '商家认领短信', icon: 'shop', locked: true, desc: '站内短信，不可关闭' },
  { key: 'announcementEnabled', label: '系统公告短信', icon: 'bell', locked: true, desc: '站内短信，不可关闭' },
  { key: 'messageEnabled', label: '私信提醒', icon: 'send' }
]

function syncLocalProfile() {
  user.value = getSession()?.user || null
  savedBio.value = getProfileBio()
  bioInput.value = savedBio.value
  notificationSettings.value.messageEnabled = isMessageReminderEnabled()
}

async function loadNotificationSettings() {
  try {
    const data = await fetchNotificationSettings()
    notificationSettings.value = {
      ...notificationSettings.value,
      commentEnabled: data?.commentEnabled !== false,
      likeEnabled: data?.likeEnabled !== false,
      replyEnabled: data?.replyEnabled !== false,
      followEnabled: data?.followEnabled !== false,
      merchantClaimEnabled: data?.merchantClaimEnabled !== false,
      announcementEnabled: data?.announcementEnabled !== false
    }
  } catch (e) {
    // 网络异常时保留当前开关状态
  }
}

onShow(() => {
  syncLocalProfile()
  if (!getSession()) return
  refreshUserProfile()
    .then(() => syncLocalProfile())
    .catch(() => {})
  loadNotificationSettings()
})

function goLogin() {
  uni.navigateTo({ url: `/pages/login/index?redirect=${encodeURIComponent('/pages/settings/settings')}` })
}

function toggleNickname() {
  editingNickname.value = !editingNickname.value
  if (editingNickname.value) {
    nicknameInput.value = user.value?.nickname || ''
    editingAvatar.value = false
    editingBio.value = false
  }
}

async function saveNickname() {
  if (savingNickname.value) return
  const nickname = String(nicknameInput.value || '').trim()
  if (!nickname) {
    uni.showToast({ title: '请输入昵称', icon: 'none' })
    return
  }
  if (nickname.length > 20) {
    uni.showToast({ title: '昵称最多 20 个字符', icon: 'none' })
    return
  }
  savingNickname.value = true
  try {
    const profile = await updateUserProfile({ nickname })
    user.value = profile
    editingNickname.value = false
    uni.showToast({ title: '昵称已更新', icon: 'none' })
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '保存失败，请稍后重试', icon: 'none' })
  } finally {
    savingNickname.value = false
  }
}

function toggleAvatar() {
  editingAvatar.value = !editingAvatar.value
  if (editingAvatar.value) {
    avatarInput.value = user.value?.avatarUrl || ''
    editingNickname.value = false
    editingBio.value = false
  }
}

async function applyAvatar(url) {
  const profile = await updateUserProfile({ avatarUrl: url })
  user.value = profile
  editingAvatar.value = false
  avatarInput.value = profile?.avatarUrl || ''
  uni.showToast({ title: '头像已更新', icon: 'none' })
}

function onChooseAvatar() {
  if (uploadingAvatar.value) return
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: async (res) => {
      const path = res.tempFilePaths && res.tempFilePaths[0]
      if (!path) return
      uploadingAvatar.value = true
      try {
        const uploaded = await uploadCoverImage(path)
        if (!uploaded || !uploaded.url) {
          throw new Error('图片上传失败')
        }
        await applyAvatar(uploaded.url)
      } catch (error) {
        uni.showToast({ title: (error && error.message) || '头像上传失败', icon: 'none' })
      } finally {
        uploadingAvatar.value = false
      }
    }
  })
}

async function saveAvatarUrl() {
  if (savingAvatar.value) return
  const url = String(avatarInput.value || '').trim()
  if (!url) {
    uni.showToast({ title: '请选择图片或填写头像地址', icon: 'none' })
    return
  }
  if (!/^(https?:\/\/|\/uploads\/)/i.test(url)) {
    uni.showToast({ title: '头像地址需以 https:// 或 /uploads/ 开头', icon: 'none' })
    return
  }
  savingAvatar.value = true
  try {
    await applyAvatar(url)
  } catch (error) {
    uni.showToast({ title: (error && error.message) || '保存失败，请稍后重试', icon: 'none' })
  } finally {
    savingAvatar.value = false
  }
}

function toggleBio() {
  editingBio.value = !editingBio.value
  if (editingBio.value) {
    bioInput.value = savedBio.value
    editingNickname.value = false
    editingAvatar.value = false
  }
}

function saveBio() {
  savedBio.value = setProfileBio(bioInput.value)
  bioInput.value = savedBio.value
  editingBio.value = false
  uni.showToast({ title: '个人简介已保存', icon: 'none' })
}

async function onToggleNotification(item) {
  if (item.locked) {
    uni.showToast({ title: '站内短信与账号处罚等必要消息不可关闭', icon: 'none' })
    return
  }
  if (updatingKey.value) return
  if (!loggedIn.value) {
    goLogin()
    return
  }
  const current = Boolean(notificationSettings.value[item.key])
  const next = !current
  if (item.key === 'messageEnabled') {
    notificationSettings.value.messageEnabled = setMessageReminderEnabled(next)
    uni.showToast({ title: next ? '已开启私信提醒' : '已关闭私信提醒', icon: 'none' })
    return
  }
  notificationSettings.value[item.key] = next
  updatingKey.value = item.key
  try {
    const data = await updateNotificationSettings({ [item.key]: next })
    notificationSettings.value[item.key] = data?.[item.key] !== false
  } catch (error) {
    notificationSettings.value[item.key] = current
    uni.showToast({ title: (error && error.message) || '设置保存失败', icon: 'none' })
  } finally {
    updatingKey.value = ''
  }
}

function onLogout() {
  uni.showModal({
    title: '退出登录',
    content: '确定退出当前账号吗？',
    confirmText: '退出登录',
    cancelText: '取消',
    confirmColor: '#B5462C',
    success: async (res) => {
      if (!res.confirm) return
      await logoutUser()
      syncLocalProfile()
      uni.showToast({ title: '已退出登录', icon: 'none' })
      setTimeout(() => uni.reLaunch({ url: '/pages/login/index' }), 250)
    }
  })
}

function showAgreement() {
  uni.showModal({
    title: '用户协议',
    content: '使用校园食集即表示遵守社区规范：发布真实内容，不冒充他人，不发布违规信息。',
    showCancel: false,
    confirmText: '知道了'
  })
}

function showPrivacy() {
  uni.showModal({
    title: '隐私政策',
    content: '仅收集账号昵称、头像与必要的使用数据；不公开展示手机号、邮箱与密码。',
    showCancel: false,
    confirmText: '知道了'
  })
}

function showFeedback() {
  uni.showModal({
    title: '联系反馈',
    content: '欢迎在社区中通过私信向管理员反馈问题与建议。',
    showCancel: false,
    confirmText: '知道了'
  })
}
</script>

<style lang="scss">
@import '../../uni.scss';

.page-settings {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 88px);
  padding-bottom: 72px;
}

.settings-head {
  max-width: 760px;
  padding-top: 12px;

  &__title {
    display: block;
    @include cf-serif;
    font-size: 24px;
    color: var(--cf-ink);
  }
}

.settings-body {
  max-width: 760px;
  margin: 24px auto 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.group {
  &__bezel {
    @include cf-bezel-outer('lg');
  }

  &__inner {
    @include cf-bezel-inner('lg');
    padding: 22px 20px 18px;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--cf-hairline);
  }

  &__title {
    @include cf-serif;
    font-size: 18px;
    color: var(--cf-ink);
  }

  &__mark {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--cf-paper-deep);
  }
}

.account-summary {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 0 12px;

  &__info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  &__name {
    @include cf-serif;
    font-size: 18px;
    color: var(--cf-ink);
  }

  &__meta {
    font-size: 12px;
    color: var(--cf-ink-3);
    word-break: break-all;
  }

  &__bio {
    margin-top: 4px;
    font-size: 13px;
    line-height: 1.6;
    color: var(--cf-ink-2);
  }
}

.account-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  flex-shrink: 0;
  border-radius: 50%;
  overflow: hidden;
  background: var(--cf-clay-tint);
  color: var(--cf-clay);

  &--lg {
    width: 72px;
    height: 72px;
  }

  &__img {
    width: 100%;
    height: 100%;
  }

  &__initial {
    font-size: 22px;
    font-weight: 600;
  }
}

.action-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 0;
  border-bottom: 1px solid var(--cf-hairline);
  transition: opacity 0.2s ease;

  &--last {
    border-bottom: none;
    padding-bottom: 4px;
  }

  &--danger {
    margin-top: 6px;
  }

  &:active {
    opacity: 0.66;
  }

  &__icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--cf-paper-deep);

    &--danger {
      background: var(--cf-danger-tint);
    }
  }

  &__text {
    display: flex;
    flex-direction: column;
    gap: 3px;
    flex: 1;
    min-width: 0;
  }

  &__label {
    font-size: 15px;
    color: var(--cf-ink);

    &--danger {
      color: var(--cf-danger);
    }
  }

  &__desc {
    font-size: 12px;
    line-height: 1.5;
    color: var(--cf-ink-3);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__value {
    font-size: 13px;
    color: var(--cf-ink-2);
  }
}

.edit-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  margin: 2px 0 10px;
  border-radius: $cf-radius-inner-sm;
  background: var(--cf-paper);

  &__actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
  }
}

.avatar-panel {
  display: flex;
  align-items: center;
  gap: 14px;

  &__actions {
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: flex-start;
  }

  &__hint {
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}

.bio-textarea {
  min-height: 76px;
  font-size: 14px;
}

.bio-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;

  &__hint {
    font-size: 11px;
    color: var(--cf-ink-3);
  }

  &__count {
    font-size: 11px;
    color: var(--cf-ink-3);
  }
}

.switch-list {
  display: flex;
  flex-direction: column;
}

.switch-row {
  border-bottom: 1px solid var(--cf-hairline);

  &:last-of-type {
    border-bottom: none;
  }
}

.switch-note {
  display: block;
  padding-top: 10px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--cf-ink-3);
}

.switch {
  position: relative;
  width: 46px;
  height: 28px;
  flex-shrink: 0;
  border-radius: 999px;
  background: var(--cf-ink-4);
  transition: background-color 0.24s ease;

  &__dot {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--cf-surface);
    box-shadow: 0 2px 6px rgba(42, 36, 32, 0.18);
    transition: transform 0.24s $cf-ease-out;
  }

  &.is-on {
    background: var(--cf-clay);
  }

  &.is-on &__dot {
    transform: translateX(18px);
  }

  &.is-disabled {
    opacity: 0.55;
  }
}

.settings-lock {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 0 6px;

  &__text {
    font-size: 13px;
    color: var(--cf-ink-2);
  }
}

.permission-card {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-top: 14px;
  padding: 14px;
  border-radius: $cf-radius-inner-sm;
  background: var(--cf-paper);

  &__icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--cf-olive-tint);
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: 3px;
    flex: 1;
    min-width: 0;
  }

  &__label {
    font-size: 14px;
    font-weight: 500;
    color: var(--cf-ink);
  }

  &__text {
    font-size: 12px;
    line-height: 1.65;
    color: var(--cf-ink-2);
  }
}
</style>
