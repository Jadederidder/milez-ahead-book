import { test, expect } from '@playwright/test'
import { context, installMock } from './fixtures.mjs'

async function boot(page, width = 390, mutate) {
  const ctx = context()
  if (mutate) mutate(ctx)
  await page.setViewportSize({ width, height: 800 })
  await page.addInitScript((c) => { window.__ctx = c }, ctx)
  await page.addInitScript(installMock)
  await page.goto('/profile.html')
  await page.waitForSelector('#sub')
  await page.waitForTimeout(400)
  await page.evaluate(() => window.openSec('places'))
}
const row = (page, n = 0) => page.locator('#placesList .trip.place').nth(n)
const sheet = (page) => page.locator('.mz-bs form.mz-dlg')
const calls = (page, action) => page.evaluate((a) => window.__calls.filter((c) => c.action === a), action)

test.describe('My places — edit', () => {
  test('every place has an accessible Edit button with a 44px target next to Remove', async ({ page }) => {
    await boot(page)
    await expect(page.locator('#placesList .pedit')).toHaveCount(2)
    await expect(page.getByRole('button', { name: /^Edit Home/ })).toBeVisible()
    for (const b of await page.locator('#placesList .pedit, #placesList .rm').all()) {
      const box = await b.boundingBox()
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(box.width).toBeGreaterThanOrEqual(44)
    }
    await expect(row(page)).toContainText('Gate code 1234')
  })

  test('opens pre-filled with the current label, address and notes; focus lands in the address', async ({ page }) => {
    await boot(page)
    await row(page).locator('.pedit').click()
    await expect(sheet(page)).toBeVisible()
    await expect(page.locator('#pe-label')).toHaveValue(/^Home — the house on the corner/)
    await expect(page.locator('#pe-addr')).toHaveValue(/24 St John's Wood Crescent/)
    await expect(page.locator('#pe-notes')).toHaveValue('Gate code 1234 — ring Unit 4')
    await expect(page.locator('#pe-addr')).toBeFocused()
    await expect(page.locator('#pe-addr-h')).toHaveText('') // unchanged address: no "re-check" note
  })

  test('changing the address shows the re-check note; saving updates the list at once and sends the edit', async ({ page }) => {
    await boot(page, 390, () => {})
    await page.evaluate(() => { window.__placeDelay = 600 })
    await row(page).locator('.pedit').click()
    await page.locator('#pe-addr').fill('5 Short Street, Cape Town City Centre')
    await expect(page.locator('#pe-addr-h')).toContainText('re-check')
    await page.locator('#pe-notes').fill('Use the side gate')
    await page.locator('#pe-save').click()
    // optimistic: new text shown immediately, row marked saving, sheet closed
    await expect(row(page)).toContainText('5 Short Street')
    await expect(row(page)).toHaveClass(/saving/)
    await expect(sheet(page)).toHaveCount(0)
    await expect(row(page)).not.toHaveClass(/saving/)
    await expect(row(page)).toContainText('Use the side gate')
    const [c] = await calls(page, 'place_update')
    expect(c).toMatchObject({ id: 'p1', address: '5 Short Street, Cape Town City Centre', notes: 'Use the side gate' })
    expect(Object.keys(c)).not.toContain('customer_id') // ownership comes from the token, never the client
  })

  test('a failed save rolls the list back and re-opens the sheet with the text + an inline error', async ({ page }) => {
    await boot(page)
    await page.evaluate(() => { window.__placeFail = "We couldn't save that just now — please try again." })
    await row(page).locator('.pedit').click()
    await page.locator('#pe-addr').fill('99 Wrong Road, Somewhere')
    await page.locator('#pe-save').click()
    await expect(sheet(page)).toBeVisible()
    await expect(page.locator('#pe-err')).toContainText("couldn't save")
    await expect(page.locator('#pe-addr')).toHaveValue('99 Wrong Road, Somewhere') // her text is kept
    await expect(row(page)).toContainText("24 St John's Wood Crescent") // list rolled back
    await expect(row(page)).not.toContainText('99 Wrong Road')
  })

  test('a network failure is handled the same way', async ({ page }) => {
    await boot(page)
    await page.evaluate(() => { window.__placeNetworkError = true })
    await row(page).locator('.pedit').click()
    await page.locator('#pe-addr').fill('99 Wrong Road, Somewhere')
    await page.locator('#pe-save').click()
    await expect(page.locator('#pe-err')).toContainText('check your signal')
    await expect(row(page)).not.toContainText('99 Wrong Road')
  })

  test('validation: empty / too-short address is blocked inline with no request', async ({ page }) => {
    await boot(page)
    await row(page).locator('.pedit').click()
    await page.locator('#pe-addr').fill('')
    await page.locator('#pe-save').click()
    await expect(page.locator('#pe-err')).toHaveText('Please enter an address.')
    await page.locator('#pe-addr').fill('ab')
    await page.locator('#pe-save').click()
    await expect(page.locator('#pe-err')).toContainText('too short')
    expect(await calls(page, 'place_update')).toHaveLength(0)
    await expect(sheet(page)).toBeVisible()
  })

  test('Cancel and Escape close without saving', async ({ page }) => {
    await boot(page)
    await row(page).locator('.pedit').click()
    await page.locator('#pe-addr').fill('Something else entirely, Cape Town')
    await page.locator('.mz-bs .mz-dcancel').click()
    await expect(sheet(page)).toHaveCount(0)
    await row(page).locator('.pedit').click()
    await expect(page.locator('#pe-addr')).toHaveValue(/24 St John's Wood Crescent/)
    await page.keyboard.press('Escape')
    await expect(sheet(page)).toHaveCount(0)
    expect(await calls(page, 'place_update')).toHaveLength(0)
  })

  test('notes field is hidden until the server says the column exists', async ({ page }) => {
    await boot(page, 390, (c) => { c.notes_supported = false; c.places.forEach((p) => delete p.notes) })
    await row(page).locator('.pedit').click()
    await expect(page.locator('#pe-notes')).toHaveCount(0)
    await page.locator('#pe-addr').fill('5 Short Street, Cape Town')
    await page.locator('#pe-save').click()
    await expect(row(page)).toContainText('5 Short Street')
    const [c] = await calls(page, 'place_update')
    expect('notes' in c).toBe(false)
  })

  test('removing still asks for confirmation first', async ({ page }) => {
    await boot(page)
    await row(page, 1).locator('.rm').click()
    await expect(page.locator('.mz-dlg').filter({ hasText: 'Remove Office?' })).toBeVisible()
  })

  for (const width of [360, 390, 430]) {
    test(`${width}px: list + sheet have no horizontal overflow (long label/address)`, async ({ page }) => {
      await boot(page, width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await row(page).locator('.pedit').click()
      const box = await sheet(page).boundingBox()
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    })
  }
})
