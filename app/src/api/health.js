import { request } from './request.js'

/**
 * 后端预热：冷启动（进程刚启动 / 长时间空闲）时首个业务请求会明显偏慢，
 * 用户端启动时先轻量请求一次 /health（服务端会顺带探测数据库往返），
 * 失败时静默忽略，不影响正常浏览。
 */
export function warmupBackend() {
  try {
    return request('/health', { method: 'GET', timeout: 8000 }).catch(() => null)
  } catch (e) {
    return Promise.resolve(null)
  }
}
