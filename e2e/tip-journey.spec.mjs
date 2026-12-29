import { test, expect } from '@playwright/test'
import fs from 'node:fs'

const ART = '/opt/cursor/artifacts'
fs.mkdirSync(ART, { recursive: true })

const completed = (tip) => ({
  ref: 'DRV-20261229-TIP1', status: 'completed', cancelled: false, clientName: 'Test',
  headline: 'Trip complete',
  driver: { name: 'Desigan Naidoo', phone: '0821234567', live: false },
  route: { pickup: "24 St John's Wood Cres, Claremont", dropoff: 'Cape Town International Airport (CPT)' },
  pickupTime: '10:00', tripDate: '2026-12-29',
  receipt: { distanceKm: 22.4, durationMin: 31, fare: 1050 },
  tip,
  steps: [
    { key: 'booked', label: 'Booked', done: true, current: false, at: '2026-12-20T08:00:00Z' },
    { key: 'assigned', label: 'Assigned', done: true, current: false, at: '2026-12-21T08:00:00Z' },
    { key: 'enroute', label: 'En route', done: true, current: false, at: '2026-12-29T08:00:00Z' },
    { key: 'arrived', label: 'Arrived', done: true, current: false, at: '2026-12-29T08:20:00Z' },
    { key: 'started', label: 'In trip', done: true, current: false, at: '2026-12-29T08:25:00Z' },
    { key: 'complete', label: 'Done', done: true, current: true, at: '2026-12-29T09:00:00Z' },
  ],
})

async function mockApis(page, { track, tipInit, ua } = {}) {
  if (ua) await page.addInitScript((userAgent) => {
    Object.defineProperty(navigator, 'userAgent', { get: () => userAgent })
  }, ua)
  await page.addInitScript(({ trackPayload, tipInitResult }) => {
    const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } })
    const real = window.fetch.bind(window)
    window.__tipCalls = 0
    window.fetch = async (u, o) => {
      const url = String(u)
      if (url.indexOf('/functions/v1/track') !== -1) return J(typeof trackPayload === 'function' ? trackPayload() : trackPayload)
      if (url.indexOf('submit-feedback') !== -1) { window.__feedbackCalls = (window.__feedbackCalls || 0) + 1; return J({ ok: true }) }
      if (url.indexOf('tip-init') !== -1) {
        window.__tipCalls += 1
        const r = Array.isArray(tipInitResult) ? (tipInitResult[window.__tipCalls - 1] || tipInitResult[tipInitResult.length - 1]) : tipInitResult
        if (r && r.delay) await new Promise((resolve) => setTimeout(resolve, r.delay))
        return J(r.body, r.status || 200)
      }
      if (url.indexOf('pay-link') !== -1) return J({ ref: 'DRV-FARE', amount: 1050, pickup: 'Home', dropoff: 'Airport' })
      if (url.indexOf('maps.googleapis.com') !== -1) return real(u, o)
      return real(u, o)
    }
  }, { trackPayload: track, tipInitResult: tipInit })
}

test.use({ timezoneId: 'Africa/Johannesburg', viewport: { width: 390, height: 844 } })

test('tip selected: button says Pay R200 tip', async ({ page }) => {
  await mockApis(page, { track: completed({ state: 'none', amount: null }) })
  await page.goto('/track.html?token=trk_tip')
  await page.locator('#stars span[data-n="5"]').click()
  await expect(page.locator('#rateGo')).toHaveText('Submit rating')
  await page.locator('#tiprow .tip', { hasText: /^R200$/ }).click()
  await expect(page.locator('#rateGo')).toHaveText('Pay R200 tip')
  await page.locator('#rateCard').screenshot({ path: `${ART}/tip-01-pay-r200.png` })
})

test('one tap shows checkout progress and starts one tip-init', async ({ page }) => {
  await mockApis(page, {
    track: completed({ state: 'none', amount: null }),
    tipInit: { delay: 4000, status: 200, body: { ok: true, authorization_url: 'https://checkout.example/tip', tip: { state: 'in_progress', amount: 200 } } },
  })
  await page.goto('/track.html?token=trk_tip')
  await page.locator('#stars span[data-n="5"]').click()
  await page.locator('#tiprow .tip', { hasText: /^R200$/ }).click()
  await page.locator('#rateGo').click()
  await expect(page.locator('#rateCard')).toContainText('Opening checkout')
  await page.locator('#rateCard').screenshot({ path: `${ART}/tip-02-progress.png` })
  expect(await page.evaluate(() => window.__tipCalls)).toBe(1)
})

