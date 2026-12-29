import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const load = () => { delete require.cache[require.resolve('../member-trip.js')]; return require('../member-trip.js') }
let MT = load()

// A realistic projection from client-profile `trip_detail` (DRIVE _shared/clientTripView.ts).
const NOW = new Date('2026-12-19T08:00:00Z') // 10:00 SAST, the day before
const detail = (over = {}) => ({
  id: 't1', ref: 'DRV-20261220-7K2Q', status: 'driver_confirmed',
  service_label: 'Airport transfer', service_type: 'airport',
  trip_date: '2026-12-20', pickup_time: '18:45', pickup_at: '2026-12-20T16:45:00.000Z', timezone: 'Africa/Johannesburg',
  pickup_address: "24 St John's Wood Cres, Claremont, Cape Town",
  dropoff_address: 'Cape Town International Airport (CPT)', airport_code: 'CPT', direction: 'departure', meeting_point: null,
  stops: [{ kind: 'pickup', address: '9 Galahad St, Claremont' }],
  passengers: 3, travelling: null,
  luggage: { count: 4, size: 'large', special_items: ['Golf bag'] },
  notes: 'Please call from the gate.',
  vehicle: {
    requested_label: '7-seater',
    assigned: { make: 'Toyota', model: 'Quantum', colour: 'White', registration: 'CA 123-456', class_label: 'Van', photo_url: null },
    own_car: null,
  },
  driver: { name: 'Sipho Dlamini', first_name: 'Sipho', photo_url: null, phone: '0821234567', rating: { avg: 4.86, count: 41 } },
  flight: { number: 'BA6401', status: { ident: 'BA6401', delay_min: 25, landed: false, cancelled: false, estimated_in: '2026-12-20T20:10:00Z' } },
  payment: { state: 'paid', label: 'Paid', amount: 1050, pay_url: null, paid_at: '2026-12-11T08:11:00Z', credits_used: null, includes: [] },
  cancellation: {
    can_cancel: true, can_change_online: true, free_cancel_minutes: 60, free_until: '2026-12-20T15:45:00.000Z', late_now: false,
    summary: 'Free to cancel up to 60 minutes before pickup.', refund_note: 'Card payments are refunded to your card within 5–10 business days.',
    consequence: 'After that, a late-cancellation fee may apply — your driver is already committed.', change_hint: null,
  },
  timeline: [
    { key: 'booked', label: 'Booked', at: '2026-12-10T07:00:05Z', state: 'done' },
    { key: 'driver_assigned', label: 'Driver assigned', at: '2026-12-12T09:00:00Z', state: 'done' },
    { key: 'driver_confirmed', label: 'Driver confirmed', at: '2026-12-12T09:30:00Z', state: 'current' },
    { key: 'on_the_way', label: 'On the way', at: null, state: 'upcoming' },
    { key: 'arrived', label: 'Driver arrived', at: null, state: 'upcoming' },
  ],
  tracking_token: 'trk_123',
  ...over,
})
const ctx = (o = {}) => ({ now: NOW, passengerFirst: 'Jade', supportPhone: '+27799722798', supportWa: 'https://wa.me/27799722798', hasCalendar: true, hasShare: true, hasAgain: true, ...o })
const html = (d, c) => MT.renderDetail(d, ctx(c))
const dom = (s) => { const el = document.createElement('div'); el.innerHTML = s; return el }

