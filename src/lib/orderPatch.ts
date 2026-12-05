// PATCH /api/v1/orders/{orderNumber} gövde doğrulaması (DB'siz).
export const API_ORDER_STATUSES = ['processing', 'in_progress', 'shipped', 'delivered'] as const

export type OrderPatchData = {
  status?: string
  shippingCompany?: string | null
  trackingNumber?: string | null
  adminNote?: string | null
}

export type ParsedOrderPatch =
  | { ok: true; data: OrderPatchData; sendMail: boolean }
  | { ok: false; error: string }

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error })
const ALLOWED = ['status', 'shippingCompany', 'trackingNumber', 'adminNote', 'sendMail']

export function parseOrderPatch(body: unknown): ParsedOrderPatch {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return fail('Gövde bir JSON nesnesi olmalı.')
  const b = body as Record<string, unknown>
  const extra = Object.keys(b).filter((k) => !ALLOWED.includes(k))
  if (extra.length) return fail(`İzin verilmeyen alan: ${extra.join(', ')}.`)

  const data: OrderPatchData = {}
  if ('status' in b) {
    if (typeof b.status !== 'string' || !(API_ORDER_STATUSES as readonly string[]).includes(b.status)) {
      return fail(`status yalnız ${API_ORDER_STATUSES.join('|')} olabilir.`)
    }
    data.status = b.status
  }
  for (const key of ['shippingCompany', 'trackingNumber', 'adminNote'] as const) {
    if (key in b) {
      const v = b[key]
      if (v === null) data[key] = null
      else if (typeof v === 'string') data[key] = v.trim() === '' ? null : v.trim()
      else return fail(`${key} metin olmalı.`)
    }
  }

  let sendMail = true
  if ('sendMail' in b) {
    if (typeof b.sendMail !== 'boolean') return fail('sendMail true/false olmalı.')
    sendMail = b.sendMail
  }
  if (Object.keys(data).length === 0) return fail('Güncellenecek alan yok.')
  return { ok: true, data, sendMail }
}
