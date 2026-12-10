import { prisma } from '@/lib/prisma';
import { extractKey, hashApiKey, parseScopes, hasScope, type Scope } from '@/lib/apiKeyCore';

function fail(status: number, error: string): { ok: false; res: Response } {
  return { ok: false, res: Response.json({ error }, { status }) };
}

export async function requireScope(
  req: Request,
  need: Scope
): Promise<{ ok: true; keyId: string; scopes: Scope[] } | { ok: false; res: Response }> {
  const key = extractKey(req.headers);
  if (!key) return fail(401, 'API anahtarı gerekli (Authorization: Bearer <anahtar> veya X-Api-Key).');

  const row = await prisma.apiKey.findUnique({ where: { keyHash: hashApiKey(key) } });
  if (!row || row.revokedAt || (row.expiresAt && row.expiresAt.getTime() <= Date.now())) {
    return fail(401, 'Geçersiz, iptal edilmiş veya süresi dolmuş API anahtarı.');
  }
  const scopes = parseScopes(row.scopes);
  if (!hasScope(scopes, need)) {
    return fail(403, `Bu anahtarın "${need}" yetkisi yok.`);
  }

  prisma.apiKey
    .update({ where: { id: row.id }, data: { lastUsedAt: new Date() } })
    .catch(() => {});
  return { ok: true, keyId: row.id, scopes };
}
