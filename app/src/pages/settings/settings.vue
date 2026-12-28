<template>
  <view class="page-settings">
    <cf-nav active="settings" />

    <view class="cf-container settings-head">
      <text class="cf-eyebrow">SETTINGS</text>
      <text class="cf-display settings-head__title">设置</text>
      <text class="cf-lead settings-head__desc">
        店铺来自线上接口并缓存到本机；离线时自动读取缓存，登录后收藏会同步到云端并保留本地缓存。
      </text>
    </view>

    <view class="cf-container cf-section settings-body">
      <view class="settings-body__main">
        <!-- 账号 -->
        <view class="group">
          <view class="group__bezel">
            <view class="group__inner">
              <text class="group__title">账号</text>

              <view class="action-row" :class="{ 'action-row--last': !loggedIn }" @click="goAccount">
                <view class="action-row__icon">
                  <cf-icon name="spark" :size="18" color="var(--cf-ink-2)" />
                </view>
                <view class="action-row__text">
                  <text class="action-row__label">
                    {{ loggedIn ? (user.nickname || '个人中心') : '登录 / 注册' }}
                  </text>
                  <text class="action-row__desc">
                    {{ loggedIn ? `${user.email || ''} · ${roleLabel}` : '登录后可上传店铺、查看我的提交并同步收藏到云端' }}
                  </text>
                </view>
                <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
              </view>

              <view v-if="loggedIn" class="action-row action-row--last" @click="onLogout">
                <view class="action-row__icon action-row__icon--danger">
                  <cf-icon name="arrowLeft" :size="18" color="var(--cf-danger)" />
                </view>
                <view class="action-row__text">
                  <text class="action-row__label action-row__label--danger">退出登录</text>
                  <text class="action-row__desc">撤销云端会话，本机收藏缓存保留</text>
                </view>
                <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
              </view>
            </view>
          </view>
        </view>

        <!-- 线上数据 -->
        <view class="group">
          <view class="group__bezel">
            <view class="group__inner">
              <text class="group__title">线上数据</text>

              <view class="status">
                <view class="status__dot" :class="`is-${statusTone}`" />
                <view class="status__text">
                  <text class="status__label">{{ statusLabel }}</text>
                  <text class="status__desc">{{ statusDesc }}</text>
                </view>
              </view>

              <view class="action-row" @click="onRefresh">
                <view class="action-row__icon">
                  <cf-icon name="refresh" :size="18" color="var(--cf-ink-2)" />
                </view>
                <view class="action-row__text">
                  <text class="action-row__label">{{ syncing ? '正在同步…' : '刷新线上数据' }}</text>
                  <text class="action-row__desc">重新拉取全部已上架店铺并更新本地缓存</text>
                </view>
                <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
              </view>

              <view class="action-row" :class="{ 'action-row--last': !editingApi }" @click="toggleApiPanel">
                <view class="action-row__icon">
                  <cf-icon name="link" :size="18" color="var(--cf-ink-2)" />
                </view>
                <view class="action-row__text">
                  <text class="action-row__label">设置接口地址</text>
                  <text class="action-row__desc cf-num">{{ apiBaseText }}</text>
                </view>
                <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
              </view>

              <view v-if="editingApi" class="api-panel">
                <input
                  v-model="apiInput"
                  class="cf-input api-panel__input"
                  type="text"
                  placeholder="https://your-backend.onrender.com/api"
                  confirm-type="done"
                  @confirm="onSaveApi"
                />
                <text class="api-panel__hint">
                  接口地址由环境变量 VITE_API_BASE_URL 配置（当前：{{ envApiBase || '未配置' }}）；正式版本仅支持
                  https:// 接口地址，开发调试时可填写电脑局域网地址。
                </text>
                <view class="api-panel__actions">
                  <cf-button label="恢复默认" icon="refresh" variant="ghost" size="sm" @tap="onResetApi" />
                  <cf-button label="保存并同步" icon="check" variant="primary" size="sm" @tap="onSaveApi" />
                </view>
              </view>
            </view>
          </view>
        </view>

        <!-- 本地数据 -->
        <view class="group">
          <view class="group__bezel">
            <view class="group__inner">
              <text class="group__title">本地数据</text>

              <view class="action-row" @click="onExportFavorites">
                <view class="action-row__icon">
                  <cf-icon name="download" :size="18" color="var(--cf-ink-2)" />
                </view>
                <view class="action-row__text">
                  <text class="action-row__label">导出收藏 JSON</text>
                  <text class="action-row__desc">将 {{ favoriteCount }} 家收藏店铺导出为 JSON 备份</text>
                </view>
                <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
              </view>

              <view class="action-row" @click="onChooseFile">
                <view class="action-row__icon">
                  <cf-icon name="upload" :size="18" color="var(--cf-ink-2)" />
                </view>
                <view class="action-row__text">
                  <text class="action-row__label">导入 JSON 文件</text>
                  <text class="action-row__desc">合并到本地缓存，重复 id 自动覆盖；线上同步后以线上为准</text>
                </view>
                <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
              </view>

              <view class="action-row action-row--last" @click="onClearCache">
                <view class="action-row__icon action-row__icon--danger">
                  <cf-icon name="trash" :size="18" color="var(--cf-danger)" />
                </view>
                <view class="action-row__text">
                  <text class="action-row__label action-row__label--danger">清除店铺缓存</text>
                  <text class="action-row__desc">清除店铺缓存与同步信息，收藏保留</text>
                </view>
                <cf-icon name="chevronRight" :size="16" color="var(--cf-ink-4)" />
              </view>
            </view>
          </view>
        </view>
      </view>

      <view class="settings-body__side">
        <!-- 粘贴 JSON 导入 -->
        <view class="group">
          <view class="group__bezel">
            <view class="group__inner">
              <text class="group__title">粘贴 JSON 导入</text>
              <text class="group__hint">Android 端如无法直接选取文件，可复制 JSON 内容到此处导入</text>
              <textarea
                v-model="importText"
                class="cf-textarea import-textarea"
                placeholder='[{"id":"shop_001","name":"示例店铺","price":12,"rating":4.5}]'
              />
              <view class="import-actions">
                <cf-button
                  label="读取剪贴板"
                  icon="clipboard"
                  variant="ghost"
                  size="sm"
                  @tap="onPasteFromClipboard"
                />
                <cf-button label="导入" icon="check" variant="primary" size="sm" @tap="onImportText" />
              </view>
            </view>
          </view>
        </view>

        <!-- 关于 -->
        <view class="group">
          <view class="group__bezel">
            <view class="group__inner">
              <text class="group__title">关于</text>
              <view class="info-row">
                <text class="info-row__label">当前版本</text>
                <text class="info-row__value cf-num">{{ version }}</text>
              </view>
              <view class="info-row">
                <text class="info-row__label">接入方式</text>
                <text class="info-row__value">REST API + Supabase Auth + 本地缓存</text>
              </view>
              <view class="info-row">
                <text class="info-row__label">接口地址</text>
                <text class="info-row__value cf-num">{{ apiBaseText }}</text>
              </view>
              <view class="info-row">
                <text class="info-row__label">最后同步</text>
                <text class="info-row__value cf-num">{{ syncedAtText }}</text>
              </view>
              <view class="info-row info-row--last">
                <text class="info-row__label">收藏数量</text>
                <text class="info-row__value cf-num">{{ favoriteCount }} 家</text>
              </view>
            </view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import CfNav from '../../components/cf-nav/cf-nav.vue'
