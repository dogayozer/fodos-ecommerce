// /api/v1 ortak yardımcılar (JSON yanıt, sayfalama, tarih, DTO'lar).

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status })
}

export function err(status: number, message: string): Response {
  return Response.json({ error: message }, { status })
}

export function parsePaging(url: URL): { page: number; pageSize: number } {
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1)
  const raw = parseInt(url.searchParams.get('pageSize') || '50', 10) || 50
  return { page, pageSize: Math.min(100, Math.max(1, raw)) }
}

// null = verilmemiş, 'invalid' = geçersiz tarih
export function parseSince(v: string | null): Date | null | 'invalid' {
  if (!v) return null
  const d = new Date(v)
  return isNaN(d.getTime()) ? 'invalid' : d
}

export const productSelect = {
  barcode: true, title: true, brand: true, model_code: true, slug: true,
  description_raw: true, reference_price: true, sale_price: true,
  mpm_sale_price: true, mpm_reference_price: true, stock_qty: true, status: true,
  has_real_photo: true, trendyol_url: true, compatible_models: true, updatedAt: true,
  category: { select: { id: true, name: true } },
  images: { select: { url: true }, orderBy: { order: 'asc' as const } },
} as const

type ProductRow = {
  barcode: string; title: string; brand: string | null; model_code: string | null; slug: string
  description_raw: string | null; reference_price: number | null; sale_price: number
  mpm_sale_price: number | null; mpm_reference_price: number | null; stock_qty: number
  status: string; has_real_photo: boolean; trendyol_url: string | null; compatible_models: string | null; updatedAt: Date
  category: { id: string; name: string } | null
  images: { url: string }[]
}

export function productDto(p: ProductRow) {
  return {
    barcode: p.barcode,
    title: p.title,
    brand: p.brand,
    modelCode: p.model_code,
    category: p.category ? { id: p.category.id, name: p.category.name } : null,
    slug: p.slug,
    description: p.description_raw,
    salePrice: p.sale_price,
    referencePrice: p.reference_price,
    mpmSalePrice: p.mpm_sale_price,
    mpmReferencePrice: p.mpm_reference_price,
    stock: p.stock_qty,
    status: p.status,
    images: p.images.map((i) => i.url),
    hasRealPhoto: p.has_real_photo,
    trendyolUrl: p.trendyol_url,
    compatibleModels: p.compatible_models,
    updatedAt: p.updatedAt,
  }
}

export const orderSelect = {
  orderNumber: true, store: true, status: true, createdAt: true, updatedAt: true,
  totalAmount: true, shippingCost: true, discountApplied: true, couponCode: true,
  shippingCity: true, shippingDistrict: true, shippingAddress: true,
  shippingCompany: true, trackingNumber: true, extraTrackingNumbers: true,
  invoiceStatus: true, invoiceNumber: true, invoiceUrl: true, adminNote: true,
  customer: { select: { name: true, email: true, phone: true } },
  items: {
    select: {
      quantity: true, price: true,
      product: { select: { barcode: true, title: true, images: { select: { url: true }, orderBy: { order: 'asc' as const }, take: 1 } } },
    },
  },
} as const

type OrderRow = {
  orderNumber: string; store: string; status: string; createdAt: Date; updatedAt: Date
  totalAmount: number; shippingCost: number; discountApplied: number; couponCode: string | null
  shippingCity: string | null; shippingDistrict: string | null; shippingAddress: string | null
  shippingCompany: string | null; trackingNumber: string | null; extraTrackingNumbers: string | null
  invoiceStatus: string; invoiceNumber: string | null; invoiceUrl: string | null; adminNote: string | null
  customer: { name: string | null; email: string; phone: string | null } | null
  items: { quantity: number; price: number; product: { barcode: string; title: string; images: { url: string }[] } }[]
}

export function orderDto(o: OrderRow) {
  return {
    orderNumber: o.orderNumber,
    store: o.store,
    status: o.status,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    totalAmount: o.totalAmount,
    shippingCost: o.shippingCost,
    discountApplied: o.discountApplied,
    couponCode: o.couponCode,
    customer: o.customer ? { name: o.customer.name, email: o.customer.email, phone: o.customer.phone } : null,
    shipping: {
      city: o.shippingCity,
      district: o.shippingDistrict,
      address: o.shippingAddress,
      company: o.shippingCompany,
      trackingNumber: o.trackingNumber,
      extraTrackingNumbers: (o.extraTrackingNumbers || '').split(',').map((s) => s.trim()).filter(Boolean),
    },
    invoice: { status: o.invoiceStatus, number: o.invoiceNumber, url: o.invoiceUrl },
    adminNote: o.adminNote,
    items: o.items.map((i) => ({
      barcode: i.product.barcode,
      title: i.product.title,
      quantity: i.quantity,
      price: i.price,
      image: i.product.images[0]?.url ?? null,
    })),
  }
}

export const ORDER_STATUSES = ['pending', 'processing', 'in_progress', 'shipped', 'delivered', 'cancelled'] as const

export function safeDecode(v: string): string {
  try {
    return decodeURIComponent(v)
  } catch {
    return v
  }
}
