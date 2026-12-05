import { prisma } from '@/lib/prisma'
import { requireScope } from '@/lib/apiKey'
import { err, json, parsePaging, parseSince, productDto, productSelect } from '@/lib/apiV1'
import { parseProductInput } from '@/lib/productInput'
import { saveProduct } from '@/lib/productWrite'
import { handleWriteError, readJson } from '@/lib/productRoute'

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

  const body = await readJson(req)
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return err(400, 'Gövde bir JSON nesnesi olmalı.')
  const { barcode: rawBarcode, ...rest } = body as Record<string, unknown>
  const barcode = typeof rawBarcode === 'string' ? rawBarcode.trim() : ''
  if (!barcode) return err(400, 'barcode zorunlu.')

  const exists = await prisma.product.findUnique({ where: { barcode }, select: { id: true } })
  const parsed = parseProductInput(rest, exists ? 'patch' : 'create')
  if (!parsed.ok) return err(400, parsed.error)

  try {
    const { product, created } = await saveProduct(barcode, parsed.data, parsed.images)
    return json(productDto(product), created ? 201 : 200)
  } catch (e) {
    return handleWriteError(e)
  }
}
