const publishers = new Map([
  ['bugece.co', 'Bugece'], ['biletinial.com', 'Biletinial'], ['ist2do.com', 'ist2do'],
  ['eventbook.ro', 'Eventbook'], ['khidi.ge', 'KHIDI'], ['drugstorebeograd.com', 'Drugstore'],
  ['bilet.bg', 'Bilet.bg'],
])

// Check the original string before URL parsing can strip tabs or newlines.
// Keep this usable both on the server and in the browser.
export function listingSource(raw: string) {
  if (raw.length > 2048 || !/^https:\/\/[^/]/i.test(raw) ||
    /[\\\p{Cc}\p{Zl}\p{Zp}]|%(?![\da-f]{2})|%0[ad]/iu.test(raw)) return null
  try {
    const url = new URL(raw)
    const host = url.hostname.replace(/^www\./, '')
    const label = publishers.get(host)
    if (!label || url.port || url.username || url.password) return null
    // Drugstore posts its full programme on the venue homepage.
    if (url.pathname === '/' && host !== 'drugstorebeograd.com') return null
    return { url: url.href, label }
  } catch {
    return null
  }
}
