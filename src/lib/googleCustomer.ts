// Google ile doğrulanmış e-postaya ait üyeyi bulur; yoksa açar, üyeliksiz sipariş kaydıysa üyeliğe çevirir.
import { prisma } from '@/lib/prisma'
import { pickCustomer } from '@/lib/googleAuth'

export async function findOrCreateGoogleCustomer(email: string, name: string | null) {
  const rows = await prisma.customer.findMany({ where: { email: { equals: email, mode: 'insensitive' } } })
  const found = pickCustomer(rows, email)
  if (!found) {
    return prisma.customer.create({ data: { email, name, isGuest: false, accountType: 'bireysel' } })
  }
  if (!found.isGuest) return found
  return prisma.customer.update({ where: { id: found.id }, data: { isGuest: false, name: found.name ?? name } })
}
