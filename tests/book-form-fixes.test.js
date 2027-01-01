import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const html = readFileSync(join(root, 'book.html'), 'utf8')

const DRIVER = { id: 'drv-jason', name: 'Jason Aphane' }

function context(over = {}) {
  return {
    name: 'Mr de Ridder',
    is_member: false,
    credits_left: null,
    cover_radius_km: 50,
    policy_number: 'MA-2026-48217',
    preferred_driver_id: DRIVER.id,
    preferred_driver_opt_in: false,
    booking_customer_channels: ['whatsapp'],
    mua: false,
    escort_enabled: false,
    is_tester: true,
    drivers: [DRIVER],
    recent: [],
    call_centre_number: '',
    ...over,
  }
}

async function loadBook(ctx) {
  const submitted = []
  const dom = new JSDOM(html, {
    url: 'https://book.milezahead.co.za/book.html?s=test-token',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.fetch = async (_url, opts) => {
        const body = JSON.parse(opts.body)
        if (body.action === 'context') {
          return { ok: true, json: async () => ctx }
        }
        if (body.action === 'submit') {
          submitted.push(body)
          return { ok: true, json: async () => ({ ok: true, ref: 'DRV-TEST' }) }
        }
        return { ok: true, json: async () => ({ clash: null }) }
      }
    },
  })
  const { window } = dom
  const start = Date.now()
  while (!window.document.getElementById('driver') && Date.now() - start < 2000) {
    await new Promise((r) => setTimeout(r, 20))
  }
  return { window, submitted }
}

describe('preferred driver pre-fill', () => {
  it('leaves the driver field empty when a stored driver exists but the customer did not opt in', async () => {
    const { window } = await loadBook(context({ preferred_driver_opt_in: false }))
    expect(window.document.getElementById('driver').value).toBe('')
    expect(window.document.getElementById('driverSearch').value).toBe('')
  })

  it('pre-fills the driver only when the customer opted in', async () => {
    const { window } = await loadBook(context({ preferred_driver_opt_in: true }))
    expect(window.document.getElementById('driver').value).toBe(DRIVER.id)
    expect(window.document.getElementById('driverSearch').value).toBe(DRIVER.name)
  })
})

describe('test booking channel choice', () => {
  it('shows unchecked channel boxes on Check your trip for a test booking', async () => {
    const { window } = await loadBook(context())
    window.renderReview({ test: true, service_type: 'airport', trip_date: '2027-01-20' })
    const boxes = [...window.document.querySelectorAll('.testChannel')]
    expect(boxes.length).toBeGreaterThan(0)
    expect(boxes.every((b) => b.checked === false)).toBe(true)
  })

  it('submits the channels the tester actually ticked', async () => {
    const { window, submitted } = await loadBook(context())
    const doc = window.document
    doc.getElementById('date').value = '2027-01-20'
    doc.getElementById('thour').value = '10'
    doc.getElementById('tmin').value = '00'
    doc.getElementById('pickup').value = 'Cape Town International Airport (CPT)'
    doc.getElementById('pickup').dataset.full = 'Cape Town International Airport (CPT), Cape Town'
    doc.getElementById('airport').value = 'CPT'
    doc.getElementById('bags').value = '0'
    doc.getElementById('indemnity').checked = true
    doc.getElementById('testFlag').checked = true
    window.renderReview({ test: true, service_type: 'airport', trip_date: '2027-01-20' })
    const wa = doc.querySelector('.testChannel[value="whatsapp"]')
    expect(wa.checked).toBe(false)
    wa.checked = true
    await window.submit(true)
    expect(submitted).toHaveLength(1)
    expect(submitted[0].booking.test_notify_channels).toEqual(['whatsapp'])
  })
})
