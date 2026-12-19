// Fixture-only member context (no prod data). Deliberately hostile: long addresses,
// long place labels, several policies, a long member name — the things that used to
// push the member app sideways.
const iso = (h) => new Date(Date.now() + h * 36e5).toISOString()
const D = (n) => new Date(Date.now() + n * 864e5 + 2 * 36e5).toISOString().slice(0, 10)
const LONG_FROM = "24 St John's Wood Crescent, Claremont, Cape Town"
const LONG_TO = 'Cape Town International Airport (CPT), Matroosfontein'
const trip = (o) => ({
  id: 't-' + Math.random().toString(36).slice(2, 8), ref: 'DRV-20261231-A641', status: 'driver_confirmed', service_type: 'airport',
  trip_date: D(1), pickup_time: '18:45:00', pickup_address: LONG_FROM, dropoff_address: LONG_TO, airport_code: 'CPT', direction: 'departure',
  fare: 1050, tracking_token: 'trk_fx', flight_number: 'BA6401', stops: [{ kind: 'pickup', address: '9 Galahad St, Claremont' }],
  passengers: 3, luggage: 4, member_name: 'Alexandra Montgomery-Featherstonehaugh',
  driver: { name: 'Sipho Dlamini', phone: '0821234567', photo_url: null, rating: { avg: 4.86, count: 41 } },
  vehicle: { registration: 'CA 123-456', make: 'Toyota', model: 'Quantum' }, credits_effective: 2, cr_larger_vehicle: 1, ...o,
})
export const context = () => ({
  profile: { full_name: 'Alexandra Montgomery-Featherstonehaugh', phone: '+27 79 000 0000', email: 'alexandra.montgomery-featherstonehaugh@example.com', alt_contact: '', policy_number: 'POL-0000-0000', special_requirements: '', gift_token: null },
  credits: { total: 12, used: 3, left: 9 },
  policies: [
    { policy_number: 'POL-1111-AAAA-LONG-POLICY-NUMBER', total: 12, used: 3, left: 9 },
    { policy_number: 'POL-2222-BBBB', total: 6, used: 1, left: 5 },
  ],
  cover_km: 50, renewal_date: '2027-03-01', rate_prompt: null,
  places: [
    { id: 'p1', label: 'Home — the house on the corner with the blue gate', address: "24 St John's Wood Crescent, Claremont, Cape Town, Western Cape, 7708", notes: 'Gate code 1234 — ring Unit 4' },
    { id: 'p2', label: 'Office', address: '1 Long Street, Cape Town City Centre' },
  ],
  trips: [trip({ id: 't1' }), trip({ id: 'p1', status: 'completed', trip_date: D(-9), ref: 'DRV-20261210-AAAA' }), trip({ id: 'p2', status: 'completed', trip_date: D(-30), ref: 'DRV-20261119-BBBB', fare: 845 })],
  statement: null,
  notes_supported: true,
})
// Installed before any page script: pins the token and answers client-profile locally.
// window.__calls records every request body; window.__placeFail / __placeDelay shape place_update.
export const installMock = () => {
  try { localStorage.setItem('mz_s', 'fixture-token') } catch (_) {}
  window.__calls = []
  const real = window.fetch.bind(window)
  const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } })
  window.fetch = async (u, o) => {
    if (String(u).indexOf('client-profile') === -1) return real(u, o)
    const b = JSON.parse((o && o.body) || '{}')
    window.__calls.push(b)
    if (b.action === 'place_update') {
      if (window.__placeDelay) await new Promise((r) => setTimeout(r, window.__placeDelay))
      if (window.__placeNetworkError) throw new TypeError('Failed to fetch')
      if (window.__placeFail) return J({ error: window.__placeFail })
      const pl = window.__ctx.places.find((p) => p.id === b.id)
      if (!pl) return J({ error: "We couldn't find that place — it may have been removed." })
      Object.assign(pl, { label: b.label, address: b.address }, b.notes !== undefined ? { notes: b.notes } : {})
      return J({ ok: true, places: window.__ctx.places, notes_supported: !!window.__ctx.notes_supported })
    }
    if (b.action === 'trip_amend_preview' || b.action === 'trip_amend') {
      const t = window.__ctx.trips.find((x) => x.id === b.trip_id)
      const changes = []
      const was = (t.trip_date + ' ' + String(t.pickup_time).slice(0, 5)), now = b.trip_date + ' ' + b.pickup_time
      if (was !== now) changes.push({ field: 'when', from: was, to: now })
      if (b.pickup_address !== t.pickup_address) changes.push({ field: 'pickup', from: t.pickup_address, to: b.pickup_address })
      if (b.dropoff_address !== t.dropoff_address) changes.push({ field: 'dropoff', from: t.dropoff_address, to: b.dropoff_address })
      if (b.passengers !== undefined && b.passengers !== t.passengers) changes.push({ field: 'passengers', from: t.passengers, to: b.passengers })
      if (b.luggage !== undefined && b.luggage !== t.luggage) changes.push({ field: 'luggage', from: t.luggage, to: b.luggage })
      if (b.action === 'trip_amend_preview') {
        if (window.__previewUnsupported) return J(window.__ctx) // old server: unknown action falls through
        if (window.__previewError) return J({ error: window.__previewError, code: 'exceeds_vehicle' })
        const consequences = []
        if (changes.some((c) => ['when', 'pickup', 'dropoff'].includes(c.field))) consequences.push({ code: 'driver_notified', level: 'info', text: 'Your driver is notified of the change.' })
        if (changes.some((c) => c.field === 'passengers' && c.to > 4)) consequences.push({ code: 'vehicle_class', level: 'warn', text: 'This load needs a larger vehicle, so we\u2019ll match you with a suitable one.' })
        if (changes.length) consequences.push({ code: 'payment_untouched', level: 'info', text: 'This never changes who pays or your payment method.' })
        return J({ ok: true, unchanged: !changes.length, changes, consequences })
      }
      if (window.__amendDelay) await new Promise((r) => setTimeout(r, window.__amendDelay))
      if (window.__amendFail) return J({ error: window.__amendFail })
      t.trip_date = b.trip_date; t.pickup_time = b.pickup_time + ':00'; t.pickup_address = b.pickup_address; t.dropoff_address = b.dropoff_address
      if (b.passengers !== undefined) { t.passengers = b.passengers; t.luggage = b.luggage }
      return J({ ok: true, changes })
    }
    return J(window.__ctx)
  }
}
