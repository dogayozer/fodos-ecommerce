import { prisma } from '@/lib/prisma'
import { notifyN8n } from '@/lib/n8n'

// Ödemesi onaylanan sipariş n8n'e 'order_paid' olarak gider (muhasebeye WhatsApp bildirimi n8n tarafında kurulur).
// PayTR callback'inde yalnız pending→processing geçişinde çağrılır, yani sipariş başına bir kez.

// WhatsApp şablon değişkenleri satır sonu içeremez: *Inline alanlar tek satırlıdır.
const oneLine = (v: string) => v.replace(/\s*[\r\n]+\s*/g, ' ').trim()
const realEmail = (e?: string | null) => (e && !e.startsWith('guest_') ? e : '')

export async function notifyOrderPaidN8n(orderNumber: string): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: {
      customer: { select: { name: true, email: true, phone: true } },
      items: { include: { product: { select: { title: true, category: { select: { slug: true } } } } } },
    },
  })
  if (!order) return

  const itemsText = order.items
    .map((i) => `${i.quantity} x ${i.product.title} — ${i.price.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} TL`)
    .join('\n')
  const address = [order.shippingAddress, order.shippingDistrict, order.shippingCity].filter(Boolean).join(', ')
  const isDigital = order.items.length > 0 && order.items.every((i) => i.product.category?.slug === 'yazilim')

  await notifyN8n(
    'order_paid',
    {
      orderNumber: order.orderNumber,
      store: order.store,
      paymentLabel: 'Kredi kartı (ödeme alındı)',
      orderType: isDigital ? 'Dijital ürün (kargo yok, lisans otomatik)' : 'Kargolu ürün',
      isDigital,
      totalText: `${order.totalAmount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} TL`,
      totalAmount: order.totalAmount,
      currency: 'TRY',
      customerName: order.customer?.name ?? '',
      customerPhone: order.customer?.phone ?? '',
      customerEmail: realEmail(order.customer?.email),
      customerAddress: address,
      customerAddressInline: oneLine(address),
      itemCount: order.items.reduce((n, i) => n + i.quantity, 0),
      itemsText,
      itemsInline: itemsText.split('\n').filter(Boolean).join('; '),
    },
    'order'
  )
}
