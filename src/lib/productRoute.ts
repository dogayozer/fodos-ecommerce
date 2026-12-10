import { prisma } from '@/lib/prisma'
import { WriteError, saveProduct } from '@/lib/productWrite'
import { err, productSelect } from '@/lib/apiV1'
import { guardPrices, parseProductInput, type ProductData } from '@/lib/productInput'

export async function readJson(req: Request): Promise<unknown> {
  return req.json().catch(() => undefined)
}

const DTO_COLUMNS: Record<string, string> = {
  title: 'title', brand: 'brand', model_code: 'modelCode', categoryId: 'categoryId', description_raw: 'description',
  sale_price: 'salePrice', reference_price: 'referencePrice', mpm_sale_price: 'mpmSalePrice',
  mpm_reference_price: 'mpmReferencePrice', stock_qty: 'stock', status: 'status', has_real_photo: 'hasRealPhoto',
  trendyol_url: 'trendyolUrl', compatible_models: 'compatibleModels',
}

export type UpsertResult =
  | { ok: false; barcode: string | null; status: number; error: string }
  | {
      ok: true
      barcode: string
      action: 'created' | 'updated' | 'unchanged'
      changes: string[]
      ignored: string[]
      product: Awaited<ReturnType<typeof saveProduct>>['product'] | null
    }

// Barkoda göre oluştur/güncelle (POST /products ve /products/batch). dryRun=true hiçbir şey yazmaz.
export async function upsertProduct(item: unknown, canPrice: boolean, dryRun = false): Promise<UpsertResult> {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) {
    return { ok: false, barcode: null, status: 400, error: 'Kalem bir JSON nesnesi olmalı.' }
  }
  const { barcode: rawBarcode, ...rest } = item as Record<string, unknown>
  const barcode = typeof rawBarcode === 'string' ? rawBarcode.trim() : ''
  if (!barcode) return { ok: false, barcode: null, status: 400, error: 'barcode zorunlu.' }

  const old = await prisma.product.findUnique({
    where: { barcode },
    select: { ...productSelect, categoryId: true, mpm_sale_price: true },
  })
  const parsed = parseProductInput(rest, old ? 'patch' : 'create')
  if (!parsed.ok) return { ok: false, barcode, status: 400, error: parsed.error }
  const { data, ignored } = guardPrices(parsed.data, canPrice, Boolean(old))

  // Yalnız gerçekten farklı olan alanlar yazılır; aynı veri tekrar gelirse ürün "güncellendi" sayılmaz.
  const changed: ProductData = {}
  for (const [key, value] of Object.entries(data)) {
    if (!old || (old as Record<string, unknown>)[key] !== value) (changed as Record<string, unknown>)[key] = value
  }
  const sameImages = old && parsed.images && old.images.map((i) => i.url).join('\n') === parsed.images.join('\n')
  const images = sameImages ? undefined : parsed.images
  const changes = Object.keys(changed).map((k) => DTO_COLUMNS[k] ?? k).concat(images ? ['images'] : [])

  if (old && changes.length === 0) return { ok: true, barcode, action: 'unchanged', changes, ignored, product: null }
  const action = old ? 'updated' : 'created'

  if (dryRun) {
    if (changed.categoryId && !(await prisma.category.findUnique({ where: { id: changed.categoryId }, select: { id: true } }))) {
      return { ok: false, barcode, status: 400, error: 'categoryId bulunamadı.' }
    }
    return { ok: true, barcode, action, changes, ignored, product: null }
  }
  try {
    const { product } = await saveProduct(barcode, changed, images)
    return { ok: true, barcode, action, changes, ignored, product }
  } catch (e) {
    if (e instanceof WriteError) return { ok: false, barcode, status: e.status, error: e.message }
    return { ok: false, barcode, status: 500, error: 'Sunucu hatası.' }
  }
}

export function handleWriteError(e: unknown): Response {
  if (e instanceof WriteError) return err(e.status, e.message)
  return err(500, 'Sunucu hatası.')
}
