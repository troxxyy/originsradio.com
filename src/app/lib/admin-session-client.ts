export async function establishAdminSession(token: string): Promise<boolean> {
  const response = await fetch('/api/admin/session', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token }, credentials: 'same-origin', cache: 'no-store',
  })
  return response.ok
}

export async function clearAdminSession(): Promise<boolean> {
  const response = await fetch('/api/admin/session', {
    method: 'DELETE', credentials: 'same-origin', cache: 'no-store',
  })
  return response.ok
}