describe('helpers — timezone-safe, never shifted by the viewer’s zone', () => {
  it('formats a trip_date as that exact SAST calendar day', () => {
    expect(MT.fmtDay('2026-12-20')).toBe('Sunday, 20 December')
    expect(MT.fmtDay('2026-01-01')).toBe('Thursday, 1 January')
    expect(MT.fmtDay('2026-12-20', true)).toBe('Sun 20 Dec')
    expect(MT.fmtDay('garbage')).toBe('')
  })
  it('shows instants on the SAST wall clock', () => {
    expect(MT.fmtClock('2026-12-20T16:45:00Z')).toBe('18:45')
    expect(MT.fmtClock('2026-12-20T22:30:00Z')).toBe('00:30')
    expect(MT.fmtClock(null)).toBe('')
  })
  it('relativeDay uses the SAST day, not the UTC day', () => {
    // 23:30 UTC on the 19th is already 01:30 on the 20th in South Africa.
    expect(MT.relativeDay('2026-12-20', new Date('2026-12-19T23:30:00Z'))).toBe('Today')
    expect(MT.relativeDay('2026-12-20', NOW)).toBe('Tomorrow')
    expect(MT.relativeDay('2026-12-25', NOW)).toBe('In 6 days')
    expect(MT.relativeDay('2026-12-10', NOW)).toBe('')
  })
  it('turns SA numbers into dialable / WhatsApp-able international form', () => {
    expect(MT.telHref('082 123 4567')).toBe('tel:+27821234567')
    expect(MT.telHref('+27 82 123 4567')).toBe('tel:+27821234567')
    expect(MT.waHref('0821234567', 'Hi & bye')).toBe('https://wa.me/27821234567?text=Hi%20%26%20bye')
    expect(MT.telHref('')).toBe('')
  })
  it('formats rand with a non-breaking thousands space and no float noise', () => {
    expect(MT.money(1050)).toBe('R1 050')
    expect(MT.money(845.5)).toBe('R845.50')
    expect(MT.money(null)).toBe('')
  })
  it('pickupInstant is the true UTC instant of the SAST wall time', () => {
    expect(MT.pickupInstant('2026-12-20', '18:45').toISOString()).toBe('2026-12-20T16:45:00.000Z')
    expect(MT.pickupInstant('2026-12-20', null)).toBeNull()
  })
})

