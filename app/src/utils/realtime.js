import { computed, ref } from 'vue'
import { getApiBase } from '../api/request.js'
import { fetchNotificationUnreadCount } from '../api/social.js'
import { getAccessToken, hasSession } from './session.js'
import { isMessageReminderEnabled } from './user-preferences.js'

/**
 * 实时提醒与未读状态中心（单例）：
 * - 登录后通过 SSE 连接 /notifications/stream?token=... 接收 notification / message 事件
 * - 未读数量始终以服务端 GET /notifications/unread-count 为准
 * - 页面在前台时显示轻量 toast；页面在后台时尝试系统通知
 * - 网络断开后指数退避自动重连；不支持 EventSource 时回退为轮询
 */
export const notificationUnreadCount = ref(0)
export const interactionUnreadCount = ref(0)
export const systemUnreadCount = ref(0)
export const messageUnreadCount = ref(0)
export const totalUnreadCount = computed(
  () => Number(notificationUnreadCount.value || 0) + Number(messageUnreadCount.value || 0)
)
export const pulseTick = ref(0)
export const realtimeConnected = ref(false)
export const realtimeOffline = ref(false)

const listeners = new Map()
let eventSource = null
let reconnectTimer = null
let pollTimer = null
let heartbeatTimer = null
let reconnectAttempts = 0
let currentToken = ''
let started = false
let visibilityBound = false

export function onRealtimeEvent(type, handler) {
  if (!type || typeof handler !== 'function') return () => {}
  if (!listeners.has(type)) listeners.set(type, new Set())
  listeners.get(type).add(handler)
  return () => {
    const set = listeners.get(type)
    if (!set) return
    set.delete(handler)
    if (!set.size) listeners.delete(type)
  }
}

function dispatch(type, payload) {
  const set = listeners.get(type)
  if (!set) return
  for (const handler of Array.from(set)) {
    try {
      handler(payload)
    } catch (e) {
      // ignore
    }
  }
}

function applyUnread(data) {
  if (!data || typeof data !== 'object') return
  if (typeof data.notificationUnreadCount === 'number' || typeof data.unreadCount === 'number') {
    notificationUnreadCount.value = Number(
      data.notificationUnreadCount ?? data.unreadCount ?? 0
    )
  }
  if (typeof data.interactionUnreadCount === 'number') {
    interactionUnreadCount.value = Number(data.interactionUnreadCount || 0)
  }
  if (typeof data.systemUnreadCount === 'number') {
    systemUnreadCount.value = Number(data.systemUnreadCount || 0)
  }
  if (typeof data.messageUnreadCount === 'number') {
    messageUnreadCount.value = Number(data.messageUnreadCount || 0)
  }
}

export async function refreshUnread() {
  if (!hasSession()) {
    notificationUnreadCount.value = 0
    interactionUnreadCount.value = 0
    systemUnreadCount.value = 0
    messageUnreadCount.value = 0
    return null
  }
  try {
    const data = await fetchNotificationUnreadCount()
    applyUnread(data)
    realtimeOffline.value = false
    return data
  } catch (error) {
    if (error && (error.network || error.code === 'NETWORK' || !error.statusCode)) {
      realtimeOffline.value = true
    }
    return null
  }
}

function requestSystemPermission() {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    if (window.Notification.permission === 'default') {
      window.Notification.requestPermission().catch(() => {})
    }
  } catch (e) {
    // ignore
  }
}

function showLightHint(title, body) {
  try {
    const hidden =
      typeof document !== 'undefined' && document.visibilityState && document.visibilityState !== 'visible'
    if (hidden) {
      if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
        new window.Notification(title, { body: body || '' })
      }
      return
    }
    if (typeof uni !== 'undefined' && uni.showToast) {
      uni.showToast({ title: title || '收到新消息', icon: 'none', duration: 2200 })
    }
  } catch (e) {
    // ignore
  }
}

function handleNotificationEvent(data) {
  pulseTick.value += 1
  refreshUnread()
  dispatch('notification', data)
  const title = (data && data.title) || '收到新的通知'
  const content = (data && data.content) || ''
  showLightHint(title, content)
}

