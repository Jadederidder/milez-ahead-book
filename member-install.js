/* Milez Ahead — "Save the app" install prompt (Phase 3).
   Shared by home.html + profile.html + track.html. A PWA can't be installed from
   a plain link, and an in-app browser (WhatsApp / Instagram / Messenger) can't
   install one at all — so this is the reliable home for the prompt. Platform-aware
   and self-contained (injects its own styles, references member-tokens.css vars).

   Two surfaces, one engine:
   • A floating banner that AUTO-shows (dismissible 30 days, hides when installed) —
     best-effort, non-nagging.
   • window.MzInstall.trigger() — a PERMANENT, user-initiated entry (the Account
     "Save the app" row). Always responds: fires the native prompt where it exists,
     otherwise shows the right manual guidance, and IGNORES the 30-day dismissal
     because the member explicitly asked. This is the dependable path when the
     floating banner has been dismissed or an in-app browser suppressed it. */
(function () {
  'use strict';

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;
  }

  var ua = navigator.userAgent || '';
  var isIOS = /iphone|ipad|ipod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPadOS
  var isAndroid = /android/i.test(ua);
  // WhatsApp's newer in-app browser DROPS the "WhatsApp" token from its UA, so name
  // matching alone misses it (the member then gets the wrong "tap ⋮ → Add to Home
  // screen" guidance, which only works in real Chrome). Detect the Android WebView
  // markers it DOES carry: the "; wv)" platform token and the "Version/x Chrome/"
  // pair that WebViews emit but Chrome/Samsung Internet do not.
  var isAndroidWebView = isAndroid && (/;\s*wv\)/i.test(ua) || /\sVersion\/[\d.]+\s+Chrome\//i.test(ua));
  // An in-app browser / WebView can't install a PWA — the member must hop to Chrome/Safari.
  var inApp = /(WhatsApp|Instagram|FBAN|FBAV|FB_IAB|Messenger|Line\/|GSA\/)/i.test(ua) || isAndroidWebView;

  var deferredPrompt = null;

  // Android / desktop Chromium: capture the real install prompt for later use.
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    if (!window.MZ_NO_AUTOBANNER && !dismissedRecently()) show('button');
  });

  window.addEventListener('appinstalled', dismiss);

  function dismissedRecently() {
    try {
      var d = localStorage.getItem('mz_install_dismissed');
      return !!(d && Date.now() - Number(d) < 30 * 24 * 3600 * 1000);
    } catch (e) { return false; }
  }
  function dismiss() {
    try { localStorage.setItem('mz_install_dismissed', String(Date.now())); } catch (e) {}
    var el = document.getElementById('mzInstall');
    if (el) el.remove();
  }

  // The member's secure, token-carrying link — for the hop out of an in-app browser
  // into Chrome/Safari where a PWA can actually be installed. The token rides in the
  // fragment (profile.html keeps it there inside an in-app browser and reads it on
  // arrival), so pasting this into a real browser lands the member signed in — the
  // reliable escape from the WhatsApp install dead-loop.
  function mzLink() {
    var tok = '';
    try { tok = localStorage.getItem('mz_s') || ''; } catch (e) {}
    var base = location.origin + location.pathname;
    return tok ? base + '#s=' + encodeURIComponent(tok) : location.href;
  }
  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      document.execCommand('copy'); ta.remove();
      if (done) done();
    } catch (e) {}
  }

  function injectStyle() {
    if (document.getElementById('mzInstallCSS')) return;
    var s = document.createElement('style');
    s.id = 'mzInstallCSS';
    s.textContent =
      'body:has(.navbar) #mzInstall{bottom:calc(76px + env(safe-area-inset-bottom,0px))}' +
      '#mzInstall{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:60;max-width:496px;margin:0 auto;' +
      'display:flex;align-items:center;gap:11px;background:#fff;border:1px solid rgba(23,37,70,.08);' +
      'border-radius:16px;padding:12px 14px;box-shadow:0 12px 32px rgba(23,37,70,.18);' +
      'font-family:var(--mz-font-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif);' +
      'animation:mziUp .4s cubic-bezier(.2,.7,.2,1)}' +
      '@keyframes mziUp{from{transform:translateY(20px);opacity:0}to{transform:translateY(0);opacity:1}}' +
      '#mzInstall .mzi-ic{font-size:22px;line-height:1;flex:0 0 auto}' +
      '#mzInstall .mzi-tx{flex:1;min-width:0;font-size:12.5px;line-height:1.38;color:#141E32}' +
      '#mzInstall .mzi-tx b{font-weight:700}' +
      '#mzInstall #mzInstallGo,#mzInstall #mzInstallCopy{flex:0 0 auto;background:var(--mz-pop-grad,linear-gradient(135deg,#0ED8C6,#06AEA0));' +
      'color:var(--mz-pop-ink,#06352F);font-weight:800;border:none;border-radius:11px;padding:9px 15px;' +
      'font-size:13px;cursor:pointer;white-space:nowrap}' +
      '#mzInstall .mzi-x{flex:0 0 auto;background:none;border:none;font-size:22px;line-height:1;' +
      'color:#9aa3b2;cursor:pointer;padding:0 2px;align-self:flex-start}' +
      '@media print{#mzInstall{display:none!important}}';
    document.head.appendChild(s);
  }

  // mode: 'button' | 'ios' | 'androidWa' | 'androidChrome' | 'generic'
  function show(mode, forced) {
    var existing = document.getElementById('mzInstall');
    if (existing) { if (!forced) return; existing.remove(); }
    if (!document.body) { document.addEventListener('DOMContentLoaded', function () { show(mode, forced); }); return; }
    injectStyle();

    var msg = '', action = '';
    if (mode === 'button') {
      msg = 'Save the <b>Milez</b> app for one-tap trips.';
      action = '<button id="mzInstallGo" type="button">Install app</button>';
    } else if (mode === 'ios') {
      if (inApp) {
        msg = 'To save the app, open this in <b>Safari</b> first — tap <b>•••</b> → <b>Open in Safari</b>, then Share&nbsp;⬆ → <b>Add&nbsp;to&nbsp;Home&nbsp;Screen</b>.';
        action = '<button id="mzInstallCopy" type="button">Copy my link</button>';
      } else {
        msg = 'Save the <b>Milez</b> app: tap Share&nbsp;⬆ → <b>Add&nbsp;to&nbsp;Home&nbsp;Screen</b>.';
      }
    } else if (mode === 'androidWa') {
      msg = 'To save the app, open this in <b>Chrome</b> first — tap <b>⋮</b> → <b>Open in Chrome</b>, then <b>Add&nbsp;to&nbsp;Home&nbsp;screen</b>.';
      action = '<button id="mzInstallCopy" type="button">Copy my link</button>';
    } else if (mode === 'androidChrome') {
      msg = 'Save the <b>Milez</b> app: tap <b>⋮</b> (top-right) → <b>Add&nbsp;to&nbsp;Home&nbsp;screen</b>.';
    } else { // generic / desktop
      msg = 'Save the <b>Milez</b> app from your browser menu → <b>Install</b> / <b>Add&nbsp;to&nbsp;Home&nbsp;screen</b>.';
      action = '<button id="mzInstallCopy" type="button">Copy my link</button>';
    }

    var bar = document.createElement('div');
    bar.id = 'mzInstall';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Save the Milez app');
    bar.innerHTML =
      '<div class="mzi-ic" aria-hidden="true">📲</div>' +
      '<div class="mzi-tx">' + msg + '</div>' +
      action +
      '<button class="mzi-x" type="button" aria-label="Dismiss">&times;</button>';
    document.body.appendChild(bar);

    bar.querySelector('.mzi-x').addEventListener('click', dismiss);
    var go = document.getElementById('mzInstallGo');
    if (go) {
      go.addEventListener('click', function () {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function () { deferredPrompt = null; dismiss(); });
      });
    }
    var cp = document.getElementById('mzInstallCopy');
    if (cp) {
      cp.addEventListener('click', function () {
        var link = mzLink();
        var done = function () { cp.textContent = '✓ Link copied'; };
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(link).then(done, function () { fallbackCopy(link, done); });
          } else { fallbackCopy(link, done); }
        } catch (e) { fallbackCopy(link, done); }
      });
    }
  }

  // Pick the right manual-guidance mode for this device.
  function guidanceMode() {
    if (isIOS) return 'ios';
    if (isAndroid) return inApp ? 'androidWa' : 'androidChrome';
    return 'generic';
  }

  // ── Public API ────────────────────────────────────────────────────────────
  // The permanent Account entry calls trigger(): it ALWAYS responds, bypassing the
  // 30-day dismissal, because the member explicitly asked to save the app.
  window.MzInstall = {
    isStandalone: isStandalone,
    canPrompt: function () { return !!deferredPrompt; },
    trigger: function () {
      if (isStandalone()) {
        if (window.mzToast) window.mzToast('The Milez app is already on your home screen ✓', 'ok');
        return 'installed';
      }
      if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function () { deferredPrompt = null; dismiss(); });
        return 'prompt';
      }
      show(guidanceMode(), true); // forced — shows even after a prior dismissal
      return 'guidance';
    }
  };

  // ── Auto banner (best-effort, non-nagging) ─────────────────────────────────
  if (isStandalone()) return;          // already installed — API stays live, no banner
  if (window.MZ_NO_AUTOBANNER) return; // host page owns its own install affordance (home card)
  if (dismissedRecently()) return;     // respect a recent dismissal for the AUTO banner

  if (isIOS) {
    setTimeout(function () { show('ios'); }, 1200);
  } else if (inApp && isAndroid) {
    setTimeout(function () { if (!document.getElementById('mzInstall')) show('androidWa'); }, 1500);
  }
  // Android/desktop Chrome: the beforeinstallprompt handler above shows 'button'.
})();
