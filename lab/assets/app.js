/* sidharth_samal.ipynb · notebook runtime (no dependencies) */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cssVar = n => getComputedStyle(root).getPropertyValue(n).trim();

  /* ---------------- toast ---------------- */
  const toastEl = $('.toast');
  let toastT;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  /* =========================================================
     1. Enhance code cells: card header, toolbar, foldable output
     ========================================================= */
  const cells = $$('.cell');
  const codeCells = cells.filter(c => c.classList.contains('code') && !c.classList.contains('last'));
  cells.filter(c => c.classList.contains('code')).forEach(c => {
    const src = $('.src', c);
    const box = document.createElement('div');
    box.className = 'cbox';
    const tools = c.classList.contains('last') ? '' :
      `<span class="ctools"><button type="button" data-act="run" title="Run cell (⇧↵)" aria-label="Run cell">▶</button><button type="button" data-act="copy" title="Copy source" aria-label="Copy source">⧉</button><button type="button" data-act="fold" title="Collapse output" aria-label="Collapse output">▾</button></span>`;
    box.innerHTML = `<div class="chead"><span class="st" aria-hidden="true"></span><span class="lang">python</span><span class="ctime"></span>${tools}</div>`;
    src.replaceWith(box);
    box.appendChild(src);
    const out = $('.out', c);
    if (out) {
      const wrap = document.createElement('div');
      wrap.className = 'out-wrap';
      out.replaceWith(wrap);
      wrap.appendChild(out);
      const note = document.createElement('p');
      note.className = 'folded-note';
      note.textContent = '··· output hidden: click to expand';
      wrap.after(note);
      note.addEventListener('click', () => fold(c, false));
    }
    $$('.src .l', c).forEach((l, i) => l.style.setProperty('--li', i));
  });
  function fold(c, force) {
    const f = c.classList.toggle('folded', force);
    const b = $('[data-act="fold"]', c);
    if (b) { b.textContent = f ? '▸' : '▾'; b.title = f ? 'Expand output' : 'Collapse output'; }
    setTimeout(buildMM, 520);
  }
  $$('.out-prompt').forEach(p => p.addEventListener('click', () => fold(p.closest('.cell'))));
  document.addEventListener('click', e => {
    const b = e.target.closest('.ctools button');
    if (!b) return;
    const c = b.closest('.cell');
    if (b.dataset.act === 'run') rerun(c);
    if (b.dataset.act === 'fold') fold(c);
    if (b.dataset.act === 'copy') {
      if (!navigator.clipboard) return toast('Copy not permitted here');
      navigator.clipboard.writeText($('.src', c).innerText.trim()).then(() => toast('Cell source copied'), () => toast('Copy not permitted here'));
    }
  });

  /* =========================================================
     2. Live forecast: synthetic stream + Holt's linear trend
     ========================================================= */
  const stream = (() => {
    const cv = $('.stream');
    if (!cv) return { refresh() {}, toggle() {} };
    const fig = cv.closest('.live-fig');
    const ctx = cv.getContext('2d');
    const A = 0.35, BETA = 0.08, VIS = 150, H = 40, TICK = 110;
    let seed = 4242;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
    let t = 0, level = 100, drift = 0.04, ar = 0, l = null, b = 0, s2 = 1;
    const ys = [], errs = [];
    function gen() {
      t++;
      drift = drift * 0.996 + (rnd() - 0.5) * 0.03;
      ar = 0.62 * ar + gauss() * 0.75;
      if (rnd() < 0.006) level += (rnd() < 0.5 ? -1 : 1) * (4 + rnd() * 4);
      level += drift;
      return level + ar + 2.1 * Math.sin(t / 9) + 1.2 * Math.sin(t / 23);
    }
    let next = gen();
    function step() {
      const y = next;
      if (l === null) { l = y; b = 0; }
      else {
        const e = y - (l + b);
        const ln = A * y + (1 - A) * (l + b);
        b = BETA * (ln - l) + (1 - BETA) * b; l = ln;
        s2 = 0.94 * s2 + 0.06 * e * e;
        errs.push(e * e); if (errs.length > 50) errs.shift();
      }
      ys.push(y); if (ys.length > VIS + 2) ys.shift();
      next = gen();
    }
    for (let i = 0; i < VIS + 20; i++) step();

    let col = {}, W = 0, Hh = 0, dpr = 1, lo = null, hi = null;
    const hex2 = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    function refresh() {
      col = { fg: cssVar('--fg'), muted: cssVar('--muted'), line: cssVar('--line'), acc: cssVar('--acc'), soft: cssVar('--acc-soft') };
      const r = cv.getBoundingClientRect();
      dpr = Math.min(2, devicePixelRatio || 1);
      W = r.width; Hh = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr);
      draw(0);
    }
    const stats = {};
    $$('.live-stats b').forEach(e => (stats[e.dataset.k] = e));
    function draw(frac) {
      if (!W) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, Hh);
      const padL = 40, padR = 14, padT = 20, padB = 18;
      const nowX = padL + (W - padL - padR) * 0.74;
      const dx = (nowX - padL) / VIS;
      const head = ys[ys.length - 1] + (next - ys[ys.length - 1]) * frac;
      const sd = Math.sqrt(s2);
      const fc = [], up = [], dn = [];
      for (let h = 0; h <= H; h++) {
        const v = head + h * b, w = 1.96 * sd * Math.sqrt(h) * 0.9;
        fc.push(v); up.push(v + w); dn.push(v - w);
      }
      const pts = ys.slice(-VIS);
      const all = pts.concat(up, dn);
      const tLo = Math.min(...all), tHi = Math.max(...all), pad = (tHi - tLo) * 0.1 || 1;
      lo = lo === null ? tLo - pad : lo + (tLo - pad - lo) * 0.06;
      hi = hi === null ? tHi + pad : hi + (tHi + pad - hi) * 0.06;
      const Y = v => padT + (1 - (v - lo) / (hi - lo)) * (Hh - padT - padB);

      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.lineWidth = 1;
      for (let k = 0; k <= 3; k++) {
        const v = lo + (k / 3) * (hi - lo), y = Math.round(Y(v)) + .5;
        ctx.strokeStyle = col.line; ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
        ctx.fillStyle = col.muted; ctx.textAlign = 'right'; ctx.fillText(v.toFixed(0), padL - 8, y + 3);
      }
      const nx = Math.round(nowX) + .5;
      ctx.setLineDash([2, 4]); ctx.strokeStyle = col.muted;
      ctx.beginPath(); ctx.moveTo(nx, padT - 6); ctx.lineTo(nx, Hh - padB + 4); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = col.muted; ctx.textAlign = 'left'; ctx.fillText('now', nowX + 6, padT - 6);
      ctx.textAlign = 'right'; ctx.fillText('t+' + H, nowX + H * dx, Hh - 4);

      ctx.beginPath();
      up.forEach((v, h) => ctx.lineTo(nowX + h * dx, Y(v)));
      for (let h = H; h >= 0; h--) ctx.lineTo(nowX + h * dx, Y(dn[h]));
      ctx.closePath(); ctx.fillStyle = col.soft; ctx.fill();

      const px = i => nowX - (pts.length - 1 - i + frac) * dx;
      const trace = () => { ctx.beginPath(); pts.forEach((v, i) => (i ? ctx.lineTo(px(i), Y(v)) : ctx.moveTo(px(i), Y(v)))); ctx.lineTo(nowX, Y(head)); };
      trace(); ctx.lineTo(nowX, Hh - padB); ctx.lineTo(px(0), Hh - padB); ctx.closePath();
      const g = ctx.createLinearGradient(0, padT, 0, Hh - padB);
      g.addColorStop(0, col.fg + '16'); g.addColorStop(1, col.fg + '00');
      ctx.fillStyle = g; ctx.fill();
      trace(); ctx.strokeStyle = col.fg; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.stroke();

      ctx.beginPath();
      fc.forEach((v, h) => (h ? ctx.lineTo(nowX + h * dx, Y(v)) : ctx.moveTo(nowX, Y(v))));
      ctx.setLineDash([5, 5]); ctx.lineDashOffset = -frac * 10;
      ctx.strokeStyle = col.acc; ctx.lineWidth = 1.6; ctx.stroke(); ctx.setLineDash([]);

      const pulse = (performance.now() % 1600) / 1600;
      ctx.beginPath(); ctx.arc(nowX, Y(head), 4 + pulse * 9, 0, 7);
      ctx.fillStyle = col.acc + hex2((1 - pulse) * 90); ctx.fill();
      ctx.beginPath(); ctx.arc(nowX, Y(head), 4, 0, 7); ctx.fillStyle = col.acc; ctx.fill();
    }
    function writeStats() {
      if (!stats.t) return;
      stats.t.textContent = t - 1;
      stats.y.textContent = ys[ys.length - 1].toFixed(2);
      stats.yhat.textContent = (l + b).toFixed(2);
      stats.rmse.textContent = Math.sqrt(errs.reduce((a, c) => a + c, 0) / errs.length).toFixed(3);
    }
    let raf = 0, last = 0, visible = false, paused = reduce;
    function loop(now) {
      raf = 0;
      if (!last) last = now;
      if (now - last >= TICK) {
        const n = Math.min(5, Math.floor((now - last) / TICK));
        for (let i = 0; i < n; i++) step();
        last += n * TICK; writeStats();
      }
      draw(Math.min(1, (now - last) / TICK));
      kick();
    }
    function kick() { if (!raf && visible && !paused && !document.hidden) raf = requestAnimationFrame(loop); }
    new IntersectionObserver(es => { visible = es[0].isIntersecting; last = 0; kick(); }).observe(cv);
    document.addEventListener('visibilitychange', () => { last = 0; kick(); });
    const btn = $('.live-toggle');
    function setPaused(p) {
      paused = p; fig.classList.toggle('paused', p);
      btn.textContent = p ? 'resume' : 'pause'; btn.setAttribute('aria-pressed', p);
      last = 0; kick();
      if (p) draw(0);
    }
    btn.addEventListener('click', () => setPaused(!paused));
    if (reduce) { fig.classList.add('paused'); btn.textContent = 'resume'; }
    addEventListener('resize', refresh);
    refresh(); writeStats();
    if (document.fonts) document.fonts.ready.then(refresh);
    return { refresh, toggle: () => setPaused(!paused) };
  })();

  /* =========================================================
     3. Citations bars + counters
     ========================================================= */
  const SHORT = ["Cluster Comp. '25", "Granular Comp. '23", "Intell. Dec. Tech. '22", "Crow Search-ELM '22", "TOPSIS vs VIKOR '22",
    "Intell. Dec. Tech. '21", "TWV ensemble '21", "Fruit Fly ELM '21", "Appl. Soft Comp. '19", "TOPSIS ranking '19"];
  (function buildBars() {
    const box = $('.bars');
    const rows = $$('.pubs tbody tr[data-kind]').map((r, i) => ({ label: SHORT[i], c: +r.dataset.cites })).sort((a, b) => b.c - a.c);
    const max = rows[0].c;
    box.innerHTML = rows.map((r, i) =>
      `<span class="b-l" title="${r.label}">${r.label}</span><span class="b-t"><span class="b-f${i ? '' : ' top'}" style="--w:${(r.c / max) * 86};--i:${i}"></span><span class="b-v" style="--i:${i}">${r.c}</span></span>`).join('');
  })();
  function countUp(el) {
    const to = +el.dataset.to;
    if (reduce) { el.textContent = to; return; }
    const dur = 1300;
    let t0 = null; // clock starts at the first frame's own timestamp, so progress is never negative
    const f = t => { if (t0 === null) t0 = t; const p = Math.min(1, (t - t0) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }

  /* =========================================================
     4. Execution engine
     Every reset bumps `gen`; any timer from an older generation
     sees the mismatch and stops, so Run all can never stall.
     ========================================================= */
  const kernel = $('.kernel'), kState = $('.k-state'), execBar = $('.exec-bar span'), runBtn = $('#runall');
  let count = 0, queue = [], busy = false, gen = 0, fast = false, batch = null;

  function setPrompt(c, txt) {
    const p = $('.prompt b', c); if (p) p.textContent = txt;
    $$('.out-prompt b', c).forEach(b => (b.textContent = txt));
  }
  function mmSync(c) {
    if (!c._mm) return;
    c._mm.classList.toggle('done', c.classList.contains('done'));
    c._mm.classList.toggle('running', c.classList.contains('running'));
  }
  function progress() {
    const n = codeCells.filter(c => c.classList.contains('done')).length;
    execBar.style.setProperty('--p', (n / codeCells.length).toFixed(3));
  }
  function resetAll() {
    gen++; count = 0; queue = []; busy = false;
    cells.forEach(c => { c.classList.remove('ran', 'running', 'done'); c.dataset.st = ''; mmSync(c); });
    codeCells.forEach(c => { setPrompt(c, ' '); $('.ctime', c).textContent = ''; });
    $$('.bars').forEach(b => b.classList.remove('drawn'));
    $$('.m-n').forEach(m => (m.textContent = '0'));
    progress(); renderOutline();
  }
  function enqueue(c) {
    if (c.dataset.st === 'q') return;
    c.dataset.st = 'q'; queue.push(c); pump();
  }
  function finishBatch() {
    if (!batch) return;
    const secs = ((performance.now() - batch) / 1000).toFixed(1);
    toast(`Ran ${codeCells.length} cells · ${secs} s · kernel idle`);
    batch = null; fast = false; runBtn.classList.remove('spin');
  }
  function pump() {
    if (busy) return;
    const c = queue.shift();
    if (!c) { kernel.classList.remove('busy'); kState.textContent = 'idle'; finishBatch(); return; }
    busy = true;
    const g = gen;
    if (!c.classList.contains('code') || c.classList.contains('last')) {
      c.classList.add('ran'); c.dataset.st = 'd';
      busy = false;
      setTimeout(() => g === gen && pump(), fast ? 40 : 0);
      return;
    }
    kernel.classList.add('busy'); kState.textContent = 'busy';
    c.classList.remove('ran', 'done'); void c.offsetWidth;
    c.classList.add('ran', 'running'); setPrompt(c, '*'); mmSync(c);
    const lines = $$('.src .l', c).length, stepMs = fast ? 45 : 85;
    c.style.setProperty('--lstep', stepMs + 'ms');
    const dur = reduce ? 0 : 200 + lines * stepMs + (fast ? 140 : 260);
    setTimeout(() => {
      if (g !== gen) return;
      count++;
      setPrompt(c, String(count));
      c.classList.remove('running'); c.classList.add('done'); c.dataset.st = 'd';
      $('.ctime', c).textContent = (0.04 + dur / 2600 + lines * 0.013).toFixed(2) + 's';
      $$('.bars', c).forEach(b => b.classList.add('drawn'));
      $$('.m-n', c).forEach(countUp);
      mmSync(c); progress(); renderOutline();
      if (c === curCell) bump(crCell, 'In [' + count + ']');
      busy = false;
      setTimeout(() => g === gen && pump(), reduce ? 0 : fast ? 50 : 90);
    }, dur);
  }
  function rerun(c) {
    if (c.dataset.st === 'q') return;
    c.dataset.st = '';
    enqueue(c);
  }
  function runAll() {
    resetAll();
    fast = true; batch = performance.now();
    runBtn.classList.add('spin');
    kernel.classList.add('busy'); kState.textContent = 'busy';
    cells.forEach(enqueue);
  }
  runBtn.addEventListener('click', runAll);

  const execIO = new IntersectionObserver(es => {
    es.filter(e => e.isIntersecting && !e.target.dataset.st)
      .sort((a, b) => cells.indexOf(a.target) - cells.indexOf(b.target))
      .forEach(e => enqueue(e.target));
  }, { threshold: 0.15, rootMargin: '0px 0px -5% 0px' });

  /* =========================================================
     5. Selection, explorer, outline, breadcrumb, minimap
     ========================================================= */
  const files = $$('.file');
  const fileLinks = $$('.explorer .files a');
  const ind = $('.files-ind'), outline = $('.outline');
  const crFile = $('.cr-file'), crCell = $('.cr-cell');
  const dockName = $('.dock-name'), dockIco = $('.dock-file .ico'), stFile = $('.st-file');
  let curFile = null, curCell = cells[0];

  fileLinks.forEach(a => {
    const n = $$('.cell', $('#' + a.dataset.target)).length;
    a.insertAdjacentHTML('beforeend', `<span class="cnt">${n}</span>`);
  });
  function label(c) {
    const h = $('.h2, .title', c);
    if (h) return h.textContent.replace('##', '').replace(/\s+/g, ' ').trim();
    if (c.classList.contains('last')) return 'empty cell';
    const first = $('.src .l', c);
    return first ? first.textContent.trim() : 'markdown';
  }
  function bump(el, txt) {
    if (el.textContent === txt) return;
    el.textContent = txt; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  }
  function renderOutline() {
    if (!curFile) return;
    outline.innerHTML = '';
    $$('.cell', curFile).forEach((c, i) => {
      if (!c.id) c.id = curFile.id + '-c' + i;
      const code = c.classList.contains('code') && !c.classList.contains('last');
      const p = code ? `<span class="k">[${$('.prompt b', c).textContent.trim() || ' '}]</span> ` : '<span class="c">#</span> ';
      const ok = code && c.classList.contains('done') ? ' <span class="ok">✓</span>' : '';
      const li = document.createElement('li');
      li.innerHTML = `<a href="#${c.id}" class="${c === curCell ? 'on' : ''}">${p}${label(c).replace(/</g, '&lt;').slice(0, 30)}${ok}</a>`;
      outline.appendChild(li);
    });
  }
  function setFile(f) {
    if (f === curFile) return;
    curFile = f;
    const link = fileLinks.find(a => a.dataset.target === f.id);
    fileLinks.forEach(a => a.classList.toggle('active', a === link));
    if (link) {
      ind.style.height = link.offsetHeight + 'px';
      ind.style.transform = `translateY(${link.offsetTop}px)`;
      const ico = $('.ico', link);
      dockIco.className = ico.className; dockIco.textContent = ico.textContent;
    }
    bump(crFile, f.dataset.file); dockName.textContent = f.dataset.file; stFile.textContent = f.dataset.file;
  }
  const selIO = new IntersectionObserver(es => {
    es.forEach(e => {
      if (!e.isIntersecting) return;
      if (curCell) curCell.classList.remove('selected');
      curCell = e.target; curCell.classList.add('selected');
      setFile(curCell.closest('.file'));
      const code = curCell.classList.contains('code') && !curCell.classList.contains('last');
      bump(crCell, code ? 'In [' + ($('.prompt b', curCell).textContent.trim() || ' ') + ']' : label(curCell).slice(0, 26));
      renderOutline();
    });
  }, { rootMargin: '-38% 0px -57% 0px' });
  setFile(files[0]);
  addEventListener('resize', () => { const f = curFile; curFile = null; setFile(f); });

  // minimap
  const mm = $('.minimap'), mmTrack = $('.mm-track'), mmView = $('.mm-view');
  function buildMM() {
    if (!mm || !mm.offsetParent) return;
    const H = mmTrack.clientHeight, docH = document.documentElement.scrollHeight;
    mmTrack.innerHTML = '';
    cells.forEach(c => {
      const r = c.getBoundingClientRect();
      const b = document.createElement('span');
      b.className = 'mm-b ' + (c.classList.contains('code') ? 'code' : 'md');
      b.style.top = ((r.top + scrollY) / docH) * H + 'px';
      b.style.height = Math.max(2, (r.height / docH) * H - 2) + 'px';
      b.title = label(c);
      c._mm = b; mmSync(c);
      mmTrack.appendChild(b);
    });
    viewMM();
  }
  function viewMM() {
    if (!mm || !mm.offsetParent) return;
    const H = mmTrack.clientHeight, docH = document.documentElement.scrollHeight;
    mmView.style.top = 10 + (scrollY / docH) * H + 'px';
    mmView.style.height = Math.max(24, (innerHeight / docH) * H) + 'px';
  }
  function mmScroll(e) {
    const r = mmTrack.getBoundingClientRect(), docH = document.documentElement.scrollHeight;
    scrollTo({ top: ((e.clientY - r.top) / r.height) * docH - innerHeight / 2, behavior: 'auto' });
  }
  let dragging = false;
  mm.addEventListener('pointerdown', e => { dragging = true; mm.setPointerCapture(e.pointerId); mmScroll(e); });
  mm.addEventListener('pointermove', e => dragging && mmScroll(e));
  mm.addEventListener('pointerup', () => (dragging = false));
  addEventListener('scroll', () => requestAnimationFrame(viewMM), { passive: true });
  let mmT;
  new ResizeObserver(() => { clearTimeout(mmT); mmT = setTimeout(buildMM, 120); }).observe($('.nb'));

  // keyboard: j/k move, shift+enter run & advance
  addEventListener('keydown', e => {
    if (e.target.closest('input, textarea') || e.metaKey || e.ctrlKey || e.altKey || !$('#palette').hidden) return;
    const i = cells.indexOf(curCell);
    const go = d => cells[Math.max(0, Math.min(cells.length - 1, i + d))].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    if (e.key === 'j') go(1);
    else if (e.key === 'k') go(-1);
    else if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); if (curCell.classList.contains('code')) rerun(curCell); go(1); }
  });

  /* mobile dock -> sheet */
  const sheet = $('#sheet'), dockBtn = $('#dockbtn'), sheetFiles = $('.sheet-files');
  fileLinks.forEach((a, i) => {
    const c = a.cloneNode(true); c.style.setProperty('--i', i);
    c.addEventListener('click', () => setSheet(false));
    sheetFiles.appendChild(c);
  });
  function setSheet(open) {
    sheet.classList.toggle('open', open);
    sheet.setAttribute('aria-hidden', !open);
    dockBtn.setAttribute('aria-expanded', open);
    $$('a', sheetFiles).forEach(a => a.classList.toggle('active', curFile && a.dataset.target === curFile.id));
  }
  dockBtn.addEventListener('click', () => setSheet(!sheet.classList.contains('open')));
  $('[data-close-sheet]').addEventListener('click', () => setSheet(false));

  /* =========================================================
     6. Publications widget
     ========================================================= */
  const tbody = $('.pubs tbody');
  const pubRows = $$('tr[data-kind]', tbody);
  pubRows.forEach(r => {
    const td = r.nextElementSibling.firstElementChild;
    td.innerHTML = `<div><p>${td.innerHTML}</p></div>`;
    r.tabIndex = 0; r.setAttribute('aria-expanded', 'false');
    const toggle = e => {
      if (e.target.closest('a')) return;
      r.setAttribute('aria-expanded', r.classList.toggle('open'));
    };
    r.addEventListener('click', toggle);
    r.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(e); } });
  });
  let kind = 'all', text = '';
  const rowsN = $('.rows-n');
  function applyFilter() {
    let n = 0; const q = text.toLowerCase();
    pubRows.forEach(r => {
      const show = (kind === 'all' || r.dataset.kind === kind) && (!q || (r.textContent + r.nextElementSibling.textContent).toLowerCase().includes(q));
      r.classList.toggle('hide', !show); r.nextElementSibling.classList.toggle('hide', !show);
      if (show) { n++; r.classList.remove('flash'); void r.offsetWidth; r.classList.add('flash'); }
    });
    rowsN.textContent = n;
  }
  const tg = $('.toggle'), tabs = $$('button', tg);
  const tInd = document.createElement('span'); tInd.className = 'toggle-ind'; tg.prepend(tInd);
  const placeT = () => { const b = $('[aria-selected="true"]', tg); tInd.style.width = b.offsetWidth + 'px'; tInd.style.transform = `translateX(${b.offsetLeft - 3}px)`; };
  function setKind(k) { kind = k; tabs.forEach(t => t.setAttribute('aria-selected', t.dataset.kind === k)); placeT(); applyFilter(); }
  tabs.forEach(t => t.addEventListener('click', () => setKind(t.dataset.kind)));
  placeT(); addEventListener('resize', placeT);
  if (document.fonts) document.fonts.ready.then(placeT);
  $('.search input').addEventListener('input', e => { text = e.target.value.trim(); applyFilter(); });
  $$('.pubs thead button').forEach(b => b.addEventListener('click', () => {
    const key = b.dataset.sort;
    const dir = b.classList.contains('sorted') && b.dataset.dir === 'desc' ? 'asc' : 'desc';
    $$('.pubs thead button').forEach(x => { x.classList.remove('sorted'); $('i', x).textContent = ''; });
    b.classList.add('sorted'); b.dataset.dir = dir; $('i', b).textContent = dir === 'desc' ? '↓' : '↑';
    [...pubRows].sort((x, y) => { const d = (+x.dataset[key]) - (+y.dataset[key]) || (+x.dataset.year) - (+y.dataset.year); return dir === 'desc' ? -d : d; })
      .forEach(r => { const s = r.nextElementSibling; tbody.appendChild(r); tbody.appendChild(s); });
    applyFilter();
  }));

  /* =========================================================
     7. Theme
     ========================================================= */
  const themeBtn = $('#theme'), themeLbl = $('.th-label'), metaTheme = $('meta[name="theme-color"]');
  function applyTheme(t) {
    root.dataset.theme = t;
    try { localStorage.setItem('nb-theme', t); } catch (e) {}
    themeLbl.textContent = t === 'dark' ? 'Lab Dark' : 'Paper';
    metaTheme.setAttribute('content', t === 'dark' ? '#090B0F' : '#F4F2EC');
    stream.refresh();
  }
  applyTheme(root.dataset.theme);
  function toggleTheme() {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    if (!document.startViewTransition || reduce) return applyTheme(next);
    const r = themeBtn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(() => applyTheme(next)).ready.then(() =>
      root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${rad}px at ${x}px ${y}px)`] },
        { duration: 650, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' }));
  }
  themeBtn.addEventListener('click', toggleTheme);

  /* =========================================================
     8. Email
     ========================================================= */
  const copyBtn = $('.copy');
  async function copyEmail() {
    const addr = copyBtn.dataset.u + '@' + copyBtn.dataset.d;
    try { await navigator.clipboard.writeText(addr); } catch (e) { location.href = 'mailto:' + addr; return; }
    copyBtn.classList.add('done'); toast('Email copied to clipboard');
    setTimeout(() => copyBtn.classList.remove('done'), 1800);
  }
  copyBtn.addEventListener('click', copyEmail);

  /* =========================================================
     9. Command palette
     ========================================================= */
  const pal = $('#palette'), palIn = $('.pal-input input'), palList = $('.pal-list');
  const goTo = id => () => $('#' + id).scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  const openUrl = url => () => window.open(url, '_blank', 'noopener');
  const ITEMS = [
    ...fileLinks.map(a => ({ t: a.childNodes[1].textContent.trim(), tag: 'file', run: goTo(a.dataset.target) })),
    { t: 'Run all cells', tag: 'kernel', run: runAll },
    { t: 'Pause / resume live forecast', tag: 'kernel', run: () => stream.toggle() },
    { t: 'Toggle theme: Lab Dark / Paper', tag: 'view', run: toggleTheme },
    { t: 'Copy email address', tag: 'contact', run: () => { goTo('contact')(); copyEmail(); } },
    { t: 'Show journal papers', tag: 'pubs', run: () => { setKind('journal'); goTo('publications')(); } },
    { t: 'Show conference papers', tag: 'pubs', run: () => { setKind('conference'); goTo('publications')(); } },
    { t: 'Go to classic site', tag: 'link', run: () => { location.href = '../'; } },
    { t: 'Open Google Scholar', tag: 'link ↗', run: openUrl('https://scholar.google.co.in/citations?user=RoRMRZ4AAAAJ&hl=en') },
    { t: 'Open ORCID', tag: 'link ↗', run: openUrl('https://orcid.org/0000-0003-1004-5205') },
    { t: 'Open LinkedIn', tag: 'link ↗', run: openUrl('https://www.linkedin.com/in/sidharthsamal') }
  ];
  let matches = [], sel = 0, lastFocus = null;
  function fuzzy(q, s) {
    if (!q) return { score: 0, html: s };
    let qi = 0, html = '', score = 0, prev = -2; const ql = q.toLowerCase();
    for (let i = 0; i < s.length; i++) {
      if (qi < ql.length && s[i].toLowerCase() === ql[qi]) { html += '<mark>' + s[i] + '</mark>'; score += prev === i - 1 ? 3 : 1; prev = i; qi++; }
      else html += s[i];
    }
    return qi === ql.length ? { score, html } : null;
  }
  function renderPal() {
    const q = palIn.value.trim();
    matches = ITEMS.map(it => ({ it, m: fuzzy(q, it.t) })).filter(x => x.m).sort((a, b) => b.m.score - a.m.score);
    sel = Math.min(sel, Math.max(0, matches.length - 1));
    palList.innerHTML = matches.length
      ? matches.map((x, i) => `<li role="option" aria-selected="${i === sel}" data-i="${i}"><span class="pal-t">${x.m.html}</span><span class="tag">${x.it.tag}</span></li>`).join('')
      : '<li class="empty">No matching command</li>';
  }
  function openPal() { lastFocus = document.activeElement; pal.hidden = false; palIn.value = ''; sel = 0; renderPal(); setTimeout(() => palIn.focus(), 10); }
  function closePal() { pal.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); }
  function choose(i) { const x = matches[i]; if (!x) return; closePal(); x.it.run(); }
  palIn.addEventListener('input', () => { sel = 0; renderPal(); });
  palIn.addEventListener('keydown', e => {
    const n = Math.max(1, matches.length);
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % n; renderPal(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + n) % n; renderPal(); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(sel); }
    else if (e.key === 'Tab') e.preventDefault();
  });
  palList.addEventListener('mousemove', e => { const li = e.target.closest('li[data-i]'); if (li && +li.dataset.i !== sel) { sel = +li.dataset.i; renderPal(); } });
  palList.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) choose(+li.dataset.i); });
  $('[data-close-pal]').addEventListener('click', closePal);
  $('#cmdk').addEventListener('click', openPal);
  $('[data-open-cmd]').addEventListener('click', openPal);
  addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.hidden ? openPal() : closePal(); return; }
    if (e.key === 'Escape') { if (!pal.hidden) closePal(); else if (sheet.classList.contains('open')) setSheet(false); return; }
    if (e.key === '/' && pal.hidden && !e.target.closest('input, textarea')) { e.preventDefault(); openPal(); }
  });

  /* ---------------- boot ---------------- */
  resetAll();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    cells.forEach(c => { execIO.observe(c); selIO.observe(c); });
    buildMM();
  }));
  $('#yr').textContent = new Date().getFullYear();
})();