function handleMessageEvent(data) {
  refreshUnread()
  dispatch('message', data)
  if (!isMessageReminderEnabled()) return
  const nickname = (data && data.senderNickname) || '同学'
  const content = (data && data.content) || '发来一条新私信'
  showLightHint('收到新的私信', `${nickname}：${content}`)
}

function closeSource() {
  if (eventSource) {
    try {
      eventSource.close()
    } catch (e) {
      // ignore
    }
    eventSource = null
  }
}

function scheduleReconnect() {
  if (!started || !hasSession()) return
  if (reconnectTimer) return
  reconnectAttempts += 1
  const delay = Math.min(30000, 1500 * Math.pow(1.7, reconnectAttempts - 1))
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    connect()
  }, delay)
}

function connect() {
  if (!started || !hasSession()) return
  const apiBase = getApiBase()
  const token = getAccessToken()
  if (!apiBase || !token) return
  if (currentToken === token && eventSource) return

  closeSource()
  currentToken = token

  if (typeof window === 'undefined' || typeof window.EventSource === 'undefined') {
    startPolling()
    return
  }

  const url = `${apiBase.replace(/\/+$/, '')}/notifications/stream?token=${encodeURIComponent(token)}`
  try {
    eventSource = new window.EventSource(url)
  } catch (e) {
    scheduleReconnect()
    return
  }

  eventSource.addEventListener('open', () => {
    reconnectAttempts = 0
    realtimeConnected.value = true
    realtimeOffline.value = false
    refreshUnread()
  })

  eventSource.addEventListener('connected', (event) => {
    reconnectAttempts = 0
    realtimeConnected.value = true
    realtimeOffline.value = false
    try {
      applyUnread(JSON.parse(event.data || '{}'))
    } catch (e) {
      refreshUnread()
    }
  })

  eventSource.addEventListener('notification', (event) => {
    let data = {}
    try {
      data = JSON.parse(event.data || '{}')
    } catch (e) {
      data = {}
    }
    handleNotificationEvent(data)
  })

  eventSource.addEventListener('message', (event) => {
    let data = {}
    try {
      data = JSON.parse(event.data || '{}')
    } catch (e) {
      data = {}
    }
    handleMessageEvent(data)
  })

  eventSource.addEventListener('unread', () => {
    refreshUnread()
  })

  eventSource.onerror = () => {
    realtimeConnected.value = false
    realtimeOffline.value = true
    closeSource()
    scheduleReconnect()
  }
}

function startPolling() {
  if (pollTimer) return
  realtimeConnected.value = true
  // 降级轮询：SSE 不可用时才按 60 秒校准一次未读数，避免高频轮询放大后端压力
  pollTimer = setInterval(() => {
    if (!hasSession()) return
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    refreshUnread()
    dispatch('poll', null)
  }, 60000)
}

export function startRealtime() {
  if (!hasSession()) {
    stopRealtime()
    return
  }
  const token = getAccessToken()
  if (started && token === currentToken && (eventSource || pollTimer)) return
  started = true
  currentToken = ''
  reconnectAttempts = 0
  requestSystemPermission()
  refreshUnread()
  connect()
  if (!visibilityBound && typeof document !== 'undefined') {
    visibilityBound = true
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        refreshUnread()
        dispatch('visible', null)
        if (!eventSource && started) connect()
      }
    })
  }
  if (!heartbeatTimer) {
    // 兜底校准未读数：SSE 正常时无需高频轮询，3 分钟一次即可
    heartbeatTimer = setInterval(() => {
      if (!hasSession()) return
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      refreshUnread()
    }, 180000)
  }
}

export function stopRealtime() {
  started = false
  currentToken = ''
  closeSource()
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer)
    heartbeatTimer = null
  }
  realtimeConnected.value = false
  realtimeOffline.value = false
  notificationUnreadCount.value = 0
  messageUnreadCount.value = 0
}

export function resetRealtimeStore() {
  notificationUnreadCount.value = 0
  messageUnreadCount.value = 0
  pulseTick.value = 0
}