describe('renderDetail — everything about the trip', () => {
  it('shows date, time + SAST, status and the reassuring note', () => {
    const h = html(detail())
    expect(h).toContain('Sunday, 20 December')
    expect(h).toContain('18:45')
    expect(h).toContain('SAST')
    expect(h).toContain('Driver confirmed')
    expect(h).toContain('Airport transfer · Tomorrow')
  })
  it('lists route legs in order: pick-up → extra stops → drop-off', () => {
    const t = dom(html(detail({ stops: [{ kind: 'pickup', address: '9 Galahad St, Claremont' }, { kind: 'dropoff', address: '1 Main Rd, Rondebosch' }] }))).querySelectorAll('.mzt-leg')
    const keys = [...t].map((n) => n.querySelector('.mzt-leg-k').textContent)
    expect(keys).toEqual(['Pick-up', 'Extra pick-up', 'Extra drop-off', 'Drop-off'])
    expect(t[0].querySelector('.mzt-leg-a').textContent).toBe("24 St John's Wood Cres")
  })
  it('shows passengers, bags + size, special items and the passenger’s notes', () => {
    const h = html(detail())
    expect(h).toContain('3 passengers')
    expect(h).toContain('4 bags · large')
    expect(h).toContain('Golf bag')
    expect(h).toContain('Please call from the gate.')
    expect(h).toContain('Vehicle class')
  })
  it('names the driver, car, plate, rating — with Call + WhatsApp + Track', () => {
    const el = dom(html(detail()))
    expect(el.querySelector('.mzt-drv-n').textContent).toBe('Sipho Dlamini')
    expect(el.querySelector('.mzt-plate').textContent).toBe('CA 123-456')
    expect(el.querySelector('.mzt-rating').textContent).toContain('4.9')
    const hrefs = [...el.querySelectorAll('.mzt-drv ~ .mzt-acts a, .mzt-card .mzt-acts a')].map((a) => a.getAttribute('href'))
    expect(hrefs).toContain('tel:+27821234567')
    expect(hrefs.some((h) => h.startsWith('https://wa.me/27821234567?text='))).toBe(true)
    expect(hrefs).toContain('track.html?token=trk_123')
    expect(html(detail())).toContain('aria-label="Call Sipho"')
  })
  it('masked_messaging routes WhatsApp through the Milez relay and keeps Call direct', () => {
    const el = dom(html(detail({ masked_messaging: true })))
    const hrefs = [...el.querySelectorAll('.mzt-card .mzt-acts a')].map((a) => a.getAttribute('href'))
    expect(hrefs).toContain('tel:+27821234567')
    expect(hrefs.some((h) => h.startsWith('https://wa.me/27799722798?text='))).toBe(true)
    expect(hrefs.some((h) => h.indexOf('27821234567') !== -1 && h.indexOf('tel:') !== 0)).toBe(false)
    expect(el.textContent).not.toContain('0821234567')
    expect(decodeURIComponent(hrefs.find((h) => h.indexOf('27799722798') !== -1))).toContain('Re DRV-20261220-7K2Q — ')
  })
  it('accepts masked_messaging on the driver object and still hides a personal WhatsApp', () => {
    const el = dom(html(detail({ driver: { ...detail().driver, masked_messaging: true } })))
    const hrefs = [...el.querySelectorAll('.mzt-card .mzt-acts a')].map((a) => a.getAttribute('href'))
    expect(hrefs).toContain('tel:+27821234567')
    expect(hrefs.some((h) => h.startsWith('https://wa.me/27799722798?text='))).toBe(true)
    expect(hrefs.some((h) => h.startsWith('https://wa.me/27821234567'))).toBe(false)
  })
  it('masked_messaging false or absent keeps today\'s direct WhatsApp', () => {
    for (const over of [{}, { masked_messaging: false }, { masked_messaging: undefined }]) {
      const hrefs = [...dom(html(detail(over))).querySelectorAll('.mzt-card .mzt-acts a')].map((a) => a.getAttribute('href'))
      expect(hrefs.some((h) => h.startsWith('https://wa.me/27821234567?text='))).toBe(true)
      expect(hrefs.some((h) => h.indexOf('27799722798') !== -1)).toBe(false)
    }
  })
  it('a masked driver with no number still gets WhatsApp via the relay, and no Call', () => {
    const el = dom(html(detail({ masked_messaging: true, driver: { ...detail().driver, phone: null } })))
    const hrefs = [...el.querySelectorAll('.mzt-card .mzt-acts a')].map((a) => a.getAttribute('href'))
    expect(hrefs.some((h) => (h || '').indexOf('tel:') === 0)).toBe(false)
    expect(hrefs.some((h) => h.startsWith('https://wa.me/27799722798?text='))).toBe(true)
  })
  it('shows flight number + a plain-language status', () => {
    const h = html(detail())
    expect(h).toContain('BA6401')
    expect(h).toContain('25 min late')
    expect(MT.flightState({ landed: true, estimated_in: '2026-12-20T20:10:00Z' }).text).toBe('Landed 22:10')
    expect(MT.flightState({ cancelled: true }).tone).toBe('bad')
    expect(MT.flightState(null).text).toMatch(/watching/)
  })
  it('marks the current timeline step for assistive tech and shows only the next upcoming one', () => {
    const el = dom(html(detail()))
    expect(el.querySelectorAll('.mzt-step[aria-current="step"]').length).toBe(1)
    expect(el.querySelector('.mzt-step[aria-current="step"] .mzt-step-l').textContent).toBe('Driver confirmed')
    const labels = [...el.querySelectorAll('.mzt-step-l')].map((n) => n.textContent)
    expect(labels).toEqual(['Booked', 'Driver assigned', 'Driver confirmed', 'On the way'])
  })
  it('states the cancellation terms up front with the exact free-until time', () => {
    const el = dom(html(detail()))
    const terms = el.querySelector('#mzt-h-terms').parentElement.textContent
    expect(terms).toContain('Free until 17:45')
    expect(terms).toContain('late-cancellation fee may apply')
    expect(terms).toContain('refunded to your card')
    expect(el.querySelector('[data-act="change"]')).not.toBeNull()
    expect(el.querySelector('[data-act="cancel"]')).not.toBeNull()
  })
  it('inside the final hour the warning leads and online change is withdrawn', () => {
    const d = detail({ cancellation: { ...detail().cancellation, late_now: true, can_change_online: false, summary: 'The free-cancellation window has closed — it ended 60 minutes before pickup.', refund_note: null, change_hint: 'Changes online need 2 hours’ notice — please call us.' } })
    const el = dom(html(d))
    expect(el.querySelector('#mzt-h-terms').parentElement.querySelector('.mzt-tone--warn').textContent).toContain('window has closed')
    expect(el.querySelector('[data-act="change"]')).toBeNull()
    expect(el.textContent).toContain('please call us')
  })
  it('has accessible structure: every card is labelled by its heading', () => {
    const el = dom(html(detail()))
    el.querySelectorAll('section[aria-labelledby]').forEach((s) => {
      expect(el.querySelector('#' + s.getAttribute('aria-labelledby'))).not.toBeNull()
    })
    expect(el.querySelectorAll('svg[aria-hidden="true"]').length).toBeGreaterThan(5)
  })
})

