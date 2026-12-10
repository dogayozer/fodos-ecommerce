// Ürün girdisi doğrulaması (DB'siz). Kurallar api/admin/products PATCH ile aynı:
// fiyat >= 0, durum active|inactive|out_of_stock, resim http(s):// veya / ile başlar.

export const PRODUCT_STATUSES = ['active', 'inactive', 'out_of_stock'] as const

export type ProductData = {
  title?: string
  brand?: string | null
  model_code?: string | null
  categoryId?: string | null
  description_raw?: string | null
  sale_price?: number
  reference_price?: number | null
  mpm_sale_price?: number | null
  mpm_reference_price?: number | null
  stock_qty?: number
  status?: string
  has_real_photo?: boolean
  trendyol_url?: string | null
  compatible_models?: string | null
}

// API'den gelen açıklama sitede HTML olarak basılır: yalnız aşağıdaki etiketler, öznitelikSİZ kalır.
// Geriye kalan her "<" kaçırılır; çıktıda bu listenin dışında etiket oluşamaz.
const ALLOWED_TAGS = new Set(['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'div', 'span'])

export function sanitizeHtml(html: string): string {
  return html
    .replace(/<(script|style)\b[\s\S]*?(<\/\1\s*>|$)/gi, '')
    .replace(/<!--[\s\S]*?(-->|$)/g, '')
    .replace(/<(\/?)([A-Za-z][A-Za-z0-9]*)\b[^<>]*>|</g, (_m, slash: string, name: string | undefined) => {
      if (name === undefined) return '&lt;'
      const n = name.toLowerCase()
      return ALLOWED_TAGS.has(n) ? `<${slash}${n}>` : ''
    })
}

const PRICE_FIELDS = [
  ['sale_price', 'salePrice'],
  ['reference_price', 'referencePrice'],
  ['mpm_sale_price', 'mpmSalePrice'],
  ['mpm_reference_price', 'mpmReferencePrice'],
  ['stock_qty', 'stock'],
] as const

// "prices:write" yetkisi olmayan anahtar mevcut ürünün fiyatını ve stoğunu değiştiremez.
export function guardPrices(data: ProductData, canPrice: boolean, exists: boolean): { data: ProductData; ignored: string[] } {
  if (canPrice || !exists) return { data, ignored: [] }
  const out = { ...data }
  const ignored: string[] = []
  for (const [col, name] of PRICE_FIELDS) {
    if (col in out) {
      delete out[col]
      ignored.push(name)
    }
  }
  return { data: out, ignored }
}

export type ParsedProduct =
  | { ok: true; data: ProductData; images?: string[] }
  | { ok: false; error: string }

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error })

function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(',', '.'))
    return Number.isFinite(n) ? n : null
  }
  return null
}

const isObject = (b: unknown): b is Record<string, unknown> =>
  typeof b === 'object' && b !== null && !Array.isArray(b)

