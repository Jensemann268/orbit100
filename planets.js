// Alle Planeten und der Himmel werden berechnet, es gibt keine Bilddateien.
(function () {
  const LOOK = {
    kupra: { seed: 11, scale: 2.6, stops: ['#2e1420', '#7d3a32', '#c96f4a', '#f0ab78', '#ffe0b8'], tilt: 0.2, speed: 0.012 },
    velia: { seed: 27, scale: 1.7, stops: ['#06344c', '#0b6177', '#1f9d95', '#7fcf9d', '#f3f7dc'], tilt: 0.4, speed: 0.014, clouds: true },
    magnus: { seed: 5, scale: 1.6, bands: 15, turb: 4.5, stops: ['#5a2c24', '#a8623d', '#dba568', '#f6dcae', '#fff4dc'], tilt: 0.16, speed: 0.024 },
    ignis: { seed: 42, scale: 2.4, ridged: true, stops: ['#160a14', '#2c1019', '#6e1a1a', '#f0512a', '#ffd878'], tilt: -0.2, speed: 0.01 },
    saphira: { seed: 63, scale: 1.5, bands: 7, turb: 3, stops: ['#0b1f5e', '#1c4fa8', '#3f8ae0', '#8cc8ff', '#ebf8ff'], tilt: -0.42, speed: 0.018 },
    aurelia: { seed: 88, scale: 1.4, bands: 19, turb: 1.8, stops: ['#3b2468', '#6e4bab', '#a888dc', '#e6cdf3', '#fff0dd'], tilt: 0.36, speed: 0.02, ring: ['#e8cff5', '#8d6cc4'] }
  };

  function makeNoise(seed) {
    let s = seed * 9301 + 49297;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    const v = Float32Array.from({ length: 256 }, rnd), P = new Uint8Array(512);
    for (let i = 0; i < 512; i++) P[i] = p[i & 255];
    const f = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
    const at = (x, y, z) => v[P[P[P[x & 255] + (y & 255)] + (z & 255)]];
    const n3 = (x, y, z) => {
      const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = f(x - X), w = f(y - Y), q = f(z - Z);
      return mix(
        mix(mix(at(X, Y, Z), at(X + 1, Y, Z), u), mix(at(X, Y + 1, Z), at(X + 1, Y + 1, Z), u), w),
        mix(mix(at(X, Y, Z + 1), at(X + 1, Y, Z + 1), u), mix(at(X, Y + 1, Z + 1), at(X + 1, Y + 1, Z + 1), u), w), q);
    };
    return (x, y, z, oct) => {
      let sum = 0, amp = 0.5, tot = 0;
      for (let i = 0; i < oct; i++) { sum += amp * n3(x, y, z); tot += amp; amp *= 0.5; x = x * 2.03 + 7; y = y * 2.03 + 3; z = z * 2.03 + 5; }
      return sum / tot;
    };
  }

  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x;
  function ramp(stops, v) {
    const x = clamp(v) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), t = x - i;
    return stops[i].map((c, k) => c + (stops[i + 1][k] - c) * t);
  }

  const texCache = {};
  function texture(id) {
    if (texCache[id]) return texCache[id];
    const L = LOOK[id], W = 512, H = 256, out = new Uint32Array(W * H), noise = makeNoise(L.seed), stops = L.stops.map(rgb);
    for (let y = 0; y < H; y++) {
      const lat = (y / (H - 1) - 0.5) * Math.PI, cy = Math.cos(lat), py = Math.sin(lat);
      for (let x = 0; x < W; x++) {
        const lon = x / W * Math.PI * 2, px = Math.cos(lon) * cy, pz = Math.sin(lon) * cy, k = L.scale;
        let n = noise(px * k + 20, py * k * (L.bands ? 2.5 : 1) + 20, pz * k + 20, 5), v;
        if (L.bands) v = 0.5 + 0.42 * Math.sin(py * L.bands + (n - 0.5) * L.turb * 2) + (n - 0.5) * 0.5;
        else if (L.ridged) { const r = 1 - Math.abs(n - 0.5) * 9; v = Math.max((n - 0.3) * 0.7, r); }
        else v = (n - 0.5) * 2.5 + 0.5;
        let c = ramp(stops, v);
        if (L.clouds) {
          const m = clamp((noise(px * 2.6 + 60, py * 5 + 60, pz * 2.6 + 60, 4) - 0.54) * 5) * 0.85;
          c = c.map(q => q + (250 - q) * m);
        }
        out[y * W + x] = (c[2] & 255) << 16 | (c[1] & 255) << 8 | (c[0] & 255);
      }
    }
    return texCache[id] = { W, H, out };
  }

  const mapCache = {};
  function sphereMap(D, tilt) {
    const k = D + ':' + tilt;
    if (mapCache[k]) return mapCache[k];
    const n = D * D, row = new Int32Array(n), col = new Int32Array(n), alpha = new Uint32Array(n), R = D / 2, c = Math.cos(tilt), s = Math.sin(tilt);
    for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) {
      const i = y * D + x, dx = (x + 0.5 - R) / (R - 1), dy = (y + 0.5 - R) / (R - 1), d = Math.hypot(dx, dy);
      const a = clamp((1 - d) * (R - 1) + 0.5);
      if (!a) continue;
      const f = d > 1 ? 1 / d : 1, X = (dx * c + dy * s) * f, Y = (-dx * s + dy * c) * f, Z = Math.sqrt(Math.max(0, 1 - X * X - Y * Y));
      row[i] = Math.min(255, Math.floor((Math.asin(Y) / Math.PI + 0.5) * 256)) * 512;
      col[i] = Math.floor((Math.atan2(X, Z) / (2 * Math.PI) + 1) * 512);
      alpha[i] = Math.round(a * 255) << 24;
    }
    return mapCache[k] = { row, col, alpha };
  }

  class Planet {
    constructor(canvas, size) {
      this.cv = canvas; this.S = canvas.width = canvas.height = size;
      this.D = Math.round(size * 0.6);
      this.ctx = canvas.getContext('2d');
      this.off = document.createElement('canvas'); this.off.width = this.off.height = this.D;
      this.octx = this.off.getContext('2d');
      this.img = this.octx.createImageData(this.D, this.D);
      this.buf = new Uint32Array(this.img.data.buffer);
    }
    set(id, accent) { this.id = id; this.accent = accent; this.L = LOOK[id]; this.tex = texture(id); this.map = sphereMap(this.D, this.L.tilt); }
    ring(front) {
      const { ctx, S, D, L } = this, R = D / 2;
      ctx.save(); ctx.translate(S / 2, S / 2); ctx.rotate(L.tilt);
      ctx.beginPath(); ctx.rect(-S, front ? 0 : -S, S * 2, S); ctx.clip();
      ctx.scale(1, 0.27);
      for (let i = 0; i < 22; i++) {
        const q = i / 21; if (i === 13 || i === 14) continue;
        ctx.beginPath(); ctx.arc(0, 0, R * (1.22 + q * 0.4), 0, Math.PI * 2);
        ctx.lineWidth = R * 0.021; ctx.strokeStyle = L.ring[i % 3 ? 0 : 1];
        ctx.globalAlpha = 0.3 + 0.55 * Math.sin(q * Math.PI); ctx.stroke();
      }
      ctx.restore();
    }
    draw(time) {
      const { ctx, S, D, buf, map, tex, L } = this, R = D / 2, C = S / 2, shift = Math.floor(time * L.speed * 512);
      const { row, col, alpha } = map, T = tex.out;
      for (let i = 0; i < buf.length; i++) buf[i] = alpha[i] ? T[row[i] + ((col[i] + shift) & 511)] | alpha[i] : 0;
      this.octx.putImageData(this.img, 0, 0);
      ctx.clearRect(0, 0, S, S);
      let g = ctx.createRadialGradient(C - R * 0.12, C - R * 0.12, R * 0.9, C - R * 0.06, C - R * 0.06, R * 1.38);
      g.addColorStop(0, this.accent + '80'); g.addColorStop(0.35, this.accent + '2e'); g.addColorStop(1, this.accent + '00');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      if (L.ring) this.ring(false);
      ctx.drawImage(this.off, C - R, C - R);
      ctx.save(); ctx.beginPath(); ctx.arc(C, C, R, 0, Math.PI * 2); ctx.clip();
      g = ctx.createRadialGradient(C - R * 0.5, C - R * 0.55, R * 0.1, C - R * 0.32, C - R * 0.36, R * 1.45);
      g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(0.3, 'rgba(10,12,40,0)'); g.addColorStop(0.62, 'rgba(5,7,28,.5)'); g.addColorStop(1, 'rgba(3,5,20,.97)');
      ctx.fillStyle = g; ctx.fillRect(C - R, C - R, D, D);
      g = ctx.createRadialGradient(C + R * 0.1, C + R * 0.1, R * 0.86, C + R * 0.08, C + R * 0.08, R * 1.12);
      g.addColorStop(0, this.accent + '00'); g.addColorStop(1, this.accent + 'b0');
      ctx.fillStyle = g; ctx.fillRect(C - R, C - R, D, D);
      ctx.restore();
      if (L.ring) this.ring(true);
    }
  }

  // Himmel: weicher Nebel aus Rauschen, darüber Sterne in zwei Größen.
  function sky(cv, accent) {
    const dpr = Math.min(2, devicePixelRatio || 1), W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr, ctx = cv.getContext('2d');
    const q0 = 160 / Math.max(W, H), w = Math.max(1, Math.round(W * q0)), h = Math.max(1, Math.round(H * q0)), t = document.createElement('canvas'); t.width = w; t.height = h;
    const c = t.getContext('2d'), im = c.createImageData(w, h), noise = makeNoise(7), a = rgb(accent), deep = [6, 9, 27], blue = [38, 48, 122];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = noise(x / 42, y / 42, 1, 5), m = noise(x / 30 + 9, y / 30 + 9, 4, 4), i = (y * w + x) * 4;
      const p = clamp((n - 0.42) * 2.6), q = clamp((m - 0.52) * 3) * p;
      for (let k = 0; k < 3; k++) im.data[i + k] = deep[k] + (blue[k] - deep[k]) * p * 0.7 + (a[k] - deep[k]) * q * 0.3;
      im.data[i + 3] = 255;
    }
    c.putImageData(im, 0, 0);
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(t, 0, 0, W, H);
    let s = 1234; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 420; i++) {
      const x = rnd() * W, y = rnd() * H, b = rnd(), r = (b > 0.96 ? 1.7 : b > 0.8 ? 1 : 0.55) * dpr;
      ctx.globalAlpha = 0.25 + rnd() * 0.7; ctx.fillStyle = rnd() > 0.8 ? '#ffe2bd' : '#dfe8ff';
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      if (b > 0.985) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 7); g.addColorStop(0, 'rgba(200,220,255,.55)'); g.addColorStop(1, 'rgba(200,220,255,0)');
        ctx.fillStyle = g; ctx.fillRect(x - r * 7, y - r * 7, r * 14, r * 14);
      }
    }
    ctx.globalAlpha = 1;
  }

  window.Space = { Planet, sky };
})();
