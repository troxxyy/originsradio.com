import { checkAdmin } from '@/lib/admin-auth'

export async function GET(request: Request) {
  const admin = await checkAdmin(request)
  const headers = { 'Cache-Control': 'no-store' }
  if (admin.ok === false) return Response.json({ admin: false, reason: admin.reason }, { status: admin.status, headers })
  return Response.json({ admin: true }, { headers })
}
