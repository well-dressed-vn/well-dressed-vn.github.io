import {
  catalogCategories, formatPrice, imageUrl, itemUrl, productUrl, selectProducts, variantOptions,
} from './web-helpers.mjs'

const fallback = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"%3E%3Cpath fill="%23e5d8cd" stroke="%23796657" stroke-width="2" stroke-linejoin="round" d="M110 67 69 80 41 128l40 26 17-26v104h104V128l17 26 40-26-28-48-41-13c-10 28-70 28-80 0Z"/%3E%3Cpath fill="none" stroke="%23796657" stroke-width="2" d="M108 69c7 34 77 34 84 0M101 220h98"/%3E%3C/svg%3E'
const byId = id => document.getElementById(id)
const storageKey = 'well-dressed:interested:v1'
const detail = byId('detail')
const drawer = byId('saved')
const filters = byId('filters')
const minimum = byId('min-price')
const maximum = byId('max-price')
const discount = byId('discount-only')
const priceRanges = [
  { label: 'Tất cả giá' },
  { label: 'Dưới 300k', max: 299999 },
  { label: '300k–400k', min: 300000, max: 400000 },
  { label: 'Trên 400k', min: 400001 },
]
let products = []
let isSample = false
let loaded = false
let category = ''
let discountOnly = false
let saved = new Set()
try {
  const stored = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
  if (Array.isArray(stored)) saved = new Set(stored.filter(id => typeof id === 'string'))
} catch {
  // The list remains available in memory if storage is disabled.
}

function element(tag, text, className) {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  if (className) node.className = className
  return node
}

function button(text, handler, className = 'button') {
  const node = element('button', text, className)
  node.type = 'button'
  node.addEventListener('click', handler)
  return node
}

function photo(source, label, lazy = false) {
  const node = element('img', undefined, 'photo')
  node.alt = label
  node.width = 300
  node.height = 300
  if (lazy) node.loading = 'lazy'
  node.addEventListener('error', () => { node.src = fallback }, { once: true })
  node.src = imageUrl(source) ?? fallback
  return node
}

function checkout(item, text) {
  const url = productUrl(item.shopee_url)
  if (isSample || !url || url !== itemUrl(item.item_id)) {
    const disabled = element('button', text, 'button primary')
    disabled.type = 'button'
    disabled.disabled = true
    return disabled
  }
  const link = element('a', text, 'button primary')
  link.href = url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  return link
}

function priceBlock(item) {
  const row = element('div', undefined, 'price')
  row.append(element('strong', formatPrice(item.promo_price)))
  if (item.normal_price > item.promo_price) row.append(element('del', formatPrice(item.normal_price)))
  return row
}

function updateSaveButton(node) {
  const selected = saved.has(node.dataset.saveId)
  const label = selected ? 'Bỏ lưu Quan tâm' : 'Lưu Quan tâm'
  node.setAttribute('aria-pressed', String(selected))
  if (node.classList.contains('heart')) {
    node.textContent = selected ? '♥' : '♡'
  } else {
    node.textContent = label
  }
}

function saveButton(item, quick = false) {
  const node = button('', () => toggleSaved(item.item_id), quick ? 'heart' : 'button')
  node.dataset.saveId = item.item_id
  if (quick) node.setAttribute('aria-label', `Quan tâm: ${item.name}`)
  updateSaveButton(node)
  return node
}

function card(item) {
  const article = element('article', undefined, 'product-card')
  const picture = element('div', undefined, 'product-picture')
  picture.append(photo(item.images[0], item.name, true))
  if (item.discount_pct > 0) picture.append(element('span', `-${item.discount_pct}%`, 'discount'))
  picture.append(saveButton(item, true))
  const info = element('div', undefined, 'product-info')
  const actions = element('div', undefined, 'card-actions')
  actions.append(button('Xem chi tiết', () => openDetail(item)), checkout(item, 'Mua trên Shopee'))
  info.append(
    element('h3', item.name), priceBlock(item),
    element('p', `Đã bán ${new Intl.NumberFormat('vi-VN').format(item.sold)}`, 'sold'),
    actions,
  )
  article.append(picture, info)
  return article
}

function openDetail(item) {
  byId('product-title').textContent = item.name
  const gallery = element('div', undefined, 'gallery')
  const images = item.images.filter(imageUrl)
  let activeImage = photo(images[0], item.name)
  gallery.append(activeImage)
  if (images.length > 1) {
    const thumbs = element('div', undefined, 'thumbs')
    const buttons = images.map((source, index) => {
      const thumb = button('', () => {
        const next = photo(source, `${item.name} · Ảnh ${index + 1}`)
        activeImage.replaceWith(next)
        activeImage = next
        buttons.forEach((node, position) => node.setAttribute('aria-pressed', String(index === position)))
      }, 'thumb')
      thumb.setAttribute('aria-label', `Xem ảnh ${index + 1}`)
      thumb.setAttribute('aria-pressed', String(index === 0))
      thumb.append(photo(source, ''))
      return thumb
    })
    thumbs.append(...buttons)
    gallery.append(thumbs)
  }

  const info = element('div', undefined, 'detail-info')
  info.append(element('p', item.category_label, 'sold'), priceBlock(item))
  for (const [label, values] of [['Màu sắc', item.colors], ['Size', item.sizes]]) {
    const variants = element('div', undefined, 'variants')
    for (const value of values) variants.append(element('span', value))
    if (!values.length) variants.append(element('span', 'Xem trên Shopee'))
    info.append(element('h3', label), variants)
  }
  const actions = element('div', undefined, 'detail-actions')
  actions.append(checkout(item, 'Mua ngay trên Shopee'), saveButton(item))
  info.append(actions)
  byId('detail-body').replaceChildren(gallery, info)
  detail.showModal()
}

