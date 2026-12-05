import { prisma } from '@/lib/prisma'
import { requireScope } from '@/lib/apiKey'
import { json } from '@/lib/apiV1'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const auth = await requireScope(req, 'products:read')
  if (!auth.ok) return auth.res

  const rows = await prisma.category.findMany({ select: { id: true, name: true, slug: true }, orderBy: { name: 'asc' } })
  return json({ categories: rows })
}
