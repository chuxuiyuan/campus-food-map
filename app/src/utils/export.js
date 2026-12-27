import { getShops, getFavoriteShops, mergeShops } from './storage.js'
import { validateImportData } from './validate.js'

function pad(n) {
  return String(n).padStart(2, '0')
}

function dateStamp(date = new Date()) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
}

export function buildExportFilename(date = new Date()) {
  return `campus-food-shops-${dateStamp(date)}.json`
}

export function buildFavoriteFilename(date = new Date()) {
  return `campus-food-favorites-${dateStamp(date)}.json`
}

export function buildExportContent() {
  return JSON.stringify(getShops(), null, 2)
}

export function buildFavoriteContent() {
  const favorites = getFavoriteShops().map((item) => {
    const { isFavorite, ...shop } = item
    return shop
  })
  return JSON.stringify(favorites, null, 2)
}

/** 导出 JSON：H5 下载文件；App 写入应用文档目录并提供剪贴板兜底 */
function saveJsonFile(filename, content) {
  // #ifdef H5
  try {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return { success: true, message: `已导出 ${filename}`, filename, content }
  } catch (e) {
    return { success: false, message: `导出失败：${e.message}`, content }
  }
  // #endif

  // #ifdef APP-PLUS
  try {
    plus.io.resolveLocalFileSystemURL(
      '_doc/',
      (dirEntry) => {
        dirEntry.getFile(
          filename,
          { create: true, exclusive: false },
          (fileEntry) => {
            fileEntry.createWriter((writer) => {
              writer.onwriteend = () => {
                uni.showModal({
                  title: '导出成功',
                  content: `文件已保存至应用文档目录：${filename}。可通过系统文件管理器查看或分享。`,
                  showCancel: false
                })
              }
              writer.onerror = () => {
                uni.setClipboardData({ data: content, success: () => uni.showToast({ title: '已复制到剪贴板', icon: 'success' }) })
              }
              writer.write(new Blob([content], { type: 'application/json' }))
            })
          },
          () => {
            uni.setClipboardData({ data: content, success: () => uni.showToast({ title: '已复制到剪贴板', icon: 'success' }) })
          }
        )
      },
      () => {
        uni.setClipboardData({ data: content, success: () => uni.showToast({ title: '已复制到剪贴板', icon: 'success' }) })
      }
    )
    return { success: true, message: '正在导出到应用文档目录', filename, content }
  } catch (e) {
    uni.setClipboardData({ data: content })
    return { success: false, message: `文件写入失败，已复制 JSON 到剪贴板：${e.message}`, content }
  }
  // #endif

  // #ifndef H5 || APP-PLUS
  uni.setClipboardData({ data: content })
  return { success: true, message: '已复制 JSON 到剪贴板', content }
  // #endif
}

/** 导出本地店铺缓存 JSON */
export function exportJson() {
  return saveJsonFile(buildExportFilename(), buildExportContent())
}

/** 导出本地收藏 JSON（仅收藏店铺，格式与导入兼容） */
export function exportFavoritesJson() {
  return saveJsonFile(buildFavoriteFilename(), buildFavoriteContent())
}

/** 从文本导入 JSON，校验通过后按 id 覆盖合并到本地缓存 */
export function importFromText(text) {
  const result = validateImportData(text)
  if (!result.valid) {
    return { success: false, errors: result.errors, count: 0 }
  }
  const merged = mergeShops(result.shops)
  return { success: true, errors: [], count: result.shops.length, total: merged.length }
}

/** H5 读取用户选择的 .json 文件 */
export function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('文件读取失败'))
    reader.readAsText(file, 'utf-8')
  })
}
