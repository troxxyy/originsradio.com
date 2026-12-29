# Admin sign-in rollout

The existing Supabase Auth account and server-only `MEDIA_ADMIN_USER_IDS` / `ORIGINS_ADMIN_USER_IDS` allowlists are reused. No new credentials are committed. Admin pages now validate an Auth access token against Supabase on the server, rather than relying on a browser flag. The old landing URL, artist management and radio schedule URLs are retained; a dedicated sign-in is under `/artist/admin-login`. The server cookie is HttpOnly, SameSite=Strict and Secure on deployed HTTPS. Public artist login and catalogue remain separate.

## Review before deployment

- Confirm an existing non-anonymous Supabase Auth account for each authorized operator, and the exact verified UUIDs in the Vercel allowlist for preview and production. Both allowlists are used by the media upload endpoint; the second can be configured separately without altering existing operators. Do not add ordinary artist accounts.
- Confirm the preview redirects logged-out direct requests and rejects non-admin, invalid and expired credentials. Verify the admin account can open both management pages, refresh its session and sign out. No production account changes are part of this pull request.
- Treat the retired browser password as compromised. Do not reuse it anywhere else.
- **Scope / outstanding authorization:** this changes the admin page gate and session only. The October maintenance report records overbroad direct Supabase write permissions in several tables. A protected page cannot replace database authorization. Before treating the entire admin system as secured, audit and stage RLS restrictions, verified artist-to-account ownership (the beta artist portal currently self-links), blog CRUD and admin-only RPC grants, with regression tests for public reads, artist uploads and schedules. This pull request deliberately does not silently change live policies or artist access. It is not a complete database security remediation.

No database migration, new account, access-list edit, deployment, or credential rotation is performed by this change.
