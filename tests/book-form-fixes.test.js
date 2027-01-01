import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'book.html'), 'utf8')

describe('preferred driver pre-fill', () => {
  it('does not seed the hidden driver field from preferred_driver_id alone', () => {
    expect(html).not.toMatch(/id="driver" value="\$\{CTX\.preferred_driver_id\|\|''\}"/)
  })
  it('pre-fills only when the context says the customer opted in', () => {
    expect(html).toMatch(/preferred_driver_opt_in/)
    expect(html).toMatch(/CTX\.preferred_driver_opt_in/)
  })
})

describe('test booking channel choice', () => {
  it('shows channel choice on the Check your trip screen for a test booking', () => {
    expect(html).toMatch(/Check your trip/)
    expect(html).toMatch(/Test customer channels/)
  })
  it('defaults to no channel selected', () => {
    expect(html).toMatch(/None selected by default/)
    expect(html).not.toMatch(/class="testChannel"[^>]*checked/)
  })
  it('sends the chosen channels with the booking submit', () => {
    expect(html).toMatch(/test_notify_channels/)
  })
})
