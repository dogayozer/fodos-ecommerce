import { prisma } from '@/lib/prisma'
import { productSelect } from '@/lib/apiV1'
import type { ProductData } from '@/lib/productInput'

export class WriteError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

// upload-excel ile aynı kural (başlık + '-' + barkod), Türkçe harfler ASCII'ye çevrilir.
const TR: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', İ: 'i', I: 'i', Ö: 'o', Ş: 's', Ü: 'u' }
export function categorySlug(name: string): string {
  return name.replace(/[çğıöşüÇĞİIÖŞÜ]/g, (m) => TR[m]).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '')
}
function makeSlug(title: string, barcode: string): string {
  const t = categorySlug(title)
  const b = barcode.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/(^-|-$)+/g, '')
  return `${t}-${b}`
}

// Barkoda göre oluşturur veya günceller. Fiyat değişince PriceHistory yazar; resim listesi verilirse tamamen değiştirilir.
export async function saveProduct(barcode: string, data: ProductData, images: string[] | undefined) {
  if (data.categoryId) {
    const cat = await prisma.category.findUnique({ where: { id: data.categoryId }, select: { id: true } })
    if (!cat) throw new WriteError(400, 'categoryId bulunamadı.')
  }

  const old = await prisma.product.findUnique({ where: { barcode }, select: { id: true, sale_price: true, slug: true } })
  const { categoryId, ...rest } = data
  const scalar = { ...rest, ...(categoryId !== undefined ? { categoryId } : {}) }

  const id = await prisma.$transaction(async (tx) => {
    let productId: string
    if (old) {
      productId = old.id
      await tx.product.update({ where: { id: old.id }, data: scalar })
      if (data.sale_price !== undefined && data.sale_price !== old.sale_price) {
        await tx.priceHistory.create({ data: { productId, oldPrice: old.sale_price, newPrice: data.sale_price } })
      }
    } else {
      if (!data.title || data.sale_price === undefined) throw new WriteError(400, 'Yeni ürün için title ve salePrice zorunlu.')
      const created = await tx.product.create({
        data: { ...scalar, title: data.title, sale_price: data.sale_price, barcode, slug: makeSlug(data.title, barcode) },
        select: { id: true },
      })
      productId = created.id
    }
    if (images) {
      await tx.productImage.deleteMany({ where: { productId } })
      if (images.length) {
        await tx.productImage.createMany({ data: images.map((url, order) => ({ productId, url, order })) })
      }
    }
    return productId
  })

  const product = await prisma.product.findUniqueOrThrow({ where: { id }, select: productSelect })
  const { revalidateTag, revalidatePath } = await import('next/cache')
  revalidateTag('products-data', 'max')
  revalidatePath(`/urun/${product.slug}`)
  return { product, created: !old }
}
