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
 *   • Navigations (HTML) are ALWAYS network-first — a fresh Cloudflare deploy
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
const VERSION = 'mz-sw-v2-20261219';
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
  '/milez-icon-192.png',
  '/milez-icon-512.png',
];

self.addEventListener('install', (event) => {
  if (KILL) return; // a kill build precaches nothing
  event.waitUntil((async () => {
    const cache = await caches.open(PRECACHE);
    await Promise.all(CORE.map((url) => cache.add(url).catch(() => {})));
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
      const pathReq = new Request(url.origin + url.pathname); // token-free key
      try {
        const net = await fetch(req);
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
    const net = fetch(req)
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
