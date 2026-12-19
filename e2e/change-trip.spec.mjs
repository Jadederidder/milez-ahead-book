import { test, expect } from '@playwright/test'
import { context, installMock } from './fixtures.mjs'

// Default trip is a CREDIT trip (no fare) so the passengers/bags steppers show; pass keepFare to get a priced trip.
async function boot(page, width = 390, keepFare = false) {
  await page.setViewportSize({ width, height: 800 })
  const ctx = context()
  if (!keepFare) ctx.trips.forEach((t) => { t.fare = null })
  await page.addInitScript((c) => { window.__ctx = c }, ctx)
  await page.addInitScript(installMock)
  await page.goto('/profile.html')
  await page.waitForSelector('#sub')
  await page.waitForTimeout(400)
  await page.evaluate(() => window.openSec('trips'))
}
const open = async (page) => { await page.locator('#trip-0').getByRole('button', { name: /Change/ }).click(); await expect(page.locator('.mz-tc form.tc')).toBeVisible() }
const calls = (page, a) => page.evaluate((x) => window.__calls.filter((c) => c.action === x), a)
const sheet = (page) => page.locator('.mz-tc form.tc')

test.describe('Change trip — guided edit', () => {
  test('a PRICED trip hides passengers/bags (fare would go stale) and points to a consultant; when/where still editable', async ({ page }) => {
    await boot(page, 390, true)
    await open(page)
    await expect(page.locator('#tc-v-pax')).toHaveCount(0)
    await expect(page.locator('#tc-v-bags')).toHaveCount(0)
    await expect(sheet(page)).toContainText('can change the price')
    const href = await sheet(page).getByRole('link', { name: /WhatsApp/ }).getAttribute('href')
    expect(href).toMatch(/^https:\/\/wa\.me\/\d+\?text=/)
    await page.locator('#tc-drop').fill('V&A Waterfront, Cape Town')
    await page.locator('#tc-go').click()
    await page.getByRole('button', { name: 'Confirm change' }).click()
    await expect(sheet(page)).toHaveCount(0)
    const [c] = await calls(page, 'trip_amend')
    expect('passengers' in c).toBe(false) // never sent for a priced trip
    expect('luggage' in c).toBe(false)
  })

  test('opens as a sheet pre-filled with the current trip; nothing to review until something changes', async ({ page }) => {
    await boot(page)
    await open(page)
    await expect(page.locator('#tc-pick')).toHaveValue(/St John's Wood/)
    await expect(page.locator('#tc-v-pax')).toHaveText('3')
    await expect(page.locator('#tc-v-bags')).toHaveText('4')
    await expect(page.locator('#tc-go')).toBeDisabled()
    // the old inline panel is gone
    await expect(page.locator('[id^="e-date-"]')).toHaveCount(0)
  })

  test('steppers: 44px targets, clamp at bounds, mark the field Changed and enable Review', async ({ page }) => {
    await boot(page)
    await open(page)
    for (const b of await sheet(page).locator('.tc-step button').all()) {
      const box = await b.boundingBox(); expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44)
    }
    await page.getByRole('button', { name: 'More passengers' }).click()
    await expect(page.locator('#tc-v-pax')).toHaveText('4')
    await expect(page.locator('#tc-go')).toBeEnabled()
    await expect(page.locator('#tc-l-pax .tc-tag')).toBeVisible()
    for (let i = 0; i < 10; i++) await page.getByRole('button', { name: 'More passengers' }).click() // 4 → 14
    await expect(page.locator('#tc-v-pax')).toHaveText('14')
    await expect(page.getByRole('button', { name: 'More passengers' })).toBeDisabled()
    await page.getByRole('button', { name: 'Fewer bags' }).click()
    await expect(page.locator('#tc-v-bags')).toHaveText('3')
  })

  test('review shows before → after + consequences from the preview, and writes NOTHING yet', async ({ page }) => {
    await boot(page)
    await open(page)
    await page.locator('#tc-drop').fill('V&A Waterfront, Cape Town')
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'More passengers' }).click()
    await page.locator('#tc-go').click()
    await expect(page.getByText('Review your changes')).toBeVisible()
    await expect(sheet(page).locator('.tc-diff')).toHaveCount(2)
    await expect(sheet(page)).toContainText('V&A Waterfront')
    await expect(sheet(page)).toContainText('larger vehicle')
    await expect(sheet(page)).toContainText('never changes who pays')
    expect(await calls(page, 'trip_amend')).toHaveLength(0)
    expect(await calls(page, 'trip_amend_preview')).toHaveLength(1)
    // no money control anywhere in the flow
    await expect(sheet(page)).not.toContainText(/fare|R\s?\d/i)
  })

  test('Back returns to the edit step with the member’s changes intact', async ({ page }) => {
    await boot(page)
    await open(page)
    await page.locator('#tc-drop').fill('V&A Waterfront, Cape Town')
    await page.locator('#tc-go').click()
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page.locator('#tc-drop')).toHaveValue('V&A Waterfront, Cape Town')
  })

  test('Confirm applies exactly what was reviewed, then closes with a toast and refreshes', async ({ page }) => {
    await boot(page)
    await open(page)
    await page.locator('#tc-drop').fill('V&A Waterfront, Cape Town')
    await page.getByRole('button', { name: 'Fewer passengers' }).click()
    await page.locator('#tc-go').click()
    await page.getByRole('button', { name: 'Confirm change' }).click()
    await expect(sheet(page)).toHaveCount(0)
    const [c] = await calls(page, 'trip_amend')
    expect(c).toMatchObject({ trip_id: 't1', dropoff_address: 'V&A Waterfront, Cape Town', passengers: 2, luggage: 4 })
    for (const k of ['fare', 'payer', 'driver_id', 'status', 'customer_id']) expect(Object.keys(c)).not.toContain(k)
    await expect(page.locator('#trip-0')).toContainText('V&A Waterfront')
  })

  test('a server refusal at review (e.g. the driver’s car can’t carry it) is explained on the edit step and nothing is written', async ({ page }) => {
    await boot(page)
    await open(page)
    await page.evaluate(() => { window.__previewError = 'That’s more than your driver’s car can carry. Reply "call me" on WhatsApp and a consultant will arrange the right vehicle for you.' })
    await page.getByRole('button', { name: 'More passengers' }).click()
    await page.locator('#tc-go').click()
    await expect(page.locator('#tc-err')).toContainText('call me')
    await expect(page.locator('#tc-v-pax')).toHaveText('4') // her choice kept
    expect(await calls(page, 'trip_amend')).toHaveLength(0)
  })

  test('a failed confirm keeps her on the review step with an inline error and can be retried', async ({ page }) => {
    await boot(page)
    await open(page)
    await page.locator('#tc-drop').fill('V&A Waterfront, Cape Town')
    await page.locator('#tc-go').click()
    await page.evaluate(() => { window.__amendFail = 'We could not save that change — please try again.' })
    await page.getByRole('button', { name: 'Confirm change' }).click()
    await expect(page.locator('#tc-err')).toContainText('could not save')
    await expect(page.getByText('Review your changes')).toBeVisible()
    await page.evaluate(() => { window.__amendFail = '' })
    await page.getByRole('button', { name: 'Confirm change' }).click()
    await expect(sheet(page)).toHaveCount(0)
  })

  test('double-tapping Confirm sends ONE amend', async ({ page }) => {
    await boot(page)
    await open(page)
    await page.evaluate(() => { window.__amendDelay = 500 })
    await page.locator('#tc-drop').fill('V&A Waterfront, Cape Town')
    await page.locator('#tc-go').click()
    const b = page.getByRole('button', { name: 'Confirm change' })
    await b.dblclick()
    await expect(sheet(page)).toHaveCount(0)
    expect(await calls(page, 'trip_amend')).toHaveLength(1)
  })

  test('older server without the preview: address/time still work; a passengers/bags change is refused, never faked', async ({ page }) => {
    await boot(page)
    await open(page)
    await page.evaluate(() => { window.__previewUnsupported = true })
    await page.getByRole('button', { name: 'More passengers' }).click()
    await page.locator('#tc-go').click()
    await expect(page.locator('#tc-err')).toContainText('aren’t available just yet')
    await page.getByRole('button', { name: 'Fewer passengers' }).click()
    await page.locator('#tc-drop').fill('V&A Waterfront, Cape Town')
    await page.locator('#tc-go').click()
    await expect(page.getByText('Review your changes')).toBeVisible()
    await page.getByRole('button', { name: 'Confirm change' }).click()
    await expect(sheet(page)).toHaveCount(0)
    const [c] = await calls(page, 'trip_amend')
    expect(c.dropoff_address).toBe('V&A Waterfront, Cape Town')
  })

  test('Escape and the close button leave without writing', async ({ page }) => {
    await boot(page)
    await open(page)
    await page.locator('#tc-drop').fill('Somewhere else, Cape Town')
    await page.keyboard.press('Escape')
    await expect(sheet(page)).toHaveCount(0)
    await open(page)
    await sheet(page).getByRole('button', { name: 'Close' }).click()
    await expect(sheet(page)).toHaveCount(0)
    expect(await calls(page, 'trip_amend')).toHaveLength(0)
  })

  for (const width of [360, 390, 430]) {
    test(`${width}px: edit + review steps have no horizontal overflow (long addresses)`, async ({ page }) => {
      await boot(page, width)
      await open(page)
      const fits = async () => {
        const b = await sheet(page).boundingBox()
        expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(width)
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
        expect(await sheet(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
      }
      await fits()
      await page.locator('#tc-drop').fill('Cape Town International Airport (CPT), Matroosfontein, Cape Town, Western Cape, 7490')
      await page.getByRole('button', { name: 'More passengers' }).click()
      await page.locator('#tc-go').click()
      await expect(page.getByText('Review your changes')).toBeVisible()
      await fits()
    })
  }
})
