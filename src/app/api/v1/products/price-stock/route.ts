import { prisma } from '@/lib/prisma'
import { requireScope } from '@/lib/apiKey'
import { err, json } from '@/lib/apiV1'
import { parsePriceStockItem } from '@/lib/productInput'
import { saveProduct, WriteError } from '@/lib/productWrite'
import { readJson } from '@/lib/productRoute'

export const dynamic = 'force-dynamic'

// Toplu fiyat/stok/durum. Kalemler bağımsızdır: biri hatalı diye diğerleri engellenmez; her kalem kendi transaction'ında yazılır.
export async function PATCH(req: Request) {
  const auth = await requireScope(req, 'products:write')
  if (!auth.ok) return auth.res

  if (!auth.scopes.includes('prices:write')) return err(403, 'Bu anahtarın "prices:write" yetkisi yok.')

  const body = (await readJson(req)) as { items?: unknown } | undefined
  if (!body || !Array.isArray(body.items) || body.items.length === 0) return err(400, 'items boş olmayan bir dizi olmalı.')
  if (body.items.length > 100) return err(400, 'Tek istekte en çok 100 kalem gönderilebilir.')

  const results: { barcode: string | null; ok: boolean; error?: string }[] = []
  const seen = new Set<string>()
  for (const item of body.items) {
    const parsed = parsePriceStockItem(item)
    if (!parsed.ok) {
      const bc = (item as { barcode?: unknown } | null)?.barcode
      results.push({ barcode: typeof bc === 'string' ? bc : null, ok: false, error: parsed.error })
      continue
    }
    if (seen.has(parsed.barcode)) {
      results.push({ barcode: parsed.barcode, ok: false, error: 'Aynı barkod istekte birden fazla kez geçiyor.' })
      continue
    }
    seen.add(parsed.barcode)
    try {
      const exists = await prisma.product.findUnique({ where: { barcode: parsed.barcode }, select: { id: true } })
      if (!exists) {
        results.push({ barcode: parsed.barcode, ok: false, error: 'Ürün bulunamadı.' })
        continue
      }
      await saveProduct(parsed.barcode, parsed.data, undefined)
      results.push({ barcode: parsed.barcode, ok: true })
    } catch (e) {
      results.push({ barcode: parsed.barcode, ok: false, error: e instanceof WriteError ? e.message : 'Sunucu hatası.' })
    }
  }
  return json({ results })
}