function updateSavedCount() {
  byId('saved-count').textContent = products.filter(item => saved.has(item.item_id)).length
}

function toggleSaved(id) {
  if (saved.has(id)) saved.delete(id)
  else saved.add(id)
  try {
    localStorage.setItem(storageKey, JSON.stringify([...saved]))
  } catch {
    // Storage may be unavailable in private browsing or disabled by policy.
  }
  updateSavedCount()
  for (const node of document.querySelectorAll('[data-save-id]')) {
    if (node.dataset.saveId === id) updateSaveButton(node)
  }
}

function renderSaved() {
  const body = byId('saved-body')
  const items = products.filter(item => saved.has(item.item_id))
  if (!items.length) {
    body.replaceChildren(element('p', 'Bạn chưa lưu sản phẩm nào.', 'sold'))
    return
  }
  body.replaceChildren(...items.map(item => {
    const row = element('article', undefined, 'saved-item')
    const info = element('div')
    info.append(element('h3', item.name), priceBlock(item))
    info.append(button('Xem chi tiết', () => {
      drawer.close()
      openDetail(item)
    }), button('Bỏ lưu', () => {
      toggleSaved(item.item_id)
      renderSaved()
      drawer.querySelector('.close').focus()
    }), checkout(item, 'Mua trên Shopee'))
    row.append(photo(item.images[0], '', true), info)
    return row
  }))
}

function render() {
  if (!loaded) return
  const min = minimum.value === '' ? undefined : minimum.valueAsNumber
  const max = maximum.value === '' ? undefined : maximum.valueAsNumber
  const invalid = !minimum.validity.valid || !maximum.validity.valid || (min != null && max != null && min > max)
  priceChips.forEach((chip, index) => {
    const range = priceRanges[index]
    chip.setAttribute('aria-pressed', String(!invalid && range.min === min && range.max === max))
  })
  discount.setAttribute('aria-pressed', String(discountOnly))
  for (const tab of byId('categories').children) {
    tab.setAttribute('aria-pressed', String(tab.dataset.category === category))
  }
  const matches = invalid ? [] : selectProducts(products, {
    category, search: byId('search').value, sort: byId('sort').value,
    min, max, color: byId('color').value, size: byId('size').value, discountOnly,
  })
  byId('result-count').textContent = `${matches.length} sản phẩm`
  const status = byId('catalog-status')
  status.textContent = invalid ? 'Nhập khoảng giá hợp lệ.' : 'Không tìm thấy sản phẩm phù hợp.'
  status.hidden = matches.length > 0
  byId('products').replaceChildren(...matches.map(card))
}

const priceChips = priceRanges.map(({ label, min, max }) => button(label, () => {
  minimum.value = min ?? ''
  maximum.value = max ?? ''
  render()
}, 'button chip'))
byId('price-chips').append(...priceChips)
discount.addEventListener('click', () => {
  discountOnly = !discountOnly
  render()
})
byId('clear-filters').addEventListener('click', () => {
  filters.reset()
  byId('search').value = ''
  category = ''
  discountOnly = false
  render()
})
byId('search').addEventListener('input', render)
filters.addEventListener('input', render)
filters.addEventListener('submit', event => event.preventDefault())
byId('open-saved').addEventListener('click', () => {
  renderSaved()
  drawer.showModal()
})

try {
  const response = await fetch('./data/catalog.json')
  if (!response.ok) throw new Error()
  const catalog = await response.json()
  if (!Array.isArray(catalog.products)) throw new Error()
  products = catalog.products
  isSample = catalog.is_sample === true
  byId('shop-count').textContent = `${products.length} Sản Phẩm`
  byId('shop-count').hidden = false
  byId('categories').append(...catalogCategories(products).map(({ key, label, count }) => {
    const tab = button(`${label} (${count})`, () => {
      category = key
      render()
    }, 'category')
    tab.dataset.category = key
    return tab
  }))
  for (const [id, field] of [['color', 'colors'], ['size', 'sizes']]) {
    byId(id).append(...variantOptions(products, field).map(value => {
      const option = element('option', value)
      option.value = value
      return option
    }))
  }
  byId('top-products').replaceChildren(...selectProducts(products).slice(0, 4).map(card))
  byId('top-section').hidden = products.length === 0
  byId('sample-note').hidden = !isSample
  loaded = true
  updateSavedCount()
  render()
} catch {
  byId('catalog-status').textContent = 'Không thể tải danh sách sản phẩm. Vui lòng tải lại trang.'
}
