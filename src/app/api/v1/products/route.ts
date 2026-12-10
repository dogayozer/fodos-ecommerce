import { prisma } from '@/lib/prisma'
import { requireScope } from '@/lib/apiKey'
import { err, json, parsePaging, parseSince, productDto, productSelect } from '@/lib/apiV1'
import { readJson, upsertProduct } from '@/lib/productRoute'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const auth = await requireScope(req, 'products:read')
  if (!auth.ok) return auth.res

  const url = new URL(req.url)
  const { page, pageSize } = parsePaging(url)
  const since = parseSince(url.searchParams.get('updatedSince'))
  if (since === 'invalid') return err(400, 'updatedSince geçersiz tarih (ISO 8601 bekleniyor).')

  const q = (url.searchParams.get('q') || '').trim()
  const barcode = (url.searchParams.get('barcode') || '').trim()
  const status = (url.searchParams.get('status') || '').trim()

  const where: any = {}
  if (barcode) where.barcode = barcode
  if (status) where.status = status
  if (since) where.updatedAt = { gte: since }
  if (q) {
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { barcode: { contains: q, mode: 'insensitive' } },
      { model_code: { contains: q, mode: 'insensitive' } },
      { brand: { contains: q, mode: 'insensitive' } },
    ]
  }

  const total = await prisma.product.count({ where })
  const rows = await prisma.product.findMany({
    where,
    select: productSelect,
    orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  })
  return json({ products: rows.map(productDto), total, page, pageSize })
}

export async function POST(req: Request) {
  const auth = await requireScope(req, 'products:write')
  if (!auth.ok) return auth.res

  const r = await upsertProduct(await readJson(req), auth.scopes.includes('prices:write'))
  if (!r.ok) return err(r.status, r.error)

  const product = r.product ?? (await prisma.product.findUniqueOrThrow({ where: { barcode: r.barcode }, select: productSelect }))
  return json({ ...productDto(product), ignored: r.ignored }, r.action === 'created' ? 201 : 200)
}
