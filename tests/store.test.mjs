import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { access, mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildCatalog } from '../scripts/build_catalog.mjs'
import {
  catalogCategories, formatPrice, imageUrl, productUrl, selectProducts, variantOptions,
} from '../web-helpers.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const asset = file => readFile(join(root, file), 'utf8')
const keys = [
  'item_id', 'name', 'category_key', 'category_label', 'normal_price', 'promo_price',
  'discount_pct', 'sold', 'stock', 'colors', 'sizes', 'images', 'shopee_url',
].sort()
const sample = { item_id: '123', name: 'Áo Thun Đen', normal_price: 375000, promo_price: 280500 }
const internalFields = Object.fromEntries([
  '\x63ogs', '\x6dargin', '\x70rofit', '\x63ookie', '\x74oken', '\x73ecret',
  '\x65mail', '\x70hone', '\x61ddress', '\x66actory',
].map(key => [key, 'dummy']))
const internalLabel = 'V\u1ea1n L\u1ed9c'
const localNumber = '\x3090 123 4567'

test('build CLI emits only public fields and normalizes catalog values', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'wd-catalog-test-'))
  try {
    const input = join(dir, 'source.json')
    const output = join(dir, 'output.json')
    await writeFile(input, JSON.stringify({
      is_sample: true,
      ...internalFields,
      products: [{
        ...sample,
        ...internalFields,
        category_label: internalLabel,
        colors: [' Đen ', 'Đen', internalLabel, '\x63ongpt', '\x73k-fake-marker', 'demo\x40example.invalid'],
        sizes: ['M', '\x47:\\private', '\x43:\\private', '\x66actory', '<b>XSS</b>', localNumber],
        images: [
          'vn-11134201-example', 'https://down-vn.img.susercontent.com/file/vn-11134201-example',
          'https://down-vn.img.susercontent.com/file/vn-11134201-alternate',
          'javascript:alert(1)', 'data:image/svg+xml,test', 'https://down-vn.img.susercontent.com.bad/file/img',
          'http://down-vn.img.susercontent.com/file/img', 'https://down-vn.img.susercontent.com/file/img?key=dummy',
          'https://down-vn.img.susercontent.com/other/img.jpg',
          'https://down-vn.img.susercontent.com/file/sub/img.jpg',
        ],
        shopee_url: 'https://shopee.vn.evil.invalid/product/693556647/123',
      }, { ...sample, item_id: '124', name: `Xưởng ${internalLabel}` }],
    }))
    const run = spawnSync(process.execPath, [join(root, 'scripts/build_catalog.mjs'), '--input', input, '--output', output], {
      cwd: root, encoding: 'utf8',
    })
    assert.equal(run.status, 0, run.stderr)
    const result = JSON.parse(await readFile(output, 'utf8'))
    assert.deepEqual(Object.keys(result).sort(), ['is_sample', 'products'])
    assert.equal(result.is_sample, true)
    assert.equal(result.products.length, 1)
    const [item] = result.products
    assert.deepEqual(Object.keys(item).sort(), keys)
    assert.deepEqual(item.colors, ['Đen'])
    assert.deepEqual(item.sizes, ['M'])
    assert.deepEqual(item.images, [
      'https://down-vn.img.susercontent.com/file/vn-11134201-example',
      'https://down-vn.img.susercontent.com/file/vn-11134201-alternate',
    ])
    assert.equal(item.category_key, 'thun')
    assert.equal(item.discount_pct, 25)
    assert.equal(item.shopee_url, 'https://shopee.vn/product/693556647/123')
    assert.equal(item.stock, null)
  } finally {
    await rm(join(dir, 'source.json'), { force: true })
    await rm(join(dir, 'output.json'), { force: true })
    await rmdir(dir)
  }
})

test('Contact number filtering keeps 11-digit product IDs in public model names', () => {
  const ids = ['50823097393', '50423112475', '50515804716', '50857435620']
  const { products } = buildCatalog(ids.map(item_id => ({
    ...sample,
    item_id,
    name: `Áo Thun ${item_id}`,
    colors: ['Đen', '\x30823097393', localNumber, `+84 ${localNumber.slice(1)}`],
  })))
  assert.deepEqual(products.map(item => item.item_id), ids)
  assert.ok(products.every(item => item.colors.length === 1 && item.colors[0] === 'Đen'))
})

test('Category keys must be strings and invalid types fall back to the product name', () => {
  const { products } = buildCatalog([{ ...sample, category_key: ['hoodie'] }])
  assert.equal(products[0].category_key, 'thun')
  assert.equal(products[0].category_label, 'Áo Thun')
})

