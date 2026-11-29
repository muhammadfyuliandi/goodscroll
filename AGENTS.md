# AGENTS.md

## Project
Goodscroll (`goodscroll` v2.0.0) — "Replace doomscrolling with your own books in quiet-luxury vertical flow."
Stack: React 19, TypeScript, Vite 6, Tailwind CSS v4, Firebase (Firestore + Storage), `vite-plugin-pwa`, Vitest.

## Commands (agents may run these without asking)
- install: `npm install`
- test: `npm test` (`vitest run`)
- build / typecheck: `npm run build` (`tsc -b && vite build`)
- catalog compile: `npm run compile:catalog` (`node scripts/compile-catalog.mjs`)

## Ownership
- `src/` → application code and tests
- `marketing/` → landing and marketing assets/copy
- `public/` → static assets and PWA files
- `scripts/` → build and catalog compilation scripts
- `firebase.json`, `firestore.rules`, `storage.rules` → nobody edits without `@verifier` sign-off

## Done means
- `npm test` and `npm run build` pass
- Every claim in a report has a repo-relative path + 1-based line number
- Post `@verifier [done]` with a summary under 15 lines

## Never
- Push, deploy, or touch `.env*` or `.firebaserc`
- Rewrite files outside your owned paths
- Invent numbers: if you did not measure it, say "not measured"
