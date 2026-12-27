/** 按关键词、分类与排序规则过滤店铺列表 */
export function filterAndSortShops(shops, options = {}) {
  const { keyword = '', category = '全部', sort = 'default' } = options
  const kw = String(keyword || '').trim().toLowerCase()

  let list = (Array.isArray(shops) ? shops : []).filter((shop) => {
    if (category && category !== '全部' && shop.category !== category) return false
    if (!kw) return true
    const haystack = [
      shop.name,
      shop.location,
      shop.category,
      ...(Array.isArray(shop.recommendedDishes) ? shop.recommendedDishes : []),
      ...(Array.isArray(shop.tags) ? shop.tags : [])
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(kw)
  })

  list = [...list]
  if (sort === 'rating') {
    list.sort((a, b) => Number(b.rating) - Number(a.rating) || Number(a.price) - Number(b.price))
  } else if (sort === 'price_asc') {
    list.sort((a, b) => Number(a.price) - Number(b.price) || Number(b.rating) - Number(a.rating))
  } else if (sort === 'price_desc') {
    list.sort((a, b) => Number(b.price) - Number(a.price) || Number(b.rating) - Number(a.rating))
  } else {
    list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
  }
  return list
}
