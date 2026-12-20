# booking-site — Milez Ahead customer surfaces

Static site (hand-written HTML), **served by GitHub Pages** from `main` (CNAME
`book.milezahead.co.za`). Live production — serving real passengers. Keep changes
additive, non-breaking, and verify the real rendered page before opening a PR.
Never merge yourself (GitHub Pages auto-deploys `main` — JD merges).

### Hosting caveat (GitHub Pages, not Cloudflare)
Despite earlier notes, this is **GitHub Pages**, not Cloudflare Pages. That means:
- The `_headers` file is **ignored** — GitHub Pages does not support custom
  response headers, so the security headers and cache rules it declares are NOT
  applied (a Cloudflare Pages / Cloudflare-proxy move is the intended long-term
  fix — see memory `feedback_projecthelp_dns_off_afrihost`).
- GitHub Pages forces `Cache-Control: max-age=600` on every file and it is not
  configurable. Freshness is therefore handled in the **service worker**
  (`sw.js` revalidates navigations with `cache:'no-cache'`; pages register it
  with `updateViaCache:'none'`). Bump `VERSION` in `sw.js` on any shell change.

## Design System
Always read `DESIGN.md` before any visual or UI decision. The design tokens
(colour, dual-surface, type, spacing, radius) live in `member-tokens.css` and are
the single source of truth — use `--mz-*` tokens, do not hand-pick hex values.
Do not deviate from DESIGN.md without explicit founder approval. In QA, flag any
customer page that defines its own palette instead of resolving from the tokens
(see the drift inventory in DESIGN.md).
