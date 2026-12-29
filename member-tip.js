/* ============================================================================
   Milez Ahead — customer tip checkout contract (project-help-drive).

   Single place the PWA talks to tip-init / track tip state / the paid.html
   return. Missing fields degrade to "no tip recorded" so an older backend
   keeps working.

   POST tip-init {token, amount}
     200 {ok:true, authorization_url, tip:{state:'in_progress', amount}}
     409 {error:'tip already paid', tip:{state:'paid', amount}}
     409 {error:'tip payment already in progress', tip:{state:'in_progress', amount}}
   GET track adds tip:{state:'none'|'in_progress'|'paid', amount}
   Return URL: paid.html?t=<token>&kind=tip
   'paid' means the card was captured.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MemberTip = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BOOK = 'https://book.milezahead.co.za';
  var STATES = { none: 1, in_progress: 1, paid: 1 };

  function money(n) {
    var v = Math.round(Number(n) || 0);
    return v > 0 ? v : 0;
  }

  /** Read tip state from a track or tip-init payload. Absent → none. */
  function readTip(src) {
    var t = src && src.tip;
    if (!t || typeof t !== 'object') return { state: 'none', amount: null };
    var state = STATES[t.state] ? t.state : 'none';
    if (state === 'none') return { state: 'none', amount: null };
    var amount = t.amount == null || t.amount === '' ? null : money(t.amount);
    return { state: state, amount: amount || null };
  }

  function isTipReturn(search) {
    var q = search;
    if (typeof search === 'string') q = new URLSearchParams(search.charAt(0) === '?' ? search.slice(1) : search);
    if (!q || typeof q.get !== 'function') return false;
    return String(q.get('kind') || '').toLowerCase() === 'tip';
  }

  function returnUrl(token) {
    return BOOK + '/paid.html?t=' + encodeURIComponent(token || '') + '&kind=tip';
  }

  function trackUrl(token) {
    return BOOK + '/track.html?token=' + encodeURIComponent(token || '');
  }

  function payLabel(amount) {
    var v = money(amount);
    return v > 0 ? 'Pay R' + v + ' tip' : 'Submit rating';
  }

  function firstName(name) {
    var n = String(name || '').trim().split(/\s+/)[0];
    return n || 'your driver';
  }

  /**
   * Normalise a tip-init HTTP response. Older deploys omit `tip` and 409s;
   * those still succeed when ok + authorization_url are present.
   */
  function parseInit(status, body) {
    body = body || {};
    var tip = readTip(body);
    var err = String(body.error || '');
    if (tip.state === 'paid' || (status === 409 && /already paid/i.test(err))) {
      return { kind: 'paid', tip: { state: 'paid', amount: tip.amount }, url: '' };
    }
    if (body.ok && body.authorization_url) {
      return {
        kind: 'checkout',
        url: String(body.authorization_url),
        tip: tip.state === 'none' ? { state: 'in_progress', amount: tip.amount } : tip,
      };
    }
    if (tip.state === 'in_progress' || (status === 409 && /in progress/i.test(err))) {
      return { kind: 'in_progress', tip: { state: 'in_progress', amount: tip.amount }, url: body.authorization_url ? String(body.authorization_url) : '' };
    }
    return { kind: 'error', tip: tip, url: '', error: err || 'could not start checkout' };
  }

  function isWhatsAppAndroid(ua) {
    ua = String(ua || '');
    if (!/android/i.test(ua)) return false;
    if (/WhatsApp/i.test(ua)) return true;
    // Newer WhatsApp WebViews drop the WhatsApp token; same markers as the install prompt.
    return /;\s*wv\)/i.test(ua) || /\sVersion\/[\d.]+\s+Chrome\//i.test(ua);
  }

  /** Android intent that opens the Paystack URL in Chrome, with the https URL as fallback. */
  function chromeIntent(url) {
    var href = String(url || '');
    var stripped = href.replace(/^https?:\/\//i, '');
    return 'intent://' + stripped + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(href) + ';end';
  }

  function storageKey(token) { return 'mz_tip_' + String(token || ''); }

  function loadLocal(token, store) {
    store = store || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store || !token) return null;
    try {
      var raw = store.getItem(storageKey(token));
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  /** Reuse a saved Paystack URL only when it was opened for this same amount. */
  function savedCheckoutUrl(local, amount) {
    if (!local || !local.checkoutUrl) return '';
    if (money(local.amount) !== money(amount)) return '';
    return String(local.checkoutUrl);
  }

  function saveLocal(token, patch, store) {
    store = store || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store || !token) return null;
    var cur = loadLocal(token, store) || {};
    var next = {
      ratingSaved: !!(patch.ratingSaved != null ? patch.ratingSaved : cur.ratingSaved),
      rating: patch.rating != null ? patch.rating : (cur.rating || 0),
      amount: patch.amount != null ? money(patch.amount) : (cur.amount || 0),
      comment: patch.comment != null ? String(patch.comment) : (cur.comment || ''),
      checkoutUrl: patch.checkoutUrl != null ? String(patch.checkoutUrl) : (cur.checkoutUrl || ''),
    };
    try { store.setItem(storageKey(token), JSON.stringify(next)); } catch (e) {}
    return next;
  }

  return {
    BOOK: BOOK,
    readTip: readTip,
    isTipReturn: isTipReturn,
    returnUrl: returnUrl,
    trackUrl: trackUrl,
    payLabel: payLabel,
    firstName: firstName,
    parseInit: parseInit,
    isWhatsAppAndroid: isWhatsAppAndroid,
    chromeIntent: chromeIntent,
    loadLocal: loadLocal,
    saveLocal: saveLocal,
    savedCheckoutUrl: savedCheckoutUrl,
    money: money,
  };
});
