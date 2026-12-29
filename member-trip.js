/* ============================================================================
   Milez Ahead — Member trip details · "the itinerary you hold"
   Loaded by profile.html. Pure render functions (unit-tested in tests/) + a thin
   controller (sheet, focus, history, fetch, change / cancel).

   Data: client-profile edge function, action "trip_detail" — an allow-list
   projection (DRIVE _shared/clientTripView.ts). This file NEVER shows driver pay
   or internal cost: it renders only what that projection returns, and when the
   endpoint is unavailable (older deploy / offline) it degrades to what the list
   already carries (basicFromRow) instead of failing.

   Design: DESIGN.md — daylight ivory for planning, Midnight Cabin while the ride
   is live; Fraunces for human moments, Hanken for UI, Plex Mono for instruments
   (refs, plates, times); gold = hairline only, teal = live only. Tokens only
   (member-tokens.css) — no hand-picked hex.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MemberTrip = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TZ = 'Africa/Johannesburg';
  var FREE_CANCEL_MIN = 60;
  var AMEND_NOTICE_MIN = 120;
  var CHANGEABLE = ['captured', 'awaiting_driver', 'driver_assigned', 'driver_confirmed'];
  var ACTIVE = CHANGEABLE.concat(['in_progress']);

  // ── helpers ──────────────────────────────────────────────────────────────
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function digits(s) { return String(s || '').replace(/\D/g, ''); }
  /** South African number → international digits for wa.me (0821234567 → 27821234567). */
  function intlDigits(phone) {
    var d = digits(phone);
    if (!d) return '';
    if (d.charAt(0) === '0') return '27' + d.slice(1);
    return d;
  }
  function telHref(phone) { var d = intlDigits(phone); return d ? 'tel:+' + d : ''; }
  function waHref(phone, text) {
    var d = intlDigits(phone);
    return d ? 'https://wa.me/' + d + (text ? '?text=' + encodeURIComponent(text) : '') : '';
  }
  function money(n) {
    if (n == null || isNaN(Number(n))) return '';
    var v = Number(n);
    var s = (Math.abs(v - Math.round(v)) < 0.005 ? Math.round(v).toString() : v.toFixed(2));
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return 'R' + parts.join('.');
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  /** A trip_date ('YYYY-MM-DD') is a SAST calendar date: format it as that exact day, never shifted by the viewer's zone. */
  function nameOf(d, tz, opt) {
    var p = new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: tz }, opt)).formatToParts(d);
    return (p.filter(function (x) { return x.type === Object.keys(opt)[0]; })[0] || {}).value || '';
  }
  // Day names / month names from Intl, the day number ourselves — no ICU can zero-pad it.
  function fmtDay(dateStr, short) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return '';
    var d = new Date(dateStr + 'T12:00:00Z');
    return nameOf(d, 'UTC', { weekday: short ? 'short' : 'long' }) + (short ? ' ' : ', ') + d.getUTCDate() + ' ' + nameOf(d, 'UTC', { month: short ? 'short' : 'long' });
  }
  /** An instant (ISO) shown on the SAST wall clock — what the driver's clock says. */
  function fmtClock(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return '';
    return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  }
  function fmtStamp(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return '';
    var sast = new Date(d.getTime() + 2 * 36e5); // SAST wall date (UTC+2, no DST)
    return fmtDay(sast.toISOString().slice(0, 10), true) + ' · ' + fmtClock(iso);
  }
  function sastToday(now) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now || new Date()); // YYYY-MM-DD
  }
  function dayDiff(dateStr, now) {
    var a = new Date(dateStr + 'T00:00:00Z').getTime();
    var b = new Date(sastToday(now) + 'T00:00:00Z').getTime();
    return Math.round((a - b) / 864e5);
  }
  function relativeDay(dateStr, now) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return '';
    var n = dayDiff(dateStr, now);
    if (n === 0) return 'Today';
    if (n === 1) return 'Tomorrow';
    if (n === -1) return 'Yesterday';
    if (n > 1) return 'In ' + n + ' days';
    return '';
  }
  function pickupInstant(dateStr, time) {
    var m = /^(\d{2}):(\d{2})/.exec(time || '');
    if (!m || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return null;
    var d = new Date(dateStr + 'T' + m[1] + ':' + m[2] + ':00+02:00');
    return isNaN(d) ? null : d;
  }
  function firstLine(addr) { return String(addr || '').split(',')[0].trim(); }
  function restLine(addr) { var p = String(addr || '').split(','); p.shift(); return p.join(',').trim(); }

  // ── icons (drawn line icons, one voice — same grammar as profile.html IC) ──
  function ic(p, cls) { return '<svg class="mzt-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + p + '</svg>'; }
  var I = {
    back: ic('<path d="M15 5l-7 7 7 7"/>'),
    close: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
    users: ic('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-5.8 6.5-5.8s6.5 2.2 6.5 5.8"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.6c2 .7 3.5 2.4 3.5 5.4"/>'),
    bag: ic('<rect x="5" y="8" width="14" height="13" rx="2"/><path d="M9 8V6a3 3 0 0 1 6 0v2M9.5 13h5"/>'),
    car: ic('<path d="M4 15v-3l2-5h12l2 5v3"/><path d="M3 15h18v3H3zM7 18v2M17 18v2"/><circle cx="7.5" cy="13" r=".6"/><circle cx="16.5" cy="13" r=".6"/>'),
    plane: ic('<path d="M21 15l-8-4.5V5a1.5 1.5 0 0 0-3 0v5.5L2 15v2l8-2v4l-2 1.5V22l4-1 4 1v-1.5L14 19v-4l7 2z"/>'),
    card: ic('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h3"/>'),
    clock: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    phone: ic('<path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.7 3.4a2 2 0 0 1-.5 1.8l-1.3 1.3a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 1.8-.5l3.4.7a2 2 0 0 1 1.5 2z"/>'),
    chat: ic('<path d="M4 5h16v11H9l-5 4z"/><path d="M8.5 9.5h7M8.5 12.5h4"/>'),
    pin: ic('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
    note: ic('<path d="M5 4h14v16H5z"/><path d="M8.5 9h7M8.5 13h7M8.5 17h4"/>'),
    cal: ic('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 9h18"/>'),
    share: ic('<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M16 6l-4-4-4 4M12 2v13"/>'),
    track: ic('<path d="M9 20l-5.5-2.2V4.5L9 6.7l6-2.2 5.5 2.2v13.3L15 17.8z"/><path d="M9 6.7v13.3M15 4.5v13.3"/>'),
    shield: ic('<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'),
    again: ic('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
    copy: ic('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    check: ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  };

  // ── status ───────────────────────────────────────────────────────────────
  var STATUS = {
    captured: { label: 'Received', tone: 'wait', note: 'We have your booking and are arranging your driver.' },
    awaiting_driver: { label: 'Arranging your driver', tone: 'wait', note: 'We are arranging your driver now — you will be notified the moment they are confirmed.' },
    driver_assigned: { label: 'Driver allocated', tone: 'ok', note: 'Your driver is allocated and will confirm shortly.' },
    driver_confirmed: { label: 'Driver confirmed', tone: 'ok', note: 'Your driver is confirmed and will meet you at pick-up.' },
    in_progress: { label: 'On your trip', tone: 'live', note: 'Your trip is under way.' },
    completed: { label: 'Completed', tone: 'done', note: 'Thank you for travelling with Milez Ahead.' },
    cancelled: { label: 'Cancelled', tone: 'cxl', note: 'This trip was cancelled.' },
    no_show: { label: 'No-show', tone: 'cxl', note: 'This trip was marked as a no-show.' },
  };
  function statusMeta(st) { return STATUS[st] || { label: String(st || 'Trip'), tone: 'wait', note: '' }; }

  // ── fall back to what the list already carries ───────────────────────────
  /** Build the detail shape from a client-profile `trips[]` row (older API / offline). Honest: unknowns stay null. */
  function basicFromRow(row, now) {
    row = row || {};
    var pickup = pickupInstant(row.trip_date, row.pickup_time);
    var can = CHANGEABLE.indexOf(row.status) !== -1;
    var freeUntil = pickup ? new Date(pickup.getTime() - FREE_CANCEL_MIN * 60000) : null;
    var n = now || new Date();
    var late = !!(can && freeUntil && n >= freeUntil);
    var drv = row.driver || null, veh = row.vehicle || null;
    return {
      _partial: true,
      id: row.id, ref: row.ref, status: row.status,
      service_label: ({ airport: 'Airport transfer', drive_home: 'Home Drive', chauffeur: 'Chauffeur trip', convenient: 'Convenience trip', manage_booking: 'Private trip' })[row.service_type] || 'Trip',
      service_type: row.service_type || null,
      trip_date: row.trip_date, pickup_time: row.pickup_time ? String(row.pickup_time).slice(0, 5) : null,
      pickup_at: pickup ? pickup.toISOString() : null, timezone: TZ,
      pickup_address: row.pickup_address || null, dropoff_address: row.dropoff_address || null,
      airport_code: row.airport_code || null, direction: row.direction || null, meeting_point: row.meeting_point || null,
      stops: Array.isArray(row.stops) ? row.stops : [],
      passengers: row.passengers == null ? null : Number(row.passengers),
      travelling: null,
      luggage: { count: Number(row.luggage) || 0, size: row.luggage_size || null, special_items: [] },
      notes: null,
      vehicle: { requested_label: null, assigned: veh ? { make: veh.make || null, model: veh.model || null, colour: veh.color || null, registration: veh.registration || null, class_label: null, photo_url: null } : null, own_car: null },
      driver: drv ? { name: drv.name || null, first_name: String(drv.name || '').split(/\s+/)[0] || null, photo_url: drv.photo_url || null, phone: ['completed', 'cancelled', 'no_show'].indexOf(row.status) === -1 ? (drv.phone || null) : null, rating: drv.rating && drv.rating.count ? drv.rating : null, masked_messaging: drv.masked_messaging === true } : null,
      contact_mode: row.contact_mode || null,
      masked_messaging: row.masked_messaging === true,
      flight: row.flight_number ? { number: row.flight_number, status: row.flight_status || null } : null,
      payment: { state: 'unknown', label: 'Fare', amount: row.fare == null ? null : Number(row.fare), pay_url: null, paid_at: null, credits_used: null, includes: [] },
      cancellation: {
        can_cancel: can, can_change_online: can && (!pickup || pickup - n >= AMEND_NOTICE_MIN * 60000),
        free_cancel_minutes: FREE_CANCEL_MIN, free_until: freeUntil ? freeUntil.toISOString() : null, late_now: late,
        summary: late ? 'The free-cancellation window has closed — it ended ' + FREE_CANCEL_MIN + ' minutes before pickup.' : 'Free to cancel up to ' + FREE_CANCEL_MIN + ' minutes before pickup.',
        consequence: 'After that, a late-cancellation charge may apply — your driver is already committed.',
        change_hint: null,
      },
      timeline: [],
      tracking_token: row.tracking_token || null,
    };
  }

  // ── render: pieces ───────────────────────────────────────────────────────
  function statusChip(st) {
    var m = statusMeta(st);
    return '<span class="mzt-chip mzt-chip--' + m.tone + '"><span class="mzt-dot" aria-hidden="true"></span>' + esc(m.label) + '</span>';
  }

  function renderHero(d, now) {
    var rel = relativeDay(d.trip_date, now);
    var live = d.status === 'in_progress';
    var eyebrow = live ? 'Trip in progress' : d.service_label;
    var t = d.pickup_time || '';
    return '<section class="mzt-hero" aria-label="When">' +
      '<div class="mzt-eyebrow">' + esc(eyebrow) + (rel && !live ? ' · ' + esc(rel) : '') + '</div>' +
      '<h2 class="mzt-date" id="mzt-title">' + esc(fmtDay(d.trip_date)) + '</h2>' +
      (t ? '<div class="mzt-time"><span class="mzt-time-v">' + esc(t) + '</span><span class="mzt-time-tz" title="South Africa Standard Time">SAST</span></div>' : '<div class="mzt-time-v mzt-time-v--tbc">Time to be confirmed</div>') +
      '<div class="mzt-hero-foot">' + statusChip(d.status) + '</div>' +
      '<p class="mzt-note">' + esc(statusMeta(d.status).note) + '</p>' +
      '</section>';
  }

  function stopRow(kind, label, addr, extra) {
    return '<li class="mzt-leg mzt-leg--' + kind + '"><span class="mzt-node" aria-hidden="true"></span>' +
      '<div class="mzt-leg-body"><div class="mzt-leg-k">' + esc(label) + '</div>' +
      '<div class="mzt-leg-a">' + esc(firstLine(addr)) + '</div>' +
      (restLine(addr) ? '<div class="mzt-leg-s">' + esc(restLine(addr)) + '</div>' : '') +
      (extra || '') + '</div></li>';
  }
  function mapsHref(addr) { return 'https://maps.google.com/?q=' + encodeURIComponent(addr); }

  function renderItinerary(d) {
    var legs = '';
    if (d.pickup_address) {
      legs += stopRow('start', 'Pick-up', d.pickup_address,
        '<a class="mzt-link" href="' + esc(mapsHref(d.pickup_address)) + '" target="_blank" rel="noopener">' + I.pin + 'Open in Maps</a>');
    }
    (d.stops || []).forEach(function (s) {
      legs += stopRow('via', s.kind === 'pickup' ? 'Extra pick-up' : 'Extra drop-off', s.address);
    });
    var drop = d.dropoff_address || (d.direction === 'departure' ? d.airport_code : null);
    if (drop) legs += stopRow('end', 'Drop-off', drop);
    if (!legs) return '';
    var meet = d.meeting_point
      ? '<div class="mzt-meet">' + I.pin + '<div><div class="mzt-k">Meeting point</div><div>' + esc(d.meeting_point) + '</div></div></div>'
      : (d.direction === 'arrival' ? '<div class="mzt-meet">' + I.pin + '<div><div class="mzt-k">Meeting point</div><div>Your driver will message you the exact spot once you land.</div></div></div>' : '');
    return '<section class="mzt-card" aria-labelledby="mzt-h-route"><h3 class="mzt-h" id="mzt-h-route">Your route</h3>' +
      '<ol class="mzt-legs">' + legs + '</ol>' + meet + '</section>';
  }

  function avatarInitials(name) {
    return String(name || '?').trim().split(/\s+/).map(function (w) { return w.charAt(0); }).slice(0, 2).join('').toUpperCase();
  }
  function vehicleLine(v) {
    if (!v) return '';
    var name = [v.make, v.model].filter(Boolean).join(' ');
    var bits = [name, v.colour].filter(Boolean);
    return bits.join(' · ');
  }

  function renderDriver(d, ctx) {
    var drv = d.driver;
    if (!drv) {
      var live = d.status === 'cancelled' || d.status === 'no_show' ? '' :
        '<section class="mzt-card mzt-card--soft" aria-label="Your driver"><div class="mzt-pending"><span class="mzt-pulse" aria-hidden="true"></span><div><div class="mzt-h2">Your driver is being arranged</div><p class="mzt-sub">We will confirm the moment a driver is assigned — you will see their name, photo and car right here, and we will message you on WhatsApp.</p></div></div></section>';
      return live;
    }
    var photo = drv.photo_url
      ? '<img class="mzt-photo" src="' + esc(drv.photo_url) + '" alt="' + esc(drv.name || 'Your driver') + '" width="64" height="64" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement(\'div\'),{className:\'mzt-photo mzt-photo--fallback\',textContent:this.dataset.i}))" data-i="' + esc(avatarInitials(drv.name)) + '">'
      : '<div class="mzt-photo mzt-photo--fallback" aria-hidden="true">' + esc(avatarInitials(drv.name)) + '</div>';
    var rating = drv.rating && drv.rating.count
      ? '<span class="mzt-rating" title="' + esc(Number(drv.rating.avg).toFixed(2)) + ' from ' + esc(plural(drv.rating.count, 'rating', 'ratings')) + '"><span aria-hidden="true">★</span> ' + esc(Number(drv.rating.avg).toFixed(1)) + '<span class="mzt-rating-n"> (' + esc(drv.rating.count) + ')</span></span>'
      : '';
    var veh = d.vehicle && d.vehicle.assigned;
    var car = veh
      ? '<div class="mzt-car">' + I.car + '<div><div class="mzt-car-n">' + esc(vehicleLine(veh) || 'Vehicle to be confirmed') + (veh.class_label ? '<span class="mzt-car-c"> · ' + esc(veh.class_label) + '</span>' : '') + '</div>' +
        (veh.registration ? '<span class="mzt-plate" aria-label="Number plate ' + esc(veh.registration) + '">' + esc(veh.registration) + '</span>' : '') + '</div></div>'
      : '';
    var first = drv.first_name || 'your driver';
    var acts = '';
    var MC = (typeof module !== 'undefined' && module.exports) ? require('./member-contact.js') : (typeof self !== 'undefined' ? self.MemberContact : null);
    var masked = MC ? MC.isMasked(d, drv) : (d.masked_messaging === true || drv.masked_messaging === true);
    if (drv.phone) {
      acts += '<a class="mzt-btn mzt-btn--primary" href="' + esc(telHref(drv.phone)) + '" aria-label="Call ' + esc(first) + '">' + I.phone + 'Call</a>';
    }
    if (masked) {
      var relay = MC ? MC.relayHref(d.ref) : ('https://wa.me/27799722798?text=' + encodeURIComponent('Re ' + (d.ref || 'my trip') + ' — '));
      acts += '<a class="mzt-btn" href="' + esc(relay) + '" target="_blank" rel="noopener" aria-label="WhatsApp ' + esc(first) + '">' + I.chat + 'WhatsApp</a>';
    } else if (drv.phone) {
      var wa = waHref(drv.phone, 'Hi ' + (drv.first_name || '') + ', it’s ' + (ctx.passengerFirst || '') + ' — about my Milez Ahead trip ' + (d.ref || '') + '.');
      acts += '<a class="mzt-btn" href="' + esc(wa) + '" target="_blank" rel="noopener" aria-label="WhatsApp ' + esc(first) + '">' + I.chat + 'WhatsApp</a>';
    }
    if (d.tracking_token && ACTIVE.indexOf(d.status) !== -1) {
      acts += '<a class="mzt-btn' + (d.status === 'in_progress' ? ' mzt-btn--live' : '') + '" href="track.html?token=' + encodeURIComponent(d.tracking_token) + '">' + I.track + (d.status === 'in_progress' ? 'Live' : 'Track driver live') + '</a>';
    }
    return '<section class="mzt-card" aria-labelledby="mzt-h-driver"><h3 class="mzt-h" id="mzt-h-driver">Your driver</h3>' +
      '<div class="mzt-drv">' + photo + '<div class="mzt-drv-b"><div class="mzt-drv-n">' + esc(drv.name || 'Your driver') + '</div>' + rating + '</div></div>' +
      car + (acts ? '<div class="mzt-acts mzt-acts--grid">' + acts + '</div>' : '') + '</section>';
  }

  function renderDetailsGrid(d) {
    var rows = [];
    if (d.passengers != null) rows.push(['users', 'Passengers', plural(d.passengers, 'passenger', 'passengers')]);
    var lg = d.luggage || { count: 0, size: null, special_items: [] };
    var bags = lg.count > 0 ? plural(lg.count, 'bag', 'bags') + (lg.size ? ' · ' + lg.size : '') : (lg.size ? 'Luggage · ' + lg.size : 'No luggage noted');
    rows.push(['bag', 'Luggage', bags]);
    var own = d.vehicle && d.vehicle.own_car;
    var cls = (d.vehicle && d.vehicle.assigned && d.vehicle.assigned.class_label) || (d.vehicle && d.vehicle.requested_label);
    if (own) rows.push(['car', 'Your own car', [own.make, own.model, own.colour].filter(Boolean).join(' ') + (own.registration ? ' · ' + own.registration : '')]);
    else if (cls) rows.push(['car', (d.vehicle.assigned && d.vehicle.assigned.class_label) ? 'Vehicle class' : 'Vehicle requested', cls]);
    if (d.travelling) rows.push(['users', 'Travelling', d.travelling]);
    var grid = rows.map(function (r) {
      return '<div class="mzt-fact">' + I[r[0]] + '<div><div class="mzt-k">' + esc(r[1]) + '</div><div class="mzt-v">' + esc(r[2]) + '</div></div></div>';
    }).join('');
    var items = (lg.special_items || []).length
      ? '<div class="mzt-items" aria-label="Special items">' + lg.special_items.map(function (s) { return '<span class="mzt-tag">' + esc(s) + '</span>'; }).join('') + '</div>' : '';
    var notes = d.notes ? '<div class="mzt-notes">' + I.note + '<div><div class="mzt-k">Your notes to us</div><div class="mzt-v mzt-v--wrap">' + esc(d.notes) + '</div></div></div>' : '';
    return '<section class="mzt-card" aria-labelledby="mzt-h-trip"><h3 class="mzt-h" id="mzt-h-trip">Your trip</h3><div class="mzt-facts">' + grid + '</div>' + items + notes + '</section>';
  }

  function flightState(fs) {
    if (!fs) return { text: 'We are watching this flight for you', tone: 'ok' };
    if (fs.cancelled) return { text: 'Flight cancelled — we will be in touch', tone: 'bad' };
    var eta = fs.estimated_in ? fmtClock(fs.estimated_in) : '';
    if (fs.landed) return { text: 'Landed' + (eta ? ' ' + eta : ''), tone: 'ok' };
    var dm = Number(fs.delay_min) || 0;
    var s = Math.abs(dm) < 15 ? 'On time' : dm > 0 ? dm + ' min late' : (-dm) + ' min early';
    return { text: s + (eta ? ' · lands ~' + eta : ''), tone: Math.abs(dm) >= 15 ? 'warn' : 'ok' };
  }
  function renderFlight(d) {
    if (!d.flight) return '';
    var st = flightState(d.flight.status);
    return '<section class="mzt-card" aria-labelledby="mzt-h-flight"><h3 class="mzt-h" id="mzt-h-flight">Your flight</h3>' +
      '<div class="mzt-flight">' + I.plane + '<div><div class="mzt-flight-n">' + esc(d.flight.number) + '</div><div class="mzt-flight-s mzt-tone--' + st.tone + '">' + esc(st.text) + '</div></div></div>' +
      (ACTIVE.indexOf(d.status) !== -1 ? '<p class="mzt-sub">Your pick-up follows your flight automatically — no need to call us if it moves.</p>' : '') + '</section>';
  }

  function renderPayment(d) {
    var p = d.payment; if (!p) return '';
    var body = '';
    if (p.state === 'paid') {
      body = '<div class="mzt-pay-row"><span class="mzt-chip mzt-chip--done"><span class="mzt-dot" aria-hidden="true"></span>Paid</span>' +
        '<span class="mzt-amt">' + esc(money(p.amount)) + '</span></div>' +
        (p.paid_at ? '<p class="mzt-sub">Received ' + esc(fmtStamp(p.paid_at)) + '. A receipt was sent to your WhatsApp.</p>' : '') +
        (d.status === 'cancelled' ? '<p class="mzt-sub">Your concierge will confirm any refund due. Refunds reach your card within 5–10 business days, depending on your bank.</p>' : '');
    } else if (p.state === 'due') {
      body = '<div class="mzt-pay-row"><span class="mzt-chip mzt-chip--wait"><span class="mzt-dot" aria-hidden="true"></span>Payment due</span>' +
        (p.amount != null ? '<span class="mzt-amt">' + esc(money(p.amount)) + '</span>' : '') + '</div>' +
        (p.pay_url ? '<a class="mzt-btn mzt-btn--primary mzt-btn--block" href="' + esc(p.pay_url) + '">' + I.card + 'Pay securely</a><p class="mzt-sub">Card payment is processed securely by Paystack.</p>' : '<p class="mzt-sub">Your concierge will send your secure payment link.</p>');
    } else if (p.state === 'covered') {
      var cr = p.credits_used;
      body = '<div class="mzt-pay-row"><span class="mzt-chip mzt-chip--ok"><span class="mzt-dot" aria-hidden="true"></span>Covered</span><span class="mzt-cover">' + I.shield + 'Included in your membership</span></div>' +
        (cr != null ? '<p class="mzt-sub">' + (cr === 0 ? 'No ride credit used.' : 'Uses ' + esc(plural(cr, 'ride credit', 'ride credits')) + '.') + '</p>' : '') +
        ((p.includes || []).length ? '<div class="mzt-items" aria-label="What adds to this trip">' + p.includes.map(function (x) { return '<span class="mzt-tag">' + esc(x) + '</span>'; }).join('') + '</div>' : '');
    } else if (p.state === 'refunded') {
      body = '<div class="mzt-pay-row"><span class="mzt-chip mzt-chip--wait"><span class="mzt-dot" aria-hidden="true"></span>Refunded</span></div><p class="mzt-sub">Refunds reach your card within 5–10 business days, depending on your bank.</p>';
    } else if (p.state === 'none') {
      body = '<p class="mzt-sub mzt-sub--flush">No payment outstanding.</p>';
    } else {
      body = '<div class="mzt-pay-row"><span class="mzt-k mzt-k--inline">Fare</span>' + (p.amount != null ? '<span class="mzt-amt">' + esc(money(p.amount)) + '</span>' : '<span class="mzt-v">To be confirmed</span>') + '</div>';
    }
    return '<section class="mzt-card" aria-labelledby="mzt-h-pay"><h3 class="mzt-h" id="mzt-h-pay">Payment</h3>' + body + '</section>';
  }

  function renderTimeline(d) {
    var steps = d.timeline || [];
    if (!steps.length) return '';
    // Done + current, then only the very next step — the rest is noise until it is close.
    var out = [], shownNext = false;
    steps.forEach(function (s) {
      if (s.state === 'upcoming') { if (shownNext) return; shownNext = true; }
      out.push(s);
    });
    var li = out.map(function (s) {
      return '<li class="mzt-step mzt-step--' + esc(s.state) + '"' + (s.state === 'current' ? ' aria-current="step"' : '') + '>' +
        '<span class="mzt-step-dot" aria-hidden="true">' + (s.state === 'done' ? I.check : '') + '</span>' +
        '<div class="mzt-step-b"><div class="mzt-step-l">' + esc(s.label) + '</div>' +
        '<div class="mzt-step-t">' + (s.at ? esc(fmtStamp(s.at)) : (s.state === 'upcoming' ? 'Up next' : '')) + '</div></div></li>';
    }).join('');
    return '<section class="mzt-card" aria-labelledby="mzt-h-tl"><h3 class="mzt-h" id="mzt-h-tl">Progress</h3><ol class="mzt-steps">' + li + '</ol></section>';
  }

  function renderTerms(d, ctx) {
    var c = d.cancellation; if (!c) return '';
    if (!c.can_cancel) {
      if (d.status === 'in_progress') return '<section class="mzt-card mzt-card--soft"><p class="mzt-sub mzt-sub--flush">Your trip is under way, so it can no longer be changed online. Need something? Call us — we are here.</p></section>';
      return '';
    }
    var until = c.free_until ? 'Free until <strong>' + esc(fmtClock(c.free_until)) + '</strong> on ' + esc(fmtStamp(c.free_until).split(' · ')[0]) + ' — ' + FREE_CANCEL_MIN + ' minutes before pick-up.' : esc(c.summary);
    return '<section class="mzt-card" aria-labelledby="mzt-h-terms"><h3 class="mzt-h" id="mzt-h-terms">Changes &amp; cancellation</h3>' +
      '<div class="mzt-terms">' + I.clock + '<div>' +
      (c.late_now ? '<p class="mzt-t mzt-tone--warn">' + esc(c.summary) + '</p>' : '<p class="mzt-t">' + until + '</p>') +
      '<p class="mzt-sub mzt-sub--flush">' + (c.refund_note ? esc(c.refund_note) + ' ' : '') + esc(c.consequence) + '</p>' +
      (c.change_hint ? '<p class="mzt-sub">' + esc(c.change_hint) + '</p>' : '') +
      '</div></div>' +
      '<div class="mzt-acts mzt-acts--split">' +
      (c.can_change_online ? '<button type="button" class="mzt-btn" data-act="change">Change trip</button>' : '') +
      '<button type="button" class="mzt-btn mzt-btn--quiet-danger" data-act="cancel">Cancel trip</button></div>' +
      '<div class="mzt-panel" id="mzt-panel" hidden></div></section>';
  }

  function renderSecondary(d, ctx) {
    var bits = '';
    if (ACTIVE.indexOf(d.status) !== -1) {
      if (ctx.hasCalendar) bits += '<button type="button" class="mzt-btn" data-act="calendar">' + I.cal + 'Add to calendar</button>';
      if (ctx.hasShare && d.tracking_token) bits += '<button type="button" class="mzt-btn" data-act="share">' + I.share + 'Share trip with someone</button>';
    }
    if (d.status === 'completed' && ctx.hasAgain) bits += '<button type="button" class="mzt-btn mzt-btn--primary" data-act="again">' + I.again + 'Book this trip again</button>';
    return bits ? '<div class="mzt-acts mzt-acts--wrap">' + bits + '</div>' : '';
  }

  function renderFooter(d, ctx) {
    var phone = ctx.supportPhone ? '<a class="mzt-btn" href="tel:' + esc(ctx.supportPhone) + '">' + I.phone + 'Call us</a>' : '';
    var wa = ctx.supportWa ? '<a class="mzt-btn" href="' + esc(ctx.supportWa) + '" target="_blank" rel="noopener">' + I.chat + 'WhatsApp us</a>' : '';
    return '<footer class="mzt-foot"><div class="mzt-ref"><span class="mzt-k">Booking reference</span>' +
      '<button type="button" class="mzt-refbtn" data-act="copyref" aria-label="Copy booking reference ' + esc(d.ref) + '"><span class="mzt-mono">' + esc(d.ref) + '</span>' + I.copy + '</button></div>' +
      '<div class="mzt-acts"><div class="mzt-help">Need anything? Your concierge is a tap away.</div>' + phone + wa + '</div></footer>';
  }

  /** The complete detail body. Pure: (detail, ctx) → HTML. */
  function renderDetail(d, ctx) {
    ctx = ctx || {};
    var now = ctx.now || new Date();
    return renderHero(d, now) + (ctx.flash ? '<div class="mzt-flash" role="status">' + I.check + '<span>' + esc(ctx.flash) + '</span></div>' : '') + renderDriver(d, ctx) + renderItinerary(d) + renderDetailsGrid(d) +
      renderFlight(d) + renderPayment(d) + renderTimeline(d) + renderTerms(d, ctx) + renderSecondary(d, ctx) + renderFooter(d, ctx);
  }

  /** Skeleton — the hero is REAL (we already know it from the list); the rest shimmers. */
  function renderSkeleton(row, now) {
    var hero = row ? renderHero(basicFromRow(row, now), now || new Date()) : '<section class="mzt-hero"><div class="mzt-sk mzt-sk--l"></div><div class="mzt-sk mzt-sk--xl"></div></section>';
    return hero +
      '<div class="mzt-sk-wrap" role="status" aria-live="polite"><span class="mzt-sr">Loading your trip details…</span>' +
      '<div class="mzt-card mzt-sk-card"><div class="mzt-sk mzt-sk--s"></div><div class="mzt-sk mzt-sk--row"></div><div class="mzt-sk mzt-sk--row"></div></div>' +
      '<div class="mzt-card mzt-sk-card"><div class="mzt-sk mzt-sk--s"></div><div class="mzt-sk mzt-sk--avatar"></div><div class="mzt-sk mzt-sk--row"></div></div>' +
      '<div class="mzt-card mzt-sk-card"><div class="mzt-sk mzt-sk--s"></div><div class="mzt-sk mzt-sk--row"></div></div></div>';
  }

  function renderError(msg, ctx) {
    ctx = ctx || {};
    return '<section class="mzt-card mzt-card--error" role="alert"><h3 class="mzt-h2">We couldn’t load the full details</h3>' +
      '<p class="mzt-sub">' + esc(msg || 'Please check your signal and try again.') + '</p>' +
      '<div class="mzt-acts"><button type="button" class="mzt-btn mzt-btn--primary" data-act="retry">Try again</button>' +
      (ctx.supportPhone ? '<a class="mzt-btn" href="tel:' + esc(ctx.supportPhone) + '">' + I.phone + 'Call us</a>' : '') + '</div></section>';
  }

  // ── controller ───────────────────────────────────────────────────────────
  var host = null, el = null, lastFocus = null, current = null, openRow = null, isOpen = false, state = { detail: null, busy: false };

  function init(h) { host = h || {}; }
  function ctx() {
    return {
      now: new Date(),
      passengerFirst: host.firstName ? host.firstName() : '',
      supportPhone: host.supportPhone || '',
      supportWa: host.supportWa || '',
      hasCalendar: !!host.addToCal, hasShare: !!host.shareRide, hasAgain: !!host.bookAgain,
    };
  }

  function ensureSheet() {
    if (el) return el;
    el = document.createElement('div');
    el.className = 'mzt-root';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'mzt-title');
    el.hidden = true;
    el.innerHTML = '<div class="mzt-scrim" data-act="close"></div><div class="mzt-sheet" tabindex="-1">' +
      '<header class="mzt-bar"><button type="button" class="mzt-back" data-act="close" aria-label="Back to my trips">' + I.back + '<span>Trips</span></button>' +
      '<span class="mzt-bar-ref mzt-mono" id="mzt-bar-ref"></span></header>' +
      '<div class="mzt-body" id="mzt-body"></div></div>';
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onKey);
    document.body.appendChild(el);
    return el;
  }
  function body() { return el.querySelector('#mzt-body'); }

  function setBody(html) { body().innerHTML = html; }

  function focusables() {
    return Array.prototype.slice.call(el.querySelectorAll('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])'))
      .filter(function (n) { return n.offsetParent !== null || n === document.activeElement; });
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); closeSheet(true); return; }
    if (e.key !== 'Tab') return;
    var f = focusables(); if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function open(row) {
    if (!row) return;
    ensureSheet();
    openRow = row;
    lastFocus = document.activeElement;
    el.querySelector('#mzt-bar-ref').textContent = row.ref ? String(row.ref).replace(/^DRV-|^MUA-/, '') : '';
    setBody(renderSkeleton(row));
    el.hidden = false; isOpen = true;
    document.documentElement.classList.add('mzt-lock');
    // Android back / swipe-back closes the sheet, not the app.
    try { history.pushState({ mzTrip: row.id }, '', location.pathname + location.search + '#trip'); } catch (_) { /* no-op */ }
    requestAnimationFrame(function () { if (!isOpen) return; el.classList.add('is-open'); el.querySelector('.mzt-sheet').focus({ preventScroll: true }); });
    load(row);
  }

  function load(row) {
    var seq = (current = {});
    state.busy = true;
    var done = function (detail, partialMsg) {
      if (current !== seq) return; // a newer open() superseded this
      state.busy = false; state.detail = detail;
      var c = ctx(); c.flash = state.flash; state.flash = null;
      var html = renderDetail(detail, c);
      if (partialMsg) html = html.replace(/(<section class="mzt-hero"[\s\S]*?<\/section>)/, '$1' + renderError(partialMsg, ctx()));
      setBody(html);
      if (c.flash) { var sh = el.querySelector('.mzt-sheet'); if (sh) sh.scrollTop = 0; }
    };
    Promise.resolve(host.call({ action: 'trip_detail', trip_id: row.id })).then(function (r) {
      if (r && r.trip && !r.error) {
        var trip = r.trip;
        // List rows carry masked_messaging beside contact_mode; trip_detail may lag.
        if (trip.masked_messaging == null && row.masked_messaging != null) trip.masked_messaging = row.masked_messaging;
        if (trip.contact_mode == null && row.contact_mode != null) trip.contact_mode = row.contact_mode;
        if (trip.driver && row.driver && trip.driver.masked_messaging == null && row.driver.masked_messaging != null) {
          trip.driver.masked_messaging = row.driver.masked_messaging;
        }
        return done(trip);
      }
      // Older deploy (unknown action falls through to `context`) or a server error → show what we have, honestly.
      if (r && r.error && /expired|reopen|link/i.test(r.error)) return done(basicFromRow(row), r.error);
      done(basicFromRow(row));
    }).catch(function () {
      if (current !== seq) return;
      state.busy = false;
      done(basicFromRow(row), 'We couldn’t reach Milez Ahead just now. This is the summary we have — please check your signal and try again for the full details.');
    });
  }

  function closeSheet(fromUi) {
    if (!el || el.hidden) return;
    isOpen = false;
    el.classList.remove('is-open');
    document.documentElement.classList.remove('mzt-lock');
    var hide = function () { el.hidden = true; };
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) hide(); else setTimeout(hide, 200);
    current = null;
    if (fromUi) { try { if (history.state && history.state.mzTrip) history.back(); } catch (_) { /* no-op */ } }
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (_) { /* no-op */ } }
  }

  function setPanel(html) {
    var p = el.querySelector('#mzt-panel'); if (!p) return null;
    p.hidden = !html; p.innerHTML = html || '';
    if (html) { var f = p.querySelector('input,select,button'); if (f) f.focus({ preventScroll: false }); p.scrollIntoView && p.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    return p;
  }

  function timeOptions(cur) {
    var out = cur ? '' : '<option value="">Choose a time…</option>', opts = [];
    for (var h = 0; h < 24; h++) for (var m = 0; m < 60; m += 15) opts.push(('0' + h).slice(-2) + ':' + ('0' + m).slice(-2));
    if (cur && opts.indexOf(cur) === -1) { opts.push(cur); opts.sort(); }
    opts.forEach(function (t) { out += '<option value="' + t + '"' + (t === cur ? ' selected' : '') + '>' + t + '</option>'; });
    return out;
  }

  function changeForm(d) {
    return '<form class="mzt-form" id="mzt-change" novalidate>' +
      '<h4 class="mzt-h2">Change your trip</h4>' +
      '<label class="mzt-lab" for="mzt-f-date">Date</label><input id="mzt-f-date" type="date" value="' + esc(d.trip_date) + '" required>' +
      '<label class="mzt-lab" for="mzt-f-time">Pick-up time (SAST)</label><select id="mzt-f-time">' + timeOptions(d.pickup_time || '') + '</select>' +
      '<label class="mzt-lab" for="mzt-f-pick">Pick-up address</label><input id="mzt-f-pick" value="' + esc(d.pickup_address || '') + '" autocomplete="street-address">' +
      '<label class="mzt-lab" for="mzt-f-drop">Drop-off address</label><input id="mzt-f-drop" value="' + esc(d.dropoff_address || '') + '" autocomplete="off">' +
      '<div class="mzt-msg" id="mzt-msg" role="alert" aria-live="assertive" hidden></div>' +
      '<div class="mzt-acts mzt-acts--split"><button type="submit" class="mzt-btn mzt-btn--primary" id="mzt-save">Save changes</button><button type="button" class="mzt-btn" data-act="panelclose">Keep as is</button></div>' +
      '<p class="mzt-sub">We will send your updated confirmation on WhatsApp.</p></form>';
  }
  function cancelPanel(d) {
    var c = d.cancellation;
    var warn = c.late_now
      ? '<p class="mzt-t mzt-tone--warn">Pick-up is within the hour. ' + esc(c.consequence) + '</p>'
      : '<p class="mzt-t">' + esc(c.summary) + '</p>';
    return '<div class="mzt-confirm" id="mzt-cancel"><h4 class="mzt-h2">Cancel this trip?</h4>' + warn +
      '<div class="mzt-msg" id="mzt-msg" role="alert" aria-live="assertive" hidden></div>' +
      '<div class="mzt-acts mzt-acts--split"><button type="button" class="mzt-btn mzt-btn--primary" data-act="panelclose">Keep my trip</button>' +
      '<button type="button" class="mzt-btn mzt-btn--danger" data-act="cancelgo" id="mzt-cancelgo">Yes, cancel trip</button></div></div>';
  }
  function showMsg(text) { var m = el.querySelector('#mzt-msg'); if (m) { m.textContent = text; m.hidden = !text; } }

  function afterChange(flash) {
    state.flash = flash || null;
    var p = host.onChanged ? Promise.resolve(host.onChanged()) : Promise.resolve();
    return p.catch(function () {}).then(function () {
      // the list row may have moved — re-read it so the sheet reflects the saved state
      var trips = (host.getTrips && host.getTrips()) || [];
      var fresh = trips.filter(function (t) { return t.id === (openRow && openRow.id); })[0] || openRow;
      openRow = fresh; load(fresh);
    });
  }

  function doAmend(d) {
    var btn = el.querySelector('#mzt-save'); if (!btn) return;
    var val = function (id) { var n = el.querySelector(id); return n ? n.value : ''; };
    btn.disabled = true; var was = btn.textContent; btn.textContent = 'Saving…'; showMsg('');
    Promise.resolve(host.call({ action: 'trip_amend', trip_id: d.id, trip_date: val('#mzt-f-date'), pickup_time: val('#mzt-f-time'), pickup_address: val('#mzt-f-pick'), dropoff_address: val('#mzt-f-drop') }))
      .then(function (r) {
        if (r && r.error) { btn.disabled = false; btn.textContent = was; showMsg(r.error); return; }
        afterChange(r && r.unchanged ? 'Nothing needed changing — your trip is as it was.' : 'Your trip has been updated. We are sending your new confirmation on WhatsApp.');
      })
      .catch(function () { btn.disabled = false; btn.textContent = was; showMsg('We couldn’t save that — please check your signal and try again.'); });
  }
  function doCancel(d) {
    var btn = el.querySelector('#mzt-cancelgo'); if (!btn) return;
    btn.disabled = true; var was = btn.textContent; btn.textContent = 'Cancelling…'; showMsg('');
    Promise.resolve(host.call({ action: 'trip_cancel', trip_id: d.id }))
      .then(function (r) {
        if (r && r.error) { btn.disabled = false; btn.textContent = was; showMsg(r.error); return; }
        afterChange('Your trip has been cancelled. A confirmation is on its way to your WhatsApp.');
      })
      .catch(function () { btn.disabled = false; btn.textContent = was; showMsg('We couldn’t cancel just now — please check your signal and try again, or call us.'); });
  }

  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-act]') : null; if (!t) return;
    var act = t.getAttribute('data-act'), d = state.detail;
    if (act === 'close') return closeSheet(true);
    if (act === 'retry') return openRow && (setBody(renderSkeleton(openRow)), load(openRow));
    if (!d) return;
    if (act === 'change') return setPanel(changeForm(d)), bindForm(d);
    if (act === 'cancel') return setPanel(cancelPanel(d));
    if (act === 'panelclose') return setPanel('');
    if (act === 'cancelgo') return doCancel(d);
    var idx = host.indexOf ? host.indexOf(d.id) : -1;
    if (act === 'calendar' && host.addToCal && idx > -1) return host.addToCal(idx);
    if (act === 'share' && host.shareRide && idx > -1) return host.shareRide(idx);
    if (act === 'again' && host.bookAgain && idx > -1) return host.bookAgain(idx);
    if (act === 'copyref') {
      var done = function () { var b = el.querySelector('.mzt-refbtn'); if (b) { b.classList.add('is-copied'); setTimeout(function () { b.classList.remove('is-copied'); }, 1400); } };
      try { navigator.clipboard.writeText(d.ref).then(done, done); } catch (_) { done(); }
    }
  }
  function bindForm(d) {
    var f = el.querySelector('#mzt-change'); if (!f) return;
    f.addEventListener('submit', function (ev) { ev.preventDefault(); doAmend(d); });
  }

  // Back / swipe-back while the sheet is open closes the sheet.
  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', function () { if (el && !el.hidden) closeSheet(false); });
  }

  return {
    init: init, open: open, close: function () { closeSheet(true); },
    // pure, for tests
    renderDetail: renderDetail, renderSkeleton: renderSkeleton, renderError: renderError, basicFromRow: basicFromRow,
    statusMeta: statusMeta, money: money, fmtDay: fmtDay, fmtClock: fmtClock, fmtStamp: fmtStamp, relativeDay: relativeDay,
    intlDigits: intlDigits, telHref: telHref, waHref: waHref, pickupInstant: pickupInstant, esc: esc, flightState: flightState,
  };
});
