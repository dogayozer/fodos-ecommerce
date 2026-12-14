// Google ile giriş (OAuth 2.0 yetkilendirme kodu akışı). Aynı dosya MPM'de de var.
import { createRemoteJWKSet, jwtVerify } from 'jose'

const GOOGLE_KEYS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))

export const STATE_COOKIE = 'google_state'

export function googleCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()
  return clientId && clientSecret ? { clientId, clientSecret } : null
}

export function buildGoogleAuthUrl(clientId: string, redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`
}

export async function exchangeGoogleCode(code: string, redirectUri: string, clientId: string, clientSecret: string): Promise<string | null> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
  })
  if (!res.ok) return null
  const data = (await res.json()) as { id_token?: unknown }
  return typeof data.id_token === 'string' ? data.id_token : null
}

export async function verifyGoogleIdToken(
  token: string,
  clientId: string,
  key: Parameters<typeof jwtVerify>[1] | typeof GOOGLE_KEYS = GOOGLE_KEYS
): Promise<{ email: string; name: string | null } | null> {
  try {
    const { payload } = await jwtVerify(token, key as Parameters<typeof jwtVerify>[1], {
      audience: clientId,
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
    })
    if (payload.email_verified !== true || typeof payload.email !== 'string') return null
    return { email: payload.email.trim().toLowerCase(), name: typeof payload.name === 'string' ? payload.name : null }
  } catch {
    return null
  }
}

// Veritabanı araması büyük/küçük harf duyarsız ve "_" joker sayılabildiği için eşleşme burada kesinleşir.
export function pickCustomer<T extends { email: string; isGuest: boolean }>(rows: T[], email: string): T | null {
  const same = rows.filter((r) => r.email.toLowerCase() === email)
  return same.find((r) => !r.isGuest) ?? same[0] ?? null
}