describe('renderDetail — graceful when fields are null', () => {
  const bare = detail({
    status: 'awaiting_driver', driver: null, flight: null, notes: null, stops: [], passengers: null,
    luggage: { count: 0, size: null, special_items: [] }, vehicle: { requested_label: null, assigned: null, own_car: null },
    payment: { state: 'unknown', label: 'Fare', amount: null, pay_url: null, paid_at: null, credits_used: null, includes: [] },
    pickup_time: null, timeline: [], tracking_token: null,
  })
  it('renders without throwing and without empty shells', () => {
    const el = dom(html(bare))
    expect(el.querySelector('.mzt-drv')).toBeNull()
    expect(el.textContent).toContain('Your driver is being arranged')
    expect(el.textContent).toContain('Time to be confirmed')
    expect(el.textContent).toContain('No luggage noted')
    expect(el.textContent).not.toContain('Your flight')
    expect(el.textContent).not.toContain('Your notes to us')
    expect(el.textContent).not.toContain('Progress')
    expect(el.textContent).toContain('To be confirmed') // fare unknown
    expect(el.textContent).not.toMatch(/undefined|null|NaN/)
  })
  it('a cancelled trip says nothing about "being arranged"', () => {
    const el = dom(html(detail({ status: 'cancelled', driver: null, cancellation: { ...detail().cancellation, can_cancel: false, can_change_online: false } })))
    expect(el.textContent).not.toContain('being arranged')
    expect(el.querySelector('[data-act="cancel"]')).toBeNull()
  })
  it('an arrival with no meeting point sets the right expectation', () => {
    expect(html(detail({ direction: 'arrival', meeting_point: null }))).toContain('message you the exact spot')
    expect(html(detail({ direction: 'arrival', meeting_point: 'Parkgate 2' }))).toContain('Parkgate 2')
  })
  it('an arrival drop-off is the real destination, not the airport code', () => {
    const h = html(detail({
      direction: 'arrival', airport_code: 'CPT',
      pickup_address: 'Cape Town International Airport (CPT)',
      dropoff_address: "24 St John's Wood Cres, Durbanville",
      stops: [{ kind: 'dropoff', address: '9 Galahad St, Kraaifontein' }],
    }))
    const legs = [...dom(h).querySelectorAll('.mzt-leg')]
    expect(legs.map((n) => n.querySelector('.mzt-leg-k').textContent)).toEqual(['Pick-up', 'Extra drop-off', 'Drop-off'])
    expect(legs[2].querySelector('.mzt-leg-a').textContent).toBe("24 St John's Wood Cres")
    expect(h).not.toMatch(/Drop-off[\s\S]{0,80}CPT Airport/)
  })
})

