import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { generateApiKey, parseScopes, SCOPES } from '@/lib/apiKeyCore'

export const dynamic = 'force-dynamic'

export async function GET() {
  const rows = await prisma.apiKey.findMany({ orderBy: { createdAt: 'desc' } })
  return NextResponse.json({
    keys: rows.map((k) => ({
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      scopes: parseScopes(k.scopes),
      expiresAt: k.expiresAt,
      lastUsedAt: k.lastUsedAt,
      revokedAt: k.revokedAt,
      createdAt: k.createdAt,
    })),
  })
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name) return NextResponse.json({ error: 'Anahtar adı gerekli.' }, { status: 400 })

  const requested: unknown[] = Array.isArray(body?.scopes) ? body.scopes : []
  const scopes = parseScopes(requested.filter((s): s is string => typeof s === 'string').join(','))
  if (scopes.length === 0 || scopes.length !== new Set(requested).size) {
    return NextResponse.json({ error: `Geçerli en az bir yetki seçin (${SCOPES.join(', ')}).` }, { status: 400 })
  }

  let expiresAt: Date | null = null
  if (body?.expiresAt) {
    expiresAt = new Date(body.expiresAt)
    if (isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
      return NextResponse.json({ error: 'Son kullanma tarihi gelecekte olmalı.' }, { status: 400 })
    }
  }

  const { key, prefix, hash } = generateApiKey()
  const row = await prisma.apiKey.create({
    data: { name, prefix, keyHash: hash, scopes: scopes.join(','), expiresAt },
  })
  // Düz anahtar yalnız burada döner; veritabanında özeti saklanır.
  return NextResponse.json({ key, id: row.id })
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id gerekli.' }, { status: 400 })
  const res = await prisma.apiKey.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } })
  if (res.count === 0) return NextResponse.json({ error: 'Anahtar bulunamadı veya zaten iptal edilmiş.' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
