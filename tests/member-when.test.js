import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const MW = require('../member-when.js')

// Owner's real arrival, viewed 06:24 on 29 Dec 2026 in Mauritius (UTC+4).
const NOW_MU = new Date('2026-12-29T02:24:00Z') // 06:24 MUT = 04:24 SAST
const arrival = {
  direction: 'arrival',
  airport_code: 'CPT',
  trip_date: '2026-12-29',
  pickup_time: '22:00',
  pickup_address: 'Cape Town International Airport (CPT), Cape Town',
  dropoff_address: "24 St John's Wood Cres, Durbanville",
  stops: [{ kind: 'dropoff', address: '9 Galahad St, Kraaifontein' }],
}
const departure = {
  direction: 'departure',
  airport_code: 'CPT',
  trip_date: '2026-12-30',
  pickup_time: '18:45',
  pickup_address: "24 St John's Wood Cres, Durbanville",
  dropoff_address: 'Cape Town International Airport (CPT)',
  stops: [{ kind: 'pickup', address: '9 Galahad St, Claremont' }],
}

describe('timezone of this run', () => {
  it('records the process timezone so a Mauritius run is visible', () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    expect(typeof tz).toBe('string')
    expect(tz.length).toBeGreaterThan(0)
    if (process.env.TZ === 'Indian/Mauritius') {
      expect(tz).toBe('Indian/Mauritius')
      // 22:00 SAST is midnight in Mauritius — the original display bug.
      expect(new Date('2026-12-29T20:00:00Z').getHours()).toBe(0)
    }
  })
})

describe('SAST wall clock — never shifted by the viewer zone', () => {
  it('shows the owner arrival as Today 22:00 SAST, not Tomorrow 00:00', () => {
    expect(MW.whenShort(arrival, NOW_MU)).toBe('Today 22:00 SAST')
    expect(MW.isToday(arrival, NOW_MU)).toBe(true)
    expect(MW.sastToday(NOW_MU)).toBe('2026-12-29')
  })
  it('keeps Today/Tomorrow on the SAST calendar, not UTC or Mauritius', () => {
    // 01:30 SAST on 30 Dec is still 29 Dec in UTC, and already 30 Dec in Mauritius.
    const justAfterSastMidnight = new Date('2026-12-29T23:30:00Z')
    expect(MW.sastToday(justAfterSastMidnight)).toBe('2026-12-30')
    expect(MW.whenShort({ trip_date: '2026-12-30', pickup_time: '08:00' }, justAfterSastMidnight)).toBe('Today 08:00 SAST')
    expect(MW.whenShort({ trip_date: '2026-12-31', pickup_time: '08:00' }, justAfterSastMidnight)).toBe('Tomorrow 08:00 SAST')
    expect(MW.isUpcomingDate('2026-12-29', justAfterSastMidnight)).toBe(false)
    expect(MW.isUpcomingDate('2026-12-30', justAfterSastMidnight)).toBe(true)
    expect(MW.daysTo('2026-12-31', justAfterSastMidnight)).toBe(1)
  })
  it('formats instants on the SAST clock', () => {
    expect(MW.fmtClock('2026-12-29T20:00:00Z')).toBe('22:00')
    expect(MW.fmtClock('2026-12-29T22:30:00Z')).toBe('00:30')
    expect(MW.pickupInstant('2026-12-29', '22:00').toISOString()).toBe('2026-12-29T20:00:00.000Z')
  })
  it('formats a trip_date as that exact SAST calendar day', () => {
    expect(MW.fmtDate('2026-12-29')).toMatch(/29 Dec 2026/)
    expect(MW.fmtDate('2026-12-29', 'short')).toMatch(/29 Dec/)
  })
  it('duration maths stay instant-based (countdown to pickup is unchanged)', () => {
    const pickup = MW.pickupInstant('2026-12-29', '22:00')
    expect(pickup.getTime() - NOW_MU.getTime()).toBe((17 * 60 + 36) * 60 * 1000)
  })
})

describe('titles and drop-off', () => {
  it('titles arrival as From and departure as To', () => {
    expect(MW.destLabel(arrival)).toBe('From CPT Airport')
    expect(MW.destLabel(departure)).toBe('To CPT Airport')
  })
  it('does not treat the invalid demo value to_airport as a departure', () => {
    expect(MW.destLabel({ ...departure, direction: 'to_airport' })).not.toMatch(/^(To|From) CPT Airport$/)
  })
  it('falls back to the address when direction is null, even if an airport code is present', () => {
    expect(MW.destLabel({ airport_code: 'CPT', direction: null, dropoff_address: 'V&A Waterfront, Cape Town', pickup_address: 'Home' })).toBe('V&A Waterfront')
  })
  it('shows the real arrival drop-off, never the airport', () => {
    expect(MW.dropoffLabel(arrival)).toBe("24 St John's Wood Cres, Durbanville")
    expect(MW.dropoffLabel(arrival)).not.toMatch(/Airport/)
  })
  it('uses the airport only as a departure fallback when drop-off is missing', () => {
    expect(MW.dropoffLabel({ direction: 'departure', airport_code: 'CPT' })).toBe('CPT Airport')
    expect(MW.dropoffLabel({ direction: 'arrival', airport_code: 'CPT' })).toBe('Your destination')
  })
})

describe('extra stops', () => {
  it('reads client-profile stops and track route.stops in the same shape', () => {
    expect(MW.stopsOf(arrival)).toEqual([{ kind: 'dropoff', address: '9 Galahad St, Kraaifontein' }])
    expect(MW.stopsOf({ route: { stops: [{ kind: 'dropoff', address: '9 Galahad St, Kraaifontein' }] } })).toEqual([
      { kind: 'dropoff', address: '9 Galahad St, Kraaifontein' },
    ])
  })
  it('tolerates a track payload with no stops yet', () => {
    expect(MW.stopsOf({ route: { pickup: 'A', dropoff: 'B' } })).toEqual([])
    expect(MW.compactStopHint([])).toBe('')
    expect(MW.dirWaypoints(undefined)).toEqual([])
  })
  it('labels extra pick-up and extra drop-off, and hints on compact cards', () => {
    expect(MW.stopKindLabel('pickup')).toBe('Extra pick-up')
    expect(MW.stopKindLabel('dropoff')).toBe('Extra drop-off')
    expect(MW.compactStopHint(arrival.stops)).toBe('1 extra drop-off')
    expect(MW.compactStopHint(departure.stops)).toBe('1 extra pick-up')
    expect(MW.compactStopHint([{ kind: 'pickup', address: 'A' }, { kind: 'dropoff', address: 'B' }])).toBe('2 extra stops')
  })
  it('lists the route in order: pick-up, extra stops, drop-off', () => {
    expect(MW.routeLines(arrival).map((l) => l.label)).toEqual(['Pick-up', 'Extra drop-off', 'Drop-off'])
    expect(MW.routeLines(arrival)[2].address).toBe("24 St John's Wood Cres, Durbanville")
  })
  it('builds Directions waypoints from stop addresses', () => {
    expect(MW.dirWaypoints(arrival.stops)).toEqual([{ location: '9 Galahad St, Kraaifontein', stopover: true }])
  })
})
