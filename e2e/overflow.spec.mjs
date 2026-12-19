import { test, expect } from '@playwright/test'
import { context, installMock } from './fixtures.mjs'

// Regression guard for the "member app scrolls sideways / is clipped on a phone" class.
// Root cause (fixed): <body class="trip"> collided with the .trip row rule, making the
// page a flex row whose .wrap grew to its widest unbreakable child. This asserts the
// invariant — no horizontal scroll, nothing past the viewport, tab bar fully on screen —
// on every member screen at the real phone widths.

const WIDTHS = [360, 390, 430]
const SECTIONS = ['trips', 'past', 'statement', 'details', 'places']

async function boot(page, width, path = '/profile.html') {
  await page.setViewportSize({ width, height: 800 })
  await page.addInitScript((ctx) => { window.__ctx = ctx }, context())
  await page.addInitScript(installMock)
  await page.goto(path)
  await page.waitForTimeout(600)
}

const measure = () => {
  const vw = window.innerWidth
  const spill = [...document.querySelectorAll('body *')].filter((e) => {
    if (e.closest('[hidden],[style*="display: none"]')) return false
    const cs = getComputedStyle(e)
    if (cs.position === 'fixed' || cs.visibility === 'hidden') return false
    const r = e.getBoundingClientRect()
    return r.width > 0 && (r.right > vw + 1 || r.left < -1)
  }).slice(0, 5).map((e) => (e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0]))
  const nav = document.querySelector('.navbar')
  const nr = nav && nav.getBoundingClientRect()
  return { vw, scrollW: document.documentElement.scrollWidth, spill, navInside: !nr || (nr.left >= -1 && nr.right <= vw + 1 && nr.bottom <= window.innerHeight + 1) }
}

for (const width of WIDTHS) {
  test.describe(`${width}px`, () => {
    test('home has no horizontal overflow and a fully visible tab bar', async ({ page }) => {
      await boot(page, width)
      const m = await page.evaluate(measure)
      expect(m.spill, 'elements past the viewport').toEqual([])
      expect(m.scrollW).toBeLessThanOrEqual(m.vw)
      expect(m.navInside).toBe(true)
    })

    for (const sec of SECTIONS) {
      test(`${sec} screen has no horizontal overflow`, async ({ page }) => {
        await boot(page, width)
        await page.evaluate((k) => window.openSec(k), sec)
        await page.waitForTimeout(250)
        const m = await page.evaluate(measure)
        expect(m.spill, 'elements past the viewport').toEqual([])
        expect(m.scrollW).toBeLessThanOrEqual(m.vw)
        expect(m.navInside).toBe(true)
      })
    }

    test('statement rows wrap the route and keep the amount on-screen', async ({ page }) => {
      await boot(page, width)
      await page.evaluate(() => window.openSec('statement'))
      const rows = page.locator('#sec-statement .srow')
      await expect(rows.first()).toBeVisible()
      const box = await rows.first().boundingBox()
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      // the destination is its own line (not ellipsis-clipped away)
      const to = await rows.first().locator('.sto').evaluate((e) => ({ clipped: e.scrollWidth > e.clientWidth + 1, text: e.textContent }))
      expect(to.clipped).toBe(false)
      expect(to.text).toContain('Cape Town International')
      const fare = await rows.first().locator('.sfare').boundingBox()
      expect(fare.x + fare.width).toBeLessThanOrEqual(width)
      // the CTA is fully inside the viewport
      const cta = await page.locator('#pdfBtn').boundingBox()
      expect(cta.x).toBeGreaterThanOrEqual(0)
      expect(cta.x + cta.width).toBeLessThanOrEqual(width)
    })

    test('the page flag no longer styles <body> as a trip row', async ({ page }) => {
      await boot(page, width)
      const d = await page.evaluate(() => getComputedStyle(document.body).display)
      expect(d).not.toBe('flex')
    })
  })
}
