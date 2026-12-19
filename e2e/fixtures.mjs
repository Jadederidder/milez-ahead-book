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
    { id: 'p1', label: 'Home — the house on the corner with the blue gate', address: "24 St John's Wood Crescent, Claremont, Cape Town, Western Cape, 7708" },
    { id: 'p2', label: 'Office', address: '1 Long Street, Cape Town City Centre' },
  ],
  trips: [trip({ id: 't1' }), trip({ id: 'p1', status: 'completed', trip_date: D(-9), ref: 'DRV-20261210-AAAA' }), trip({ id: 'p2', status: 'completed', trip_date: D(-30), ref: 'DRV-20261119-BBBB', fare: 845 })],
  statement: null,
})
// Installed before any page script: pins the token and answers client-profile locally.
export const installMock = () => {
  try { localStorage.setItem('mz_s', 'fixture-token') } catch (_) {}
  const real = window.fetch.bind(window)
  window.fetch = async (u, o) => {
    if (String(u).indexOf('client-profile') === -1) return real(u, o)
    return new Response(JSON.stringify(window.__ctx), { status: 200, headers: { 'content-type': 'application/json' } })
  }
}
