import { prisma } from '@/lib/prisma'
import { requireScope } from '@/lib/apiKey'
import { err, json, orderDto, orderSelect, safeDecode } from '@/lib/apiV1'
import { parseOrderPatch } from '@/lib/orderPatch'
import { safeMail, sendShippedMail } from '@/lib/orderMail'

export const dynamic = 'force-dynamic'

export async function GET(req: Request, { params }: { params: Promise<{ orderNumber: string }> }) {
  const auth = await requireScope(req, 'orders:read')
  if (!auth.ok) return auth.res

  const orderNumber = safeDecode((await params).orderNumber)
  const o = await prisma.order.findUnique({ where: { orderNumber }, select: orderSelect })
  if (!o) return err(404, 'Sipariş bulunamadı.')
  return json(orderDto(o))
}

export async function PATCH(req: Request, { params }: { params: Promise<{ orderNumber: string }> }) {
  const auth = await requireScope(req, 'orders:write')
  if (!auth.ok) return auth.res

  const orderNumber = safeDecode((await params).orderNumber)
  const existing = await prisma.order.findUnique({ where: { orderNumber }, select: { id: true, status: true } })
  if (!existing) return err(404, 'Sipariş bulunamadı.')

  const body = await req.json().catch(() => undefined)
  const parsed = parseOrderPatch(body)
  if (!parsed.ok) return err(400, parsed.error)
  if (existing.status === 'cancelled') return err(409, 'İptal edilmiş sipariş değiştirilemez.')

  // Yalnız gelen alanlar yazılır; fatura alanlarına dokunulmaz.
  await prisma.order.update({ where: { id: existing.id }, data: parsed.data })

  const s = parsed.data.status
  if (parsed.sendMail && (s === 'shipped' || s === 'delivered')) {
    await safeMail(() => sendShippedMail(orderNumber))
  }

  const o = await prisma.order.findUniqueOrThrow({ where: { id: existing.id }, select: orderSelect })
  return json(orderDto(o))
}
