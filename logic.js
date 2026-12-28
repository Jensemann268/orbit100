// Rechenlogik ohne Oberfläche, damit sie einzeln testbar ist.
(function (root) {
  const PLANETS = [
    { id: 'kupra', name: 'Kupra', kind: 'mul', tables: [2, 5, 10], title: 'Malaufgaben mit 2, 5 und 10', accent: '#ff9d6b' },
    { id: 'velia', name: 'Velia', kind: 'mul', tables: [3, 4, 6], title: 'Malaufgaben mit 3, 4 und 6', accent: '#63d8c5', after: 'kupra' },
    { id: 'magnus', name: 'Magnus', kind: 'mul', tables: [7, 8, 9], title: 'Malaufgaben mit 7, 8 und 9', accent: '#f3bd74', after: 'velia' },
    { id: 'ignis', name: 'Ignis', kind: 'big', title: 'Große Malaufgaben bis 100', accent: '#ff6a4d', after: 'magnus' },
    { id: 'saphira', name: 'Saphira', kind: 'div', divisors: [2, 3, 4, 5], title: 'Geteilt mit Rest, durch 2 bis 5', accent: '#6fb2ff' },
    { id: 'aurelia', name: 'Aurelia', kind: 'div', divisors: [6, 7, 8, 9, 10], title: 'Geteilt mit Rest, durch 6 bis 10', accent: '#c9a2ff', after: 'saphira' }
  ];
  const MISSION = 10, BONUS = 5, PASS = 7;

  const int = (lo, hi, rnd) => lo + Math.floor(rnd() * (hi - lo + 1));
  const pick = (arr, rnd) => arr[Math.floor(rnd() * arr.length)];

  const key = t => t.k === 'm' ? `m:${t.a}:${t.b}` : `d:${t.n}:${t.d}`;
  function parse(k) {
    const m = /^([md]):(\d{1,3}):(\d{1,2})$/.exec(k);
    if (!m) return null;
    const x = +m[2], y = +m[3];
    if (x < 1 || y < 1) return null;
    return m[1] === 'm' ? { k: 'm', a: x, b: y } : { k: 'd', n: x, d: y };
  }
  const isBig = t => t.k === 'm' && Math.max(t.a, t.b) > 10;
  const solve = t => t.k === 'm' ? { q: t.a * t.b } : { q: Math.floor(t.n / t.d), r: t.n % t.d };
  const reward = t => isBig(t) || (t.k === 'd' && t.n % t.d > 0) ? 2 : 1;
  const text = t => t.k === 'm' ? `${t.a} × ${t.b}` : `${t.n} : ${t.d}`;

  function fits(p, t) {
    if (p.kind === 'big') return isBig(t);
    if (p.kind === 'mul') return t.k === 'm' && !isBig(t) && (p.tables.includes(t.a) || p.tables.includes(t.b));
    return t.k === 'd' && p.divisors.includes(t.d);
  }

  function generate(p, rnd = Math.random) {
    if (p.kind === 'div') {
      const d = pick(p.divisors, rnd), q = int(2, d === 10 ? 9 : 10, rnd);
      const r = rnd() < 0.2 ? 0 : int(1, d - 1, rnd);
      return { k: 'd', n: q * d + r, d };
    }
    let a, b;
    if (p.kind === 'big') { b = int(2, 8, rnd); a = int(11, Math.floor(100 / b), rnd); }
    else { a = pick(p.tables, rnd); b = int(2, 10, rnd); }
    return rnd() < 0.5 ? { k: 'm', a, b } : { k: 'm', a: b, b: a };
  }

  const isWeak = s => s.w > 0 && s.s < 2;

  // Bis zu drei früher falsch gelöste Aufgaben kommen in jede passende Mission.
  function mission(p, stats, rnd = Math.random) {
    const weak = Object.keys(stats).filter(k => isWeak(stats[k])).map(parse).filter(t => t && fits(p, t));
    const out = new Map();
    while (weak.length && out.size < 3) {
      const t = weak.splice(Math.floor(rnd() * weak.length), 1)[0];
      out.set(key(t), t);
    }
    while (out.size < MISSION) { const t = generate(p, rnd); out.set(key(t), t); }
    const list = [...out.values()];
    for (let i = list.length - 1; i > 0; i--) { const j = int(0, i, rnd); [list[i], list[j]] = [list[j], list[i]]; }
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
    if (x > 10) {
      const z = Math.floor(x / 10) * 10, e = x - z;
      return e ? `Zerlege die ${x}: Rechne ${z} × ${y} und ${e} × ${y}. Dann zählst du beides zusammen.` : `Rechne zuerst ${x / 10} × ${y}. Dann hängst du eine Null an.`;
    }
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

  root.Logic = { PLANETS, MISSION, BONUS, PASS, key, parse, solve, reward, text, fits, generate, mission, record, isWeak, hint, explain, fmt };
  if (typeof module !== 'undefined') module.exports = root.Logic;
})(typeof window !== 'undefined' ? window : globalThis);