describe('payment — client-safe terms only', () => {
  it('covered: no Rand amount, what it used, what adds to it', () => {
    const h = html(detail({ payment: { state: 'covered', label: 'Covered by your membership', amount: null, pay_url: null, paid_at: null, credits_used: 2, includes: ['Larger vehicle'] } }))
    expect(h).toContain('Included in your membership')
    expect(h).toContain('Uses 2 ride credits')
    expect(h).toContain('Larger vehicle')
    expect(dom(h).querySelector('.mzt-amt')).toBeNull()
  })
  it('due: a secure pay button to the pay link', () => {
    const el = dom(html(detail({ payment: { state: 'due', label: 'Payment due', amount: 1050, pay_url: 'https://book.milezahead.co.za/pay.html?t=trk_123', paid_at: null, credits_used: null, includes: [] } })))
    expect(el.querySelector('a[href="https://book.milezahead.co.za/pay.html?t=trk_123"]').textContent).toContain('Pay securely')
    expect(el.querySelector('.mzt-amt').textContent).toBe('R1 050')
  })
  it('paid then cancelled: promises a refund conversation, not a refund', () => {
    const h = html(detail({ status: 'cancelled' }))
    expect(h).toContain('confirm any refund due')
  })
})

describe('escaping — nothing the client or a driver typed can inject markup', () => {
  it('escapes addresses, notes, names and references', () => {
    const evil = '<img src=x onerror=alert(1)>'
    const h = html(detail({
      pickup_address: evil + ', Cape Town', notes: evil, ref: evil,
      driver: { name: evil, first_name: evil, photo_url: null, phone: null, rating: null },
      stops: [{ kind: 'pickup', address: evil }],
    }))
    expect(h).not.toContain('<img src=x')
    expect(h).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })
  it('does not echo a javascript: photo URL as anything executable', () => {
    const h = html(detail({ driver: { name: 'A B', first_name: 'A', photo_url: 'javascript:alert(1)', phone: null, rating: null } }))
    // The URL sits in a quoted src attribute (inert) and the broken-image handler swaps in initials.
    expect(dom(h).querySelector('img.mzt-photo').getAttribute('src')).toBe('javascript:alert(1)')
    expect(dom(h).querySelector('script')).toBeNull()
  })
})

describe('basicFromRow — the honest fallback when the details endpoint is unavailable', () => {
  const row = {
    id: 't9', ref: 'DRV-1', status: 'driver_confirmed', service_type: 'airport', trip_date: '2026-12-20', pickup_time: '18:45:00',
    pickup_address: 'A, B', dropoff_address: 'Airport', airport_code: 'CPT', fare: 1050, stops: [], tracking_token: 'trk',
    driver: { name: 'Sipho Dlamini', phone: '0821234567', photo_url: null, rating: null }, vehicle: { registration: 'CA 1', make: 'Toyota', model: 'Quantum', color: 'White' },
  }
  it('builds a renderable detail from the list row alone — unknowns stay unknown', () => {
    const d = MT.basicFromRow(row, NOW)
    expect(d._partial).toBe(true)
    expect(d.passengers).toBeNull()
    expect(d.payment).toMatchObject({ state: 'unknown', amount: 1050 })
    expect(d.cancellation.free_until).toBe('2026-12-20T15:45:00.000Z')
    expect(d.cancellation.can_cancel).toBe(true)
    expect(() => html(d)).not.toThrow()
    expect(html(d)).toContain('Sipho Dlamini')
  })
  it('hides the driver number once the trip is over', () => {
    expect(MT.basicFromRow({ ...row, status: 'completed' }, NOW).driver.phone).toBeNull()
  })
  it('carries masked_messaging from the list row so a fallback render still masks', () => {
    const d = MT.basicFromRow({ ...row, masked_messaging: true }, NOW)
    expect(d.masked_messaging).toBe(true)
    const hrefs = [...dom(html(d)).querySelectorAll('.mzt-card .mzt-acts a')].map((a) => a.getAttribute('href'))
    expect(hrefs.some((h) => h.startsWith('https://wa.me/27799722798?text='))).toBe(true)
    expect(hrefs).toContain('tel:+27821234567')
  })
  it('survives an empty row', () => { expect(() => html(MT.basicFromRow({}, NOW))).not.toThrow() })
})

