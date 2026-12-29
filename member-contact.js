/* ============================================================================
   Milez Ahead — driver contact routing for customer surfaces.

   Call always dials the driver's own number.
   Message: when masked_messaging === true, open the Milez Ahead WhatsApp relay
   with the trip ref (prefill `Re {REF} — `). Otherwise keep today's direct
   driver WhatsApp. false / absent leaves today's behaviour unchanged so N&A
   drivers the relay cannot reach, and deploys before the backend flag, stay
   as they are.

   Accepts the flag on the trip, the track payload, or the driver object.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MemberContact = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RELAY_NUM = '27799722798';
  var RELAY_WA = 'https://wa.me/' + RELAY_NUM;

  function digits(s) { return String(s || '').replace(/\D/g, ''); }

  /** South African number → international digits for wa.me (0821234567 → 27821234567). */
  function intlDigits(phone) {
    var d = digits(phone);
    if (!d) return '';
    if (d.charAt(0) === '0') return '27' + d.slice(1);
    return d;
  }

  /** wa.me link to a driver's own WhatsApp — digits only, SA leading 0 → 27. */
  function waDriver(phone, text) {
    var d = intlDigits(phone);
    if (!d) return '';
    return 'https://wa.me/' + d + (text ? '?text=' + encodeURIComponent(text) : '');
  }

  function relayPrefill(ref) {
    return 'Re ' + (ref || 'my trip') + ' — ';
  }

  /** Milez Ahead WhatsApp relay, trip-tagged so the webhook can route it. */
  function relayHref(ref) {
    return RELAY_WA + '?text=' + encodeURIComponent(relayPrefill(ref));
  }

  function flagTrue(v) { return v === true; }

  /**
   * True only when the backend has explicitly set masked_messaging.
   * Looks at the trip / track payload, then the nested driver, then extra sources
   * (live poll, list row) so a lagging feed cannot drop the flag.
   */
  function isMasked() {
    for (var i = 0; i < arguments.length; i++) {
      var src = arguments[i];
      if (!src || typeof src !== 'object') continue;
      if (flagTrue(src.masked_messaging)) return true;
      if (src.driver && flagTrue(src.driver.masked_messaging)) return true;
    }
    return false;
  }

  /**
   * Href for a "Message driver" / WhatsApp action.
   * masked → Milez relay (never the driver's WhatsApp).
   * otherwise → today's direct driver WhatsApp (optional prefill kept for trip details).
   */
  function messageHref(opts) {
    opts = opts || {};
    if (opts.masked) return relayHref(opts.ref);
    return waDriver(opts.phone, opts.text);
  }

  return {
    RELAY_NUM: RELAY_NUM,
    RELAY_WA: RELAY_WA,
    intlDigits: intlDigits,
    waDriver: waDriver,
    relayPrefill: relayPrefill,
    relayHref: relayHref,
    isMasked: isMasked,
    messageHref: messageHref,
  };
});
