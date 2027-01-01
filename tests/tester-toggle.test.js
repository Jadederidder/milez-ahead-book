import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const indexHtml = readFileSync(join(root, 'index.html'), 'utf8')
const bookHtml = readFileSync(join(root, 'book.html'), 'utf8')

function testerRequests(calls) {
  return calls.filter((body) => body && Object.prototype.hasOwnProperty.call(body, 'check_tester'))
}

const FORM_NAMES = `<script>
for (const form of document.forms) {
  for (const el of form.elements) {
    if (!el.name || el.name in form) continue
    Object.defineProperty(form, el.name, { configurable: true, get() { return form.elements.namedItem(el.name) } })
  }
}
</script>`

async function loadPublicForm(url, testerReply) {
  const calls = []
  const html = indexHtml.replace('<script>\n  const FN_URL', `${FORM_NAMES}\n<script>\n  const FN_URL`)
  const dom = new JSDOM(html, {
    url,
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.fetch = async (_url, opts) => {
        const body = opts && opts.body ? JSON.parse(opts.body) : {}
        calls.push(body)
        if (body.check_tester) {
          return { ok: true, json: async () => testerReply }
        }
        return { ok: true, json: async () => ({ escort_enabled: false }) }
      }
    },
  })
  const start = Date.now()
  while (!dom.window.document.querySelector('form')?.phone && Date.now() - start < 2000) {
    await new Promise((r) => setTimeout(r, 20))
  }
  await new Promise((r) => setTimeout(r, 40))
  return { window: dom.window, calls }
}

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

  it('sends no tester request when Mobile is typed or blurred without a token', async () => {
    const { window, calls } = await loadPublicForm(
      'https://book.milezahead.co.za/',
      { tester: true, lines: ['mua', 'private'] },
    )
    const phone = window.document.querySelector('[name="phone"]')
    phone.value = '0828590094'
    phone.dispatchEvent(new window.Event('input', { bubbles: true }))
    phone.dispatchEvent(new window.Event('blur', { bubbles: true }))
    await new Promise((r) => setTimeout(r, 40))
    expect(testerRequests(calls)).toEqual([])
    expect(window.document.getElementById('testLaneWrap').classList.contains('hidden')).toBe(true)
  })

  it('asks with the signed token and shows the toggle only for permitted lines', async () => {
    const { window, calls } = await loadPublicForm(
      'https://book.milezahead.co.za/?s=signed-tester-token',
      { tester: true, lines: ['mua', 'private'] },
    )
    const start = Date.now()
    while (testerRequests(calls).length === 0 && Date.now() - start < 2000) {
      await new Promise((r) => setTimeout(r, 20))
    }
    expect(testerRequests(calls)).toEqual([{ check_tester: true, token: 'signed-tester-token' }])
    const wrap = window.document.getElementById('testLaneWrap')
    const shown = Date.now()
    while (wrap.classList.contains('hidden') && Date.now() - shown < 2000) {
      await new Promise((r) => setTimeout(r, 20))
    }
    expect(wrap.classList.contains('hidden')).toBe(false)
  })

  it('keeps the toggle hidden when the signed token is not a tester', async () => {
    const { window, calls } = await loadPublicForm(
      'https://book.milezahead.co.za/?s=signed-client-token',
      { tester: false, lines: [] },
    )
    const start = Date.now()
    while (testerRequests(calls).length === 0 && Date.now() - start < 2000) {
      await new Promise((r) => setTimeout(r, 20))
    }
    expect(testerRequests(calls)).toEqual([{ check_tester: true, token: 'signed-client-token' }])
    await new Promise((r) => setTimeout(r, 40))
    expect(window.document.getElementById('testLaneWrap').classList.contains('hidden')).toBe(true)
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
