import { test, expect } from '@playwright/test'
import { context, installMock } from './fixtures.mjs'

async function boot(page, width, mutate) {
  const ctx = context()
  if (mutate) mutate(ctx)
  await page.setViewportSize({ width, height: 800 })
  await page.addInitScript((c) => { window.__ctx = c }, ctx)
  await page.addInitScript(installMock)
  await page.goto('/profile.html')
  await page.waitForSelector('#sub')
  await page.waitForTimeout(500)
}
const greeting = (page) => page.locator('#sub').innerText()

test.describe('greeting', () => {
  test('uses the server-derived greeting_name verbatim', async ({ page }) => {
    await boot(page, 390, (c) => { c.profile.full_name = 'Mr A Barausse'; c.profile.greeting_name = 'Mr Barausse' })
    expect(await greeting(page)).toMatch(/^Good (morning|afternoon|evening), Mr Barausse/)
  })
  test('empty greeting_name means no name — never a dangling "Mr"', async ({ page }) => {
    await boot(page, 390, (c) => { c.profile.full_name = 'Mr'; c.profile.greeting_name = '' })
    const g = await greeting(page)
    expect(g).toMatch(/^Good (morning|afternoon|evening)\s*[☀️🌙]/u)
    expect(g).not.toMatch(/\bMr\b/)
  })
  test('older deploy (no greeting_name): local parse still gives title + surname, not "Mr"', async ({ page }) => {
    await boot(page, 390, (c) => { c.profile.full_name = 'Mr A Barausse'; delete c.profile.greeting_name })
    expect(await greeting(page)).toMatch(/, Mr Barausse/)
  })
})

test.describe('hero actions explain themselves', () => {
  for (const width of [360, 390]) {
    test(`${width}px: four labelled tiles with a one-line sub-label, no overflow`, async ({ page }) => {
      await boot(page, width)
      const tiles = page.locator('.actGrid .actIn.tile')
      await expect(tiles).toHaveCount(4)
      const text = (await tiles.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())
      expect(text[0]).toMatch(/Track your driver.*Live map/)
      expect(text[1]).toMatch(/Share trip.*Driver, car/)
      expect(text[2]).toMatch(/Add to calendar.*reminders/)
      expect(text[3]).toMatch(/Change trip.*bags/)
      for (const h of await tiles.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    })
  }
})

test.describe('add to calendar (WhatsApp in-app browser safe)', () => {
  test('opens a sheet with https options only — no data:/blob: link, no download attribute', async ({ page }) => {
    await boot(page, 390)
    await page.locator('.actGrid .actIn.tile', { hasText: 'Add to calendar' }).click()
    const sheet = page.locator('.mz-bs .mz-dlg')
    await expect(sheet).toBeVisible()
    const links = await sheet.locator('a.mz-cal').evaluateAll((as) => as.map((a) => ({ href: a.href, dl: a.hasAttribute('download'), rel: a.rel })))
    expect(links).toHaveLength(2)
    for (const l of links) { expect(l.href.startsWith('https://')).toBe(true); expect(l.dl).toBe(false); expect(l.rel).toContain('noopener') }
    expect(links[1].href).toMatch(/^https:\/\/izslchhcavckowatgbel\.supabase\.co\/functions\/v1\/trip-ics\?token=trk_fx$/)
    expect(await page.evaluate(() => document.querySelectorAll('a[href^="data:"],a[href^="blob:"],a[download]').length)).toBe(0)
  })

  test('Google link has the right zone, a 2h block at pick-up, and the trip facts', async ({ page }) => {
    await boot(page, 390)
    await page.locator('.actGrid .actIn.tile', { hasText: 'Add to calendar' }).click()
    const href = await page.locator('a.mz-cal').first().getAttribute('href')
    const u = new URL(href)
    expect(u.origin + u.pathname).toBe('https://calendar.google.com/calendar/render')
    expect(u.searchParams.get('action')).toBe('TEMPLATE')
    expect(u.searchParams.get('ctz')).toBe('Africa/Johannesburg')
    expect(u.searchParams.get('dates')).toMatch(/^\d{8}T184500\/\d{8}T204500$/) // fixture pick-up 18:45 SAST
    expect(u.searchParams.get('text')).toContain('Cape Town International')
    expect(u.searchParams.get('location')).toContain("St John's Wood")
    const details = u.searchParams.get('details')
    expect(details).toContain('Booking 20261231-A641')
    expect(details).toContain('Extra pick-up 1: 9 Galahad St')
    expect(details).toContain('Your driver: Sipho')
    expect(details).not.toMatch(/R\s?\d{3}|fare|credit/i)
  })

  test('sheet closes on Escape and on the Close button; is a bottom sheet within 360px', async ({ page }) => {
    await boot(page, 360)
    await page.locator('.actGrid .actIn.tile', { hasText: 'Add to calendar' }).click()
    const box = await page.locator('.mz-bs .mz-dlg').boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(360)
    await page.keyboard.press('Escape')
    await expect(page.locator('.mz-bs')).toHaveCount(0)
    await page.locator('.actGrid .actIn.tile', { hasText: 'Add to calendar' }).click()
    await page.locator('.mz-bs .mz-dcancel').click()
    await expect(page.locator('.mz-bs')).toHaveCount(0)
  })
})
