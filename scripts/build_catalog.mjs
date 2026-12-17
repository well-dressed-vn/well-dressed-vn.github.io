import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { categories, fold, imageUrl, itemUrl } from '../web-helpers.mjs'

const privateWords = /\b(?:\x63ogs|\x6dargin|\x70rofit|\x63ookie|\x74oken|\x73ecret|\x65mail|\x70hone|\x61ddress|\x66actory)\b|\x76an\s*loc|\x63ongpt|\b\x73k[-_]/i
const privatePatterns = /\b[a-z]:[\\/]|[<>@]|\b0[35789](?:[ .()-]*\d){8}\b|(?:\b84|\+84)(?:[ .()-]*\d){9}\b|[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/i

function isPublic(value) {
  if (typeof value !== 'string') return false
  const normalized = fold(value.normalize('NFKC'))
  return !privateWords.test(normalized) && !privatePatterns.test(normalized)
}

function publicText(value, limit) {
  return isPublic(value) ? value.trim().slice(0, limit) : ''
}

function money(value) {
  if (typeof value === 'string' && /^\d+$/.test(value)) value = Number(value)
  return Number.isSafeInteger(value) && value >= 0 ? value : null
}

function itemId(value) {
  if (Number.isSafeInteger(value)) value = String(value)
  return typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value) && !/\s/.test(value)
    ? value : null
}

function publicList(value) {
  return Array.isArray(value)
    ? [...new Set(value.map(entry => publicText(entry, 48)).filter(Boolean))] : []
}

function normalizeImage(value) {
  if (!isPublic(value)) return null
  const source = value.trim()
  if (/^[a-z0-9_-]{8,180}$/i.test(source)) {
    return imageUrl(`https://down-vn.img.susercontent.com/file/${source}`)
  }
  return imageUrl(source)
}

function categoryFor(item, name) {
  if (typeof item.category_key === 'string' && Object.hasOwn(categories, item.category_key)) {
    return item.category_key
  }
  const label = fold(`${publicText(item.category_label, 48)} ${name}`)
  if (/\bhoodie\b/.test(label)) return 'hoodie'
  if (/\bsweater\b/.test(label)) return 'sweater'
  return /\bthun\b|\bt[- ]?shirt\b/.test(label) ? 'thun' : 'other'
}

export function buildCatalog(source) {
  const items = Array.isArray(source) ? source : source?.products ?? source?.items
  if (!Array.isArray(items)) throw new Error('Expected an array or a products/items array.')

  const products = []
  const seen = new Set()
  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const item_id = itemId(item.item_id)
    const name = publicText(item.name, 200)
    const promo_price = money(item.promo_price ?? item.normal_price)
    if (!item_id || !name || promo_price === null || seen.has(item_id)) continue
    seen.add(item_id)
    const normal_price = Math.max(promo_price, money(item.normal_price) ?? promo_price)
    const category_key = categoryFor(item, name)
    const images = Array.isArray(item.images)
      ? [...new Set(item.images.map(normalizeImage).filter(Boolean))] : []
    products.push({
      item_id, name, category_key, category_label: categories[category_key],
      normal_price, promo_price,
      discount_pct: normal_price ? Math.round((1 - promo_price / normal_price) * 100) : 0,
      sold: money(item.sold) ?? 0, stock: money(item.stock),
      colors: publicList(item.colors), sizes: publicList(item.sizes),
      images, shopee_url: itemUrl(item_id),
    })
  }

  if (items.length && !products.length) throw new Error('No valid products found.')
  return { is_sample: source?.is_sample === true, products }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values } = parseArgs({
      options: { input: { type: 'string' }, output: { type: 'string' } },
    })
    if (!values.input || !values.output) throw new Error()
    let catalog
    try {
      const raw = await readFile(values.input, 'utf8')
      catalog = buildCatalog(JSON.parse(raw.replace(/^\uFEFF/, '')))
    } catch {
      console.error('Không thể đọc hoặc chuẩn hóa catalog đầu vào.')
      process.exitCode = 1
    }
    if (catalog) await writeFile(values.output, JSON.stringify(catalog, null, 2) + '\n')
  } catch {
    console.error('Cách dùng: node scripts/build_catalog.mjs --input <path> --output data/catalog.json')
    process.exitCode = 1
  }
}