test('failed checkout can be retried without redoing the rating', async ({ page }) => {
  await mockApis(page, {
    track: completed({ state: 'none', amount: null }),
    tipInit: [
      { status: 502, body: { error: 'payment init failed' } },
      { delay: 3000, status: 200, body: { ok: true, authorization_url: 'https://checkout.example/tip', tip: { state: 'in_progress', amount: 200 } } },
    ],
  })
  await page.goto('/track.html?token=trk_tip')
  await page.locator('#stars span[data-n="5"]').click()
  await page.locator('#tiprow .tip', { hasText: /^R200$/ }).click()
  await page.locator('#rateGo').click()
  await expect(page.locator('#rateCard')).toContainText('rating is saved')
  await expect(page.locator('#rateGo')).toHaveText('Pay R200 tip')
  await expect(page.locator('#stars')).toHaveCount(0)
  await page.locator('#rateCard').screenshot({ path: `${ART}/tip-03-retry.png` })
  await page.locator('#rateGo').click()
  await expect(page.locator('#rateCard')).toContainText('Opening checkout')
  expect(await page.evaluate(() => window.__tipCalls)).toBe(2)
  expect(await page.evaluate(() => window.__feedbackCalls || 0)).toBe(1)
})

test('WhatsApp Android offers Chrome and a card fallback', async ({ page }) => {
  await mockApis(page, {
    track: completed({ state: 'none', amount: null }),
    tipInit: { status: 200, body: { ok: true, authorization_url: 'https://checkout.paystack.com/abc', tip: { state: 'in_progress', amount: 200 } } },
    ua: 'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 WhatsApp/2.24.1',
  })
  await page.goto('/track.html?token=trk_tip')
  await page.locator('#stars span[data-n="5"]').click()
  await page.locator('#tiprow .tip', { hasText: /^R200$/ }).click()
  await page.locator('#rateGo').click()
  await expect(page.locator('#tipChrome')).toHaveText('Open checkout in Chrome')
  await expect(page.locator('#tipCard')).toHaveText('Continue here')
  await expect(page.locator('#rateCard')).toContainText('If you stay here, choose card')
  await page.locator('#tipChrome').evaluate((a) => a.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  await expect(page.locator('#tipChromeHint')).toBeVisible()
  await expect(page.locator('#tipChromeHint')).toContainText('Open in Chrome')
  await expect(page.locator('#tipChrome')).toHaveAttribute('href', /intent:\/\/checkout\.paystack\.com\/abc/)
  await expect(page.locator('#tipCard')).toHaveAttribute('href', 'https://checkout.paystack.com/abc')
  await page.locator('#rateCard').screenshot({ path: `${ART}/tip-04-whatsapp-chrome.png` })
})

test('paid tip replaces the ask on the trip page', async ({ page }) => {
  await mockApis(page, { track: completed({ state: 'paid', amount: 200 }) })
  await page.goto('/track.html?token=trk_tip')
  await expect(page.locator('#rateCard')).toContainText('Your R200 tip is on its way to Desigan')
  await expect(page.locator('#tiprow')).toHaveCount(0)
  await page.locator('#rateCard').screenshot({ path: `${ART}/tip-05-track-paid.png` })
})

test('paid.html tip return waits for paid, then thanks with amount and driver', async ({ page }) => {
  let n = 0
  await page.addInitScript(() => {
    const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } })
    window.fetch = async (u) => {
      const url = String(u)
      if (url.indexOf('/functions/v1/track') !== -1) {
        window.__n = (window.__n || 0) + 1
        const paid = window.__n >= 2
        return J({
          driver: { name: 'Desigan Naidoo' },
          tip: paid ? { state: 'paid', amount: 200 } : { state: 'in_progress', amount: 200 },
        })
      }
      return J({})
    }
  })
  await page.goto('/paid.html?t=trk_tip&kind=tip')
  await expect(page.locator('#paidTitle')).toContainText('Confirming your tip')
  await page.screenshot({ path: `${ART}/tip-06-paid-confirming.png` })
  await expect(page.locator('#paidTitle')).toContainText('Thank you for the R200 tip', { timeout: 8000 })
  await expect(page.locator('#paidLead')).toContainText('Desigan')
  await expect(page.locator('.amt')).toHaveText('R200')
  await page.screenshot({ path: `${ART}/tip-07-paid-thanks.png` })
})

test('paid.html tip return does not claim success while still unconfirmed', async ({ page }) => {
  await page.addInitScript(() => {
    const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } })
    window.fetch = async (u) => {
      if (String(u).indexOf('/functions/v1/track') !== -1) {
        return J({ driver: { name: 'Desigan Naidoo' }, tip: { state: 'in_progress', amount: 200 } })
      }
      return J({})
    }
  })
  await page.goto('/paid.html?t=trk_tip&kind=tip')
  await expect(page.locator('#paidTitle')).toContainText('being confirmed', { timeout: 12000 })
  await expect(page.locator('#paidTitle')).not.toContainText('Thank you for the')
  await page.screenshot({ path: `${ART}/tip-08-paid-unconfirmed.png` })
})

test('paid.html fare copy stays unchanged without kind=tip', async ({ page }) => {
  await page.addInitScript(() => {
    const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } })
    window.fetch = async () => J({ ref: 'DRV-FARE', amount: 1050, pickup: 'Home', dropoff: 'Airport' })
  })
  await page.goto('/paid.html?t=fare_tok')
  await expect(page.locator('#paidTitle')).toHaveText('Thank you — your trip is confirmed')
  await expect(page.locator('#paidLead')).toContainText('A Milez Ahead controller will confirm your driver')
  await expect(page.locator('.amt')).toHaveText('R1050')
  await page.screenshot({ path: `${ART}/tip-09-paid-fare.png` })
})
