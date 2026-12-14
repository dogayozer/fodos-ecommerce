import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { SignJWT } from 'jose'
import { exchangeGoogleCode, googleCredentials, STATE_COOKIE, verifyGoogleIdToken } from '@/lib/googleAuth'
import { findOrCreateGoogleCustomer } from '@/lib/googleCustomer'

export const dynamic = 'force-dynamic'

// api/auth/login ile aynı çerez/JWT şeması.
const JWT_SECRET = new TextEncoder().encode(process.env.JWT_SECRET || 'fodos-super-secret-customer-key')

export async function GET(req: Request) {
  const url = new URL(req.url)
  const fail = NextResponse.redirect(new URL('/giris?hata=google', url))
  const store = await cookies()
  const creds = googleCredentials()
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const expected = store.get(STATE_COOKIE)?.value
  if (!creds || !code || !state || !expected || state !== expected) return fail

  try {
    const idToken = await exchangeGoogleCode(code, `${url.origin}/api/auth/google/callback`, creds.clientId, creds.clientSecret)
    const identity = idToken && (await verifyGoogleIdToken(idToken, creds.clientId))
    if (!identity) return fail
    const user = await findOrCreateGoogleCustomer(identity.email, identity.name)

    const token = await new SignJWT({ sub: user.id, email: user.email, role: 'customer' })
      .setProtectedHeader({ alg: 'HS256' })
      .setExpirationTime('30d')
      .sign(JWT_SECRET)

    const res = NextResponse.redirect(new URL('/', url))
    res.cookies.set('customer_token', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 })
    res.cookies.set(STATE_COOKIE, '', { path: '/api/auth/google', maxAge: 0 })
    return res
  } catch (e) {
    console.error('Google login error:', e)
    return fail
  }
}
