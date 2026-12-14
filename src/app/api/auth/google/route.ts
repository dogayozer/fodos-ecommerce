import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { buildGoogleAuthUrl, googleCredentials, STATE_COOKIE } from '@/lib/googleAuth'

export const dynamic = 'force-dynamic'

// ?check=1 düğmenin gösterilip gösterilmeyeceğini söyler; aksi halde Google'a yönlendirir.
export async function GET(req: Request) {
  const url = new URL(req.url)
  const creds = googleCredentials()
  if (url.searchParams.has('check')) return NextResponse.json({ enabled: Boolean(creds) })
  if (!creds) return NextResponse.redirect(new URL('/giris', url))

  const state = randomBytes(24).toString('base64url')
  const res = NextResponse.redirect(buildGoogleAuthUrl(creds.clientId, `${url.origin}/api/auth/google/callback`, state))
  res.cookies.set(STATE_COOKIE, state, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/auth/google', maxAge: 600 })
  return res
}
