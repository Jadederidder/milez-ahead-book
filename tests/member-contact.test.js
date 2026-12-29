import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const MC = require('../member-contact.js')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (f) => readFileSync(resolve(root, f), 'utf8')

const RELAY = 'https://wa.me/27799722798?text=' + encodeURIComponent('Re DRV-20261220-7K2Q — ')

describe('MemberContact — masked_messaging routing', () => {
  it('treats only === true as masked, on the trip, the track payload, or the driver', () => {
    expect(MC.isMasked({ masked_messaging: true })).toBe(true)
    expect(MC.isMasked({ driver: { masked_messaging: true } })).toBe(true)
    expect(MC.isMasked({ masked_messaging: false })).toBe(false)
    expect(MC.isMasked({})).toBe(false)
    expect(MC.isMasked(null)).toBe(false)
    expect(MC.isMasked({ masked_messaging: 'true' })).toBe(false)
    expect(MC.isMasked({ masked_messaging: 1 })).toBe(false)
    expect(MC.isMasked({ contact_mode: 'fleet' })).toBe(false)
  })
  it('ORs several sources so a lagging live poll cannot drop the flag', () => {
    expect(MC.isMasked({ masked_messaging: false }, { masked_messaging: true })).toBe(true)
    expect(MC.isMasked({}, { driver: { masked_messaging: true } })).toBe(true)
  })
  it('opens the Milez relay with the existing Re {REF} — prefill when masked', () => {
    expect(MC.relayPrefill('DRV-20261220-7K2Q')).toBe('Re DRV-20261220-7K2Q — ')
    expect(MC.relayHref('DRV-20261220-7K2Q')).toBe(RELAY)
    expect(MC.messageHref({ masked: true, phone: '0821234567', ref: 'DRV-20261220-7K2Q' })).toBe(RELAY)
    expect(MC.messageHref({ masked: true, phone: '0821234567', ref: 'DRV-20261220-7K2Q' })).not.toContain('27821234567')
  })
  it('falls back to "my trip" when there is no ref, still on the Milez number', () => {
    expect(MC.relayHref('')).toBe('https://wa.me/27799722798?text=' + encodeURIComponent('Re my trip — '))
    expect(MC.relayHref(null)).toContain('wa.me/27799722798')
  })
  it('keeps today\'s direct driver WhatsApp when masked is false or absent', () => {
    expect(MC.messageHref({ masked: false, phone: '0821234567' })).toBe('https://wa.me/27821234567')
    expect(MC.messageHref({ phone: '082 123 4567' })).toBe('https://wa.me/27821234567')
    expect(MC.waDriver('0821234567', 'Hi & bye')).toBe('https://wa.me/27821234567?text=Hi%20%26%20bye')
  })
})

describe('customer surfaces — every Message driver action uses the shared helper', () => {
  const surfaces = ['home.html', 'track.html', 'profile.html', 'driver.html', 'member-trip.js']
  it('loads member-contact.js on every customer page that contacts a driver', () => {
    for (const f of ['home.html', 'track.html', 'profile.html', 'driver.html']) {
      expect(read(f), f).toContain('member-contact.js')
    }
  })
  it('does not keep a private wa.me driver helper on a customer page', () => {
    for (const f of surfaces) {
      const src = read(f)
      expect(src, f).not.toMatch(/function waDriver|const waDriver=p=>\{let d=/)
    }
  })
  it('home live card, trip details and idle card route Message through isMasked / messageHref', () => {
    const src = read('home.html')
    expect(src).toContain('function renderBar')
    expect(src).toContain('function openNextTrip')
    expect(src).toContain('function renderHomeContact')
    expect(src.match(/isMasked\(/g).length).toBeGreaterThanOrEqual(3)
    expect(src.match(/msgHref\(/g).length).toBeGreaterThanOrEqual(3)
    // Call stays a tel: link to the driver's own number on all three surfaces.
    expect(src).toContain('href="tel:${esc(phone)}"')
    expect(src).toContain('href="tel:${esc(dvp)}"')
    expect(src).toContain('href="tel:${esc(dv.phone)}"')
  })
  it('track.html Message uses the track payload flag and still dials the driver', () => {
    const src = read('track.html')
    expect(src).toContain('isMasked(d, dv)')
    expect(src).toContain('msgHref({masked:masked, phone:dv.phone, ref:d.ref})')
    expect(src).toContain('href="tel:\'+esc(dv.phone)+\'"')
  })
  it('profile.html next-trip card routes Message through the helper', () => {
    const src = read('profile.html')
    expect(src).toContain('isMasked(next,drv)')
    expect(src).toContain('msgHref({masked:drvMasked, phone:drv.phone, ref:next.ref})')
    expect(src).toContain('href="tel:${esc(drv.phone)}"')
  })
  it('driver.html never offers a personal WhatsApp; masked drivers go to the Milez relay', () => {
    const src = read('driver.html')
    expect(src).toContain('MC.isMasked(trip, dv)')
    expect(src).toContain('MC.relayHref(trip.ref)')
    expect(src).toContain('href="tel:${esc(dv.phone)}"')
    expect(src).not.toMatch(/wa\.me\/\$\{|waDriver\(/)
  })
  it('member-trip.js WhatsApp uses the helper and still dials the driver', () => {
    const src = read('member-trip.js')
    expect(src).toContain("require('./member-contact.js')")
    expect(src).toContain('MC.isMasked(d, drv)')
    expect(src).toContain('MC.relayHref(d.ref)')
    expect(src).toContain('telHref(drv.phone)')
  })
})
