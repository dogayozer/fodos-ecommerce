import { prisma } from '@/lib/prisma'
import { requireScope } from '@/lib/apiKey'
import { err, json, productDto, safeDecode } from '@/lib/apiV1'
import { parseImages } from '@/lib/productInput'
import { saveProduct } from '@/lib/productWrite'
import { handleWriteError, readJson } from '@/lib/productRoute'

export const dynamic = 'force-dynamic'

export async function PUT(req: Request, { params }: { params: Promise<{ barcode: string }> }) {
  const auth = await requireScope(req, 'products:write')
  if (!auth.ok) return auth.res

  const barcode = safeDecode((await params).barcode)
  const exists = await prisma.product.findUnique({ where: { barcode }, select: { id: true } })
  if (!exists) return err(404, 'Ürün bulunamadı.')

  const body = await readJson(req)
  const parsed = parseImages((body as { images?: unknown } | undefined)?.images)
  if (!parsed.ok) return err(400, parsed.error)
  try {
    const { product } = await saveProduct(barcode, {}, parsed.images)
    return json(productDto(product))
  } catch (e) {
    return handleWriteError(e)
  }
}
