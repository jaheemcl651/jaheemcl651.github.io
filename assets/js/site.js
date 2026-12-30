/* CLQ Technologies site script (v2). Settings come from window.CLQ, which the
   build writes into every page from _src/site.config.json. */
(function () {
  'use strict';
  var CLQ = window.CLQ || {};
  var dl = window.dataLayer = window.dataLayer || [];
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function track(event, data) { var o = { event: event }; for (var k in data) o[k] = data[k]; dl.push(o); }
  window.CLQtrack = track;

  /* ---- header: hairline once scrolled ---- */
  var header = document.getElementById('siteHeader');
  if (header) {
    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }

  /* ---- mobile menu ---- */
  var toggle = document.getElementById('navToggle');
  var links = document.getElementById('navLinks');
  if (toggle && links) {
    toggle.addEventListener('click', function () {
      var open = links.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open);
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    links.addEventListener('click', function (e) {
      if (e.target.closest('a')) { links.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }
    });
  }

  /* ---- click tracking: any element with data-track ---- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-track]');
    if (el) track(el.getAttribute('data-track'), { link_text: (el.textContent || '').trim().slice(0, 60), page: location.pathname });
  });

  /* ---- remember where the visitor came from (ads, email, GBP) ---- */
  var params = new URLSearchParams(location.search);
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'gclid'].forEach(function (k) {
    if (params.get(k)) try { sessionStorage.setItem(k, params.get(k)); } catch (e) {}
  });
  window.CLQattribution = function () {
    var a = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'gclid'].forEach(function (k) {
      try { var v = sessionStorage.getItem(k); if (v) a[k] = v; } catch (e) {}
    });
    a.referrer = document.referrer || '';
    return a;
  };

  /* ---- send a lead. Returns a promise. ---- */
  window.CLQsend = function (payload) {
    if (!CLQ.leadEndpoint) {
      console.warn('CLQ: lead_endpoint is empty in _src/site.config.json. Payload:', payload);
      return Promise.reject(new Error('no-endpoint'));
    }
    return fetch(CLQ.leadEndpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), keepalive: true
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r; });
  };

  /* ---- start widget: validate ZIP before leaving the page ---- */
  document.querySelectorAll('[data-start]').forEach(function (form) {
    var zip = form.querySelector('input[name="zip"]');
    zip.addEventListener('input', function () { zip.value = zip.value.replace(/\D/g, '').slice(0, 5); zip.parentNode.classList.remove('is-bad'); });
    form.addEventListener('submit', function (e) {
      if (zip.value && zip.value.length !== 5) { e.preventDefault(); zip.parentNode.classList.add('is-bad'); zip.focus(); return; }
      if (!zip.value) zip.disabled = true;           // keep the URL clean
      var t = form.querySelector('input[name="type"]:checked');
      track('check_start', { office_type: t ? t.value : '', page: location.pathname });
      setTimeout(function () { zip.disabled = false; }, 0);
    });
  });

  /* ---- reveal on scroll ---- */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); ro.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: .08 });
    reveals.forEach(function (el) { ro.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---- hero monitor: scan, show findings, then show the after-CLQ state ---- */
  var mon = document.querySelector('[data-monitor]');
  if (mon && !reduce) {
    var rows = [].slice.call(mon.querySelectorAll('.mon-rows li'));
    var ring = mon.querySelector('[data-ring]');
    var scoreEl = mon.querySelector('[data-score]');
    var bandEl = mon.querySelector('[data-band]');
    var statusEl = mon.querySelector('[data-mon-status]');
    var footEl = mon.querySelector('[data-mon-foot]');
    var C = 326.7, timers = [], running = false;
    var later = function (fn, ms) { timers.push(setTimeout(fn, ms)); };
    var setRing = function (v) { ring.style.strokeDashoffset = (C - C * v / 100).toFixed(1); };
    var countTo = function (to, ms) {
      var from = parseInt(scoreEl.textContent, 10) || 0, t0 = performance.now();
      (function step(t) {
        var p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3);
        scoreEl.textContent = Math.round(from + (to - from) * e);
        if (p < 1 && running) requestAnimationFrame(step);
      })(t0);
    };
    var setRow = function (li, state, text) {
      li.className = 'is-' + state;
      li.querySelector('.mr-v').textContent = text;
    };
    var cycle = function () {
      mon.classList.remove('is-after');
      statusEl.textContent = 'Scanning';
      bandEl.textContent = 'Checking';
      footEl.textContent = 'Walking the office, room by room…';
      scoreEl.textContent = '0'; setRing(0);
      rows.forEach(function (li) { setRow(li, 'scan', 'Checking…'); });
      rows.forEach(function (li, i) {
        later(function () { setRow(li, li.getAttribute('data-b'), li.querySelector('.mr-v').getAttribute('data-tb')); }, 600 + i * 420);
      });
      later(function () {
        statusEl.textContent = 'Report ready'; bandEl.textContent = 'At risk';
        footEl.textContent = '4 urgent findings. Every one has a fix and a price.';
        setRing(38); countTo(38, 1200);
      }, 600 + rows.length * 420);
      later(function () {
        mon.classList.add('is-after');
        statusEl.textContent = 'After CLQ';
        footEl.textContent = 'Every fix done. No office is ever 100, so we keep watching.';
        rows.forEach(function (li, i) {
          later(function () { setRow(li, 'green', li.querySelector('.mr-v').getAttribute('data-ta')); }, i * 260);
        });
        later(function () { bandEl.textContent = 'Protected'; setRing(94); countTo(94, 1400); }, 400);
      }, 600 + rows.length * 420 + 3400);
      later(cycle, 600 + rows.length * 420 + 3400 + 5200);
    };
    var start = function () { if (!running) { running = true; cycle(); } };
    var stop = function () { running = false; timers.forEach(clearTimeout); timers = []; };
    var inView = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { inView = en[0].isIntersecting; inView && !document.hidden ? start() : stop(); }, { threshold: .25 }).observe(mon);
    } else start();
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : inView && start(); });
  }

  /* ---- "a bad day" tabs ---- */
  document.querySelectorAll('[data-tabs]').forEach(function (wrap) {
    var tabs = [].slice.call(wrap.querySelectorAll('[role="tab"]'));
    var ind = wrap.querySelector('.day-ind');
    var place = function (btn) { if (ind) { ind.style.width = btn.offsetWidth + 'px'; ind.style.transform = 'translateX(' + btn.offsetLeft + 'px)'; } };
    var show = function (n, user) {
      tabs.forEach(function (t, i) { t.setAttribute('aria-selected', i === n); t.tabIndex = i === n ? 0 : -1; });
      wrap.querySelectorAll('[data-panel]').forEach(function (p) { p.classList.toggle('is-on', +p.getAttribute('data-panel') === n); });
      wrap.querySelectorAll('[data-sum]').forEach(function (p) { p.classList.toggle('is-on', +p.getAttribute('data-sum') === n); });
      place(tabs[n]);
      if (user) track('day_tab', { tab: n });
    };
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { show(i, true); });
      t.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { var n = (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length; show(n, true); tabs[n].focus(); }
      });
    });
    window.addEventListener('resize', function () { place(tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0]); });
    show(0);
  });

  /* ---- gallery arrows ---- */
  document.querySelectorAll('[data-gal]').forEach(function (nav) {
    var g = document.getElementById(nav.getAttribute('data-gal'));
    nav.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () { g.scrollBy({ left: (b.value === 'next' ? 1 : -1) * 340, behavior: reduce ? 'auto' : 'smooth' }); });
    });
  });

  /* ---- mobile sticky bar: show after the first screen ---- */
  var bar = document.getElementById('stickyBar');
  if (bar) {
    var tick = function () { bar.classList.toggle('show', window.scrollY > window.innerHeight * .75); };
    window.addEventListener('scroll', tick, { passive: true }); tick();
  }

  /* ---- thank-you page: first name ---- */
  var fn = document.querySelector('[data-first-name]');
  if (fn) try { var n = sessionStorage.getItem('clq_first_name'); if (n) fn.textContent = ', ' + n; } catch (e) {}
})();
