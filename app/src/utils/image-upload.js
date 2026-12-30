/**
 * 上传前图片处理（仅前端）：
 * 1. 校验格式，只允许 JPG / PNG / WebP；
 * 2. H5 端用 canvas 把图片压到宽 1200px 内再上传（原图与缩略图由后端统一生成）；
 * 3. 其他端交给后端压缩（后端固定输出 1200px 原图 + 400px 缩略图）。
 */
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp']
const ALLOWED_EXT = ['jpg', 'jpeg', 'png', 'webp']
const MAX_WIDTH = 1200
const QUALITY = 0.82
/** 小于该体积且宽度不超标时不再重复压缩 */
const SKIP_SIZE = 600 * 1024

/** 校验图片格式（MIME + 扩展名），返回 true 表示允许上传 */
export function isAllowedImage(file, filePath) {
  const mime = String((file && file.type) || '').toLowerCase()
  const ext = String(filePath || (file && file.name) || '')
    .split('?')[0]
    .split('.')
    .pop()
    .toLowerCase()
  if (mime && ALLOWED_MIME.includes(mime)) return true
  return ALLOWED_EXT.includes(ext)
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片读取失败'))
    img.src = src
  })
}

/**
 * 压缩图片用于上传，返回可直接传给 uni.uploadFile 的地址。
 * H5 返回压缩后的 blob URL；其他平台与失败场景返回原始路径。
 */
export async function compressForUpload(filePath, file) {
  // #ifdef H5
  if (typeof document !== 'undefined' && filePath) {
    try {
      const img = await loadImageElement(filePath)
      const width = img.naturalWidth || img.width
      const height = img.naturalHeight || img.height
      if (!width || !height) return filePath
      const scale = Math.min(1, MAX_WIDTH / width)
      if (scale >= 1 && (!file || file.size <= SKIP_SIZE)) return filePath

      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) return filePath
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

      const mime = file && /image\/(png|webp)/i.test(file.type) ? file.type : 'image/jpeg'
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, QUALITY))
      if (!blob) return filePath
      return URL.createObjectURL(blob)
    } catch (e) {
      return filePath
    }
  }
  // #endif
  return filePath
}
