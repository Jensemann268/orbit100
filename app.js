(function () {
  const L = window.Logic, { Planet, sky } = window.Space;
  const app = document.getElementById('app'), fx = document.getElementById('fx'), skyCv = document.getElementById('sky');
  const $ = (s, el = app) => el.querySelector(s), $$ = (s, el = app) => [...el.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STORE = 'orbit100';

  // ---------- Speicher ----------
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const num = (v, d, lo = 0, hi = 1e6) => typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

  // Prüft jeden Wert, damit auch eine beschädigte Sicherung nichts kaputt macht.
  function clean(o) {
    o = o && typeof o === 'object' ? o : {};
    const s = o.set || {}, day = o.day || {}, stats = {}, done = {}, deck = {};
    for (const [k, v] of Object.entries(o.stats || {})) if (L.parse(k) && v) stats[k] = { r: num(v.r, 0), w: num(v.w, 0), s: num(v.s, 0) };
    for (const p of L.PLANETS) { const d = (o.done || {})[p.id] || {}; done[p.id] = { n: num(d.n, 0), best: num(d.best, 0, 0, L.MISSION) };
      const k = (o.deck || {})[p.id] || {}, list = v => [...new Set(Array.isArray(v) ? v : [])].filter(x => { const t = L.parse(x); return t && L.fits(p, t); });
      deck[p.id] = { left: list(k.left), recent: list(k.recent) }; }
    return {
      pin: typeof o.pin === 'string' && /^[0-9a-f]{1,16}$/.test(o.pin) ? o.pin : null,
      fails: num(o.fails, 0), lock: num(o.lock, 0, 0, Date.now() + 60000),
      coins: Math.round(num(o.coins, 0) * 2) / 2, stats, done, deck,
      vouchers: (Array.isArray(o.vouchers) ? o.vouchers : []).slice(-60).map(v => ({
        id: num(v.id, 0, 0, 1e15), min: num(v.min, 15, 1, 600), cost: num(v.cost, 0), day: /^\d{4}-\d\d-\d\d$/.test(v.day) ? v.day : today(),
        st: ['wait', 'ok', 'no'].includes(v.st) ? v.st : 'wait' })),
      set: { rate: num(s.rate, 2, 1, 10), limit: num(s.limit, 60, 15, 180), all: !!s.all, sound: s.sound !== false },
      day: { date: day.date === today() ? today() : today(), n: day.date === today() ? num(day.n, 0) : 0, r: day.date === today() ? num(day.r, 0) : 0 },
      last: L.PLANETS.some(p => p.id === o.last) ? o.last : 'kupra',
      name: typeof o.name === 'string' ? o.name.trim().slice(0, 20) : '', letter: typeof o.letter === 'string' ? o.letter.slice(0, 700) : '', seen: !!o.seen,
      starts: num(o.starts, 0), first: /^\d{4}-\d\d-\d\d$/.test(o.first) ? o.first : today()
    };
  }
  let S, storeOk = true;
  try { S = clean(JSON.parse(localStorage.getItem(STORE))); } catch { S = clean(null); }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); storeOk = true; } catch { storeOk = false; } }
  function rollDay() { if (S.day.date !== today()) S.day = { date: today(), n: 0, r: 0 }; }
  S.starts++; save();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  const hash = pin => { let h = 0xcbf29ce484222325n; for (const c of 'orbit' + pin) h = BigInt.asUintN(64, (h ^ BigInt(c.charCodeAt(0))) * 0x100000001b3n); return h.toString(16); };
  const byId = id => L.PLANETS.find(p => p.id === id);
  const unlocked = p => S.set.all || !p.after || S.done[p.after].best >= L.PASS;
  const usedToday = () => S.vouchers.filter(v => v.day === today() && v.st !== 'no').reduce((a, v) => a + v.min, 0);

  // ---------- Ton ----------
  let ac;
  function tone(notes, type = 'sine', vol = 0.12) {
    if (!S.set.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
      notes.forEach(([f, at, len]) => {
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
        o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + 0.05);
      });
    } catch { /* ohne Ton weiter */ }
  }
  const sfx = {
    tap: () => tone([[520, 0, 0.06]], 'sine', 0.04),
    good: () => tone([[784, 0, 0.18], [1175, 0.08, 0.35], [1568, 0.16, 0.4]]),
    soft: () => tone([[330, 0, 0.22], [277, 0.12, 0.3]], 'triangle', 0.09),
    win: () => tone([[523, 0, 0.3], [659, 0.12, 0.3], [784, 0.24, 0.3], [1047, 0.36, 0.8], [1319, 0.42, 0.8]])
  };

  // ---------- Bausteine ----------
  const COIN = '<i class="coin" aria-hidden="true"></i>';
  const ICON = {
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M9 6h11v12H9l-6-6zM12.500 9.500l5 5M17.500 9.500l-5 5"/></svg>',
    full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>'
  };
  const ROCKET = '<svg viewBox="0 0 48 24"><path class="flame" d="M10 8L0 12l10 4z"/><path d="M9 6h18c9 0 16 3 20 6-4 3-11 6-20 6H9z" fill="#f4f6ff"/><path d="M12 6L6 0h9l8 6zM12 18l-6 6h9l8-6z" fill="var(--accent)"/><circle cx="31" cy="12" r="3.200" fill="#17205a"/></svg>';
  const pill = () => `<div class="pill" aria-label="${L.fmt(S.coins)} Münzen">${COIN}<b id="coins">${L.fmt(S.coins)}</b></div>`;
  const top = (title, back) => `<header class="top">${back ? `<button class="icon" data-go="${back}" aria-label="Zurück">${ICON.back}</button>` : ''}<h2>${title}</h2>${pill()}</header>`;
  const pad = ok => `<div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join('')}<button data-n="del" aria-label="Löschen">${ICON.del}</button><button data-n="0">0</button><button data-n="ok" class="ok">${ok}</button></div>`;

  let accent = '';
  function tint(c) { if (c === accent) return; accent = c; document.documentElement.style.setProperty('--accent', c); sky(skyCv, c); }

  let hero = null, frame = 0, lastT = 0;
  function show(html, cls) { hero = null; onKey = null; app.className = cls; app.innerHTML = html; app.scrollTop = 0; }
  function mountHero(id, size = 600) { const cv = $('.hero'); hero = new Planet(cv, size); hero.set(id, byId(id).accent); hero.draw(performance.now() / 1000); }
  function loop(t) {
    frame = requestAnimationFrame(loop);
    if (!hero || calm || document.hidden || t - lastT < 40) return;
    lastT = t; hero.draw(t / 1000);
  }
  const thumbs = {};
  function thumb(id) {
    if (!thumbs[id]) { const c = document.createElement('canvas'), p = new Planet(c, 168); p.set(id, byId(id).accent); p.draw(2); thumbs[id] = c.toDataURL(); }
    return thumbs[id];
  }

  let onKey = null;
  document.addEventListener('keydown', e => {
    if (!onKey || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (/^\d$/.test(e.key)) onKey(e.key); else if (e.key === 'Backspace') onKey('del');
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); onKey('ok'); }
  });
  app.addEventListener('click', e => {
    const n = e.target.closest('[data-n]'), g = e.target.closest('[data-go]');
    if (n && onKey) { sfx.tap(); onKey(n.dataset.n); }
    else if (g) { sfx.tap(); ROUTES[g.dataset.go](); }
  });

  function flyCoins(from, count) {
    const to = $('.pill .coin'); if (!to || calm) return;
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    for (let i = 0; i < count; i++) {
      const c = document.createElement('i'); c.className = 'coin fly'; fx.append(c);
      const x = a.left + a.width / 2 + (Math.random() - 0.5) * 90, y = a.top + a.height / 2;
      c.animate([
        { transform: `translate(${x}px,${y}px) scale(.3) rotateY(0)`, opacity: 0 },
        { transform: `translate(${x}px,${y - 70}px) scale(1.500) rotateY(360deg)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${b.left}px,${b.top}px) scale(1) rotateY(1080deg)`, opacity: 1 }
      ], { duration: 850, delay: i * 90, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'both' }).onfinish = () => { c.remove(); bump(); };
    }
  }
  function bump() { const p = $('.pill'); if (p) p.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.120)' }, { transform: 'scale(1)' }], 220); }
  function addCoins(n) { S.coins += n; save(); const el = $('#coins'); if (el) el.textContent = L.fmt(S.coins); }

  // ---------- Persönliche Begrüßung ----------
  const LETTER = `Das hier ist dein eigenes Weltall. Auf jedem Planeten warten zehn Aufgaben auf dich.

Für richtige Antworten bekommst du Münzen. Die kannst du gegen Zeit an der PlayStation tauschen.

Wenn mal etwas falsch ist, macht das nichts. Du bekommst einen Tipp und probierst es noch einmal.

Guten Flug!`;
  function letter() {
    tint(byId(S.last).accent);
    show(`<header class="top"><h2 class="brand">Orbit <b>100</b></h2>${pill()}</header><main>
      <canvas class="hero" aria-hidden="true"></canvas>
      <section class="info"><h1 id="hello"></h1><div class="words" id="words"></div><button class="cta" data-go="home">Los geht’s</button></section></main>`, 'home letter');
    // Als reiner Text eingesetzt, damit eigene Eingaben nie als Code wirken.
    $('#hello').textContent = S.name ? `Hallo ${S.name}!` : 'Hallo!';
    for (const t of (S.letter.trim() || LETTER).split(/\n\s*\n/)) { const e = document.createElement('p'); e.textContent = t; $('#words').append(e); }
    mountHero(S.last); S.seen = true; save();
  }
  const start = () => S.name && !S.seen ? letter() : home();

  // ---------- Sternenkarte ----------
  function home() {
    const p = byId(S.last), d = S.done[p.id], open = unlocked(p);
    tint(p.accent);
    const waiting = S.vouchers.filter(v => v.st === 'wait').length;
    show(`
      <header class="top"><h2 class="brand">Orbit <b>100</b></h2>
        ${document.fullscreenEnabled && !document.fullscreenElement ? `<button class="icon" id="full" aria-label="Vollbild">${ICON.full}</button>` : ''}
        ${S.name ? '<button class="ghost" data-go="letter" id="for"></button>' : ''}
        <button class="ghost" data-go="parents">Eltern${waiting ? `<em>${waiting}</em>` : ''}</button>
        <button class="ghost gold" data-go="shop">Spielzeit holen</button>${pill()}</header>
      <main>
        <canvas class="hero" aria-hidden="true"></canvas>
        <section class="info">
          <h1>${p.name}</h1><p class="lead">${p.title}</p>
          <p class="note">${!open ? `Schaffe auf ${byId(p.after).name} mindestens ${L.PASS} von ${L.MISSION} Aufgaben beim ersten Versuch. Dann kannst du hier landen.`
            : d.n ? `Bester Flug: ${d.best} von ${L.MISSION} beim ersten Versuch` : `${L.MISSION} Aufgaben, bis zu ${p.kind === 'mul' ? 1 : 2} ${p.kind === 'mul' ? 'Münze' : 'Münzen'} pro Aufgabe`}</p>
          <button class="cta" id="start" ${open ? '' : 'disabled'}>${open ? 'Mission starten' : 'Noch gesperrt'}</button>
        </section>
      </main>
      <nav aria-label="Planeten">${L.PLANETS.map(q => `<button data-p="${q.id}" class="${q === p ? 'on' : ''} ${unlocked(q) ? '' : 'locked'}" aria-label="${q.name}, ${q.title}${unlocked(q) ? '' : ', gesperrt'}">
        <img src="${thumb(q.id)}" alt=""><span>${unlocked(q) ? '' : ICON.lock}${q.name}</span></button>`).join('')}</nav>`, 'home');
    if (S.name) $('#for').textContent = `Für ${S.name}`;
    mountHero(p.id);
    $$('[data-p]').forEach(b => b.onclick = () => { sfx.tap(); S.last = b.dataset.p; save(); home(); });
    $('#start').onclick = () => { sfx.tap(); play(p); };
    const f = $('#full'); if (f) f.onclick = () => document.documentElement.requestFullscreen().then(home).catch(() => { f.remove(); });
  }

  // ---------- Mission ----------
  function play(p) {
    const tasks = L.mission(p, S.stats, S.deck[p.id]); save(); let i = 0, earned = 0, first = 0, alive = true;
    tint(p.accent);
    show(`
      <header class="top"><button class="icon" data-go="home" aria-label="Mission beenden">${ICON.back}</button>
        <div class="track"><div class="line"><i id="fill"></i></div><div class="ship" id="ship">${ROCKET}</div><img src="${thumb(p.id)}" alt=""></div>${pill()}</header>
      <main><section class="stage"><div class="task" id="task"></div><div class="tip" id="tip" aria-live="polite"></div></section>${pad('OK')}</main>`, 'play');
    const go = ROUTES.home;
    const stop = () => { alive = alive && app.className.startsWith('play') && $('#task') === taskEl; return !alive; };
    const taskEl = $('#task'), tip = $('#tip');

    function next() {
      if (stop()) return;
      $('#fill').style.transform = `scaleX(${i / L.MISSION})`; $('#ship').style.left = `${i / L.MISSION * 100}%`;
      if (i >= L.MISSION) return finish();
      const t = tasks[i], div = t.k === 'd', sol = L.solve(t), val = { q: '', r: '' }; let cur = 'q', tries = 0, busy = false;
      tip.className = 'tip'; tip.innerHTML = '';
      taskEl.className = 'task ' + (div ? 'div' : 'mul');
      taskEl.innerHTML = `<div class="sum"><span>${L.text(t)}</span><span class="eq">=</span></div>
        <div class="fields"><button class="slot" data-f="q" aria-label="Ergebnis"></button>${div ? '<span class="word">Rest</span><button class="slot small" data-f="r" aria-label="Rest"></button>' : ''}</div>`;
      const paint = () => {
        $$('.slot').forEach(b => { b.textContent = val[b.dataset.f]; b.classList.toggle('cur', b.dataset.f === cur && !busy); });
        const ok = $('.ok'); ok.textContent = div && cur === 'q' && !val.r ? 'Rest' : 'OK'; ok.disabled = !val[cur] || busy;
      };
      $$('.slot').forEach(b => b.onclick = () => { if (!busy) { cur = b.dataset.f; paint(); } });
      const key = k => {
        if (busy) return;
        if (k === 'del') { if (!val[cur] && cur === 'r') cur = 'q'; else val[cur] = val[cur].slice(0, -1); }
        else if (k !== 'ok') { if (val[cur].length < 3) val[cur] = val[cur] === '0' ? k : val[cur] + k; }
        else if (val[cur]) { if (div && !val.r) cur = 'r'; else if (!val.q) cur = 'q'; else return check(); }
        paint();
      };
      function check() {
        const q = +val.q, r = +val.r, right = q === sol.q && (!div || r === sol.r);
        if (!tries) { L.record(S.stats, t, right); rollDay(); S.day.n++; if (right) S.day.r++; save(); }
        if (right) {
          const c = L.reward(t) / (tries ? 2 : 1); busy = true; earned += c; if (!tries) first++;
          addCoins(c); sfx.good(); taskEl.classList.add('right'); paint();
          tip.className = 'tip good'; tip.innerHTML = `<p>${tries ? 'Geschafft!' : 'Richtig!'} <b>+${L.fmt(c)}</b> ${COIN}</p>`;
          flyCoins($('.fields'), Math.ceil(c)); i++; setTimeout(next, 1250);
        } else if (!tries) {
          tries = 1; sfx.soft(); shake();
          tip.className = 'tip hint'; tip.innerHTML = `<p>${L.hint(t, div ? { q, r } : null)}</p>${help(t)}`;
          val.q = val.r = ''; cur = 'q'; paint();
        } else {
          busy = true; sfx.soft(); val.q = String(sol.q); val.r = div ? String(sol.r) : ''; taskEl.classList.add('solved'); paint();
          tip.className = 'tip hint'; tip.innerHTML = `<p>So geht es: ${L.explain(t)}</p><button class="cta" id="next">Weiter</button>`;
          const w = $('#next'); w.onclick = () => { i++; next(); }; onKey = k => { if (k === 'ok') w.click(); };
        }
      }
      const shake = () => calm || taskEl.animate([0, -12, 10, -6, 4, 0].map(x => ({ transform: `translateX(${x}px)` })), 380);
      onKey = key; paint();
      if (!calm) taskEl.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out' });
    }

    function finish() {
      const perfect = first === L.MISSION, d = S.done[p.id], before = L.PLANETS.filter(unlocked).map(q => q.id);
      d.n++; d.best = Math.max(d.best, first); if (perfect) { S.coins += L.BONUS; earned += L.BONUS; } save();
      const fresh = L.PLANETS.find(q => unlocked(q) && !before.includes(q.id));
      show(`${`<header class="top"><h2></h2>${pill()}</header>`}<main>
        <canvas class="hero" aria-hidden="true"></canvas>
        <section class="info"><h1>${perfect ? 'Perfekter Flug!' : 'Gelandet!'}</h1>
          <p class="lead">${first} von ${L.MISSION} beim ersten Versuch richtig</p>
          <p class="gain"><b>+${L.fmt(earned)}</b> ${COIN}</p>
          <p class="note">${perfect ? `Darin stecken ${L.BONUS} Bonusmünzen für den fehlerfreien Flug.` : fresh || first >= L.PASS ? '' : 'Schwierige Aufgaben kommen beim nächsten Flug noch einmal.'}${fresh ? ` Neuer Planet frei: <b>${fresh.name}</b>!` : ''}</p>
          <div class="row"><button class="cta" id="again">${fresh ? `Zu ${fresh.name}` : 'Noch eine Mission'}</button><button class="ghost" data-go="home">Sternenkarte</button></div>
        </section></main>`, 'home result');
      mountHero(p.id); sfx.win(); burst();
      $('#again').onclick = () => { if (fresh) { S.last = fresh.id; save(); home(); } else play(p); };
    }
    next();
  }

  // Rechenhilfe: Punktefeld für kleine Malaufgaben, Zahlenreihe fürs Teilen.
  function help(t) {
    if (t.k === 'd') return `<div class="series">${Array.from({ length: 10 }, (_, k) => (k + 1) * t.d).map(v => `<span class="${v > t.n ? 'far' : ''}">${v}</span>`).join('')}</div>`;
    const x = Math.max(t.a, t.b), y = Math.min(t.a, t.b); if (x > 10) return '';
    return `<div class="dots" style="--c:${x}">${Array.from({ length: x * y }, (_, k) => `<i class="${x > 5 && k % x >= 5 ? 'b' : ''}"></i>`).join('')}</div>`;
  }

  function burst() {
    if (calm) return;
    const cx = innerWidth * 0.3, cy = innerHeight * 0.5;
    for (let i = 0; i < 46; i++) {
      const s = document.createElement('i'); s.className = 'spark'; s.style.background = ['#ffc65c', '#fff', accent][i % 3]; fx.append(s);
      const a = Math.random() * 6.283, r = 140 + Math.random() * 380;
      s.animate([{ transform: `translate(${cx}px,${cy}px) scale(1.400)`, opacity: 1 }, { transform: `translate(${cx + Math.cos(a) * r}px,${cy + Math.sin(a) * r}px) scale(0)`, opacity: 0 }],
        { duration: 900 + Math.random() * 900, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'both' }).onfinish = () => s.remove();
    }
  }

  // ---------- Spielzeit ----------
  const STATE = { wait: 'Wartet auf Freigabe', ok: 'Freigegeben', no: 'Abgelehnt, Münzen zurück' };
  const dayName = d => d === today() ? 'Heute' : d.split('-').reverse().slice(0, 2).join('.') + '.';
  function shop() {
    const left = Math.max(0, S.set.limit - usedToday()), mine = S.vouchers.slice(-6).reverse();
    show(`${top('Spielzeit holen', 'home')}<main>
      <p class="lead">${left ? `Heute kannst du noch <b>${left} Minuten</b> einlösen.` : 'Für heute ist alles eingelöst. Morgen geht es weiter!'}</p>
      <div class="tickets">${[15, 30, 60].map(m => {
        const cost = m * S.set.rate, lack = cost - S.coins, no = m > left ? 'Heute nicht mehr möglich' : lack > 0 ? `Noch ${L.fmt(lack)} Münzen` : '';
        return `<button class="ticket" data-m="${m}" ${no ? 'disabled' : ''}><span class="min"><b>${m}</b> Minuten</span><span class="cost">${COIN}${cost}</span>
          <span class="bar"><i style="transform:scaleX(${Math.min(1, S.coins / cost)})"></i></span><span class="act">${no || 'Einlösen'}</span></button>`; }).join('')}</div>
      ${mine.length ? `<h3>Deine Gutscheine</h3><ul class="list">${mine.map(v => `<li class="${v.st}"><b>${v.min} Minuten</b><span>${dayName(v.day)}</span><em>${STATE[v.st]}</em></li>`).join('')}</ul>` : ''}</main>`, 'page shop');
    $$('.ticket').forEach(b => b.onclick = () => {
      if (!b.classList.contains('sure')) { $$('.sure').forEach(x => { x.classList.remove('sure'); $('.act', x).textContent = 'Einlösen'; }); b.classList.add('sure'); $('.act', b).textContent = 'Wirklich einlösen?'; return sfx.tap(); }
      const m = +b.dataset.m, cost = m * S.set.rate;
      if (cost > S.coins || usedToday() + m > S.set.limit) return shop();
      S.coins -= cost; S.vouchers.push({ id: Date.now(), min: m, cost, day: today(), st: 'wait' }); save(); sfx.win(); shop();
    });
  }

  // ---------- Elternbereich ----------
  function askPin(title, sub, done, cancel) {
    let v = '';
    show(`<header class="top">${cancel ? `<button class="icon" data-go="home" aria-label="Zurück">${ICON.back}</button>` : ''}<h2></h2></header>
      <main><section><h1>${title}</h1><p class="lead" id="sub">${sub}</p><div class="pins">${'<i></i>'.repeat(4)}</div></section>${pad('OK')}</main>`, 'pin');
    const paint = () => { $$('.pins i').forEach((e, i) => e.classList.toggle('on', i < v.length)); $('.ok').disabled = v.length < 4; };
    onKey = k => {
      if (k === 'del') v = v.slice(0, -1); else if (k !== 'ok') { if (v.length < 4) v += k; }
      else if (v.length === 4) { const p = v; v = ''; paint(); const msg = done(p); if (msg) { $('#sub').textContent = msg; sfx.soft(); } return; }
      paint();
    };
    paint();
  }
  function setPin(after, cancel) {
    askPin('PIN für Eltern festlegen', 'Vier Ziffern, die dein Kind nicht kennt.', a => {
      askPin('PIN wiederholen', 'Gib dieselben vier Ziffern noch einmal ein.', b => {
        if (a !== b) return 'Das war eine andere PIN. Versuch es noch einmal.';
        S.pin = hash(a); S.fails = 0; save(); after();
      }, cancel);
    }, cancel);
  }
  function parents() {
    if (!S.pin) return setPin(panel, true);
    askPin('Elternbereich', 'Bitte PIN eingeben.', p => {
      const wait = Math.ceil((S.lock - Date.now()) / 1000);
      if (wait > 0) return `Zu viele Versuche. Warte noch ${wait} Sekunden.`;
      if (hash(p) === S.pin) { S.fails = 0; save(); return void panel(); }
      if (++S.fails >= 5) { S.fails = 0; S.lock = Date.now() + 60000; save(); return 'Zu viele Versuche. Warte 60 Sekunden.'; }
      save(); return 'Diese PIN stimmt nicht.';
    }, true);
  }

  function panel() {
    rollDay();
    const wait = S.vouchers.filter(v => v.st === 'wait'), weak = Object.entries(S.stats).filter(([, s]) => L.isWeak(s)).sort((a, b) => b[1].w - a[1].w).slice(0, 12);
    const opt = (vals, cur, f) => [...new Set([...vals, cur])].sort((a, b) => a - b).map(v => `<option value="${v}" ${v === cur ? 'selected' : ''}>${f(v)}</option>`).join('');
    show(`${top('Elternbereich', 'home')}<main>
      <section class="wide"><h3>Offene Gutscheine</h3>${wait.length ? `<ul class="list">${wait.map(v => `<li><b>${v.min} Minuten</b><span>${dayName(v.day)}, ${v.cost} Münzen</span><button class="ghost" data-no="${v.id}">Ablehnen</button><button class="cta" data-yes="${v.id}">Freigeben</button></li>`).join('')}</ul>
        <p class="note">Die Zeit stellst du danach selbst ein: in der PlayStation Family App unter „Spielzeit“ für heute.</p>` : '<p class="note">Gerade wartet kein Gutschein.</p>'}</section>
      <section><h3>Heute</h3><p class="big">${S.day.n} Aufgaben</p><p class="note">${S.day.n ? `${S.day.r} davon beim ersten Versuch richtig` : 'Noch nichts gerechnet'}</p></section>
      <section><h3>Münzstand</h3><div class="row"><button class="step" data-c="-10">−10</button><button class="step" data-c="-1">−1</button><b class="big" id="bal">${L.fmt(S.coins)}</b><button class="step" data-c="1">+1</button><button class="step" data-c="10">+10</button></div></section>
      <section class="wide"><h3>Das übt er gerade noch</h3>${weak.length ? `<div class="weak">${weak.map(([k, s]) => `<span><b>${L.text(L.parse(k))}</b> ${s.w}-mal falsch</span>`).join('')}</div>` : '<p class="note">Keine offenen Fehler. Falsch gelöste Aufgaben stehen hier, bis sie zweimal hintereinander sitzen.</p>'}</section>
      <section><h3>Regeln</h3>
        <label>Münzen für 1 Minute<select id="rate">${opt([1, 2, 3, 4, 5], S.set.rate, v => v)}</select></label>
        <label>Höchstens pro Tag<select id="limit">${opt([15, 30, 45, 60, 90, 120], S.set.limit, v => v + ' Minuten')}</select></label>
        <label>Alle Planeten freischalten<input type="checkbox" id="all" ${S.set.all ? 'checked' : ''}></label>
        <label>Töne<input type="checkbox" id="sound" ${S.set.sound ? 'checked' : ''}></label>
        <button class="ghost" id="newpin">PIN ändern</button></section>
      <section><h3>Gerätetest</h3><ul class="test" id="test"></ul></section>
      <section class="wide"><h3>Persönliche Begrüßung</h3>
        <label>Name deines Kindes<input type="text" id="name" maxlength="20" autocomplete="off"></label>
        <textarea id="words" rows="7" maxlength="700" aria-label="Begrüßungstext"></textarea>
        <div class="row"><button class="ghost" id="peek">Speichern und ansehen</button><span class="note">Name und Text bleiben auf diesem Gerät.</span></div></section>
      <section class="wide"><h3>Sicherung</h3><p class="note">Kopiere diesen Text an einen sicheren Ort. Zum Wiederherstellen fügst du ihn hier ein.</p>
        <textarea id="dump" rows="3" spellcheck="false" aria-label="Sicherungstext"></textarea><div class="row"><button class="ghost" id="make">Sicherung anzeigen</button><button class="ghost" id="load">Wiederherstellen</button><span id="msg" role="status"></span></div></section></main>`, 'page parents');

    const settle = (id, st) => { const v = S.vouchers.find(x => x.id === +id); if (!v || v.st !== 'wait') return; v.st = st; if (st === 'no') S.coins += v.cost; save(); panel(); };
    $$('[data-yes]').forEach(b => b.onclick = () => settle(b.dataset.yes, 'ok'));
    $$('[data-no]').forEach(b => b.onclick = () => settle(b.dataset.no, 'no'));
    $$('[data-c]').forEach(b => b.onclick = () => { addCoins(Math.max(-S.coins, +b.dataset.c)); $('#bal').textContent = L.fmt(S.coins); });
    $('#rate').onchange = e => { S.set.rate = +e.target.value; save(); };
    $('#limit').onchange = e => { S.set.limit = +e.target.value; save(); };
    $('#all').onchange = e => { S.set.all = e.target.checked; save(); };
    $('#sound').onchange = e => { S.set.sound = e.target.checked; save(); };
    $('#name').value = S.name; $('#words').value = S.letter || LETTER;
    $('#peek').onclick = () => { const w = $('#words').value.trim(); S.name = $('#name').value.trim().slice(0, 20); S.letter = w === LETTER ? '' : w; save(); letter(); };
    $('#newpin').onclick = () => setPin(panel, true);
    $('#make').onclick = () => { const a = $('#dump'); a.value = JSON.stringify({ ...S, deck: undefined }); a.focus(); a.select(); $('#msg').textContent = 'Jetzt kopieren.'; };
    $('#load').onclick = () => {
      let o; try { o = JSON.parse($('#dump').value); } catch { /* unten behandelt */ }
      if (!o || typeof o.coins !== 'number') return void ($('#msg').textContent = 'Das ist keine gültige Sicherung.');
      const pin = S.pin; S = clean(o); S.pin = pin; save(); panel(); $('#msg').textContent = 'Wiederhergestellt.';
    };
    deviceTest();
  }

  async function deviceTest() {
    const box = $('#test'); save();
    let offline = false; try { const c = await caches.open('orbit100-v1'); offline = !!navigator.serviceWorker.controller && (await c.keys()).length >= 8; } catch { /* nicht verfügbar */ }
    let fixed = false; try { fixed = await navigator.storage.persisted(); } catch { /* nicht verfügbar */ }
    const full = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || !!document.fullscreenElement;
    const rows = [
      [storeOk, storeOk ? `Speichern klappt (${S.starts}. Start, zuerst am ${S.first.split('-').reverse().join('.')})` : 'Speichern klappt nicht'],
      [fixed, fixed ? 'Speicher ist vor dem Aufräumen geschützt' : 'Speicher nicht geschützt, bitte ab und zu sichern'],
      [offline, offline ? 'Bereit für Betrieb ohne Internet' : 'Ohne Internet noch nicht bereit, einmal neu laden'],
      [full, full ? 'Läuft im Vollbild' : 'Läuft gerade nicht im Vollbild'],
      [true, `Bildfläche ${innerWidth} × ${innerHeight}`]];
    box.innerHTML = rows.map(([ok, t]) => `<li class="${ok ? 'yes' : 'nope'}">${t}</li>`).join('');
  }

  const ROUTES = { home, shop, parents, letter };
  let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => sky(skyCv, accent), 200); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (S.pin) start(); else { tint(byId(S.last).accent); setPin(start, false); }
  frame = requestAnimationFrame(loop);
})();
