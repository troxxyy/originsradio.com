import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminAccessToken } from '@/lib/admin-auth'
import { ADMIN_SESSION_COOKIE, ADMIN_SESSION_SECONDS, isAdminSameOrigin } from '@/lib/admin-auth-policy'

export const runtime = 'nodejs'

const options = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' as const, path: '/' }
const reply = (body: object, status: number) => NextResponse.json(body, {
  status, headers: { 'Cache-Control': 'no-store' },
})

function sameOrigin(request: NextRequest) {
  return isAdminSameOrigin(request.headers.get('origin'), request.headers.get('host'), process.env.NODE_ENV === 'production')
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return reply({ error: 'Request not allowed.' }, 403)
  const token = request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/)?.[1]
  const user = await verifyAdminAccessToken(token)
  if (!user || !token) {
    const response = reply({ error: 'This account is not authorized for admin access.' }, 403)
    response.cookies.set(ADMIN_SESSION_COOKIE, '', { ...options, maxAge: 0 })
    return response
  }
  const response = reply({ ok: true }, 200)
  // The server revalidates this bearer token on every protected page request.
  // Its own Supabase expiry may be earlier than this cookie's maximum lifetime.
  response.cookies.set(ADMIN_SESSION_COOKIE, token, { ...options, maxAge: ADMIN_SESSION_SECONDS })
  return response
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return reply({ error: 'Request not allowed.' }, 403)
  const response = reply({ ok: true }, 200)
  response.cookies.set(ADMIN_SESSION_COOKIE, '', { ...options, maxAge: 0 })
  return response
}
