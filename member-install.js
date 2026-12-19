/* Milez Ahead — "Save the app" install banner (Phase 3).
   Shared by profile.html + track.html. A PWA can't be installed from a plain
   link, and the WhatsApp in-app browser can't install one at all — so this is
   the reliable home for the prompt. Platform-aware, dismissible (30 days),
   and it hides itself once the app is already installed. Self-contained:
   injects its own styles, references member-tokens.css vars where present. */
(function () {
  'use strict';

  // Already installed (opened from the home screen)? Nothing to offer.
  var standalone =
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;
  if (standalone) return;

  // Respect a recent dismissal.
  try {
    var d = localStorage.getItem('mz_install_dismissed');
    if (d && Date.now() - Number(d) < 30 * 24 * 3600 * 1000) return;
  } catch (e) {}

  var ua = navigator.userAgent || '';
  var isIOS = /iphone|ipad|ipod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPadOS
  var isAndroid = /android/i.test(ua);
  var inWhatsApp = /WhatsApp/i.test(ua);

  var deferredPrompt = null;

  // Android / desktop Chromium: capture the real install prompt.
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    show('button');
  });

  // Prompt never fires on iOS, and often not inside the Android WhatsApp
  // browser — show the right manual guidance after the page settles.
  if (isIOS) {
    setTimeout(function () { show('ios'); }, 1200);
  } else if (inWhatsApp && isAndroid) {
    setTimeout(function () { if (!document.getElementById('mzInstall')) show('androidWa'); }, 1500);
  }

  // Tidy up if it does get installed while open.
  window.addEventListener('appinstalled', dismiss);

  function dismiss() {
    try { localStorage.setItem('mz_install_dismissed', String(Date.now())); } catch (e) {}
    var el = document.getElementById('mzInstall');
    if (el) el.remove();
  }

  // The member's secure link, token-carrying, for the hop out of an in-app browser
  // into Chrome/Safari where a PWA can actually be installed. The token lives in
  // the fragment (profile.html keeps it there while in an in-app browser and reads
  // it on arrival), so pasting this into a real browser lands the member signed in
  // — the reliable escape from the WhatsApp install dead-loop.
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

  function show(mode) {
    if (document.getElementById('mzInstall')) return;
    if (!document.body) { document.addEventListener('DOMContentLoaded', function () { show(mode); }); return; }
    injectStyle();

    var msg = '', action = '';
    if (mode === 'button') {
      msg = 'Save the <b>Milez</b> app for one-tap trips.';
      action = '<button id="mzInstallGo" type="button">Install app</button>';
    } else if (mode === 'ios') {
      if (inWhatsApp) {
        msg = 'To save the app, open this in <b>Safari</b> first — tap <b>•••</b> → <b>Open in Safari</b>, then Share&nbsp;⬆ → <b>Add&nbsp;to&nbsp;Home&nbsp;Screen</b>.';
        action = '<button id="mzInstallCopy" type="button">Copy my link</button>';
      } else {
        msg = 'Save the <b>Milez</b> app: tap Share&nbsp;⬆ → <b>Add&nbsp;to&nbsp;Home&nbsp;Screen</b>.';
      }
    } else if (mode === 'androidWa') {
      msg = 'To save the app, open this in <b>Chrome</b> first — tap <b>⋮</b> → <b>Open in Chrome</b>, then <b>Add&nbsp;to&nbsp;Home&nbsp;screen</b>.';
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
})();
