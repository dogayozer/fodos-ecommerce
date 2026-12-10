import { prisma } from '@/lib/prisma'
import { requireScope } from '@/lib/apiKey'
import { err, json } from '@/lib/apiV1'
import { categorySlug } from '@/lib/productWrite'
import { readJson } from '@/lib/productRoute'

export const dynamic = 'force-dynamic'

const select = { id: true, name: true, slug: true } as const

export async function GET(req: Request) {
  const auth = await requireScope(req, 'products:read')
  if (!auth.ok) return auth.res

  const rows = await prisma.category.findMany({ select, orderBy: { name: 'asc' } })
  return json({ categories: rows })
}

// Aynı adda kategori varsa onu döndürür (200), yoksa oluşturur (201).
export async function POST(req: Request) {
  const auth = await requireScope(req, 'products:write')
  if (!auth.ok) return auth.res

  const body = (await readJson(req)) as { name?: unknown } | undefined
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name || name.length > 60) return err(400, 'name zorunlu (en çok 60 karakter).')
  const slug = categorySlug(name)
  if (!slug) return err(400, 'name harf veya rakam içermeli.')

  const existing = await prisma.category.findFirst({
    where: { OR: [{ slug }, { name: { equals: name, mode: 'insensitive' } }] },
    select,
  })
  if (existing) return json(existing)

  const created = await prisma.category.create({ data: { name, slug, template_type: 'generic' }, select })
  const { revalidateTag } = await import('next/cache')
  revalidateTag('products-data', 'max')
  return json(created, 201)
}
