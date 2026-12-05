/* Sidharth Samal — site interactions. No dependencies. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 1. Signal: a seeded "price" walk + a forecast cone ---------- */
  function drawSignal() {
    const fig = $('.signal');
    if (!fig) return;
    const W = 1200, H = 220, PAD = 22, N = 96, NOW = Math.round(N * 0.7);

    let seed = 20250121; // a fixed seed keeps the line identical on every visit
    const rnd = () => {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    // Random walk with drift, mild mean reversion and the odd shock
    const ys = [0];
    let v = 0;
    for (let i = 1; i <= NOW; i++) {
      const shock = rnd() < 0.06 ? (rnd() - 0.5) * 6 : 0;
      v = v * 0.55 + (rnd() - 0.47) * 2.2 + shock;
      ys.push(ys[i - 1] + v);
    }
    // Forecast: continue the recent trend, damped, with a widening band
    const k = 12;
    const slope = (ys[NOW] - ys[NOW - k]) / k;
    const fc = [ys[NOW]], hi = [ys[NOW]], lo = [ys[NOW]];
    for (let i = 1; i <= N - NOW; i++) {
      fc.push(fc[i - 1] + slope * Math.pow(0.97, i));
      const w = 1.1 * Math.sqrt(i) * 1.6;
      hi.push(fc[i] + w); lo.push(fc[i] - w);
    }

    const all = ys.concat(hi, lo);
    const min = Math.min(...all), max = Math.max(...all);
    const X = i => (i / N) * W;
    const Y = y => H - PAD - ((y - min) / (max - min || 1)) * (H - PAD * 2);
    const path = pts => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');

    const past = ys.map((y, i) => [X(i), Y(y)]);
    const fut = fc.map((y, i) => [X(NOW + i), Y(y)]);
    const up = hi.map((y, i) => [X(NOW + i), Y(y)]);
    const dn = lo.map((y, i) => [X(NOW + i), Y(y)]).reverse();

    $('.signal-past', fig).setAttribute('d', path(past));
    $('.signal-future', fig).setAttribute('d', path(fut));
    $('.signal-cone', fig).setAttribute('d', path(up.concat(dn)) + ' Z');
    const nowX = X(NOW);
    const line = $('.signal-now', fig);
    line.setAttribute('x1', nowX); line.setAttribute('x2', nowX);

    const pct = (NOW / N) * 100;
    fig.style.setProperty('--now', pct + '%');
    fig.style.setProperty('--dy', (Y(ys[NOW]) / H) * 100 + '%');
  }
  drawSignal();

  /* Start the intro once fonts are ready (or after a short timeout) */
  const start = () => root.classList.add('loaded');
  Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise(r => setTimeout(r, 900))])
    .then(() => requestAnimationFrame(start));

  /* ---------- 2. Header: shrink, hide-on-scroll, progress ---------- */
  const header = $('.header');
  const bar = $('.progress span');
  let lastY = scrollY, ticking = false;
  function onScroll() {
    const y = scrollY;
    const h = document.documentElement.scrollHeight - innerHeight;
    bar.style.setProperty('--p', h > 0 ? (y / h).toFixed(4) : 0);
    header.classList.toggle('scrolled', y > 10);
    if (!document.body.classList.contains('menu-open')) {
      header.classList.toggle('hide', y > lastY && y > innerHeight * 0.6);
    }
    lastY = y; ticking = false;
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* ---------- 3. Active section -> nav indicator + menu ---------- */
  const navLinks = $$('.nav a');
  const menuLinks = $$('.menu a');
  const ind = $('.nav-ind');
  function moveInd(a) {
    if (!a) { ind.style.opacity = 0; return; }
    ind.style.opacity = 1;
    ind.style.width = a.offsetWidth - 26 + 'px';
    ind.style.transform = `translateX(${a.offsetLeft + 13}px)`;
  }
  function setActive(id) {
    const href = '#' + id;
    navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === href));
    menuLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === href));
    moveInd(navLinks.find(a => a.getAttribute('href') === href));
  }
  const sections = $$('main section[id]');
  const spy = new IntersectionObserver(es => {
    es.forEach(e => { if (e.isIntersecting) setActive(e.target.id); });
  }, { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach(s => spy.observe(s));
  navLinks.forEach(a => {
    a.addEventListener('mouseenter', () => moveInd(a));
  });
  $('.nav').addEventListener('mouseleave', () => moveInd($('.nav a.active')));
  addEventListener('resize', () => moveInd($('.nav a.active')));

  /* ---------- 4. Overlay menu with circular reveal ---------- */
  const menu = $('#menu');
  const btn = $('.menu-btn');
  const main = $('#main');
  menuLinks.forEach((a, i) => a.style.setProperty('--i', i));
  function setMenu(open) {
    const r = btn.getBoundingClientRect();
    menu.style.setProperty('--mx', r.left + r.width / 2 + 'px');
    menu.style.setProperty('--my', r.top + r.height / 2 + 'px');
    menu.classList.toggle('open', open);
    menu.setAttribute('aria-hidden', !open);
    btn.setAttribute('aria-expanded', open);
    document.body.classList.toggle('menu-open', open);
    main.inert = open;
    if (open) setTimeout(() => (menu.querySelector('a.active') || menuLinks[0]).focus({ preventScroll: true }), 400);
  }
  btn.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  menuLinks.forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.classList.contains('open')) { setMenu(false); btn.focus(); }
  });
  addEventListener('resize', () => { if (innerWidth > 960 && menu.classList.contains('open')) setMenu(false); });

  /* ---------- 5. Reveal on scroll with sibling stagger ---------- */
  $$('.areas, .timeline, .tblock').forEach(g =>
    $$('.reveal', g).forEach((el, i) => el.style.setProperty('--d', i)));
  const io = new IntersectionObserver(es => {
    es.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  $$('.reveal, .sec-head').forEach(el => io.observe(el));

  /* ---------- 6. Count-up metrics ---------- */
  const counts = $$('.count');
  const cio = new IntersectionObserver(es => {
    es.forEach(e => {
      if (!e.isIntersecting) return;
      cio.unobserve(e.target);
      const el = e.target, to = +el.dataset.to;
      if (reduce) return;
      const dur = 1400 + to * 2;
      let t0 = null; // start the clock at the first frame's timestamp so progress is never negative
      const step = t => {
        if (t0 === null) t0 = t;
        const p = Math.min(1, (t - t0) / dur);
        el.textContent = Math.round(to * (1 - Math.pow(1 - p, 4)));
        if (p < 1) requestAnimationFrame(step);
      };
      el.textContent = '0';
      requestAnimationFrame(step);
    });
  }, { threshold: 0.6 });
  counts.forEach(c => cio.observe(c));

  /* ---------- 7. Publication filters ---------- */
  const tabs = $$('.filters button');
  const find = $('.filter-ind');
  const pubs = $$('.pub');
  const placeFilter = b => {
    find.style.width = b.offsetWidth + 'px';
    find.style.transform = `translateX(${b.offsetLeft}px)`;
  };
  tabs.forEach(b => b.addEventListener('click', () => {
    tabs.forEach(t => t.setAttribute('aria-selected', t === b));
    placeFilter(b);
    const f = b.dataset.filter;
    pubs.forEach(p => p.classList.add('is-out'));
    setTimeout(() => {
      pubs.forEach(p => {
        const show = f === 'all' || p.dataset.type === f;
        p.hidden = !show;
        if (show) requestAnimationFrame(() => requestAnimationFrame(() => p.classList.remove('is-out')));
      });
    }, reduce ? 0 : 260);
  }));
  const placeActive = () => placeFilter($('.filters [aria-selected="true"]'));
  placeActive();
  addEventListener('resize', placeActive);
  document.fonts && document.fonts.ready.then(() => { placeActive(); moveInd($('.nav a.active')); });

  /* ---------- 8. Theme toggle with circular view transition ---------- */
  const themeBtn = $('.theme');
  const metaColors = $$('meta[name="theme-color"]');
  function applyTheme(t) {
    root.dataset.theme = t;
    localStorage.setItem('theme', t);
    metaColors.forEach(m => m.setAttribute('content', t === 'dark' ? '#0F1012' : '#F4F2ED'));
  }
  themeBtn.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    if (!document.startViewTransition || reduce) return applyTheme(next);
    const r = themeBtn.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(() => applyTheme(next)).ready.then(() => {
      root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${rad}px at ${x}px ${y}px)`] },
        { duration: 700, easing: 'cubic-bezier(.76,0,.24,1)', pseudoElement: '::view-transition-new(root)' }
      );
    });
  });

  /* ---------- 9. Copy obfuscated email ---------- */
  const copy = $('.copy');
  copy.addEventListener('click', async () => {
    const addr = copy.dataset.u + '@' + copy.dataset.d;
    try { await navigator.clipboard.writeText(addr); }
    catch { location.href = 'mailto:' + addr; return; }
    copy.classList.add('done');
    setTimeout(() => copy.classList.remove('done'), 1800);
  });

  $('#yr').textContent = new Date().getFullYear();
})();