describe('controller — sheet, focus, fetch, change, cancel', () => {
  let host
  const flush = () => new Promise((r) => setTimeout(r, 0))
  const row = { id: 't1', ref: 'DRV-20261220-7K2Q', status: 'driver_confirmed', trip_date: '2026-12-20', pickup_time: '18:45:00', pickup_address: 'A, B', dropoff_address: 'Airport' }
  beforeEach(() => {
    document.body.innerHTML = '<button id="opener">open</button>'
    document.querySelectorAll('.mzt-root').forEach((n) => n.remove())
    host = {
      call: vi.fn(async (p) => (p.action === 'trip_detail' ? { ok: true, trip: detail() } : { ok: true })),
      onChanged: vi.fn(async () => {}), getTrips: () => [row], indexOf: () => 0,
      firstName: () => 'Jade', supportPhone: '+27799722798', supportWa: 'https://wa.me/27799722798',
    }
    MT = load() // fresh controller state per test (the module caches its sheet element)
    MT.init(host)
  })

  it('opens as a modal dialog showing the skeleton, then the real detail', async () => {
    document.getElementById('opener').focus()
    MT.open(row)
    const root = document.querySelector('.mzt-root')
    expect(root.getAttribute('role')).toBe('dialog')
    expect(root.getAttribute('aria-modal')).toBe('true')
    expect(root.hidden).toBe(false)
    expect(root.querySelector('[role="status"]').textContent).toContain('Loading')
    await flush()
    expect(host.call).toHaveBeenCalledWith({ action: 'trip_detail', trip_id: 't1' })
    expect(root.querySelector('.mzt-drv-n').textContent).toBe('Sipho Dlamini')
    expect(document.documentElement.classList.contains('mzt-lock')).toBe(true)
  })

  it('trip_detail that omits masked_messaging still masks from the list row', async () => {
    host.call = vi.fn(async (p) => (p.action === 'trip_detail' ? { ok: true, trip: detail() } : { ok: true }))
    MT.open({ ...row, masked_messaging: true, driver: { name: 'Sipho Dlamini', phone: '0821234567' } })
    await flush()
    const hrefs = [...document.querySelectorAll('.mzt-root .mzt-acts a')].map((a) => a.getAttribute('href'))
    expect(hrefs.some((h) => (h || '').startsWith('https://wa.me/27799722798?text='))).toBe(true)
    expect(hrefs.some((h) => (h || '').startsWith('https://wa.me/27821234567'))).toBe(false)
    expect(hrefs).toContain('tel:+27821234567')
  })

  it('stays on the light surface while the trip is live (Cabin retired)', async () => {
    host.call = vi.fn(async () => ({ ok: true, trip: detail({ status: 'in_progress' }) }))
    MT.open({ ...row, status: 'in_progress' })
    await flush()
    expect(document.querySelector('.mzt-sheet').getAttribute('data-surface')).toBeNull()
  })

  it('falls back to the list row — with a retry banner — when the network fails', async () => {
    host.call = vi.fn(async () => { throw new TypeError('Failed to fetch') })
    MT.open(row)
    await flush(); await flush()
    const root = document.querySelector('.mzt-root')
    expect(root.querySelector('[role="alert"]').textContent).toContain('couldn’t reach')
    expect(root.querySelector('[data-act="retry"]')).not.toBeNull()
    expect(root.textContent).toContain('Sunday, 20 December') // summary still shown
  })

  it('treats an older API (no `trip` key) as partial data, not a crash', async () => {
    host.call = vi.fn(async () => ({ profile: {}, trips: [] }))
    MT.open(row)
    await flush(); await flush()
    expect(document.querySelector('.mzt-root').textContent).toContain('Sunday, 20 December')
    expect(document.querySelector('.mzt-root [role="alert"]')).toBeNull()
  })

  it('Escape closes the sheet and returns focus to the row that opened it', async () => {
    const opener = document.getElementById('opener'); opener.focus()
    MT.open(row); await flush()
    document.querySelector('.mzt-sheet').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await new Promise((r) => setTimeout(r, 250))
    expect(document.querySelector('.mzt-root').hidden).toBe(true)
    expect(document.activeElement).toBe(opener)
    expect(document.documentElement.classList.contains('mzt-lock')).toBe(false)
  })

  it('Change sends exactly the four ownable fields and refreshes', async () => {
    MT.open(row); await flush()
    document.querySelector('[data-act="change"]').click()
    document.querySelector('#mzt-f-pick').value = '12 Kloof Nek Rd'
    document.querySelector('#mzt-change').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }))
    await flush()
    expect(host.call).toHaveBeenCalledWith({
      action: 'trip_amend', trip_id: 't1', trip_date: '2026-12-20', pickup_time: '18:45',
      pickup_address: '12 Kloof Nek Rd', dropoff_address: 'Cape Town International Airport (CPT)',
    })
    await flush(); await flush()
    expect(host.onChanged).toHaveBeenCalled()
    expect(document.querySelector('.mzt-flash').textContent).toContain('Your trip has been updated')
  })

  it('a rejected change shows the server’s reason inline and keeps the form', async () => {
    host.call = vi.fn(async (p) => (p.action === 'trip_detail' ? { ok: true, trip: detail() } : { error: 'Please pick a time at least 2 hours from now.' }))
    MT.open(row); await flush()
    document.querySelector('[data-act="change"]').click()
    document.querySelector('#mzt-change').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }))
    await flush()
    const msg = document.querySelector('#mzt-msg')
    expect(msg.hidden).toBe(false)
    expect(msg.textContent).toContain('at least 2 hours')
    expect(document.querySelector('#mzt-save').disabled).toBe(false)
  })

  it('Cancel asks first (with the terms), then cancels once and confirms', async () => {
    MT.open(row); await flush()
    document.querySelector('[data-act="cancel"]').click()
    const panel = document.querySelector('#mzt-cancel')
    expect(panel.textContent).toContain('Cancel this trip?')
    expect(panel.textContent).toContain('Free to cancel up to 60 minutes')
    expect(host.call).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'trip_cancel' }))
    document.querySelector('#mzt-cancelgo').click()
    await flush(); await flush(); await flush()
    expect(host.call.mock.calls.filter(([p]) => p.action === 'trip_cancel')).toEqual([[{ action: 'trip_cancel', trip_id: 't1' }]])
    expect(host.onChanged).toHaveBeenCalled()
  })

  it('inside the final hour the cancel confirmation leads with the consequence', async () => {
    host.call = vi.fn(async () => ({ ok: true, trip: detail({ cancellation: { ...detail().cancellation, late_now: true, consequence: 'After that, 1 ride credit is used — your driver is already committed.' } }) }))
    MT.open(row); await flush()
    document.querySelector('[data-act="cancel"]').click()
    expect(document.querySelector('#mzt-cancel').textContent).toContain('Pick-up is within the hour. After that, 1 ride credit is used')
  })

  it('a failed cancel re-enables the button and says why', async () => {
    host.call = vi.fn(async (p) => (p.action === 'trip_detail' ? { ok: true, trip: detail() } : { error: 'This trip is in progress and can no longer be changed.' }))
    MT.open(row); await flush()
    document.querySelector('[data-act="cancel"]').click()
    document.querySelector('#mzt-cancelgo').click()
    await flush(); await flush()
    expect(document.querySelector('#mzt-msg').textContent).toContain('in progress')
    expect(document.querySelector('#mzt-cancelgo').disabled).toBe(false)
  })

  it('reopening a different trip never paints the previous trip’s late response', async () => {
    let resolveFirst
    host.call = vi.fn((p) => (p.trip_id === 't1' ? new Promise((r) => { resolveFirst = r }) : Promise.resolve({ ok: true, trip: detail({ id: 't2', ref: 'DRV-OTHER', driver: { name: 'Second Driver', first_name: 'Second', photo_url: null, phone: null, rating: null } }) })))
    MT.open(row)
    MT.open({ ...row, id: 't2', ref: 'DRV-OTHER' })
    await flush()
    resolveFirst({ ok: true, trip: detail({ driver: { name: 'Stale Driver', first_name: 'Stale', photo_url: null, phone: null, rating: null } }) })
    await flush(); await flush()
    expect(document.querySelector('.mzt-drv-n').textContent).toBe('Second Driver')
  })
})
