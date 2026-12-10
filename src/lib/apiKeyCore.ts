import { createHash, randomBytes } from 'node:crypto';

export const SCOPES = ['products:read', 'products:write', 'prices:write', 'orders:read', 'orders:write'] as const;
export type Scope = (typeof SCOPES)[number];

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export function generateApiKey(): { key: string; prefix: string; hash: string } {
  const key = 'fdk_' + randomBytes(32).toString('base64url');
  return { key, prefix: key.slice(0, 8), hash: hashApiKey(key) };
}

// Yalnız başlıklara bakar; anahtar URL'de kabul edilmez.
export function extractKey(headers: Headers): string | null {
  const auth = headers.get('authorization');
  if (auth) {
    const m = /^Bearer\s+(\S+)$/i.exec(auth.trim());
    if (m) return m[1];
  }
  const x = headers.get('x-api-key')?.trim();
  return x || null;
}

export function parseScopes(csv: string): Scope[] {
  return csv
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is Scope => (SCOPES as readonly string[]).includes(s));
}

export function hasScope(scopes: Scope[], need: Scope): boolean {
  return scopes.includes(need);
}
