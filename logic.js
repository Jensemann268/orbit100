// Rechenlogik ohne Oberfläche, damit sie einzeln testbar ist.
(function (root) {
  const PLANETS = [
    { id: 'kupra', name: 'Kupra', kind: 'mul', tables: [2, 5, 10], title: 'Malaufgaben mit 2, 5 und 10', accent: '#ff9d6b' },
    { id: 'velia', name: 'Velia', kind: 'mul', tables: [3, 4, 6], title: 'Malaufgaben mit 3, 4 und 6', accent: '#63d8c5', after: 'kupra' },
    { id: 'magnus', name: 'Magnus', kind: 'mul', tables: [7, 8, 9], title: 'Malaufgaben mit 7, 8 und 9', accent: '#f3bd74', after: 'velia' },
    { id: 'ignis', name: 'Ignis', kind: 'mul', tables: [2, 3, 4, 5, 6, 7, 8, 9, 10], title: 'Das ganze Einmaleins gemischt', accent: '#ff6a4d', after: 'magnus' },
    { id: 'saphira', name: 'Saphira', kind: 'div', divisors: [2, 3, 4, 5], title: 'Geteilt mit Rest, durch 2 bis 5', accent: '#6fb2ff' },
    { id: 'aurelia', name: 'Aurelia', kind: 'div', divisors: [6, 7, 8, 9, 10], title: 'Geteilt mit Rest, durch 6 bis 10', accent: '#c9a2ff', after: 'saphira' }
  ];
  const MISSION = 10, BONUS = 5, PASS = 7;

  const int = (lo, hi, rnd) => lo + Math.floor(rnd() * (hi - lo + 1));

  const key = t => t.k === 'm' ? `m:${t.a}:${t.b}` : `d:${t.n}:${t.d}`;
  function parse(k) {
    const m = /^([md]):(\d{1,3}):(\d{1,2})$/.exec(k);
    if (!m) return null;
    const x = +m[2], y = +m[3];
    if (x < 1 || y < 1 || (m[1] === 'm' && (x > 10 || y > 10))) return null;
    return m[1] === 'm' ? { k: 'm', a: x, b: y } : { k: 'd', n: x, d: y };
  }
  const solve = t => t.k === 'm' ? { q: t.a * t.b } : { q: Math.floor(t.n / t.d), r: t.n % t.d };
  const reward = t => t.k === 'd' && t.n % t.d > 0 ? 2 : 1;
  const text = t => t.k === 'm' ? `${t.a} × ${t.b}` : `${t.n} : ${t.d}`;

  function fits(p, t) {
    if (p.kind === 'mul') return t.k === 'm' && (p.tables.includes(t.a) || p.tables.includes(t.b));
    return t.k === 'd' && p.divisors.includes(t.d);
  }

  // Vorrat: jede Aufgabe, die auf diesem Planeten vorkommen kann, genau einmal.
  function pool(p) {
    const out = [];
    if (p.kind === 'mul') {
      for (let a = 2; a <= 10; a++) for (let b = 2; b <= 10; b++) { const t = { k: 'm', a, b }; if (fits(p, t)) out.push(t); }
    } else {
      for (const d of p.divisors) for (let n = 2 * d; n <= Math.min(100, 11 * d - 1); n++) out.push({ k: 'd', n, d });
    }
    return out;
  }

  function shuffle(list, rnd) {
    for (let i = list.length - 1; i > 0; i--) { const j = int(0, i, rnd); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  }

  // 3 × 4 und 4 × 3 sollen nicht in derselben Mission stehen.
  const twin = t => t.k === 'm' ? `m:${Math.min(t.a, t.b)}:${Math.max(t.a, t.b)}` : key(t);
  const isWeak = s => s.w > 0 && s.s < 2;

  // Zieht eine Mission aus dem Vorrat. deck.left wird leerer, bis alles einmal dran war, dann neu gemischt.
  // Bis zu zwei früher falsch gelöste Aufgaben kommen absichtlich wieder.
  function mission(p, stats, deck, rnd = Math.random) {
    deck.left = deck.left || []; deck.recent = deck.recent || [];
    const out = new Map(), skipped = [];
    const weak = shuffle(Object.keys(stats).filter(k => isWeak(stats[k])).map(parse).filter(t => t && fits(p, t)), rnd);
    for (const t of weak) if (out.size < 2) out.set(twin(t), t);
    while (out.size < MISSION) {
      if (!deck.left.length) {
        const used = new Set([...out.values()].map(key).concat(skipped)), fresh = shuffle(pool(p).map(key).filter(k => !used.has(k)), rnd);
        // Was gerade erst dran war, kommt im neuen Stapel ganz zuletzt.
        deck.left = fresh.filter(k => deck.recent.includes(k)).concat(fresh.filter(k => !deck.recent.includes(k)));
      }
      const k = deck.left.pop(), t = parse(k);
      if (out.has(twin(t))) { if (key(out.get(twin(t))) !== k) skipped.push(k); } else out.set(twin(t), t);
    }
    deck.left.push(...skipped);
    const list = shuffle([...out.values()], rnd);
    deck.recent = list.map(key);
    return list;
  }
  function record(stats, t, right) {
    const k = key(t), s = stats[k] || { r: 0, w: 0, s: 0 };
    if (right) { s.r++; s.s++; } else { s.w++; s.s = 0; }
    stats[k] = s;
  }

  // Der Tipp zeigt den Weg, nie das Ergebnis.
  function hint(t, given) {
    if (t.k === 'd') {
      if (given && given.r >= t.d) return `Der Rest muss kleiner als ${t.d} sein. Passt die ${t.d} noch einmal hinein?`;
      return `Welche Zahl aus der ${t.d}er-Reihe kommt am nächsten an ${t.n} heran, ohne größer zu sein?`;
    }
    const x = Math.max(t.a, t.b), y = Math.min(t.a, t.b);
    if (x === 10) return 'Mal 10 ist leicht: Hänge an die andere Zahl eine Null an.';
    if (x === 9) return `Rechne zuerst 10 × ${y} = ${10 * y}. Dann nimmst du einmal ${y} weg.`;
    if (x > 5) return `Zerlege die ${x}: 5 × ${y} = ${5 * y}. Dazu kommt noch ${x - 5} × ${y}.`;
    if (x === 5) return `10 × ${y} = ${10 * y}. Mal 5 ist genau die Hälfte davon.`;
    return `Rechne ${y} + ${y}${x > 2 ? (' + ' + y).repeat(x - 2) : ''}.`;
  }

  function explain(t) {
    const s = solve(t);
    if (t.k === 'm') return `${t.a} × ${t.b} = ${s.q}`;
    return `${s.q} × ${t.d} = ${s.q * t.d}. ` + (s.r ? `Bis ${t.n} fehlen noch ${s.r}. Das ist der Rest.` : 'Das geht genau auf, der Rest ist 0.');
  }

  const fmt = c => { const w = Math.floor(c), h = c % 1 !== 0; return h ? (w ? w : '') + '½' : String(w); };

  root.Logic = { PLANETS, MISSION, BONUS, PASS, key, parse, solve, reward, text, fits, pool, mission, record, isWeak, hint, explain, fmt };
  if (typeof module !== 'undefined') module.exports = root.Logic;
})(typeof window !== 'undefined' ? window : globalThis);