import CfIcon from '../../components/cf-icon/cf-icon.vue'
import CfButton from '../../components/cf-button/cf-button.vue'
import {
  getMeta,
  getFavoriteIds,
  getVersion,
  clearShopsCache
} from '../../utils/storage.js'
import { getApiBase, getEnvApiBase, setApiBase, validateApiBase } from '../../api/request.js'
import { syncShops } from '../../utils/sync.js'
import { getSession } from '../../utils/session.js'
import { logoutUser, refreshUserProfile } from '../../utils/auth.js'
import { exportFavoritesJson, importFromText, readFileAsText } from '../../utils/export.js'
import { formatDateTime } from '../../utils/format.js'

const version = getVersion()
const envApiBase = getEnvApiBase()

const meta = ref(getMeta())
const apiBase = ref(getApiBase())
const apiBaseText = computed(() => apiBase.value || '未配置（使用缓存 / 示例数据）')
const apiInput = ref(getApiBase())
const editingApi = ref(false)
const syncing = ref(false)
const importText = ref('')
const favoriteCount = ref(getFavoriteIds().length)
const user = ref(getSession()?.user || null)
const loggedIn = computed(() => Boolean(user.value))
const roleLabel = computed(() => {
  const role = user.value?.role
  if (role === 'super_admin') return '超级管理员'
  if (role === 'admin') return '管理员'
  return '普通用户'
})

