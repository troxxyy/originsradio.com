# Dependency security maintenance — 2026-11-17

## Changes

- Next.js 16.4.1 → 16.4.6 (same minor, security patch).
- Zod 3.25.76 → 4.6.7; server actions use `ZodError.issues` instead of the removed `errors` alias. Regression tests exercise invalid login, mismatched signup passwords, and invite validation without backend calls.
- Refreshed affected transitive packages including source-map-js, PostCSS, Vite and TypeScript ESLint tooling.
- Updated serialize-javascript to 7.1.3 and constrained postcss-selector-parser to the patched 6.x release.
- Removed unused Mocha: repository tests use Node's built-in test runner, and no source/test/script imports Mocha. This removes its vulnerable glob/minimatch dependency chain without forcing incompatible transitive overrides.
- Updated both standalone Spline example lockfiles.

## Verification

- Root npm audit: 17 findings before, 0 after (including development dependencies).
- Both Spline example npm audits: 0 findings after updates.
- `npm test`: 31 passed, 0 failed.
- `npm run typecheck`: passed.
- ESLint on changed server actions and new regression test: passed.
- `git diff --check`: passed.
- Both standalone Spline example builds: passed (bundle-size warnings).
- Full repository lint: failed with 1,118 errors and 23 warnings, primarily existing vendored Draco wrapper JavaScript under the Spline assets. These files were not changed.
- Production webpack build: compilation and TypeScript passed; page-data collection failed for `/events/[eventSlug]` with `Public content is temporarily unavailable.` This environment has no public Supabase URL/anonymous key, required by `src/app/lib/public-content.ts`. A full build with the intended content backend and browser smoke tests remains necessary before production release. No production backend writes were made.

## Release boundary

Changes are pushed on a security-fix branch, not merged or deployed to production. Audit results describe the checked lockfiles at verification time; they are not a guarantee of application security or proof that deployed production dependencies have changed.

## Follow-up on 18 December 2026

The follow-up branch retains the November changes and refreshes the lockfiles against the current registry. The root project no longer installs unused i18next packages or the unused Rollup CommonJS plugin. ESLint 9 and its matching React Hooks plugin replace the older lint dependency chain. Only the generated Draco wrappers and the standalone scene build directories are newly excluded from site lint.

- Compared with main at `8a0279c`, npm audit went from 27 entries to zero in the root project and from four to zero in each Spline example. These are independent checks and can include the same advisory in multiple projects.
- The clean install, 31 Node tests, typecheck and production build passed. Lint reported zero errors and 29 warnings including six obsolete suppression comments. Both standalone scenes built with bundle size warnings.
- Checked 11 routes on the local production build in Chrome at 390 and 1440 pixels. All rendered with status 200. The artist profile still requested a missing legacy tracks table. The checks intercepted backend mutations and used no privileged credentials.
- React 18 still triggers a deprecation warning in Next.js 16. A React major upgrade needs a separate compatibility check for the player and 3D dependencies.
