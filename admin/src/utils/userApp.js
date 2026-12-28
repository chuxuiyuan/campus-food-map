/** 用户端 H5 地址：优先 VITE_USER_APP_URL，开发环境回退到同主机 5174 端口 */
export function resolveUserAppUrl() {
  const configured = String(import.meta.env.VITE_USER_APP_URL || '').trim()
  if (configured) return configured.replace(/\/+$/, '')
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    return `${window.location.protocol}//${window.location.hostname}:5174`
  }
  return 'https://campus-food-map-h5.pages.dev'
}
