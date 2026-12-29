import { test, expect } from '@playwright/test'

const NOW = new Date('2026-12-29T02:24:00Z') // 06:24 Mauritius / 04:24 SAST
const arrival = {
  id: 't-arr', ref: 'DRV-20261229-5911', status: 'driver_confirmed', service_type: 'airport',
  trip_date: '2026-12-29', pickup_time: '22:00:00',
  pickup_address: 'Cape Town International Airport (CPT), Cape Town',
  dropoff_address: "24 St John's Wood Cres, Durbanville",
  airport_code: 'CPT', direction: 'arrival',
  stops: [{ kind: 'dropoff', address: '9 Galahad St, Kraaifontein' }],
  passengers: 5, luggage: 7, luggage_size: 'large', flight_number: 'MK843',
  tracking_token: 'trk_arr',
  driver: { name: 'Desigan Naiker', phone: '0820000000', photo_url: null },
  vehicle: { registration: 'CA 000-000', make: 'Mercedes-Benz', model: 'E-Class' },
}
const departure = {
  ...arrival,
  id: 't-dep', ref: 'DRV-20261230-DEP1', direction: 'departure',
  trip_date: '2026-12-30', pickup_time: '18:45:00',
  pickup_address: "24 St John's Wood Cres, Durbanville",
  dropoff_address: 'Cape Town International Airport (CPT)',
  stops: [{ kind: 'pickup', address: '9 Galahad St, Claremont' }],
  flight_number: 'BA6401',
}

const profileCtx = (trip) => ({
  profile: { full_name: 'Test Member', phone: '+27 79 000 0000', email: '', greeting_name: 'Test' },
  credits: { total: 12, used: 3, left: 9 },
  trips: [trip],
  places: [],
  statement: null,
})

async function mockApis(page, trip, track) {
  await page.addInitScript(({ ctx, trackPayload }) => {
    try { localStorage.setItem('mz_s', 'fixture-token') } catch (_) {}
    const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } })
    const real = window.fetch.bind(window)
    window.fetch = async (u, o) => {
      const url = String(u)
      if (url.indexOf('client-profile') !== -1) return J(ctx)
      if (url.indexOf('/functions/v1/track') !== -1) return J(trackPayload)
      if (url.indexOf('maps.googleapis.com') !== -1) return real(u, o)
      return real(u, o)
    }
  }, { ctx: profileCtx(trip), trackPayload: track })
}

test.use({ timezoneId: 'Indian/Mauritius', viewport: { width: 390, height: 844 } })

test.describe('customer trip display in Indian/Mauritius', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: NOW })
  })

  test('home bar and upcoming sheet show SAST time, real drop-off and the extra stop', async ({ page }) => {
    await mockApis(page, arrival, { error: 'unused' })
    await page.goto('/home.html?s=fixture-token')
    const bar = page.locator('.nextrow')
    await expect(bar).toBeVisible()
    await expect(bar).toContainText('Today 22:00 SAST')
    await expect(bar.locator('.nr-dest')).toContainText('From CPT Airport')
    await expect(bar.locator('.nr-dest')).toContainText('1 extra drop-off')
    await expect(bar).not.toContainText('Tomorrow 00:00')
    await bar.click()
    const sheet = page.locator('#trip')
    await expect(sheet).toHaveClass(/on/)
    await expect(sheet.locator('.tr-title')).toHaveText('From CPT Airport')
    await expect(sheet).toContainText("24 St John's Wood Cres, Durbanville")
    await expect(sheet).toContainText('Extra drop-off')
    await expect(sheet).toContainText('9 Galahad St, Kraaifontein')
    const drop = sheet.locator('.tr-row').filter({ has: page.locator('.tr-k', { hasText: /^Drop-off$/ }) }).locator('.tr-v')
    await expect(drop).toHaveText("24 St John's Wood Cres, Durbanville")
  })

  test('a departure trip is titled To CPT Airport', async ({ page }) => {
    await mockApis(page, departure, { error: 'unused' })
    await page.goto('/home.html?s=fixture-token')
    await expect(page.locator('.nextrow')).toContainText('To CPT Airport')
    await page.locator('.nextrow').click()
    await expect(page.locator('#trip .tr-title')).toHaveText('To CPT Airport')
    await expect(page.locator('#trip')).toContainText('Tomorrow 18:45 SAST')
  })

  test('profile hero shows SAST, real drop-off and the extra stop', async ({ page }) => {
    await mockApis(page, arrival, { error: 'unused' })
    await page.goto('/profile.html?s=fixture-token')
    await expect(page.locator('#heroSlot')).toContainText('22:00 SAST')
    await expect(page.locator('#heroSlot')).toContainText("24 St John's Wood Cres")
    await expect(page.locator('#heroSlot')).toContainText('1 extra drop-off')
    await expect(page.locator('#heroSlot')).toContainText('Today')
  })

  test('track route lists extra stops and tolerates their absence', async ({ page }) => {
    const track = {
      ref: 'DRV-20261229-5911', status: 'driver_confirmed', cancelled: false, clientName: 'Test',
      headline: 'Desigan is your confirmed driver',
      driver: { name: 'Desigan', phone: null, live: false, lat: null, lng: null },
      route: {
        pickup: 'Cape Town International Airport (CPT), Cape Town',
        dropoff: "24 St John's Wood Cres, Durbanville",
        stops: [{ kind: 'dropoff', address: '9 Galahad St, Kraaifontein' }],
      },
      pickupTime: '22:00', tripDate: '2026-12-29',
      steps: [
        { key: 'booked', label: 'Booked', done: true, current: false, at: '2026-12-20T08:00:00Z' },
        { key: 'assigned', label: 'Assigned', done: true, current: true, at: '2026-12-21T08:00:00Z' },
        { key: 'enroute', label: 'En route', done: false, current: false, at: null },
        { key: 'arrived', label: 'Arrived', done: false, current: false, at: null },
        { key: 'started', label: 'In trip', done: false, current: false, at: null },
        { key: 'complete', label: 'Done', done: false, current: false, at: null },
      ],
    }
    await mockApis(page, arrival, track)
    await page.goto('/track.html?token=trk_arr')
    await expect(page.locator('#app')).toContainText('22:00 SAST')
    await expect(page.locator('#app')).toContainText('Extra drop-off')
    await expect(page.locator('#app')).toContainText('9 Galahad St, Kraaifontein')
    await expect(page.locator('#app')).toContainText("24 St John's Wood Cres, Durbanville")
    await expect(page.locator('.htime').first()).toHaveText('10:00') // 08:00Z = 10:00 SAST

    const bare = { ...track, route: { pickup: track.route.pickup, dropoff: track.route.dropoff } }
    await mockApis(page, arrival, bare)
    await page.goto('/track.html?token=trk_arr')
    await expect(page.locator('#app')).toContainText("24 St John's Wood Cres, Durbanville")
    await expect(page.locator('#app')).not.toContainText('Extra drop-off')
  })
})
