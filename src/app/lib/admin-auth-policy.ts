/** Keep the admin authorization decision independent of browser state. */
export type AdminIdentity = { id: string; email?: string; is_anonymous?: boolean }
export const ADMIN_SESSION_COOKIE = 'origins_admin_session'
export const ADMIN_SESSION_SECONDS = 60 * 60

export function allowedAdminIds(value: string | undefined): Set<string> {
  return new Set((value ?? '').split(',').map(id => id.trim()).filter(Boolean))
}

/** Preserve existing media admin access while allowing separately managed panel admins. */
export function combinedAdminIds(mediaIds: string | undefined, panelIds: string | undefined): string {
  return [mediaIds, panelIds].filter(Boolean).join(',')
}

export function isAuthorizedAdmin(user: AdminIdentity | null, configuredIds: string | undefined): boolean {
  return Boolean(user && user.is_anonymous === false && allowedAdminIds(configuredIds).has(user.id))
}

export function adminReturnPath(value: string | null | undefined): string {
  return value === '/artistcontrolsecret/schedule' ? value : '/artistcontrolsecret/artists'
}

/** Compare against the browser-visible Host, not an internal framework URL. */
export function isAdminSameOrigin(origin: string | null, host: string | null, production: boolean): boolean {
  if (!origin || !host) return false
  try {
    const url = new URL(origin)
    return origin === url.origin && url.host === host.toLowerCase() &&
      (url.protocol === 'https:' || (!production && url.protocol === 'http:'))
  } catch {
    return false
  }
}

export async function verifyAdmin(
  token: string | undefined,
  configuredIds: string | undefined,
  getVerifiedUser: (token: string) => Promise<AdminIdentity | null>,
): Promise<AdminIdentity | null> {
  if (!token || token.length > 3800 || !allowedAdminIds(configuredIds).size) return null
  try {
    const user = await getVerifiedUser(token)
    return isAuthorizedAdmin(user, configuredIds) ? user : null
  } catch {
    return null
  }
}
