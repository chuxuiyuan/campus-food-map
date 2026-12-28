/** 设备标识（匿名）：保存在本机，用于限制同一设备每天对同一店铺只能评价 / 投票 1 次 */
export function getDeviceId() {
  let stored = ''
  try {
    stored = uni.getStorageSync('campus_food_device_id') || ''
  } catch (e) {
    stored = ''
  }
  if (typeof stored === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(stored)) {
    return stored
  }
  const random = () => Math.random().toString(36).slice(2, 10)
  const id = `d_${Date.now().toString(36)}${random()}`
  try {
    uni.setStorageSync('campus_food_device_id', id)
  } catch (e) {
    // ignore
  }
  return id
}

/** 上次填写的昵称（仅本机保存，提交评价时作为默认值） */
export function getNickname() {
  try {
    const value = uni.getStorageSync('campus_food_nickname')
    return typeof value === 'string' ? value : ''
  } catch (e) {
    return ''
  }
}

export function saveNickname(name) {
  const value = String(name || '').trim().slice(0, 20)
  try {
    uni.setStorageSync('campus_food_nickname', value)
  } catch (e) {
    // ignore
  }
  return value
}
