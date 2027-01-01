import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const indexHtml = readFileSync(join(root, 'index.html'), 'utf8')
const bookHtml = readFileSync(join(root, 'book.html'), 'utf8')

describe('public booking form tester toggle', () => {
  it('does not ask book-trip whether a typed phone is a tester', () => {
    expect(indexHtml).not.toMatch(/check_tester:\s*num/)
    expect(indexHtml).not.toMatch(/JSON\.stringify\(\{\s*check_tester:\s*num/)
  })

  it('asks for tester lines only with the signed booking token', () => {
    expect(indexHtml).toMatch(/check_tester:\s*true/)
    expect(indexHtml).toMatch(/token:\s*signedBookingToken\(\)/)
  })

  it('keeps a signed public-form link on the form so the toggle can appear', () => {
    expect(indexHtml).toMatch(/if\(urlTok\) return/)
  })
})

describe('signed book.html tester toggle', () => {
  it('shows the test checkbox only when the verified context says the booker is a tester', async () => {
    const submitted = []
    const dom = new JSDOM(bookHtml, {
      url: 'https://book.milezahead.co.za/book.html?s=test-token',
      runScripts: 'dangerously',
      pretendToBeVisual: true,
      beforeParse(window) {
        window.fetch = async (_url, opts) => {
          const body = JSON.parse(opts.body)
          if (body.action === 'context') {
            return {
              ok: true,
              json: async () => ({
                name: 'Tester',
                is_member: false,
                credits_left: null,
                cover_radius_km: 50,
                policy_number: '',
                preferred_driver_id: '',
                preferred_driver_opt_in: false,
                booking_customer_channels: ['whatsapp'],
                mua: false,
                escort_enabled: false,
                is_tester: true,
                drivers: [],
                recent: [],
                call_centre_number: '',
              }),
            }
          }
          if (body.action === 'submit') {
            submitted.push(body)
            return { ok: true, json: async () => ({ ok: true, ref: 'DRV-TEST' }) }
          }
          return { ok: true, json: async () => ({ clash: null }) }
        }
      },
    })
    const start = Date.now()
    while (!dom.window.document.getElementById('testFlag') && Date.now() - start < 2000) {
      await new Promise((r) => setTimeout(r, 20))
    }
    expect(dom.window.document.getElementById('testFlag')).toBeTruthy()
  })

  it('hides the test checkbox when the verified context is not a tester', async () => {
    const dom = new JSDOM(bookHtml, {
      url: 'https://book.milezahead.co.za/book.html?s=test-token',
      runScripts: 'dangerously',
      pretendToBeVisual: true,
      beforeParse(window) {
        window.fetch = async (_url, opts) => {
          const body = JSON.parse(opts.body)
          if (body.action === 'context') {
            return {
              ok: true,
              json: async () => ({
                name: 'Client',
                is_member: false,
                credits_left: null,
                cover_radius_km: 50,
                policy_number: '',
                preferred_driver_id: '',
                preferred_driver_opt_in: false,
                booking_customer_channels: ['whatsapp'],
                mua: false,
                escort_enabled: false,
                is_tester: false,
                drivers: [],
                recent: [],
                call_centre_number: '',
              }),
            }
          }
          return { ok: true, json: async () => ({ clash: null }) }
        }
      },
    })
    const start = Date.now()
    while (!dom.window.document.getElementById('go') && Date.now() - start < 2000) {
      await new Promise((r) => setTimeout(r, 20))
    }
    expect(dom.window.document.getElementById('testFlag')).toBeNull()
  })
})
