# Design System — Milez Ahead Member App

Single source of truth for the member-facing PWA. Read this before any visual or UI
decision; do not deviate without founder approval. Tokens live in `member-tokens.css`.

Rendered visual direction (founder-approved 18 Dec 2026):
https://claude.ai/artifact/T7hpvLBvjJbbUWLmSn8gLE

## Product Context
- **What this is:** The member-facing app for Milez Ahead — an executive travel concierge PWA for annual-membership clients (book, upcoming/past trips, live assigned-driver view, self-pay payment, membership cover/credits/renewal).
- **Who it's for:** Annual-membership concierge clients; repeat riders who install. Zero-login WhatsApp/link riders keep today's Tier-A experience.
- **Space/industry:** Premium chauffeur / insurer-backed travel. Benchmarks on *feel*: private aviation (NetJets), Amex Centurion, Aman — not Uber/Bolt.
- **Project type:** Installable PWA, Cloudflare Pages (`book.milezahead.co.za`).
- **The memorable thing:** "Someone has this handled." The calm of being expected. The opposite of ride-hail anxiety.

## Aesthetic Direction
- **Direction:** Luxury / Refined (quiet luxury — restrained, deep, confident; not flashy-gold).
- **Decoration:** Intentional — gold hairlines, an engraved "M" monogram watermark, subtle radial light. No texture noise.
- **Mood:** Unhurried, assured, owned.
- **Signature move — dual surface:** Daylight (ivory) for planning / membership / payment; **Midnight Cabin** (deep navy→black) for the live ride. The app shifts character for the moment — the clearest departure from ride-hail. Implemented via `[data-surface="cabin"]` in `member-tokens.css`.

## Typography
- **Display / Hero:** `--mz-font-display` **Fraunces** (optical serif; italic for warmth). Human moments only: greeting, next-journey statement, driver name, fare total, section heads. Never below 16px.
- **Body / UI:** `--mz-font-ui` **Hanken Grotesk** (humanist grotesque, premium-neutral). Everything operational.
- **Data / Instrument:** `--mz-font-data` **IBM Plex Mono** (tabular). ETA, number plate, km, references, membership number, timestamps.
- **Loading (opt in per page):**
  `https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=Hanken+Grotesk:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap`
- **Scale (px):** display 28 / 34 / 46 · heading 21–24 · body 15–16 · small 12.5–13 · micro/label 10–11 (mono, uppercase, letter-spacing .14–.3em).

## Color
- **Approach:** Restrained. **Gold = hairline/detail/monogram only** (never a fill). **Teal = motion/live only.**
- Tokens (`member-tokens.css`): `--mz-ink #101A30` · `--mz-navy #17233F` / `--mz-navy-2 #1F3156` · `--mz-cabin #0B1224` → `--mz-cabin-2 #070C18` · `--mz-ivory #F6F2E9` · `--mz-ivory-card #FFFDF8` · `--mz-gold #C3912F` / `--mz-gold-soft #D8B25A` · `--mz-teal #0F8E86` / `--mz-teal-2 #15A79B` / `--mz-teal-glow #2FD0C2` · `--mz-muted #6A7488` · `--mz-line #E6E0D3`.
- **Semantic:** success `#2FA078`, warning `#C3912F`, error `#C76B6B`, info = teal.
- **Contextual aliases:** `--mz-canvas / --mz-surface / --mz-on-canvas / --mz-hairline` resolve to daylight by default and to cabin under `[data-surface="cabin"]`.

## Spacing / Layout / Motion
- **Spacing:** 4px base — `--mz-2xs…--mz-3xl` (2/4/8/16/24/32/48/64). Comfortable→spacious; restraint is the premium.
- **Radius:** `--mz-radius-sm 11px` · `md 14px` · `lg 18px` · `pill 999px`.
- **Layout:** composition-first inside a 540px mobile frame. Home leads with a Fraunces next-journey statement, not a card grid. Driver shown as a named person + portrait first, car second. Trip as an itinerary/boarding-pass, not a receipt.
- **Motion:** intentional, unhurried, never bouncy. enter ease-out / exit ease-in / move ease-in-out. micro 80–120ms · short 200–280ms · medium 300–420ms · long 450–600ms. Live pulse teal, slow (1.8s).

## The three deliberate risks
1. **Dual-surface theatre** — ivory daylight ↔ midnight cabin.
2. **Editorial greeting** — the app opens as a sentence, not a dashboard.
3. **Membership as a passport** — cover km / trips remaining / renewal as an engraved card you hold (the thing ride-hail structurally can't offer).

## Palette drift inventory (what still needs migrating to the tokens)
Phase 1 migrated the two core surfaces. These remain on their own palettes and move to
`member-tokens.css` during their own phases (do not silently reskin — each is a review):

| Page(s) | Current palette | Migrate in |
|---|---|---|
| `profile.html` | profile-family (navy `#1d2a4d`, teal `#0c8b86`) | **Done (Phase 1)** — vars now resolve from tokens |
| `track.html` | track (navy `#282848`, teal `#007880`, gold `#C0B070`) | **Done (Phase 1)** |
| `book.html`, `extras.html` | profile-family | Phase 4 (booking) |
| `pay.html` | green `--brand:#0f7a52` | Phase 4 (payment) |
| `index.html`, `gift.html` | teal `#007880` + lime `#8bc53f` accent | later (secondary surfaces) |
| `theme-color` meta (PWA chrome) | `#1d2a4d` across pages | Phase 2b fast-follow (align to `--mz-ink`; spans 6 pages, kept out of the passport PR) |

## Decisions Log
| Date | Decision | Rationale |
|------|----------|-----------|
| 18 Dec 2026 | Member design system created & approved | /design-consultation; premium concierge direction, dual-surface, unified palette. |
| 18 Dec 2026 | Keep Fraunces; add Hanken Grotesk + IBM Plex Mono | Brand continuity + premium pairing + instrument numerals. |
| 19 Dec 2026 | Phase 1 token layer; migrate profile + track | Single source of truth; end the four-way palette drift, core surfaces first. |
| 19 Dec 2026 | Phase 2: membership passport on the home + type system adopted (body → Hanken, Fraunces numerals, Plex Mono labels) | Membership was invisible (hidden in the statement section + a tiny header chip); the passport makes cover / trips / renewal a hero element — the thing ride-hail structurally can't offer. |
| 19 Dec 2026 | "Cover" is an **included radius** (`cover_radius_km`), not a depleting km balance | Verified against `client-profile` + `getTripBalance`: trips beyond the radius bill excess-km credit (`cr_excess_km`). Passport reads "Included cover · {km}", never an invented countdown. |
| 19 Dec 2026 | Renewal sourced from `policy_renewal_date`, rolled to the next anniversary | The column already drives the annual credit window; DRIVE PR surfaces it as `renewal_date` (additive). `nextRenewal()` shows the upcoming "Mon YYYY"; hidden when absent. |
| 19 Dec 2026 | Trip details: a full-screen sheet (`member-trip.js/.css`), data from DRIVE `client-profile` → `trip_detail` | Tapping a trip showed almost nothing. Passengers/bags/driver/route/fare/terms/timeline now in one calm scroll, tokens-only, dual-surface (cabin while live). Falls back to the list row if the API is older/offline. Gold = hairline + labels only; teal = live only. |
