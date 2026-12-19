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

> **⚠ DIRECTION UPDATE — 19 Dec 2026 (JD, on seeing it rendered).** The dark
> **"Midnight Cabin"** surface is **retired**. A black live-ride background read
> as dated ("black is 2001"); modern premium e-hailing is **crisp white with
> popping colour**. The member app is now **light across the board** — crisp
> cool-white canvas, white cards, a **vivid teal "pop"** (`--mz-pop`) for
> live/motion + primary CTAs, gold for detail. The serif display face
> (**Fraunces**) is also retired — it read as Times New Roman; display/headlines
> are **Hanken Grotesk 700**. The `[data-surface="cabin"]` tokens remain defined
> but are **deprecated/unused**. Sections below marked ~~struck~~ are superseded.

- **Direction:** Premium-modern, light. Crisp, bright, confident — the calm of a concierge with the clarity of the best ride-hail apps. Not flashy-gold, not dark.
- **Decoration:** Intentional — gold hairlines + engraved "M" monogram watermark (daylight cards), generous whitespace, soft card lift. No texture noise.
- **Mood:** Unhurried, assured, owned.
- ~~**Signature move — dual surface** (Daylight ivory ↔ Midnight Cabin)~~ — **retired 19 Dec** (see note above). Signature move is now: **vivid, legible colour on crisp white** for the live moment (motion/pop teal), membership-as-a-passport, named-driver-first.

## Typography
- **Display / Hero:** **Hanken Grotesk 700** (`--mz-font-ui`, weight 700). Greeting, next-journey statement, driver name, fare total, headlines. ~~Fraunces serif~~ **retired 19 Dec** (read as Times New Roman). `--mz-font-display` still exists but is deprecated.
- **Body / UI:** `--mz-font-ui` **Hanken Grotesk** (humanist grotesque, premium-neutral). Everything operational.
- **Data / Instrument:** `--mz-font-data` **IBM Plex Mono** (tabular). ETA, number plate, km, references, membership number, timestamps.
- **Loading (opt in per page):**
  `https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=Hanken+Grotesk:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap`
- **Scale (px):** display 28 / 34 / 46 · heading 21–24 · body 15–16 · small 12.5–13 · micro/label 10–11 (mono, uppercase, letter-spacing .14–.3em).

## Color
- **Approach (updated 19 Dec):** Crisp white + **popping colour**. **Gold = hairline/detail/monogram** (never a large fill). **Vivid teal `--mz-pop` = the pop** — live/motion accents (pulse, progress, active step) **and** primary CTA fills. Deep `--mz-teal` stays for accent text/icons that need contrast on white.
- **Light tokens (`member-tokens.css`):** `--mz-canvas-cool #EEF2F7` (crisp member canvas) · white cards `#fff` · `--mz-pop #07C9B9` · `--mz-pop-grad` (CTA fill) · `--mz-pop-ink #06352F` (dark glyph/text on a pop fill, AA) · `--mz-ink #101A30` · `--mz-gold #C3912F` · `--mz-teal #0F8E86` · `--mz-muted #6A7488`.
- **On a pop fill, use `--mz-pop-ink` (dark), never white** — white on `--mz-pop` fails contrast (≈2:1); dark glyph passes (≈7:1).
- **Semantic:** success `#2FA078`, warning `#C3912F`, error `#C76B6B`, info = teal.
- ~~**Contextual aliases** resolve to cabin under `[data-surface="cabin"]`~~ — cabin deprecated 19 Dec; `--mz-cabin*` / `--mz-teal-glow` / `--mz-gold-soft` remain defined but unused.

## Spacing / Layout / Motion
- **Spacing:** 4px base — `--mz-2xs…--mz-3xl` (2/4/8/16/24/32/48/64). Comfortable→spacious; restraint is the premium.
- **Radius:** `--mz-radius-sm 11px` · `md 14px` · `lg 18px` · `pill 999px`.
- **Layout:** composition-first inside a 540px mobile frame. Home leads with a Fraunces next-journey statement, not a card grid. Driver shown as a named person + portrait first, car second. Trip as an itinerary/boarding-pass, not a receipt.
- **Motion:** intentional, unhurried, never bouncy. enter ease-out / exit ease-in / move ease-in-out. micro 80–120ms · short 200–280ms · medium 300–420ms · long 450–600ms. Live pulse teal, slow (1.8s).

## The deliberate risks
1. ~~Dual-surface theatre~~ — **dropped 19 Dec.** Replaced by: **vivid colour on crisp white** — a confident, popping live state that still reads as premium (the discipline is restraint everywhere *except* the live/action moment).
2. **Editorial greeting** — the app opens as a sentence, not a dashboard.
3. **Membership as a passport** — cover km / trips remaining / renewal as an engraved card you hold (the thing ride-hail structurally can't offer).

## Palette drift inventory (what still needs migrating to the tokens)
Phase 1 migrated the two core surfaces. These remain on their own palettes and move to
`member-tokens.css` during their own phases (do not silently reskin — each is a review):

| Page(s) | Current palette | Migrate in |
|---|---|---|
| `profile.html` | profile-family (navy `#1d2a4d`, teal `#0c8b86`) | **Done (Phase 1)** — vars now resolve from tokens |
| `track.html` | tokens + light "pop" (crisp white, `--mz-pop` teal) | **Done (Phase 1 + Phase 3 pop)** |
| Install banner (`member-install.js`) | tokens (`--mz-pop-grad`, `--mz-pop-ink`) | **Done (Phase 3)** — shared "Save app" prompt on profile + track |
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
| 19 Dec 2026 | Trip details: a full-screen sheet (`member-trip.js/.css`), data from DRIVE `client-profile` → `trip_detail` | Tapping a trip showed almost nothing. Passengers/bags/driver/route/fare/terms/timeline now in one calm scroll. Built to the post-Cabin direction: crisp `--mz-canvas-cool`, white lifted cards, Hanken 700 display, `--mz-pop` for live + CTAs (no Cabin, no serif). Falls back to the list row if the API is older/offline. |
| 19 Dec 2026 | **Dark "Midnight Cabin" surface RETIRED; serif Fraunces RETIRED** | JD on seeing it rendered: a black live-ride read as dated; premium e-hailing is crisp white + popping colour. Serif read as Times New Roman. Member app → light everywhere; display = Hanken 700; `cabin`/`--mz-font-display` tokens deprecated (kept defined, unused). |
| 19 Dec 2026 | **Phase 3: track.html "pop" pass** | Crisp cool-white canvas (`--mz-canvas-cool`), white cards with lift, vivid `--mz-pop` teal for live/motion + CTAs (dark `--mz-pop-ink` glyph on pop fills for AA), bolder headline, clearly-outlined upcoming steps. WCAG-audited. |
| 19 Dec 2026 | **Install banner (`member-install.js`)** | Reliable "Save app" home: a PWA can't install from a link and the WhatsApp in-app browser can't install at all. Platform-aware (Android native prompt / iOS Add-to-Home-Screen / WhatsApp→open-in-browser), dismissible 30d, hides when installed. On profile + track. |
| 19 Dec 2026 | profile greeting + passport numerals → Hanken (off Fraunces) | Follow-up PR #87; nothing reads as a serif anywhere in the member app. |
