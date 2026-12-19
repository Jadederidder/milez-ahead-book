# booking-site — Milez Ahead customer surfaces

Static site (hand-written HTML), deployed by Cloudflare Pages from `main`.
`book.milezahead.co.za`. Live production — serving real passengers. Keep changes
additive, non-breaking, and verify the real rendered page before opening a PR.
Never merge yourself (Cloudflare auto-deploys `main` — JD merges).

## Design System
Always read `DESIGN.md` before any visual or UI decision. The design tokens
(colour, dual-surface, type, spacing, radius) live in `member-tokens.css` and are
the single source of truth — use `--mz-*` tokens, do not hand-pick hex values.
Do not deviate from DESIGN.md without explicit founder approval. In QA, flag any
customer page that defines its own palette instead of resolving from the tokens
(see the drift inventory in DESIGN.md).
