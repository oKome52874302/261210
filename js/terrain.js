'use strict';
/* ===== 地形生成：山地（北）→ 扇状地・氾濫原 → 海岸（南）。川は北端から海へ ===== */
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, o = 5) { let t = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { t += a * vnoise(x * f, y * f, s + i * 101); n += a; a *= 0.5; f *= 2; } return t / n; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

function bfsDist(srcTest, passTest) {
  const d = new Int16Array(N).fill(9999), q = new Int32Array(N); let h = 0, t = 0;
  for (let i = 0; i < N; i++) if (srcTest(i)) { d[i] = 0; q[t++] = i; }
  while (h < t) {
    const i = q[h++], x = i % W, y = (i / W) | 0, nd = d[i] + 1;
    if (x > 0 && d[i - 1] > nd && passTest(i - 1)) { d[i - 1] = nd; q[t++] = i - 1; }
    if (x < W - 1 && d[i + 1] > nd && passTest(i + 1)) { d[i + 1] = nd; q[t++] = i + 1; }
    if (y > 0 && d[i - W] > nd && passTest(i - W)) { d[i - W] = nd; q[t++] = i - W; }
    if (y < H - 1 && d[i + W] > nd && passTest(i + W)) { d[i + W] = nd; q[t++] = i + W; }
  }
  return d;
}

// 地形の種類（地形番号の百万の位で決まる。0〜999999は今までどおりの「海と川の平野」）
const TTYPES = [
  { k: 'std', n: '海と川の平野', d: '北に山、南に海。川が平野を流れる、いちばん素直な土地。' },
  { k: 'port', n: '海辺の港町', d: '海が近く、平地は細長い。港や海の幸を生かせるが、高潮に注意。', coast: 0.5, seaP: 0.27 },
  { k: 'basin', n: '山あいの盆地', d: '四方を山に囲まれた、海のない平らな土地。港はつくれず、川は南の谷から流れ出ていく。', basin: true },
  { k: 'river', n: '大河の平野', d: '太い川がゆったり流れる、広くて平らな土地。そのぶん浸水しやすい。', tilt: 0.55, wide: true, plain: 22 },
  { k: 'hills', n: '丘の多い土地', d: '起伏の多い丘陵地。浸水には強いが、坂が多く道づくりに工夫がいる。', hill: 1 },
];
const ttypeOf = seed => TTYPES[Math.floor(seed / 1e6) % TTYPES.length] || TTYPES[0];
function genTerrain(seed) {
  const rng = mulberry32(seed * 7919 + 13), TP = ttypeOf(seed);
  const e = new Float32Array(N);
  const tilt = (0.85 + rng() * 0.3) * (TP.tilt ? TP.tilt / 0.85 : 1), cx = rng();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = fbm(x / 30, y / 30, seed) * 0.55 + fbm(x / 9, y / 9, seed + 7, 3) * 0.035;
    v += (1 - y / H) * 0.6 * tilt;
    if (TP.hill) v += (fbm(x / 13, y / 13, seed + 21, 4) - 0.5) * 0.34;
    if (TP.basin) { const ex = Math.min(x, W - 1 - x) / (W / 2), ey = Math.min(y, H - 1 - y) / (H / 2), ed = Math.min(ex, ey); v += Math.pow(1 - Math.min(1, ed / 0.55), 2) * 0.75 - (1 - y / H) * 0.35; }
    const coast = (TP.coast || 0.66) + 0.14 * (fbm(x / 22, 3.7, seed + 3, 3) - 0.5) * 2 + 0.06 * Math.sin((x / W + cx) * 6.28);
    if (!TP.basin && y / H > coast) v -= (y / H - coast) * 1.6;
    e[y * W + x] = v;
  }
  let mn = Infinity, mx = -Infinity; for (let i = 0; i < N; i++) { mn = Math.min(mn, e[i]); mx = Math.max(mx, e[i]); }
  for (let i = 0; i < N; i++) e[i] = (e[i] - mn) / (mx - mn);
  const sorted = Array.from(e).sort((a, b) => a - b); const SEA = sorted[Math.floor(N * (TP.basin ? 0.03 : TP.seaP || 0.17))];
  // 海：南端から連結した低地
  const water = new Uint8Array(N);
  if (!TP.basin) { const q = []; for (let x = 0; x < W; x++) { const i = (H - 1) * W + x; if (e[i] < SEA) { water[i] = 2; q.push(i); } }
    while (q.length) { const i = q.pop(), x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (!water[j] && e[j] < SEA) { water[j] = 2; q.push(j); } } } }
  // 標高をメートルに：低地は平らに、山地は急に（べき乗カーブ）
  for (let i = 0; i < N; i++) {
    if (water[i]) { e[i] = -Math.min(40, (SEA - e[i]) * 400) - 1; continue; }
    const h = Math.max(0, (e[i] - SEA) / (1 - SEA)); e[i] = 0.8 + Math.pow(h, 3.2) * 520 + hash2(i, 1, seed) * 0.3;
  }
  for (let p = 0; p < 2; p++) { const c = Float32Array.from(e); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (water[i]) continue; let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * W + dx; if (!water[j]) { s += c[j]; n++; } } e[i] = s / n; } }
  // 川：北端の水源から河口へ。蛇行させながら谷を刻む
  const riverPath = [];
  const x0 = Math.floor(W * (0.36 + rng() * 0.28));
  let xm = -1, ym = -1;
  for (let tries = 0; tries < 60 && ym < 0; tries++) {
    const cxm = clamp(Math.round(x0 + (rng() - 0.5) * 36), 6, W - 7);
    for (let y = 0; y < H; y++) if (water[y * W + cxm] === 2) { if (y > H * 0.45) { xm = cxm; ym = y; } break; }
  }
  if (ym < 0) { xm = x0; ym = H - 1; }
  const ph = rng() * 6.28, amp = 3 + rng() * 4;
  let px = x0, py = 0;
  const pushP = (x, y) => { const i = y * W + x; if (riverPath[riverPath.length - 1] !== i) riverPath.push(i); };
  pushP(px, py);
  for (let y = 1; y <= ym; y++) {
    const t = y / ym;
    const tx = clamp(Math.round(x0 + (xm - x0) * t + amp * Math.sin(t * Math.PI * 3.2 + ph) * Math.sqrt(t) + (fbm(y / 7, 5.5, seed + 31, 2) - 0.5) * 6), 2, W - 3);
    while (px !== tx) { px += Math.sign(tx - px); pushP(px, py); }
    py = y; pushP(px, py);
    if (water[py * W + px] === 2) break;
  }
  let re = e[riverPath[0]];
  for (const i of riverPath) { re = Math.min(re, e[i]); e[i] = Math.max(-0.5, re - 0.35); re = e[i]; }
  for (let k = 0; k < riverPath.length; k++) {
    const i = riverPath[k]; water[i] = 1;
    if (k > riverPath.length * (TP.wide ? 0.12 : 0.5)) { const j = i + 1; if (i % W < W - 1 && !water[j]) { water[j] = 1; e[j] = Math.min(e[j], e[i]); } }
    if (TP.wide && k > riverPath.length * 0.4) for (const j of [i - 1, i + 2]) if (j >= 0 && j < N && Math.abs((j % W) - (i % W)) <= 2 && !water[j]) { water[j] = 1; e[j] = Math.min(e[j], e[i]); }
  }
  // 谷（氾濫原）を刻む：川からの距離に応じて川面の高さに寄せる。川沿い1マスは自然堤防、離れると段丘
  const dRiv0 = bfsDist(i => water[i] === 1, i => water[i] !== 2);
  const rElev = new Float32Array(N);
  { const q = []; const seen = new Uint8Array(N); for (let i = 0; i < N; i++) if (water[i] === 1) { rElev[i] = e[i]; seen[i] = 1; q.push(i); }
    for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (!seen[j]) { seen[j] = 1; rElev[j] = rElev[i]; q.push(j); } } } }
  for (let i = 0; i < N; i++) {
    if (water[i]) continue; const d = dRiv0[i], PL = TP.plain || 14; if (d > PL) continue;
    const terrace = (hash2((i % W) >> 3, (i / W | 0) >> 3, seed + 9) > 0.5 ? 7 : 0);
    const target = Math.max(0.8, rElev[i] + 1.2 + (TP.plain ? 0.3 : 0.45) * d + (d > 7 ? terrace : 0) + (d === 1 ? 1.6 : 0));
    const k = Math.pow(1 - d / (PL + 1), 1.2);
    if (e[i] > target) e[i] = e[i] * (1 - k) + target * k;
  }
  // 派生量
  const slopeP = new Float32Array(N), forest = new Uint8Array(N), fert = new Float32Array(N), gw = new Float32Array(N), flood = new Float32Array(N);
  const dRiver = bfsDist(i => water[i] === 1, () => true), dSea = bfsDist(i => water[i] === 2, () => true);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (water[i]) continue;
    let m = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (water[j]) continue; m = Math.max(m, Math.abs(e[i] - e[j])); }
    slopeP[i] = m / TILE_M * 100;
    const nf = fbm(x / 11, y / 11, seed + 50, 3);
    forest[i] = ((e[i] > 90 && nf > 0.38) || (nf > 0.6 && e[i] > 12)) && dRiver[i] > 2 ? 1 : 0;
    fert[i] = clamp(0.7 * Math.max(0, 1 - dRiver[i] / 13) + 0.45 * fbm(x / 10, y / 10, seed + 77, 3) - slopeP[i] / 25 - (e[i] > 120 ? 0.2 : 0), 0, 1);
    gw[i] = clamp(0.8 * Math.max(0, 1 - dRiver[i] / 15) + (1 - e[i] / 80) * 0.3, 0, 1);
    const h = e[i] - rElev[i];
    let f = dRiver[i] <= 12 ? clamp(1 - (h - 1) / 4.5, 0, 1) * clamp(1 - dRiver[i] / 13, 0, 1) : 0;
    if (dRiver[i] === 1) f *= 0.6; // 自然堤防はやや安全
    if (dSea[i] <= 5 && e[i] < 3.5) f = Math.max(f, 0.55 * (1 - dSea[i] / 6)); // 高潮
    flood[i] = clamp(f, 0, 1);
  }
  return { seed, elev: e, water, slopeP, forest, fert, gw, flood, dRiver, dSea, riverPath };
}
const elevM = (T, i) => T.elev[i] < 10 ? Math.round(T.elev[i] * 10) / 10 : Math.round(T.elev[i]);
