import { getSession } from './session.js'

const BIO_KEY_PREFIX = 'campus_food_profile_bio_'
const MESSAGE_REMINDER_KEY_PREFIX = 'campus_food_message_reminder_'

function currentUserId() {
  return String(getSession()?.user?.id || 'guest')
}

function readStorage(key, fallback) {
  try {
    const value = uni.getStorageSync(key)
    return value === '' || value === undefined || value === null ? fallback : value
  } catch (e) {
    return fallback
  }
}

/** 个人简介暂存本机（不修改数据库结构与接口字段） */
export function getProfileBio() {
  return String(readStorage(`${BIO_KEY_PREFIX}${currentUserId()}`, '') || '')
}

export function setProfileBio(bio) {
  const value = String(bio || '').trim().slice(0, 120)
  try {
    uni.setStorageSync(`${BIO_KEY_PREFIX}${currentUserId()}`, value)
  } catch (e) {
    // ignore
  }
  return value
}

/** 私信提醒开关（本机偏好，默认开启） */
export function isMessageReminderEnabled() {
  return readStorage(`${MESSAGE_REMINDER_KEY_PREFIX}${currentUserId()}`, true) !== false
}

export function setMessageReminderEnabled(enabled) {
  const value = Boolean(enabled)
  try {
    uni.setStorageSync(`${MESSAGE_REMINDER_KEY_PREFIX}${currentUserId()}`, value)
  } catch (e) {
    // ignore
  }
  return value
}