const SOURCE_LABELS = {
  api: '线上数据',
  sample: '内置示例数据',
  import: '本地导入数据'
}

const statusLabel = computed(() => SOURCE_LABELS[meta.value.source] || '尚未同步')
const statusTone = computed(() => {
  if (meta.value.source === 'api') return 'online'
  if (meta.value.source) return 'warn'
  return 'idle'
})
const statusDesc = computed(() => {
  const current = meta.value
  if (current.source === 'api') {
    return `最后同步 ${formatDateTime(current.syncedAt) || '—'}`
  }
  if (current.source === 'sample') return '尚未同步线上数据，当前展示内置示例'
  if (current.source === 'import') return `最近导入 ${formatDateTime(current.syncedAt) || '—'}`
  return '点击「刷新线上数据」从接口拉取'
})
const syncedAtText = computed(() => formatDateTime(meta.value.syncedAt) || '—')

function refreshState() {
  meta.value = getMeta()
  apiBase.value = getApiBase()
  favoriteCount.value = getFavoriteIds().length
  user.value = getSession()?.user || null
}

onShow(() => {
  refreshState()
  if (getSession()) {
    refreshUserProfile()
      .then(() => refreshState())
      .catch(() => {})
  }
})

function goAccount() {
  if (loggedIn.value) {
    uni.reLaunch({ url: '/pages/profile/index' })
    return
  }
  uni.navigateTo({ url: `/pages/login/index?redirect=${encodeURIComponent('/pages/settings/settings')}` })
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
      refreshState()
      uni.showToast({ title: '已退出登录', icon: 'none' })
      setTimeout(() => uni.reLaunch({ url: '/pages/login/index' }), 250)
    }
  })
}

async function onRefresh() {
  if (syncing.value) return
  syncing.value = true
  const result = await syncShops()
  syncing.value = false
  refreshState()
  if (result.ok) {
    uni.showToast({ title: `已同步 ${result.count} 家店铺`, icon: 'success' })
  } else {
    uni.showModal({
      title: '同步失败',
      content: `${result.message}。当前继续使用本地缓存数据。`,
      showCancel: false,
      confirmText: '知道了'
    })
  }
}

function toggleApiPanel() {
  editingApi.value = !editingApi.value
  if (editingApi.value) apiInput.value = apiBase.value
}

function onSaveApi() {
  const check = validateApiBase(apiInput.value)
  if (!check.valid) {
    uni.showToast({ title: check.message, icon: 'none' })
    return
  }
  setApiBase(check.value)
  refreshState()
  apiInput.value = apiBase.value
  editingApi.value = false
  onRefresh()
}

function onResetApi() {
  setApiBase('')
  refreshState()
  apiInput.value = apiBase.value
  onRefresh()
}

function onExportFavorites() {
  if (!favoriteCount.value) {
    uni.showToast({ title: '还没有收藏的店铺', icon: 'none' })
    return
  }
  const result = exportFavoritesJson()
  uni.showToast({ title: result.message, icon: result.success ? 'success' : 'none', duration: 2500 })
}

function applyImport(result) {
  if (result.success) {
    uni.showToast({ title: `成功导入 ${result.count} 家店铺`, icon: 'success' })
    importText.value = ''
    refreshState()
  } else {
    const detail = result.errors.slice(0, 3).join('；')
    const more = result.errors.length > 3 ? ` 等共 ${result.errors.length} 处错误` : ''
    uni.showModal({ title: '导入失败', content: `${detail}${more}`, showCancel: false, confirmText: '知道了' })
  }
}

/** H5 通过动态创建原生文件输入框选择 JSON 文件 */
function onChooseFile() {
  // #ifdef H5
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  input.onchange = async () => {
    const file = input.files && input.files[0]
    if (!file) return
    try {
      const text = await readFileAsText(file)
      applyImport(importFromText(text))
    } catch (e) {
      uni.showModal({ title: '导入失败', content: e.message, showCancel: false, confirmText: '知道了' })
    }
  }
  input.click()
  // #endif

  // #ifndef H5
  uni.showModal({
    title: '导入 JSON',
    content: '请将 JSON 内容粘贴到「粘贴 JSON 导入」文本框，或使用「读取剪贴板」后点击导入。',
    showCancel: false
  })
  // #endif
}

