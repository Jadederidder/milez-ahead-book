import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const MT = require('../member-tip.js')

describe('MemberTip — backend contract', () => {
  it('reads track tip state and treats a missing field as none', () => {
    expect(MT.readTip({ tip: { state: 'paid', amount: 200 } })).toEqual({ state: 'paid', amount: 200 })
    expect(MT.readTip({ tip: { state: 'in_progress', amount: 50 } })).toEqual({ state: 'in_progress', amount: 50 })
    expect(MT.readTip({ tip: { state: 'none', amount: null } })).toEqual({ state: 'none', amount: null })
    expect(MT.readTip({})).toEqual({ state: 'none', amount: null })
    expect(MT.readTip(null)).toEqual({ state: 'none', amount: null })
  })
  it('labels the button with the selected amount', () => {
    expect(MT.payLabel(200)).toBe('Pay R200 tip')
    expect(MT.payLabel(0)).toBe('Submit rating')
    expect(MT.payLabel(null)).toBe('Submit rating')
  })
  it('parses tip-init success, already-paid, and in-progress 409s', () => {
    expect(MT.parseInit(200, { ok: true, authorization_url: 'https://checkout.paystack.com/abc', tip: { state: 'in_progress', amount: 200 } }))
      .toMatchObject({ kind: 'checkout', url: 'https://checkout.paystack.com/abc' })
    expect(MT.parseInit(409, { error: 'tip already paid', tip: { state: 'paid', amount: 200 } }).kind).toBe('paid')
    expect(MT.parseInit(409, { error: 'tip payment already in progress', tip: { state: 'in_progress', amount: 200 } }).kind).toBe('in_progress')
  })
  it('still accepts an older tip-init body with only ok + authorization_url', () => {
    expect(MT.parseInit(200, { ok: true, authorization_url: 'https://checkout.paystack.com/old' }).kind).toBe('checkout')
  })
  it('builds the tip return URL and recognises kind=tip', () => {
    expect(MT.returnUrl('trk_1')).toBe('https://book.milezahead.co.za/paid.html?t=trk_1&kind=tip')
    expect(MT.isTipReturn('t=trk_1&kind=tip')).toBe(true)
    expect(MT.isTipReturn('t=trk_1')).toBe(false)
  })
  it('reuses a saved checkout URL only when the amount matches', () => {
    const local = { amount: 200, checkoutUrl: 'https://checkout.paystack.com/abc' }
    expect(MT.savedCheckoutUrl(local, 200)).toBe('https://checkout.paystack.com/abc')
    expect(MT.savedCheckoutUrl(local, 100)).toBe('')
    expect(MT.savedCheckoutUrl({ amount: 200 }, 200)).toBe('')
  })
  it('detects WhatsApp Android and builds a Chrome intent with an https fallback', () => {
    expect(MT.isWhatsAppAndroid('Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 WhatsApp/2.24')).toBe(true)
    expect(MT.isWhatsAppAndroid('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36')).toBe(false)
    const intent = MT.chromeIntent('https://checkout.paystack.com/abc')
    expect(intent).toContain('intent://checkout.paystack.com/abc')
    expect(intent).toContain('package=com.android.chrome')
    expect(intent).toContain(encodeURIComponent('https://checkout.paystack.com/abc'))
  })
})
