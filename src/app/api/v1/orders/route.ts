import { prisma } from '@/lib/prisma'
import { requireScope } from '@/lib/apiKey'
import { err, json, ORDER_STATUSES, orderDto, orderSelect, parsePaging, parseSince } from '@/lib/apiV1'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const auth = await requireScope(req, 'orders:read')
  if (!auth.ok) return auth.res

  const url = new URL(req.url)
  const { page, pageSize } = parsePaging(url)
  const since = parseSince(url.searchParams.get('updatedSince'))
  if (since === 'invalid') return err(400, 'updatedSince geçersiz tarih (ISO 8601 bekleniyor).')

  const status = (url.searchParams.get('status') || '').trim()
  if (status && !(ORDER_STATUSES as readonly string[]).includes(status)) {
    return err(400, `status geçersiz (${ORDER_STATUSES.join('|')}).`)
  }
  const store = (url.searchParams.get('store') || '').trim()
  if (store && store !== 'fodos' && store !== 'mpm') return err(400, 'store geçersiz (fodos|mpm).')

  const where: any = {}
  if (status) where.status = status
  if (store) where.store = store
  if (since) where.updatedAt = { gte: since }

  const total = await prisma.order.count({ where })
  const rows = await prisma.order.findMany({
    where,
    select: orderSelect,
    orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  })
  return json({ orders: rows.map(orderDto), total, page, pageSize })
}