function onImportText() {
  if (!importText.value.trim()) {
    uni.showToast({ title: '请先粘贴 JSON 内容', icon: 'none' })
    return
  }
  applyImport(importFromText(importText.value))
}

function onPasteFromClipboard() {
  uni.getClipboardData({
    success: (res) => {
      if (!res.data) {
        uni.showToast({ title: '剪贴板为空', icon: 'none' })
        return
      }
      importText.value = res.data
      uni.showToast({ title: '已读取剪贴板', icon: 'success' })
    }
  })
}

function onClearCache() {
  uni.showModal({
    title: '清除店铺缓存',
    content: '将清除本地店铺缓存与同步信息，收藏会保留；下次进入会重新从线上拉取。确定继续吗？',
    cancelText: '取消',
    confirmText: '清除缓存',
    confirmColor: '#B5462C',
    success: (res) => {
      if (!res.confirm) return
      clearShopsCache()
      refreshState()
      uni.showToast({ title: '缓存已清除，收藏已保留', icon: 'none' })
    }
  })
}
</script>

<style lang="scss">
@import '../../uni.scss';

.page-settings {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 84px);
  padding-bottom: 64px;
}

.settings-head {
  padding-top: 28px;

  &__title {
    display: block;
    margin-top: 16px;
  }

  &__desc {
    display: block;
    margin-top: 14px;
    max-width: 32em;
  }

  @media (min-width: 768px) {
    padding-top: 56px;
  }
}

.settings-body {
  padding-top: 32px;
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;

  &__main,
  &__side {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  @media (min-width: 768px) {
    padding-top: 48px;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
    gap: 24px 64px;
    align-items: start;
  }
}

.group {
  &__bezel {
    @include cf-bezel-outer('lg');
  }

  &__inner {
    @include cf-bezel-inner('lg');
    padding: 26px 22px 22px;
  }

  &__title {
    display: block;
    @include cf-serif;
    font-size: 18px;
    color: var(--cf-ink);
    margin-bottom: 8px;
  }

  &__hint {
    display: block;
    margin-bottom: 14px;
    font-size: 13px;
    line-height: 1.7;
    color: var(--cf-ink-3);
  }
}

.status {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 6px 0 8px;
  padding: 14px 16px;
  border-radius: $cf-radius-inner-sm;
  background: var(--cf-paper);

  &__dot {
    width: 10px;
    height: 10px;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--cf-ink-4);

    &.is-online {
      background: var(--cf-olive);
    }

    &.is-warn {
      background: var(--cf-amber);
    }

    &.is-idle {
      background: var(--cf-ink-4);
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
    font-size: 14px;
    font-weight: 500;
    color: var(--cf-ink);
  }

  &__desc {
    font-size: 12px;
    line-height: 1.6;
    color: var(--cf-ink-3);
    @include cf-num;
  }
}

.action-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 0;
  border-bottom: 1px solid var(--cf-hairline);
  transition: opacity 0.2s ease;

  &--last {
    border-bottom: none;
    padding-bottom: 4px;
  }

  &:active {
    opacity: 0.62;
  }

  &__icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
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
    gap: 4px;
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
    font-size: 13px;
    color: var(--cf-ink-3);
    word-break: break-all;
  }
}

.api-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 4px 0 10px;
  padding: 16px;
  border-radius: $cf-radius-inner-sm;
  background: var(--cf-paper);

  &__input {
    font-size: 14px;
  }

  &__hint {
    font-size: 12px;
    line-height: 1.7;
    color: var(--cf-ink-3);
    overflow-wrap: break-word;
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
  }
}

.import-textarea {
  font-size: 13px;
}

.import-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 14px;
}

.info-row {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid var(--cf-hairline);

  &--last {
    border-bottom: none;
    padding-bottom: 2px;
  }

  &__label {
    width: 72px;
    flex-shrink: 0;
    font-size: 13px;
    color: var(--cf-ink-3);
  }

  &__value {
    flex: 1;
    font-size: 13px;
    line-height: 1.7;
    color: var(--cf-ink-2);
    word-break: break-all;
  }
}
</style>
