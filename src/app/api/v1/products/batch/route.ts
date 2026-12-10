import { requireScope } from '@/lib/apiKey'
import { err, json } from '@/lib/apiV1'
import { readJson, upsertProduct } from '@/lib/productRoute'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

const MAX_ITEMS = 100

// Toplu oluştur/güncelle (barkoda göre). Kalemler bağımsızdır; Prisma havuzu küçük olduğu için sırayla yazılır.
export async function POST(req: Request) {
  const auth = await requireScope(req, 'products:write')
  if (!auth.ok) return auth.res

  const body = (await readJson(req)) as { items?: unknown; dryRun?: unknown } | undefined
  if (!body || !Array.isArray(body.items) || body.items.length === 0) return err(400, 'items boş olmayan bir dizi olmalı.')
  if (body.items.length > MAX_ITEMS) return err(400, `Tek istekte en çok ${MAX_ITEMS} ürün gönderilebilir.`)
  if (body.dryRun !== undefined && typeof body.dryRun !== 'boolean') return err(400, 'dryRun true/false olmalı.')

  const canPrice = auth.scopes.includes('prices:write')
  const dryRun = body.dryRun === true
  const results = []
  const seen = new Set<string>()
  const summary = { created: 0, updated: 0, unchanged: 0, failed: 0 }

  for (const item of body.items) {
    const barcode = String((item as { barcode?: unknown } | null)?.barcode ?? '').trim()
    if (barcode && seen.has(barcode)) {
      results.push({ barcode, ok: false, error: 'Aynı barkod istekte birden fazla kez geçiyor.' })
      summary.failed++
      continue
    }
    seen.add(barcode)

    const r = await upsertProduct(item, canPrice, dryRun)
    if (!r.ok) {
      results.push({ barcode: r.barcode, ok: false, error: r.error })
      summary.failed++
    } else {
      results.push({ barcode: r.barcode, ok: true, action: r.action, changes: r.changes, ignored: r.ignored })
      summary[r.action]++
    }
  }
  return json({ dryRun, summary, results })
}
