import { API_BASE_KEY, DEFAULT_API_BASE, API_TIMEOUT } from '../utils/constants.js'

/** 读取构建期环境变量 VITE_API_BASE_URL（来自 .env.development / .env.production / .env.local） */
export function getEnvApiBase() {
  try {
    return String((import.meta.env && import.meta.env.VITE_API_BASE_URL) || '').trim()
  } catch (e) {
    return ''
  }
}

function isPrivateHost(host) {
  // 正式构建只接受 HTTPS，不参与局域网 HTTP 补全；调试地址判断在构建时被剔除
  if (!__ALLOW_HTTP_DEV_API__) return false
  const value = String(host || '').toLowerCase()
  return (
    /^10\./.test(value) ||
    /^192\.168\./.test(value) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(value)
  )
}

const IS_PROD_BUILD = Boolean(import.meta.env && import.meta.env.PROD)

function isProductionBuild() {
  return IS_PROD_BUILD
}

/** 规范化接口地址：去掉末尾斜杠；只填了「协议 + 主机」时自动补 /api；缺协议时局域网补 http、公网补 https */
export function normalizeApiBase(raw) {
  let value = String(raw || '').trim().replace(/\/+$/, '')
  if (!value) return ''
  if (!/^https?:\/\//i.test(value)) {
    const host = value.split(/[/:]/)[0]
    value = `${isPrivateHost(host) ? 'http' : 'https'}://${value}`
  }
  const matched = value.match(/^(https?:\/\/[^/]+)(\/.*)?$/i)
  if (matched && (!matched[2] || matched[2] === '/')) value = `${matched[1]}/api`
  return value
}

/** 校验接口地址，返回 { valid, message, value }；正式构建仅允许 https:// */
export function validateApiBase(raw) {
  const value = normalizeApiBase(raw)
  if (!value || !/^https?:\/\/[^\s/]+(\/[^\s]*)?$/i.test(value)) {
    return {
      valid: false,
      message: '请输入以 https://（开发调试可用 http://）开头的接口地址',
      value: ''
    }
  }
  if (isProductionBuild() && !/^https:\/\//i.test(value)) {
    return { valid: false, message: '正式版本仅支持 https:// 接口地址', value: '' }
  }
  return { valid: true, message: '', value }
}

/**
 * baseUrl 优先级：设置页保存的地址 > 环境变量 VITE_API_BASE_URL > 空（未配置）
 * 未配置时不使用任何硬编码地址，由调用方回退本地缓存 / 内置示例数据。
 * 正式构建（H5 生产包 / 云打包 APK）会忽略所有非 HTTPS 地址。
 */
export function getApiBase() {
  let saved = ''
  try {
    saved = uni.getStorageSync(API_BASE_KEY) || ''
  } catch (e) {
    saved = ''
  }
  const allow = (value) => {
    if (!value) return ''
    if (isProductionBuild() && !/^https:\/\//i.test(value)) return ''
    return value
  }
  return (
    allow(normalizeApiBase(saved)) ||
    allow(normalizeApiBase(getEnvApiBase())) ||
    allow(normalizeApiBase(DEFAULT_API_BASE))
  )
}

/** 保存接口地址；传空字符串表示恢复环境变量默认（清除自定义地址） */
export function setApiBase(raw) {
  const value = normalizeApiBase(raw)
  if (!value) {
    try {
      uni.removeStorageSync(API_BASE_KEY)
    } catch (e) {
      // ignore
    }
    return getApiBase()
  }
  uni.setStorageSync(API_BASE_KEY, value)
  return value
}

function cleanQuery(data) {
  if (!data) return undefined
  const out = {}
  Object.keys(data).forEach((key) => {
    const value = data[key]
    if (value !== undefined && value !== null && value !== '') out[key] = value
  })
  return out
}

function noApiBaseError() {
  const error = new Error('未配置接口地址，请在「设置」中填写，或配置 VITE_API_BASE_URL')
  error.network = true
  error.code = 'NO_API_BASE'
  return error
}

/**
 * 通用请求：解包统一响应 { code, message, data }
 * 成功 resolve data；业务失败、网络异常或未配置接口地址时 reject Error
 */
export function request(path, options = {}) {
  const { method = 'GET', data, timeout = API_TIMEOUT } = options
  const base = getApiBase()
  if (!base) return Promise.reject(noApiBaseError())
  const url = `${base}${String(path).startsWith('/') ? path : `/${path}`}`

  return new Promise((resolve, reject) => {
    uni.request({
      url,
      method,
      data: method === 'GET' ? cleanQuery(data) : data,
      timeout,
      header: { Accept: 'application/json' },
      success: (res) => {
        const body = res.data
        if (body && typeof body === 'object' && body.code === 0) {
          resolve(body.data)
          return
        }
        const message = (body && body.message) || `请求失败（HTTP ${res.statusCode}）`
        const error = new Error(message)
        error.statusCode = res.statusCode
        reject(error)
      },
      fail: (err) => {
        const raw = err && err.errMsg ? String(err.errMsg) : ''
        const timeoutHit = /timeout/i.test(raw)
        const error = new Error(
          timeoutHit ? '请求超时，请检查网络或接口地址' : '无法连接服务器，请检查网络或接口地址'
        )
        error.network = true
        reject(error)
      }
    })
  })
}

export function get(path, data) {
  return request(path, { method: 'GET', data })
}

/**
 * 文件上传（multipart/form-data）：成功返回统一响应中的 data 字段。
 * 用于用户端「上传店铺」页面上传封面图片。
 */
export function upload(path, filePath, name = 'file') {
  const base = getApiBase()
  if (!base) return Promise.reject(noApiBaseError())
  const url = `${base}${String(path).startsWith('/') ? path : `/${path}`}`

  return new Promise((resolve, reject) => {
    uni.uploadFile({
      url,
      filePath,
      name,
      header: { Accept: 'application/json' },
      success: (res) => {
        let body = res.data
        try {
          body = typeof body === 'string' ? JSON.parse(body) : body
        } catch (e) {
          body = null
        }
        if (body && typeof body === 'object' && body.code === 0) {
          resolve(body.data)
          return
        }
        const message = (body && body.message) || `上传失败（HTTP ${res.statusCode}）`
        const error = new Error(message)
        error.statusCode = res.statusCode
        reject(error)
      },
      fail: () => {
        const error = new Error('图片上传失败，请检查网络后重试')
        error.network = true
        reject(error)
      }
    })
  })
}