export function parseProductInput(body: unknown, mode: 'create' | 'patch'): ParsedProduct {
  if (!isObject(body)) return fail('Gövde bir JSON nesnesi olmalı.')
  const data: ProductData = {}
  let images: string[] | undefined

  if ('title' in body) {
    const t = typeof body.title === 'string' ? body.title.trim() : ''
    if (!t) return fail('title boş olamaz.')
    data.title = t
  }
  for (const [key, col] of [['brand', 'brand'], ['modelCode', 'model_code'], ['categoryId', 'categoryId']] as const) {
    if (key in body) {
      const v = body[key]
      if (v === null || v === '') data[col] = null
      else if (typeof v === 'string') data[col] = v.trim()
      else return fail(`${key} metin olmalı.`)
    }
  }
  if ('description' in body) {
    if (body.description !== null && typeof body.description !== 'string') return fail('description metin olmalı.')
    data.description_raw = typeof body.description === 'string' ? sanitizeHtml(body.description) : null
  }
  if ('trendyolUrl' in body) {
    const v = body.trendyolUrl
    if (v === null || v === '') data.trendyol_url = null
    else if (typeof v === 'string' && /^https?:\/\//.test(v.trim())) data.trendyol_url = v.trim()
    else return fail('trendyolUrl http(s):// ile başlamalı.')
  }
  if ('compatibleModels' in body) {
    const v = body.compatibleModels
    if (v === null || v === '') data.compatible_models = null
    else if (typeof v === 'string') data.compatible_models = v.trim()
    else if (Array.isArray(v) && v.every((m) => typeof m === 'string')) {
      data.compatible_models = v.map((m: string) => m.trim()).filter(Boolean).join(', ') || null
    } else return fail('compatibleModels metin veya metin dizisi olmalı.')
  }

  if ('salePrice' in body) {
    const n = toNumber(body.salePrice)
    if (n === null || n < 0) return fail('salePrice geçersiz (sayı ve >= 0 olmalı).')
    data.sale_price = n
  }
  for (const [key, col] of [
    ['referencePrice', 'reference_price'],
    ['mpmSalePrice', 'mpm_sale_price'],
    ['mpmReferencePrice', 'mpm_reference_price'],
  ] as const) {
    if (key in body) {
      if (body[key] === null) data[col] = null
      else {
        const n = toNumber(body[key])
        if (n === null || n < 0) return fail(`${key} geçersiz (sayı ve >= 0 olmalı, temizlemek için null).`)
        data[col] = n
      }
    }
  }
  if ('stock' in body) {
    const n = toNumber(body.stock)
    if (n === null || n < 0 || !Number.isInteger(n)) return fail('stock geçersiz (tam sayı ve >= 0 olmalı).')
    data.stock_qty = n
  }
  if ('status' in body) {
    if (typeof body.status !== 'string' || !(PRODUCT_STATUSES as readonly string[]).includes(body.status)) {
      return fail(`status geçersiz (${PRODUCT_STATUSES.join('|')}).`)
    }
    data.status = body.status
  }
  if ('hasRealPhoto' in body) {
    if (typeof body.hasRealPhoto !== 'boolean') return fail('hasRealPhoto true/false olmalı.')
    data.has_real_photo = body.hasRealPhoto
  }
  if ('images' in body) {
    const r = parseImages(body.images)
    if (!r.ok) return r
    images = r.images
  }

  if (mode === 'create') {
    if (!data.title) return fail('title zorunlu.')
    if (data.sale_price === undefined) return fail('salePrice zorunlu.')
    data.status ??= 'inactive'
    data.stock_qty ??= 0
  } else if (Object.keys(data).length === 0 && images === undefined) {
    return fail('Güncellenecek alan yok.')
  }
  return { ok: true, data, images }
}

export function parseImages(v: unknown): { ok: true; images: string[] } | { ok: false; error: string } {
  if (!Array.isArray(v)) return fail('images bir dizi olmalı.')
  const list = v.map((u) => (typeof u === 'string' ? u.trim() : '')).filter(Boolean)
  if (list.length !== v.length) return fail('images yalnız boş olmayan metinlerden oluşmalı.')
  if (list.some((u) => !/^https?:\/\//.test(u) && !u.startsWith('/'))) {
    return fail('Resim adresleri http(s):// ile veya / ile başlamalı.')
  }
  return { ok: true, images: list }
}

const PRICE_STOCK_KEYS = ['barcode', 'salePrice', 'mpmSalePrice', 'stock', 'status']

export function parsePriceStockItem(
  item: unknown
): { ok: true; barcode: string; data: ProductData } | { ok: false; error: string } {
  if (!isObject(item)) return fail('Kalem bir nesne olmalı.')
  const barcode = typeof item.barcode === 'string' ? item.barcode.trim() : ''
  if (!barcode) return fail('barcode zorunlu.')
  const extra = Object.keys(item).filter((k) => !PRICE_STOCK_KEYS.includes(k))
  if (extra.length) return fail(`İzin verilmeyen alan: ${extra.join(', ')}.`)
  const { barcode: _b, ...rest } = item
  const r = parseProductInput(rest, 'patch')
  return r.ok ? { ok: true, barcode, data: r.data } : r
}
