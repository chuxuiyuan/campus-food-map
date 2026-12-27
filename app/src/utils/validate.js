const isNumber = (v) => typeof v === 'number' && Number.isFinite(v)

/**
 * JSON 导入校验
 * 规则：必须为数组；每项含 id 和 name；price 为数字且 >= 0；rating 在 0～5；重复 id 后者覆盖前者
 * 返回 { valid, shops, errors }
 */
export function validateImportData(raw) {
  let data = raw
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw)
    } catch (e) {
      return { valid: false, shops: [], errors: [`JSON 解析失败：${e.message}`] }
    }
  }

  if (!Array.isArray(data)) {
    return { valid: false, shops: [], errors: ['导入内容必须是一个 JSON 数组'] }
  }

  const errors = []
  const deduped = new Map()
  data.forEach((item, index) => {
    const at = `第 ${index + 1} 条`
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${at}：必须是对象`)
      return
    }
    if (typeof item.id !== 'string' || !item.id.trim()) {
      errors.push(`${at}：缺少有效的 id`)
      return
    }
    if (typeof item.name !== 'string' || !item.name.trim()) {
      errors.push(`${at}：缺少有效的 name`)
      return
    }
    if (!isNumber(Number(item.price)) || item.price === '' || item.price === null || item.price === undefined) {
      errors.push(`${at}：price 必须是数字`)
    } else if (Number(item.price) < 0) {
      errors.push(`${at}：price 不能小于 0`)
    }
    if (item.rating !== undefined && item.rating !== null && item.rating !== '') {
      if (!isNumber(Number(item.rating))) {
        errors.push(`${at}：rating 必须是数字`)
      } else if (Number(item.rating) < 0 || Number(item.rating) > 5) {
        errors.push(`${at}：rating 必须在 0～5 之间`)
      }
    }
    if (item.tags !== undefined && !Array.isArray(item.tags)) {
      errors.push(`${at}：tags 必须是数组`)
    }
    if (item.recommendedDishes !== undefined && !Array.isArray(item.recommendedDishes)) {
      errors.push(`${at}：recommendedDishes 必须是数组`)
    }

    deduped.set(item.id.trim(), {
      ...item,
      id: item.id.trim(),
      price: Number(item.price),
      rating: item.rating === undefined || item.rating === null || item.rating === '' ? 0 : Number(item.rating),
      tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
      recommendedDishes: Array.isArray(item.recommendedDishes) ? item.recommendedDishes.map(String) : []
    })
  })

  return {
    valid: errors.length === 0,
    shops: errors.length === 0 ? Array.from(deduped.values()) : [],
    errors
  }
}
