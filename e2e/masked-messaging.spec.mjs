import { test, expect } from '@playwright/test'

const DRIVER_PHONE = '0821234567'
const DRIVER_WA = 'https://wa.me/27821234567'
const RELAY = 'https://wa.me/27799722798'
const REF = 'DRV-20261229-MASK'

// Home drops a trip more than 3 hours after pickup, even when status is in_progress.
// Pin pickup to the current SAST clock so the live card is independent of when CI runs.
const sastNow = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Johannesburg', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date())
  const get = (type) => (parts.find((p) => p.type === type) || {}).value
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}:00` }
}
const today = () => sastNow().date

const liveTrip = (over = {}) => ({
  id: 't-live', ref: REF, status: 'in_progress', service_type: 'airport',
  trip_date: today(), pickup_time: sastNow().time,
  pickup_address: "24 St John's Wood Cres, Claremont",
  dropoff_address: 'Cape Town International Airport (CPT)',
  airport_code: 'CPT', direction: 'departure',
  tracking_token: 'trk_mask',
  driver: { name: 'Sipho Dlamini', phone: DRIVER_PHONE, photo_url: null },
  vehicle: { registration: 'CA 123-456', make: 'Toyota', model: 'Quantum' },
  ...over,
})

const tomorrow = () => new Date(Date.now() + 2 * 864e5 + 2 * 36e5).toISOString().slice(0, 10)
const idleTrip = (over = {}) => liveTrip({ status: 'driver_confirmed', trip_date: tomorrow(), pickup_time: '18:45:00', ...over })

const profileCtx = (trip) => ({
  profile: { full_name: 'Test Member', phone: '+27 79 000 0000', email: '', greeting_name: 'Test' },
  credits: { total: 12, used: 3, left: 9 },
  trips: [trip],
  places: [],
  statement: null,
})

const trackPayload = (trip, over = {}) => ({
  ref: trip.ref, status: trip.status, cancelled: false, clientName: 'Test',
  headline: 'Sipho is on the way to you',
  driver: { name: trip.driver.name, phone: trip.driver.phone, live: false, lat: null, lng: null },
  route: { pickup: trip.pickup_address, dropoff: trip.dropoff_address },
  pickupTime: String(trip.pickup_time).slice(0, 5), tripDate: trip.trip_date,
  steps: [
    { key: 'booked', label: 'Booked', done: true, current: false, at: '2026-12-20T08:00:00Z' },
    { key: 'assigned', label: 'Assigned', done: true, current: false, at: '2026-12-21T08:00:00Z' },
    { key: 'enroute', label: 'En route', done: true, current: true, at: '2026-12-29T08:00:00Z' },
    { key: 'arrived', label: 'Arrived', done: false, current: false, at: null },
    { key: 'started', label: 'In trip', done: false, current: false, at: null },
    { key: 'complete', label: 'Done', done: false, current: false, at: null },
  ],
  ...over,
  driver: { name: trip.driver.name, phone: trip.driver.phone, live: false, lat: null, lng: null, ...(over.driver || {}) },
})

async function mockApis(page, trip, track) {
  await page.addInitScript(({ ctx, trackPayload }) => {
    try { localStorage.setItem('mz_s', 'fixture-token') } catch (_) {}
    const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } })
    const real = window.fetch.bind(window)
    window.fetch = async (u, o) => {
      const url = String(u)
      if (url.indexOf('client-profile') !== -1) {
        const b = JSON.parse((o && o.body) || '{}')
        if (b.action === 'trip_detail') return J({ ok: true, trip: ctx.trips[0] })
        return J(ctx)
      }
      if (url.indexOf('/functions/v1/track') !== -1) return J(trackPayload)
      if (url.indexOf('maps.googleapis.com') !== -1) return real(u, o)
      return real(u, o)
    }
  }, { ctx: profileCtx(trip), trackPayload: track })
}

const hrefs = async (locator) => locator.evaluateAll((as) => as.map((a) => a.getAttribute('href') || ''))

test.use({ timezoneId: 'Africa/Johannesburg', viewport: { width: 390, height: 844 } })

test.describe('masked_messaging routes Message through the Milez relay', () => {
  test('home live card: Message → relay, Call stays on the driver number', async ({ page }) => {
    const trip = liveTrip({ masked_messaging: true })
    await mockApis(page, trip, trackPayload(trip, { masked_messaging: true }))
    await page.goto('/home.html?s=fixture-token')
    const bar = page.locator('#barPrimary')
    await expect(bar.locator('a.primary.msg')).toBeVisible()
    const links = await hrefs(bar.locator('a'))
    expect(links.some((h) => h === 'tel:' + DRIVER_PHONE)).toBe(true)
    expect(links.some((h) => h.startsWith(RELAY + '?text=') && decodeURIComponent(h).includes('Re ' + REF + ' — '))).toBe(true)
    expect(links.some((h) => h.indexOf('27821234567') !== -1)).toBe(false)
    await expect(bar).not.toContainText(DRIVER_PHONE)
  })

  test('home idle card and trip details also relay Message when masked', async ({ page }) => {
    const trip = idleTrip({ masked_messaging: true })
    await mockApis(page, trip, trackPayload(trip, { masked_messaging: true }))
    await page.goto('/home.html?s=fixture-token')
    const idle = page.locator('#homeContactRow')
    await expect(idle).toBeVisible()
    const idleLinks = await hrefs(idle.locator('a'))
    expect(idleLinks.some((h) => h === 'tel:' + DRIVER_PHONE)).toBe(true)
    expect(idleLinks.some((h) => h.startsWith(RELAY + '?text='))).toBe(true)
    expect(idleLinks.some((h) => h.indexOf(DRIVER_WA) === 0)).toBe(false)

    await page.locator('.nextrow').click()
    const sheet = page.locator('#trip')
    await expect(sheet).toHaveClass(/on/)
    const sheetLinks = await hrefs(sheet.locator('a.primary'))
    expect(sheetLinks.some((h) => h === 'tel:' + DRIVER_PHONE)).toBe(true)
    expect(sheetLinks.some((h) => h.startsWith(RELAY + '?text='))).toBe(true)
    expect(sheetLinks.some((h) => h.indexOf('27821234567') !== -1)).toBe(false)
  })

  test('home keeps today\'s direct Message when the flag is absent', async ({ page }) => {
    const trip = liveTrip()
    await mockApis(page, trip, trackPayload(trip))
    await page.goto('/home.html?s=fixture-token')
    const links = await hrefs(page.locator('#barPrimary a'))
    expect(links.some((h) => h === 'tel:' + DRIVER_PHONE)).toBe(true)
    expect(links.some((h) => h === DRIVER_WA)).toBe(true)
    expect(links.some((h) => h.startsWith(RELAY + '?text='))).toBe(false)
  })

  test('track.html Message uses the top-level track flag; Call stays direct', async ({ page }) => {
    const trip = liveTrip({ masked_messaging: true })
    await mockApis(page, trip, trackPayload(trip, { masked_messaging: true }))
    await page.goto('/track.html?token=trk_mask')
    await expect(page.locator('a.msg')).toBeVisible()
    const links = await hrefs(page.locator('.dvbtns a'))
    expect(links.some((h) => h === 'tel:' + DRIVER_PHONE)).toBe(true)
    expect(links.some((h) => h.startsWith(RELAY + '?text='))).toBe(true)
    expect(links.some((h) => h.indexOf('27821234567') !== -1)).toBe(false)
  })

  test('track.html accepts masked_messaging on the driver object', async ({ page }) => {
    const trip = liveTrip()
    await mockApis(page, trip, trackPayload(trip, { driver: { masked_messaging: true } }))
    await page.goto('/track.html?token=trk_mask')
    const links = await hrefs(page.locator('.dvbtns a'))
    expect(links.some((h) => h.startsWith(RELAY + '?text='))).toBe(true)
    expect(links.some((h) => h === 'tel:' + DRIVER_PHONE)).toBe(true)
  })

  test('profile next-trip card and trip-details WhatsApp relay when masked', async ({ page }) => {
    const trip = idleTrip({ masked_messaging: true })
    await mockApis(page, trip, trackPayload(trip, { masked_messaging: true }))
    await page.goto('/profile.html?s=fixture-token')
    await expect(page.locator('#heroSlot')).toContainText('Sipho Dlamini')
    const hero = await hrefs(page.locator('#heroSlot a'))
    expect(hero.some((h) => h === 'tel:' + DRIVER_PHONE)).toBe(true)
    expect(hero.some((h) => h.startsWith(RELAY + '?text='))).toBe(true)
    expect(hero.some((h) => h.indexOf(DRIVER_WA) === 0)).toBe(false)

    await page.getByRole('button', { name: 'View full trip details' }).click()
    await expect(page.locator('.mzt-root')).toBeVisible()
    await expect(page.locator('.mzt-drv-n')).toHaveText('Sipho Dlamini')
    const sheet = await hrefs(page.locator('.mzt-root .mzt-acts a'))
    expect(sheet.some((h) => h.indexOf('tel:') === 0)).toBe(true)
    expect(sheet.some((h) => h.startsWith(RELAY + '?text='))).toBe(true)
    expect(sheet.some((h) => h.indexOf('27821234567') !== -1 && h.indexOf('tel:') !== 0)).toBe(false)
  })

  test('driver.html sends a masked driver to the Milez WhatsApp and still dials Call', async ({ page }) => {
    const trip = liveTrip({ masked_messaging: true })
    await mockApis(page, trip, trackPayload(trip, { masked_messaging: true }))
    await page.goto('/driver.html?t=trk_mask')
    await expect(page.locator('a.cta')).toHaveAttribute('href', 'tel:' + DRIVER_PHONE)
    const msg = page.locator('a.ghost', { hasText: 'Message your driver' })
    await expect(msg).toBeVisible()
    const href = await msg.getAttribute('href')
    expect(href.startsWith(RELAY + '?text=')).toBe(true)
    expect(decodeURIComponent(href)).toContain('Re ' + REF + ' — ')
    expect(await page.content()).not.toContain(DRIVER_WA)
    await expect(page.locator('main')).not.toContainText(DRIVER_PHONE)
  })

  test('driver.html unmasked keeps Call only — no new personal WhatsApp', async ({ page }) => {
    const trip = liveTrip()
    await mockApis(page, trip, trackPayload(trip))
    await page.goto('/driver.html?t=trk_mask')
    await expect(page.locator('a.cta')).toHaveAttribute('href', 'tel:' + DRIVER_PHONE)
    await expect(page.locator('a', { hasText: 'Message your driver' })).toHaveCount(0)
    expect(await page.content()).not.toContain(DRIVER_WA)
  })
})
