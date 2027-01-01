/* ─────────────────────────────────────────────────────────────────────────
 * Milez Ahead — PWA service worker
 *
 * Phase 0 of the "resilient customer app" work: make the customer surfaces
 * (profile.html "My Trips" + track.html "Live trip") an installable app that
 * loads instantly and degrades gracefully instead of showing the browser's
 * offline error. Foundation for Web Push (Phase 1).
 *
 * BRICK-SAFE BY DESIGN — a bad service worker is one of the few things that can
 * permanently break a returning visitor to a live site, so every rule here is
 * chosen so that can't happen:
 *   • Navigations (HTML) are ALWAYS network-first AND revalidated (fetch with
 *     cache:'no-cache'). The host is GitHub Pages, which forces max-age=600 on
 *     every file and ignores _headers — so a plain fetch() would hand back the
 *     browser's up-to-10-min-stale HTML and a fresh deploy would not reach a
 *     returning member for 10 minutes. Revalidating defeats that: a fresh deploy
 *     always wins when online; the cache is only ever an offline fallback. So a
 *     stale page can never be pinned.
 *   • We ONLY touch same-origin GETs. Cross-origin calls (Supabase edge
 *     functions, Google Maps, Paystack) pass straight through untouched — the
 *     live-tracking API path is never intercepted.
 *   • Every cache write is best-effort (.catch swallow); a cache miss or quota
 *     error can never fail a request.
 *   • Old caches are deleted on activate, keyed to VERSION — bump VERSION to
 *     invalidate everything.
 *   • KILL SWITCH: deploy a build with KILL = true and the worker wipes its
 *     caches and unregisters itself; returning visitors self-heal on next load.
 *
 * PRIVACY — navigation responses are cached keyed by PATH ONLY (query string /
 * tracking token stripped). The track/profile HTML is identical regardless of
 * token (the token is read client-side from the URL), so no token is ever
 * written to the cache.
 * ──────────────────────────────────────────────────────────────────────── */

// Bump this string on any change to force a clean cache swap on next load.
// Accepted offline gap: activate() deletes every cache that is not this
// version's PRECACHE or RUNTIME, including the previous precache. Install
// skips a CORE entry whose fetch fails or is non-OK, so that page can be
// missing offline until it loads online again. Subresource requests do not
// read CORE, so CSS/JS can also miss until the next online load. Navigations
// stay network-first; rewriting the cache strategy is out of scope here.
const VERSION = 'mz-sw-v12-20270101';
const PRECACHE = `mz-precache-${VERSION}`;
const RUNTIME = `mz-runtime-${VERSION}`;

// Flip to true and deploy to fully uninstall the worker from every client.
const KILL = false;

// The app shell + icons. Path-only, token-free. Individually fetched so one
// missing asset can never fail the whole install.
const CORE = [
  '/home.html',
  '/profile.html',
  '/track.html',
  '/driver.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/member-when.js',
  '/member-contact.js',
  '/member-trip.js',
  '/member-tip.js',
  '/paid.html',
  '/milez-icon-192.png',
  '/milez-icon-512.png',
];

self.addEventListener('install', (event) => {
  if (KILL) return; // a kill build precaches nothing
  event.waitUntil((async () => {
    const cache = await caches.open(PRECACHE);
    // Seed the shell past GitHub Pages' forced 10-min cache (cache:'no-cache'),
    // so a fresh deploy's precache is never filled with a stale copy.
    await Promise.all(CORE.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (res && res.ok) await cache.put(url, res);
      } catch { /* one missing asset can never fail the install */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    if (KILL) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.registration.unregister();
      return;
    }
    // Drop every cache that isn't this version's.
    const keep = new Set([PRECACHE, RUNTIME]);
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (KILL) return;
  const req = event.request;
  if (req.method !== 'GET') return; // never touch writes

  let url;
  try { url = new URL(req.url); } catch { return; }
  if (url.origin !== self.location.origin) return;     // never touch cross-origin (Supabase / Maps / Paystack)
  if (url.pathname === '/sw.js') return;               // never cache the worker itself
  if (url.pathname.startsWith('/network/')) return;    // the staff sign-in app stays network-only

  // ── Navigations (HTML pages): network-first → cached shell → offline page ──
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const pathStr = url.origin + url.pathname;  // token-free (privacy + cache key)
      const pathReq = new Request(pathStr);
      try {
        // Fetch the token-free path with cache:'no-cache': this revalidates with the
        // server (If-None-Match) instead of honouring GitHub Pages' max-age=600, so a
        // returning member always gets the freshly deployed HTML (never a 10-min-stale
        // shell), and the tracking token is never sent to the static host. Fetching a
        // URL string — not the navigate Request — also avoids the "can't construct a
        // Request with mode 'navigate'" throw that fetch(req, {init}) would hit.
        const net = await fetch(pathStr, { cache: 'no-cache' });
        if (net && net.ok && net.type === 'basic') {
          const cache = await caches.open(PRECACHE);
          cache.put(pathReq, net.clone()).catch(() => {});
        }
        return net;
      } catch {
        const cache = await caches.open(PRECACHE);
        return (await cache.match(pathReq)) ||
               (await cache.match('/offline.html')) ||
               Response.error();
      }
    })());
    return;
  }

  // ── Same-origin static assets (icons, images, css): stale-while-revalidate ──
  event.respondWith((async () => {
    const cache = await caches.open(RUNTIME);
    const hit = await cache.match(req);
    // Revalidate past GitHub Pages' max-age=600 so a redeployed CSS/icon refreshes
    // on the next load instead of lagging up to 10 minutes behind a deploy.
    const net = fetch(req, { cache: 'no-cache' })
      .then((res) => { if (res && res.ok) cache.put(req, res.clone()).catch(() => {}); return res; })
      .catch(() => null);
    return hit || (await net) || Response.error();
  })());
});

// Allow a page to prompt an update to take over immediately (unused today; the
// worker already skipWaiting()s on install — kept for an explicit update flow).
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
