/* ============================================================================
   Milez Ahead — customer trip labels, extra stops, and South Africa time.
   Shared by home.html, profile.html, track.html and book.html so every customer
   surface reads the same trip the same way, regardless of the phone's timezone.

   trip_date + pickup_time are South Africa wall-clock values (Africa/Johannesburg,
   UTC+2, no DST). direction is 'arrival' (from the airport) or 'departure' (to
   the airport); it may be null. airport_code can appear on non-airport trips.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MemberWhen = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TZ = 'Africa/Johannesburg';
  var SAST_OFFSET = '+02:00';

  function pad(n) { return String(n).padStart(2, '0'); }

  function sastToday(now) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now || new Date());
  }

  function dayDiff(dateStr, now) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return NaN;
    var a = new Date(dateStr + 'T00:00:00Z').getTime();
    var b = new Date(sastToday(now) + 'T00:00:00Z').getTime();
    return Math.round((a - b) / 864e5);
  }

  function nameOf(d, opt) {
    var p = new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: 'UTC' }, opt)).formatToParts(d);
    return (p.filter(function (x) { return x.type === Object.keys(opt)[0]; })[0] || {}).value || '';
  }

  /** Format a SAST calendar date without letting the viewer's zone shift the day. */
  function fmtDate(dateStr, style) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return '';
    var d = new Date(dateStr + 'T12:00:00Z');
    if (style === 'short') {
      return nameOf(d, { weekday: 'short' }) + ' ' + d.getUTCDate() + ' ' + nameOf(d, { month: 'short' });
    }
    return d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  function pickupInstant(dateStr, time) {
    var m = /^(\d{1,2}):(\d{2})/.exec(time || '');
    if (!m || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return null;
    var d = new Date(dateStr + 'T' + pad(m[1]) + ':' + m[2] + ':00' + SAST_OFFSET);
    return isNaN(d.getTime()) ? null : d;
  }

  function fmtClock(iso) {
    if (!iso) return '';
    var d = iso instanceof Date ? iso : new Date(iso);
    if (isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false, hourCycle: 'h23',
    }).format(d);
  }

  function wallTime(time) {
    var m = /^(\d{1,2}):(\d{2})/.exec(time || '');
    return m ? pad(m[1]) + ':' + m[2] : '';
  }

  function timeWithSast(time) {
    var t = wallTime(time);
    return t ? t + ' SAST' : '';
  }

  /** Compact when-label: Today/Tomorrow in SAST, clock always SAST wall time. */
  function whenShort(t, now) {
    t = t || {};
    var clock = timeWithSast(t.pickup_time);
    var n = dayDiff(t.trip_date, now);
    if (n === 0) return clock ? 'Today ' + clock : 'Today';
    if (n === 1) return clock ? 'Tomorrow ' + clock : 'Tomorrow';
    var day = fmtDate(t.trip_date, 'short');
    if (day && clock) return day + ' ' + clock;
    return day || clock || '';
  }

  function isToday(t, now) {
    return !!(t && t.trip_date && t.trip_date === sastToday(now));
  }

  function daysTo(dateStr, now) {
    var n = dayDiff(dateStr, now);
    return isNaN(n) ? 0 : n;
  }

  function isUpcomingDate(dateStr, now) {
    return !!(dateStr && dateStr >= sastToday(now));
  }

  function firstLine(addr) { return String(addr || '').split(',')[0].trim(); }

  function destLabel(t) {
    t = t || {};
    if (t.airport_code && t.direction === 'departure') return 'To ' + t.airport_code + ' Airport';
    if (t.airport_code && t.direction === 'arrival') return 'From ' + t.airport_code + ' Airport';
    var a = t.dropoff_address || t.pickup_address || 'Your trip';
    return firstLine(a) || 'Your trip';
  }

  /** Real drop-off address. Airport code is only a fallback on a departure with no address. */
  function dropoffLabel(t) {
    t = t || {};
    if (t.dropoff_address) return t.dropoff_address;
    if (t.direction === 'departure' && t.airport_code) return t.airport_code + ' Airport';
    return t.dropoff_address || 'Your destination';
  }

  function pickupLabel(t) {
    t = t || {};
    if (t.pickup_address) return t.pickup_address;
    if (t.direction === 'arrival' && t.airport_code) return t.airport_code + ' Airport';
    return t.pickup_address || 'Your pick-up';
  }

  function parseStops(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.map(function (s) {
      s = s || {};
      var address = String(s.address || '').trim();
      var kind = s.kind === 'pickup' ? 'pickup' : 'dropoff';
      var out = { kind: kind, address: address };
      if (s.lat != null && s.lng != null && !isNaN(Number(s.lat)) && !isNaN(Number(s.lng))) {
        out.lat = Number(s.lat);
        out.lng = Number(s.lng);
      }
      return out;
    }).filter(function (s) { return s.address.length > 0; });
  }

  /** Stops from a client-profile trip, or from track's route.stops (absent until #1774 ships). */
  function stopsOf(trip) {
    trip = trip || {};
    if (Array.isArray(trip.stops) && trip.stops.length) return parseStops(trip.stops);
    if (trip.route && Array.isArray(trip.route.stops)) return parseStops(trip.route.stops);
    return parseStops(trip.stops);
  }

  function stopKindLabel(kind) {
    return kind === 'pickup' ? 'Extra pick-up' : 'Extra drop-off';
  }

  function compactStopHint(stops) {
    stops = parseStops(stops);
    if (!stops.length) return '';
    if (stops.length === 1) return '1 ' + stopKindLabel(stops[0].kind).toLowerCase();
    return stops.length + ' extra stops';
  }

  function dirWaypoints(stops) {
    return parseStops(stops).map(function (s) {
      var location = (s.lat != null && s.lng != null) ? { lat: s.lat, lng: s.lng } : s.address;
      return { location: location, stopover: true };
    });
  }

  function routeLines(trip) {
    trip = trip || {};
    var lines = [];
    var pick = trip.pickup_address || (trip.route && trip.route.pickup) || '';
    var drop = trip.dropoff_address || (trip.route && trip.route.dropoff) || '';
    if (pick) lines.push({ kind: 'start', label: 'Pick-up', address: pick });
    stopsOf(trip).forEach(function (s) {
      lines.push({ kind: 'via', label: stopKindLabel(s.kind), address: s.address });
    });
    if (drop) lines.push({ kind: 'end', label: 'Drop-off', address: drop });
    return lines;
  }

  return {
    TZ: TZ,
    sastToday: sastToday,
    dayDiff: dayDiff,
    fmtDate: fmtDate,
    pickupInstant: pickupInstant,
    fmtClock: fmtClock,
    wallTime: wallTime,
    timeWithSast: timeWithSast,
    whenShort: whenShort,
    isToday: isToday,
    daysTo: daysTo,
    isUpcomingDate: isUpcomingDate,
    destLabel: destLabel,
    dropoffLabel: dropoffLabel,
    pickupLabel: pickupLabel,
    parseStops: parseStops,
    stopsOf: stopsOf,
    stopKindLabel: stopKindLabel,
    compactStopHint: compactStopHint,
    dirWaypoints: dirWaypoints,
    routeLines: routeLines,
    firstLine: firstLine,
  };
});
