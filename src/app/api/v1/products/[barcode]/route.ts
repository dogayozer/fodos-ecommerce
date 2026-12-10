import { prisma } from '@/lib/prisma'
import { requireScope } from '@/lib/apiKey'
import { err, json, productDto, productSelect, safeDecode } from '@/lib/apiV1'
import { guardPrices, parseProductInput } from '@/lib/productInput'
import { saveProduct } from '@/lib/productWrite'
import { handleWriteError, readJson } from '@/lib/productRoute'

export const dynamic = 'force-dynamic'

export async function GET(req: Request, { params }: { params: Promise<{ barcode: string }> }) {
  const auth = await requireScope(req, 'products:read')
  if (!auth.ok) return auth.res

  const { barcode } = await params
  const p = await prisma.product.findUnique({ where: { barcode: safeDecode(barcode) }, select: productSelect })
  if (!p) return err(404, 'Ürün bulunamadı.')
  return json(productDto(p))
}

export async function PATCH(req: Request, { params }: { params: Promise<{ barcode: string }> }) {
  const auth = await requireScope(req, 'products:write')
  if (!auth.ok) return auth.res

  const barcode = safeDecode((await params).barcode)
  const exists = await prisma.product.findUnique({ where: { barcode }, select: { id: true } })
  if (!exists) return err(404, 'Ürün bulunamadı.')

  const parsed = parseProductInput(await readJson(req), 'patch')
  if (!parsed.ok) return err(400, parsed.error)
  const { data, ignored } = guardPrices(parsed.data, auth.scopes.includes('prices:write'), true)
  if (ignored.length && Object.keys(data).length === 0 && parsed.images === undefined) {
    return err(403, 'Fiyat ve stok değiştirmek için "prices:write" yetkisi gerekli.')
  }
  try {
    const { product } = await saveProduct(barcode, data, parsed.images)
    return json({ ...productDto(product), ignored })
  } catch (e) {
    return handleWriteError(e)
  }
}
