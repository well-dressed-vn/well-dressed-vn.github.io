export const SHOP_ID = '693556647'
export const categories = Object.freeze({
  thun: 'Áo Thun', sweater: 'Áo Sweater', hoodie: 'Áo Hoodie', other: 'Khác',
})

const productPattern = /^https:\/\/shopee\.vn\/product\/693556647\/[0-9]+$/
const imagePattern = /^https:\/\/down-vn\.img\.susercontent\.com\/file\/[A-Za-z0-9_.-]+$/

export function productUrl(value) {
  return typeof value === 'string' && productPattern.test(value) && !/\s/.test(value)
    ? value : null
}

export function imageUrl(value) {
  if (typeof value !== 'string' || !imagePattern.test(value)) return null
  // URL canonicalizes dot segments and strips trailing controls.
  return new URL(value).href === value ? value : null
}

export function itemUrl(id) {
  return productUrl(`https://shopee.vn/product/${SHOP_ID}/${id}`)
}

export function fold(text) {
  return text.normalize('NFD').replace(/\p{Mark}/gu, '').toLowerCase().replaceAll('đ', 'd')
}

export function catalogCategories(products) {
  const counts = new Map()
  for (const { category_key } of products) {
    counts.set(category_key, (counts.get(category_key) ?? 0) + 1)
  }
  const tabs = [{ key: '', label: 'Tất cả', count: products.length }]
  for (const [key, label] of Object.entries(categories)) {
    if (counts.has(key)) tabs.push({ key, label, count: counts.get(key) })
  }
  return tabs
}

const sizeOrder = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', '4XL', '5XL', '6XL']
const variantKey = value => value.trim().normalize('NFC').toLocaleLowerCase('vi')

export function variantOptions(products, field) {
  const options = new Map()
  for (const item of products) {
    for (const variant of item[field] ?? []) {
      if (typeof variant !== 'string' || !variant.trim()) continue
      const value = variant.trim()
      const key = variantKey(value)
      if (!options.has(key)) options.set(key, value)
    }
  }
  const getRank = value => {
    const index = sizeOrder.indexOf(value.toUpperCase())
    return index < 0 ? sizeOrder.length : index
  }
  return [...options.values()].sort((a, b) =>
    (field === 'sizes' ? getRank(a) - getRank(b) : 0) || a.localeCompare(b, 'vi', { numeric: true }),
  )
}

const currency = new Intl.NumberFormat('vi-VN')
export const formatPrice = value => `${currency.format(value)}đ`

const compare = {
  sold: (a, b) => b.sold - a.sold,
  low: (a, b) => a.promo_price - b.promo_price,
  high: (a, b) => b.promo_price - a.promo_price,
  discount: (a, b) => b.discount_pct - a.discount_pct,
}

export function selectProducts(products, {
  search = '', category = '', min, max, color = '', size = '', discountOnly = false, sort = 'sold',
} = {}) {
  const words = fold(search.trim()).split(/\s+/)
  const colorKey = variantKey(color)
  const sizeKey = variantKey(size)
  return products.filter(item => {
    const searchable = fold(`${item.name} ${item.category_label} ${item.item_id}`)
    return words.every(word => searchable.includes(word)) &&
      (!category || item.category_key === category) &&
      (min == null || item.promo_price >= min) &&
      (max == null || item.promo_price <= max) &&
      (!colorKey || item.colors?.some(value => variantKey(value) === colorKey)) &&
      (!sizeKey || item.sizes?.some(value => variantKey(value) === sizeKey)) &&
      (!discountOnly || item.discount_pct > 0)
  }).sort(Object.hasOwn(compare, sort) ? compare[sort] : compare.sold)
}
