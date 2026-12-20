# booking-site — Milez Ahead customer surfaces

Static site (hand-written HTML), **served by GitHub Pages** from `main` (CNAME
`book.milezahead.co.za`). Live production — serving real passengers. Keep changes
additive, non-breaking, and verify the real rendered page before opening a PR.
Never merge yourself (GitHub Pages auto-deploys `main` — JD merges).

### Hosting (GitHub Pages origin, behind Cloudflare proxy)
Origin is **GitHub Pages** (`jadederidder.github.io`), but since 20 Dec 2026 the
`book` record is **proxied through Cloudflare** (zone `milezahead.co.za`, account
MilezAheadTTP). This fixes GitHub Pages' two limitations (forced
`Cache-Control: max-age=600`, and the ignored `_headers` file):
- **Freshness:** a Cloudflare response-header rule sets `Cache-Control: no-cache,
  must-revalidate` on all code (`.html`, `/`, `.js`, `.css`, `.json`,
  `.webmanifest`, incl. `sw.js`). Every tap revalidates → no stale deploys on any
  device, no customer action. Images/fonts keep Cloudflare's default cache.
  `sw.js` still self-revalidates (`cache:'no-cache'`, `updateViaCache:'none'`) as
  belt-and-suspenders; still bump `VERSION` in `sw.js` on any shell change.
- **Security headers:** a second Cloudflare rule applies the `_headers` audit set
  (X-Content-Type-Options: nosniff, Referrer-Policy, object-src 'none',
  base-uri 'self') — but with **X-Frame-Options: SAMEORIGIN** and CSP
  **`frame-ancestors 'self'`**, NOT the `DENY`/`'none'` the `_headers` file
  declares. home.html self-frames track.html for the live map, so DENY/'none'
  blocks the map (ERR_BLOCKED_BY_RESPONSE). The `_headers` file is stale on this
  point; the Cloudflare rule is the live truth. If you ever tighten to DENY,
  the embedded map breaks.
- **Rollback:** set the `book` DNS record `proxied:false` (instant grey-cloud).
Deploy is still push to `main` → GitHub Pages auto-deploys (~1-2 min). JD merges.

## Design System
Always read `DESIGN.md` before any visual or UI decision. The design tokens
(colour, dual-surface, type, spacing, radius) live in `member-tokens.css` and are
the single source of truth — use `--mz-*` tokens, do not hand-pick hex values.
Do not deviate from DESIGN.md without explicit founder approval. In QA, flag any
customer page that defines its own palette instead of resolving from the tokens
(see the drift inventory in DESIGN.md).
