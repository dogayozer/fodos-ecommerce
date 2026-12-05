// /api/v1 uçtan uca doğrulama (yerel, CANLI veritabanına bağlıdır).
// Kullanım:
//   node --env-file=.env scripts/api-v1-smoke.mjs
// Ortam: BASE (varsayılan http://localhost:3001). Anahtarları betik kendisi üretir (ad: ZZ-API-TEST) ve sonda siler.
// Test verisi: barkodu "ZZ-API-TEST-" ile başlayan ürünler ve createdAt=2020-01-01 test siparişleri; sonda silinir.
import { PrismaClient } from '@prisma/client'
import { createHash, randomBytes } from 'node:crypto'

const BASE = process.env.BASE || 'http://localhost:3001'
const prisma = new PrismaClient()
let pass = 0
let fail = 0

function check(name, cond, extra = '') {
  if (cond) pass++
  else {
    fail++
    console.log('FAIL:', name, extra)
  }
}

async function mkKey(scopes) {
  const key = 'fdk_' + randomBytes(32).toString('base64url')
  await prisma.apiKey.create({
    data: { name: 'ZZ-API-TEST', prefix: key.slice(0, 8), keyHash: createHash('sha256').update(key).digest('hex'), scopes },
  })
  return key
}

async function call(key, method, path, body, headerName = 'authorization') {
  const headers = { 'content-type': 'application/json' }
  if (key) headers[headerName] = headerName === 'authorization' ? `Bearer ${key}` : key
  const res = await fetch(BASE + '/api/v1' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  let json = null
  try {
    json = await res.json()
  } catch {}
  return { status: res.status, json }
}

async function cleanup() {
  await prisma.order.deleteMany({ where: { orderNumber: { startsWith: 'ZZAPITEST' } } })
  await prisma.product.deleteMany({ where: { barcode: { startsWith: 'ZZ-API-TEST-' } } })
  await prisma.customer.deleteMany({ where: { email: 'zz-api-test@example.invalid' } })
  await prisma.apiKey.deleteMany({ where: { name: 'ZZ-API-TEST' } })
}

const BC1 = 'ZZ-API-TEST-1'
const BC_TR = 'ZZ-API-TEST-ÇŞ ğ 3/4'

try {
  await cleanup()
  const all = await mkKey('products:read,products:write,orders:read,orders:write')
  const pRead = await mkKey('products:read')
  const oRead = await mkKey('orders:read')
  const expired = await mkKey('products:read')
  await prisma.apiKey.updateMany({ where: { keyHash: createHash('sha256').update(expired).digest('hex') }, data: { expiresAt: new Date(Date.now() - 1000) } })
  const revoked = await mkKey('products:read')
  await prisma.apiKey.updateMany({ where: { keyHash: createHash('sha256').update(revoked).digest('hex') }, data: { revokedAt: new Date() } })

  // --- Kimlik doğrulama
  check('anahtarsız 401', (await call(null, 'GET', '/products')).status === 401)
  check('bozuk anahtar 401', (await call('fdk_bozuk', 'GET', '/products')).status === 401)
  check('süresi dolmuş 401', (await call(expired, 'GET', '/products')).status === 401)
  check('iptal edilmiş 401', (await call(revoked, 'GET', '/products')).status === 401)
  check('scope yok 403', (await call(oRead, 'GET', '/products')).status === 403)
  check('X-Api-Key kabul', (await call(pRead, 'GET', '/products?pageSize=1', undefined, 'x-api-key')).status === 200)
  const urlKey = await fetch(`${BASE}/api/v1/products?token=${pRead}&api_key=${pRead}&key=${pRead}`)
  check('URL anahtarı reddedilir', urlKey.status === 401)

  // --- Ürün okuma
  const list = await call(pRead, 'GET', '/products?pageSize=1000')
  check('liste 200, pageSize 100', list.status === 200 && list.json.pageSize === 100 && list.json.products.length <= 100, JSON.stringify(list.json).slice(0, 120))
  check('geçersiz updatedSince 400', (await call(pRead, 'GET', '/products?updatedSince=abc')).status === 400)
  check('olmayan barkod 404', (await call(pRead, 'GET', '/products/ZZ-YOK-1')).status === 404)
  check('kategoriler', (await call(pRead, 'GET', '/categories')).json?.categories?.length > 0)
  check('okuma anahtarı yazamaz 403', (await call(pRead, 'PATCH', `/products/${BC1}`, { stock: 1 })).status === 403)

  // --- Ürün yazma
  const c1 = await call(all, 'POST', '/products', { barcode: BC1, title: 'ZZ Test Ürün', salePrice: 10, stock: 5 })
  check('oluştur 201 inactive', c1.status === 201 && c1.json.status === 'inactive' && c1.json.stock === 5, JSON.stringify(c1.json))
  check('Türkçe slug', c1.json?.slug === 'zz-test-urun-ZZ-API-TEST-1', c1.json?.slug)
  check('fiyatsız create 400', (await call(all, 'POST', '/products', { barcode: 'ZZ-API-TEST-9', title: 'x' })).status === 400)
  check('barkodsuz create 400', (await call(all, 'POST', '/products', { title: 'x', salePrice: 1 })).status === 400)
  const p1 = await call(all, 'PATCH', `/products/${BC1}`, { salePrice: 12.5 })
  check('fiyat güncelle', p1.status === 200 && p1.json.salePrice === 12.5)
  const prod = await prisma.product.findUnique({ where: { barcode: BC1 }, select: { id: true } })
  const hist = await prisma.priceHistory.findMany({ where: { productId: prod.id } })
  check('PriceHistory yazıldı', hist.length === 1 && hist[0].oldPrice === 10 && hist[0].newPrice === 12.5)
  check('negatif fiyat 400', (await call(all, 'PATCH', `/products/${BC1}`, { salePrice: -3 })).status === 400)
  check('metin stok 400', (await call(all, 'PATCH', `/products/${BC1}`, { stock: 'abc' })).status === 400)
  check('boş gövde 400', (await call(all, 'PATCH', `/products/${BC1}`, {})).status === 400)
  check('olmayan ürün PATCH 404', (await call(all, 'PATCH', '/products/ZZ-YOK-1', { stock: 1 })).status === 404)
  const im = await call(all, 'PUT', `/products/${BC1}/images`, { images: ['https://example.com/a.jpg', '/b.jpg'] })
  check('resim PUT', im.status === 200 && im.json.images.join() === 'https://example.com/a.jpg,/b.jpg')
  check('ftp resim 400', (await call(all, 'PUT', `/products/${BC1}/images`, { images: ['ftp://a'] })).status === 400)
  const im2 = await call(all, 'PUT', `/products/${BC1}/images`, { images: [] })
  check('resimleri boşalt', im2.status === 200 && im2.json.images.length === 0)

  const ps = await call(all, 'PATCH', '/products/price-stock', {
    items: [
      { barcode: BC1, stock: 7, status: 'active' },
      { barcode: 'ZZ-YOK-99', stock: 1 },
      { barcode: BC1, stock: 1 },
      { barcode: BC1, salePrice: 'abc' },
      { barcode: BC1, title: 'zorla' },
    ],
  })
  const r = ps.json?.results || []
  check('price-stock kalem bazlı', ps.status === 200 && r[0]?.ok === true && r[1]?.ok === false && r[2]?.ok === false && r[3]?.ok === false && r[4]?.ok === false, JSON.stringify(r))
  check('price-stock yazıldı', (await call(pRead, 'GET', `/products/${BC1}`)).json.stock === 7)
  const big = await call(all, 'PATCH', '/products/price-stock', { items: Array.from({ length: 101 }, (_, i) => ({ barcode: 'ZZ-API-TEST-X' + i, stock: 1 })) })
  check('101 kalem 400', big.status === 400)

  const tr = await call(all, 'POST', '/products', { barcode: BC_TR, title: 'Çılgın Ürün', salePrice: 1 })
  check('Türkçe/boşluk/slash barkod oluştur', tr.status === 201 && tr.json.barcode === BC_TR, JSON.stringify(tr.json))
  const trGet = await call(pRead, 'GET', `/products/${encodeURIComponent(BC_TR)}`)
  check('Türkçe/boşluk/slash barkod getir', trGet.status === 200 && trGet.json.barcode === BC_TR, JSON.stringify(trGet.json))
  const trPatch = await call(all, 'PATCH', `/products/${encodeURIComponent(BC_TR)}`, { stock: 3 })
  check('Türkçe/boşluk/slash barkod PATCH', trPatch.status === 200 && trPatch.json.stock === 3)

  // --- Sipariş okuma (gerçek siparişlerde salt okuma)
  check('sipariş okuma anahtarı ürün okuyamaz 403', (await call(oRead, 'GET', '/products')).status === 403)
  check('products anahtarı sipariş okuyamaz 403', (await call(pRead, 'GET', '/orders')).status === 403)
  const ol = await call(oRead, 'GET', '/orders?pageSize=1000')
  check('sipariş listesi 200, pageSize 100', ol.status === 200 && ol.json.pageSize === 100 && Array.isArray(ol.json.orders), JSON.stringify(ol.json).slice(0, 150))
  check('status=zzz 400', (await call(oRead, 'GET', '/orders?status=zzz')).status === 400)
  check('store=zzz 400', (await call(oRead, 'GET', '/orders?store=zzz')).status === 400)
  check('geçersiz updatedSince 400', (await call(oRead, 'GET', '/orders?updatedSince=abc')).status === 400)
  check('olmayan sipariş 404', (await call(oRead, 'GET', '/orders/ORD000')).status === 404)
  const mpmList = await call(oRead, 'GET', '/orders?store=mpm&pageSize=5')
  check('store=mpm yalnız MPM', mpmList.status === 200 && mpmList.json.orders.every((o) => o.store === 'mpm'))
  for (const prefix of ['ORD', 'MPM']) {
    const real = await prisma.order.findFirst({ where: { orderNumber: { startsWith: prefix } }, select: { orderNumber: true, _count: { select: { items: true } } } })
    if (!real) {
      console.log('atlandı (canlıda yok):', prefix)
      continue
    }
    const g = await call(oRead, 'GET', `/orders/${real.orderNumber}`)
    check(`${prefix} siparişi tek uçtan bulunur`, g.status === 200 && g.json.orderNumber === real.orderNumber && g.json.items.length === real._count.items && 'shipping' in g.json && 'invoice' in g.json, JSON.stringify(g.json).slice(0, 150))
  }

  // --- Sipariş yazma (yalnız test siparişleri; gerçek siparişe dokunulmaz)
  const cust = await prisma.customer.upsert({
    where: { email: 'zz-api-test@example.invalid' },
    update: {},
    create: { email: 'zz-api-test@example.invalid', name: 'ZZ API Test', isGuest: true },
  })
  const mkOrder = (orderNumber, status) =>
    prisma.order.create({
      data: {
        orderNumber, status, totalAmount: 10, customerId: cust.id, createdAt: new Date('2020-01-01'),
        adminNotifiedAt: new Date(), confirmMailAt: new Date(),
        items: { create: [{ productId: prod.id, quantity: 1, price: 10 }] },
      },
    })
  await mkOrder('ZZAPITEST1', 'processing')
  await mkOrder('ZZAPITEST2', 'cancelled')
  const O1 = '/orders/ZZAPITEST1'
  check('okuma anahtarı sipariş yazamaz 403', (await call(oRead, 'PATCH', O1, { status: 'shipped' })).status === 403)
  for (const status of ['cancelled', 'pending', 'zzz']) {
    check(`status:${status} 400`, (await call(all, 'PATCH', O1, { status })).status === 400)
  }
  check('boş gövde 400', (await call(all, 'PATCH', O1, {})).status === 400)
  check('sendMail tek başına 400', (await call(all, 'PATCH', O1, { sendMail: false })).status === 400)
  check('fatura alanı 400', (await call(all, 'PATCH', O1, { invoiceNumber: 'X' })).status === 400)
  check('olmayan sipariş PATCH 404', (await call(all, 'PATCH', '/orders/ZZAPITEST404', { status: 'shipped' })).status === 404)
  const s1 = await call(all, 'PATCH', O1, { status: 'in_progress', sendMail: false })
  check('in_progress', s1.status === 200 && s1.json.status === 'in_progress')
  const s2 = await call(all, 'PATCH', O1, { status: 'shipped', shippingCompany: 'HepsiJET', trackingNumber: 'ZZ123', adminNote: 'api testi', sendMail: false })
  check('shipped + takip', s2.status === 200 && s2.json.status === 'shipped' && s2.json.shipping.trackingNumber === 'ZZ123' && s2.json.shipping.company === 'HepsiJET' && s2.json.adminNote === 'api testi', JSON.stringify(s2.json).slice(0, 200))
  const g1 = await call(oRead, 'GET', O1)
  check('GET ile doğrula', g1.json.status === 'shipped' && g1.json.shipping.trackingNumber === 'ZZ123' && g1.json.items[0].barcode === BC1)
  const dbo = await prisma.order.findUnique({ where: { orderNumber: 'ZZAPITEST1' }, select: { shippedMailAt: true, invoiceStatus: true } })
  check('sendMail:false mail göndermedi, fatura dokunulmadı', dbo.shippedMailAt === null && dbo.invoiceStatus === 'pending')
  const c409 = await call(all, 'PATCH', '/orders/ZZAPITEST2', { status: 'shipped', sendMail: false })
  check('iptal edilmiş sipariş 409', c409.status === 409)
  check('iptal edilmiş sipariş değişmedi', (await prisma.order.findUnique({ where: { orderNumber: 'ZZAPITEST2' } })).status === 'cancelled')

  console.log(`\n${pass} geçti, ${fail} kaldı`)
} finally {
  await cleanup()
  const left = await prisma.product.count({ where: { barcode: { startsWith: 'ZZ-API-TEST-' } } })
  const leftKeys = await prisma.apiKey.count({ where: { name: 'ZZ-API-TEST' } })
  console.log('temizlik: kalan test ürünü', left, 'kalan test anahtarı', leftKeys)
  await prisma.$disconnect()
}
process.exit(fail ? 1 : 0)