test('URL validators enforce protocol, host and product shop ID', () => {
  for (const value of [
    '//shopee.vn/product/693556647/123',
    'https://shopee.vn\x40fake.invalid/product/693556647/123',
    'https://shopee.vn/product/1/123',
    'https://shopee.vn/product/693556647/123\n',
    'https://shopee.vn/product/693556647/123?redirect=x',
    'javascript:alert(1)',
  ]) assert.equal(productUrl(value), null)
  for (const value of [
    'https://down-vn.img.susercontent.com\x40fake.invalid/file/img',
    'https://down-vn.img.susercontent.com:443/file/img',
    'https://down-vn.img.susercontent.com/other/img.jpg',
    'https://down-vn.img.susercontent.com/file/sub/img.jpg',
    'https://down-vn.img.susercontent.com/file/.',
    'https://down-vn.img.susercontent.com/file/..',
    'https://down-vn.img.susercontent.com/file/%2e%2e',
    'https://down-vn.img.susercontent.com/file/img?',
    'https://down-vn.img.susercontent.com/file/img#x',
    'https://down-vn.img.susercontent.com/file/img\n',
    'data:image/svg+xml,test',
  ]) assert.equal(imageUrl(value), null)
  assert.ok(productUrl('https://shopee.vn/product/693556647/123'))
  assert.ok(imageUrl('https://down-vn.img.susercontent.com/file/vn-123.webp'))
})

test('search, filters, sort and Vietnamese price formatting', () => {
  const { products } = buildCatalog([
    { ...sample, sold: 20 },
    { ...sample, item_id: '456', name: 'Áo Hoodie Trắng', promo_price: 200000, sold: 5 },
    { ...sample, item_id: '789', name: 'Áo Sweater', promo_price: 320000, sold: 12 },
  ])
  const ids = options => selectProducts(products, options).map(item => item.item_id)
  assert.deepEqual(ids({ search: 'den AO' }), ['123'])
  assert.deepEqual(ids({ search: '456' }), ['456'])
  assert.deepEqual(ids({ category: 'hoodie', max: 200000, min: 200000 }), ['456'])
  assert.deepEqual(ids({ max: 0 }), [])
  assert.deepEqual(ids({ sort: 'low' }), ['456', '123', '789'])
  assert.deepEqual(ids({ sort: 'high' }), ['789', '123', '456'])
  assert.deepEqual(ids({ sort: 'discount' }), ['456', '123', '789'])
  assert.deepEqual(ids({ sort: 'sold' }), ['123', '789', '456'])
  assert.equal(formatPrice(280500), '280.500đ')
})

test('catalog category counts include all products and omit empty category tabs', () => {
  const { products } = buildCatalog([
    sample,
    { ...sample, item_id: '456', name: 'Áo Hoodie' },
    { ...sample, item_id: '789', name: 'Áo Hoodie Có Túi' },
  ])
  assert.deepEqual(catalogCategories(products), [
    { key: '', label: 'Tất cả', count: 3 },
    { key: 'thun', label: 'Áo Thun', count: 1 },
    { key: 'hoodie', label: 'Áo Hoodie', count: 2 },
  ])
})

test('variant options follow size order and combine with discount and price filters', () => {
  const { products } = buildCatalog([
    { ...sample, colors: ['Đen'], sizes: ['2XL', 'S', 'L'] },
    { ...sample, item_id: '456', colors: ['đen'], sizes: ['XL', 'L'], promo_price: 375000 },
    { ...sample, item_id: '789', colors: ['Trắng'], sizes: ['XXL', 'M', 'L'], promo_price: 310000 },
  ])
  assert.deepEqual(variantOptions(products, 'sizes'), ['S', 'M', 'L', 'XL', 'XXL', '2XL'])
  assert.deepEqual(variantOptions(products, 'colors'), ['Đen', 'Trắng'])
  const ids = options => selectProducts(products, options).map(item => item.item_id)
  assert.deepEqual(ids({ color: 'đen', size: 'l' }), ['123', '456'])
  assert.deepEqual(ids({ discountOnly: true }), ['123', '789'])
  assert.deepEqual(ids({ color: 'Đen', size: 'L', discountOnly: true, max: 299999 }), ['123'])
  assert.deepEqual(ids({ color: 'Đen', size: 'XL', discountOnly: true }), [])
})

test('published catalog is canonical and public', async () => {
  const catalog = JSON.parse(await asset('data/catalog.json'))
  assert.deepEqual(buildCatalog(catalog), catalog)
  assert.ok(catalog.products.length)
  assert.ok(catalog.products.every(item => Object.keys(item).sort().join() === keys.join()))
})

test('static files use relative paths and safe DOM sinks', async () => {
  await access(join(root, '.nojekyll'))
  const [html, js, css] = await Promise.all([asset('index.html'), asset('app.js'), asset('styles.css')])
  assert.match(html, /href="\.\/styles\.css"/)
  assert.match(html, /src="\.\/app\.js"/)
  assert.match(js, /fetch\('\.\/data\/catalog\.json'\)/)
  assert.match(js, /from '\.\/web-helpers\.mjs'/)
  assert.doesNotMatch(html, /\b(?:src|href)="\//)
  assert.doesNotMatch(css, /url\(\s*['"]?\//)
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/)
  assert.match(js, /document\.createElement/)
  assert.match(js, /\.textContent/)
  assert.match(js, /node\.src = imageUrl\(source\) \?\? fallback/)
  assert.match(js, /const url = productUrl\(item\.shopee_url\)/)
  assert.match(js, /link\.rel = 'noopener noreferrer'/)
  assert.match(css, /#ee4d2d/)
  assert.match(css, /#f5f5f5/)
})
