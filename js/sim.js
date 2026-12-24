'use strict';
/* ===== シミュレーション本体（DOM非依存） ===== */
let S = null, T = null, D = null;
const HOOK = { tip: () => {}, toast: () => {}, event: () => {}, gameover: () => {} };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const rnd = Math.random;
/* 出来事（災害・政策・誘致など）の乱数は、地図番号と年月で決める：同じ地図番号なら友達と同じ出来事が起きる */
let ernd = Math.random;
function monthRng(seed, m) { let a = (seed * 2654435761 ^ (m + 1) * 40503) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const zKey = z => ZDEF[z].key;
const yearOf = m => 2027 + Math.floor(m / 12);

/* ---------- 初期化 ---------- */
const DIFF = {
  easy: { name: 'かんたん', funds: 1000000, dis: 0.35, go: false, water: 2500, grant: 1.3, cap: 1.1 },
  normal: { name: 'ふつう', funds: 600000, dis: 1, go: true, water: 800, grant: 1, cap: 1 },
  hard: { name: 'むずかしい', funds: 300000, dis: 1.3, go: true, water: 500, grant: 0.85, cap: 0.82 },
};
const DF = () => (S && DIFF[S.diff]) || DIFF.normal;
function newState(seed, name, funds, diff, theme) {
  T = genTerrain(seed);
  S = {
    v: 1, seed, name, month: 0, funds: funds ?? DIFF[diff || 'normal'].funds, diff: diff || 'normal', yearStart: { pop: 0, funds: funds ?? DIFF[diff || 'normal'].funds }, rates: { res: 6, prop: 1.4, corp: 6 },
    road: new Uint8Array(N), rail: new Uint8Array(N), zone: new Uint8Array(N), lvl: new Uint8Array(N), levee: new Uint8Array(N), cleared: new Uint8Array(N), deco: new Uint8Array(N),
    facs: [], bonds: [], neighbors: NEIGHBOR_TPL.map(n => ({ ...n })), agree: {}, tips: {}, missions: {}, hist: [], log: [], events: {},
    econ: { phase: rnd() * 6.28, index: 1 }, born: new Uint16Array(N), towns: [], names: {}, bus: [], chron: [], pins: [], props: [], theme: theme || 'free', approval: 60, grant: 0, streak: 0, lowAp: 0, promise: null, boost: {}, fid: 1,
  };
  placeStubs();
  if (S.theme === 'ind') S.boost.factory = 300;
  initDerived();
}
function placeStubs() {
  const rx = T.riverPath[0] % W;
  for (const nb of S.neighbors) {
    let pts = [];
    if (nb.edge === 'E') for (let o = 0; o < 40; o++) for (const s of [1, -1]) pts.push([W - 1, Math.round(H * 0.38) + o * s, -1, 0]);
    if (nb.edge === 'W') for (let o = 0; o < 40; o++) for (const s of [1, -1]) pts.push([0, Math.round(H * 0.5) + o * s, 1, 0]);
    if (nb.edge === 'N') for (let o = 0; o < 40; o++) for (const s of [1, -1]) pts.push([rx + 5 + o * s, 0, 0, 1]);
    if (nb.edge === 'NE') for (let o = 0; o < 40; o++) for (const s of [1, -1]) pts.push([Math.round(W * 0.86) + o * s, 0, 0, 1]);
    for (const lim of [30, 80, 1e9]) { // 急な山しかないとき（盆地など）は、峠道として傾斜の条件をゆるめる
      for (const [x, y, dx, dy] of pts) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        let ok = true; const st = [];
        for (let k = 0; k < 4; k++) { const i = (y + dy * k) * W + x + dx * k; if (T.water[i] || T.slopeP[i] > lim || S.road[i]) { ok = false; break; } st.push(i); }
        if (!ok) continue;
        nb.stub = st.slice(0, 3); nb.ex = x; nb.ey = y; nb.dx = dx; nb.dy = dy;
        for (const i of nb.stub) { S.road[i] = 1; S.cleared[i] = 1; }
        break;
      }
      if (nb.stub) break;
    }
  }
}
function initDerived() {
  D = { facAt: new Int32Array(N).fill(-1), comp: new Int32Array(N), mainComp: -1, accDist: new Uint8Array(N), accRoad: new Int32Array(N),
    cov: {}, lv: new Float32Array(N), price: new Float32Array(N), pol: new Float32Array(N), traffic: new Float32Array(N), cong: new Float32Array(N),
    central: new Float32Array(N), popNear: new Float32Array(N), levProt: new Float32Array(N), distOut: new Float32Array(N).fill(1e9), distOut0: new Float32Array(N).fill(1e9), distMkt: new Float32Array(N).fill(1e9),
    crop: new Uint8Array(N), dem: { r: 0, c: 0, o: 0, i: 0, a: 0 }, tot: { pop: 0, jobs: 0, jc: 0, jo: 0, ji: 0, ja: 0, jp: 0 },
    flow: { workers: 0, localFilled: 0, outCommute: 0, inCommute: 0, unemployed: 0, unempRate: 0, dayNight: 1 },
    railLinks: new Set(), util: {}, fin: null, avgCommute: 0, localShare: 0, fiscalIdx: 0, debtRatio: 0, dirtyNet: true, dirtyCov: true, ver: 0 };
  rebuildFacAt(); rebuildNetwork(); rebuildCoverage(); recomputeTotals(); computeFields(); computeTraffic(); computeDemand();
}

/* ---------- 共通 ---------- */
const hasHall = () => S.facs.some(f => f.t === 'cityhall');
const tileJobs = i => { const z = S.zone[i]; return z ? ZDEF[z].jobs[S.lvl[i]] : 0; };
const tilePop = i => { const z = S.zone[i]; return z ? ZDEF[z].pop[S.lvl[i]] : 0; };
function floodEff(i) { return T.flood[i] * (1 - D.levProt[i]); }
function rebuildFacAt() {
  D.facAt.fill(-1);
  S.facs.forEach((f, k) => { const d = FDEF[f.t]; for (let y = f.y; y < f.y + d.h; y++) for (let x = f.x; x < f.x + d.w; x++) D.facAt[y * W + x] = k; });
}
function blur(src, r, passes = 2) {
  let a = Float32Array.from(src), b = new Float32Array(N); const n = 2 * r + 1;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * W + clamp(x, 0, W - 1)];
      for (let x = 0; x < W; x++) { b[y * W + x] = s / n; s += a[y * W + clamp(x + r + 1, 0, W - 1)] - a[y * W + clamp(x - r, 0, W - 1)]; } }
    for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[clamp(y, 0, H - 1) * W + x];
      for (let y = 0; y < H; y++) { a[y * W + x] = s / n; s += b[clamp(y + r + 1, 0, H - 1) * W + x] - b[clamp(y - r, 0, H - 1) * W + x]; } }
  }
  return a;
}
// 最小ヒープ付きダイクストラ（4近傍・道路マスのみ）
function dijkstra(sources, pass, cost) {
  const dist = new Float64Array(N).fill(1e9), par = new Int32Array(N).fill(-1);
  const hk = [], hv = [];
  const push = (k, v) => { hk.push(k); hv.push(v); let c = hk.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (hk[p] <= hk[c]) break; [hk[p], hk[c]] = [hk[c], hk[p]]; [hv[p], hv[c]] = [hv[c], hv[p]]; c = p; } };
  const pop = () => { const k = hk[0], v = hv[0], lk = hk.pop(), lv = hv.pop(); if (hk.length) { hk[0] = lk; hv[0] = lv; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < hk.length && hk[l] < hk[m]) m = l; if (r < hk.length && hk[r] < hk[m]) m = r; if (m === c) break; [hk[m], hk[c]] = [hk[c], hk[m]]; [hv[m], hv[c]] = [hv[c], hv[m]]; c = m; } } return [k, v]; };
  for (const [i, c] of sources) if (c < dist[i]) { dist[i] = c; push(c, i); }
  while (hk.length) {
    const [d, i] = pop(); if (d > dist[i]) continue;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (!pass(j)) continue;
      const nd = d + cost(j); if (nd < dist[j]) { dist[j] = nd; par[j] = i; push(nd, j); } }
  }
  return { dist, par };
}

/* ---------- ネットワーク ---------- */
function compNear(f) {
  const d = FDEF[f.t]; let found = -1;
  for (let y = f.y - 2; y < f.y + d.h + 2; y++) for (let x = f.x - 2; x < f.x + d.w + 2; x++) {
    if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = y * W + x;
    if (S.road[i] && D.comp[i] >= 0) { if (D.comp[i] === D.mainComp) return D.comp[i]; if (found < 0) found = D.comp[i]; }
  }
  return found;
}
function rebuildNetwork() {
  const comp = D.comp; comp.fill(-1); let c = 0; const q = [];
  for (let s = 0; s < N; s++) {
    if (!S.road[s] || comp[s] >= 0) continue; comp[s] = c; q.length = 0; q.push(s);
    while (q.length) { const i = q.pop(), x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (S.road[j] && comp[j] < 0) { comp[j] = c; q.push(j); } } }
    c++;
  }
  D.mainComp = -1;
  const ch = S.facs.find(f => f.t === 'cityhall'); if (ch) D.mainComp = compNear(ch);
  for (const f of S.facs) f.conn = D.mainComp >= 0 && (f.t === 'station' ? true : compNear(f) === D.mainComp);
  for (const nb of S.neighbors) { const was = nb.conn; nb.conn = !!nb.stub && D.mainComp >= 0 && comp[nb.stub[0]] === D.mainComp; if (nb.conn && !was) { nb.justConn = true; if (!nb.everConn) { nb.everConn = 1; chron(`${nb.name}への道路が開通`); } } }
  // アクセス（道路から3マス以内）
  D.accDist.fill(99); D.accRoad.fill(-1); const qq = []; let h = 0;
  for (let i = 0; i < N; i++) if (S.road[i] && comp[i] === D.mainComp && D.mainComp >= 0) { D.accDist[i] = 0; D.accRoad[i] = i; qq.push(i); }
  while (h < qq.length) { const i = qq[h++]; if (D.accDist[i] >= 5) continue; const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx;
      if (T.water[j] || D.accDist[j] <= D.accDist[i] + 1) continue; D.accDist[j] = D.accDist[i] + 1; D.accRoad[j] = D.accRoad[i]; qq.push(j); } }
  // 鉄道：連結成分ごとに触れているマップ端と駅数
  const rc = new Int32Array(N).fill(-1); const info = []; let k = 0;
  for (let s = 0; s < N; s++) {
    if (!S.rail[s] || rc[s] >= 0) continue; const inf = { E: 0, W: 0, N: 0, st: 0 }; rc[s] = k; q.length = 0; q.push(s);
    while (q.length) { const i = q.pop(), x = i % W, y = (i / W) | 0;
      if (x === W - 1) inf.E = 1; if (x === 0) inf.W = 1; if (y === 0) inf.N = 1;
      for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (S.rail[j] && rc[j] < 0) { rc[j] = k; q.push(j); } } }
    info.push(inf); k++;
  }
  for (const f of S.facs) if (f.t === 'station') { const r = rc[f.y * W + f.x]; if (r >= 0) info[r].st++; }
  D.railLinks = new Set();
  for (const f of S.facs) if (f.t === 'station') {
    const r = rc[f.y * W + f.x]; const inf = r >= 0 ? info[r] : null;
    const links = []; if (inf) for (const nb of S.neighbors) { const e = nb.edge === 'NE' ? 'N' : nb.edge; if (inf[e]) links.push(nb.id); }
    f.active = !!inf && D.mainComp >= 0 && (inf.st >= 2 || links.length > 0) && compNear(f) === D.mainComp;
    f.why = f.active ? '' : !inf ? 'rail' : D.mainComp < 0 ? 'hall' : compNear(f) !== D.mainComp ? 'island' : 'one'; /* 動かない本当の理由 */
    if (f.active) links.forEach(l => D.railLinks.add(l));
  }
  D.dirtyNet = false; D.dirtyCov = true;
}
function rebuildCoverage() {
  for (const s of ['school', 'hospital', 'police', 'fire', 'park', 'station', 'bus']) D.cov[s] = new Float32Array(N);
  if (!S.bus) S.bus = [];
  const before = S.bus.length; S.bus = S.bus.filter(r => r.path.every(i => S.road[i])); if (S.bus.length < before) HOOK.toast('バス路線が廃止されました', '道路が撤去されて、路線が途切れました。');
  for (const r of S.bus) for (const st of r.stops) { const cx = st % W, cy = (st / W) | 0;
    for (let y = Math.max(0, cy - 4); y <= Math.min(H - 1, cy + 4); y++) for (let x = Math.max(0, cx - 4); x <= Math.min(W - 1, cx + 4); x++) { const dd = Math.hypot(x - cx, y - cy); if (dd > 4) continue; const v = 1 - dd / 4 * 0.6, i = y * W + x; if (v > D.cov.bus[i]) D.cov.bus[i] = v; } }
  for (const f of S.facs) {
    const d = FDEF[f.t]; if (!d.serv || !f.conn || (f.t === 'station' && !f.active)) continue;
    const cx = f.x + d.w / 2 - 0.5, cy = f.y + d.h / 2 - 0.5, r = d.r, arr = D.cov[d.serv];
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++) {
        const dd = Math.hypot(x - cx, y - cy); if (dd > r) continue; const v = 1 - (dd / r) * 0.6; const i = y * W + x; if (v > arr[i]) arr[i] = v;
      }
  }
  if (S.agree.teiju) { const a = D.cov.hospital; for (let i = 0; i < N; i++) a[i] = Math.min(1, a[i] + 0.3); }
  D.levProt.fill(0);
  for (let i = 0; i < N; i++) if (S.levee[i]) { const x0 = i % W, y0 = (i / W) | 0;
    for (let y = y0 - 5; y <= y0 + 5; y++) for (let x = x0 - 5; x <= x0 + 5; x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; const dd = Math.hypot(x - x0, y - y0); if (dd > 5.5) continue;
      const j = y * W + x; const v = 0.85 * Math.min(1, 1.25 - dd / 6); if (v > D.levProt[j]) D.levProt[j] = v; } }
  D.dirtyCov = false;
}

/* ---------- 集計 ---------- */
function recomputeTotals() {
  const t = { pop: 0, popLow: 0, jobs: 0, jc: 0, jo: 0, ji: 0, ja: 0, jp: 0, roads: 0, aves: 0, bridges: 0, rails: 0, crossings: 0, zoned: 0, built: 0, empty: 0, emptyI: 0 };
  let asset = 0;
  for (let i = 0; i < N; i++) {
    if (S.road[i]) { if (S.road[i] === 2) t.aves++; else t.roads++; if (T.water[i]) t.bridges++; if (S.rail[i] === 1) t.crossings++; }
    if (S.rail[i]) t.rails++;
    const z = S.zone[i]; if (!z) continue; t.zoned++;
    const l = S.lvl[i]; if (l) t.built++; else { t.empty++; if (z === 5) t.emptyI++; }
    const dz = ZDEF[z]; t.pop += dz.pop[l]; if (z === 1) t.popLow += dz.pop[l]; const j = dz.jobs[l]; t.jobs += j;
    if (z === 3) t.jc += j; else if (z === 4) t.jo += j; else if (z === 5) t.ji += j; else if (z === 6) t.ja += j; else t.jc += j;
    // 固定資産税の課税標準（万円）：土地＝地価×0.7（評価）×住宅用地特例、建物＝評価額の約5割
    const land = D.price[i] * 2500 / 10000 * 0.7 * (z === 1 ? 1 / 6 : z === 2 ? 1 / 3 : 1) * (l ? 1 : 0.5);
    asset += land + dz.val[l] * 0.5;
  }
  for (const f of S.facs) { const d = FDEF[f.t]; if (f.conn) { t.jobs += d.jobs; t.jp += d.jobs; } }
  D.tot = t; D.asset = asset;
  // 上水・下水・ごみ
  const u = { water: DF().water, waterDem: t.pop + t.jobs * 0.4, sewer: 0, waste: 0, wasteDem: t.pop + t.jobs * 0.3 };
  for (const f of S.facs) { const d = FDEF[f.t]; if (!f.conn) continue; if (d.water) u.water += d.water; if (d.sewer) u.sewer += d.sewer; if (d.waste) u.waste += d.waste; }
  if (S.agree.water) u.water += 20000;
  if (S.agree.gomi) u.waste += 1e9;
  if (S.events.garbageDeal) u.wasteDem += 3000;
  /* 足りない水とごみ処理は、近くの町から自動で買う（割高だが、困らない） */
  u.buyWater = Math.max(0, u.waterDem - u.water); u.buyWaste = t.pop > 2000 ? Math.max(0, u.wasteDem - u.waste) : 0; u.water += u.buyWater; u.waste += u.buyWaste;
  u.waterShort = u.waterDem > u.water * 1.05; u.waterTight = u.waterDem > u.water; /* 5%までの不足は成長が鈍るだけ */ u.waterRatio = u.waterDem > 0 ? Math.min(1, u.water / u.waterDem) : 1;
  u.untreated = Math.max(0, t.pop - u.sewer);
  u.wasteShort = t.pop > 2000 && u.wasteDem > u.waste; u.wasteSoon = false; u.wasteRatio = u.wasteDem > 0 ? Math.min(1, u.waste / u.wasteDem) : 1;
  D.util = u;
}

/* ---------- 地価・汚染・中心性 ---------- */
function computeFields() {
  const jm = new Float32Array(N), pm = new Float32Array(N), ps = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const z = S.zone[i]; if (z) { const l = S.lvl[i]; const j = ZDEF[z].jobs[l]; jm[i] = (z === 3 || z === 4) ? j * 1.5 : j * 0.4; pm[i] = ZDEF[z].pop[l]; if (z === 5) ps[i] += l * 0.14; }
    if (S.road[i]) ps[i] += Math.min(1, D.cong[i]) * 0.12;
  }
  for (const f of S.facs) { const d = FDEF[f.t]; if (d.pol) for (let y = f.y; y < f.y + d.h; y++) for (let x = f.x; x < f.x + d.w; x++) ps[y * W + x] += d.pol; if (f.t === 'port') ps[f.y * W + f.x] += 1; if (f.t === 'cityhall') jm[f.y * W + f.x] += 150; if (f.t === 'station' && f.active) jm[f.y * W + f.x] += 120; }
  D.central = blur(jm, 6); D.popNear = blur(pm, 4);
  const pb = blur(ps, 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const sx = Math.max(0, x - 2); D.pol[y * W + x] = Math.min(1, pb[y * W + sx] * 2.2); } // 西風：汚染は東へ
  const e = S.econ.index, wasteP = D.util.wasteShort ? (1 - D.util.wasteRatio) * 0.15 : 0;
  const cv = D.cov;
  for (let i = 0; i < N; i++) {
    if (T.water[i]) { D.lv[i] = 0; D.price[i] = 0; continue; }
    let s = 0.14;
    if (D.accDist[i] <= 3) s += 0.14;
    s += Math.min(0.5, Math.log1p(D.central[i] / 5) * 0.14);
    s += Math.min(0.3, Math.log1p(D.popNear[i] / 4) * 0.14);
    s += cv.station[i] * (S.theme === 'rail' ? 0.37 : 0.25) + cv.bus[i] * 0.07 + cv.park[i] * 0.12 + cv.school[i] * 0.08 + cv.hospital[i] * 0.05 + cv.police[i] * 0.06 + cv.fire[i] * 0.03;
    if (T.dSea[i] <= 4) s += 0.06;
    s -= floodEff(i) * 0.3 + D.pol[i] * 0.6 + Math.min(0.2, T.slopeP[i] / 100) + wasteP;
    s = clamp(s, 0, 1.5); D.lv[i] = s;
    D.price[i] = 6000 * Math.exp(3.2 * s) * (0.85 + 0.15 * e);
  }
}

/* ---------- 交通（BPR関数で混雑を考慮した最短経路割当） ---------- */
function computeTraffic() {
  const prev = D.traffic, next = new Float32Array(N), cong = D.cong;
  const mc = D.mainComp; if (mc < 0) { D.traffic = next; D.avgCommute = 0; return; }
  const cap = i => (S.road[i] === 2 ? 2200 : 700) * (S.rail[i] === 1 ? 0.6 : 1);
  const pass = j => S.road[j] && D.comp[j] === mc;
  const cost = j => (S.road[j] === 2 ? 0.75 : 1) * (S.rail[j] === 1 ? 1.6 : 1) * (1 + 0.15 * Math.pow(prev[j] / cap(j), 4));
  const js = []; const seen = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const r = D.accDist[i] <= 3 ? D.accRoad[i] : -1; if (r < 0 || seen[r]) continue; if (tileJobs(i) > 0 || (D.facAt[i] >= 0 && FDEF[S.facs[D.facAt[i]].t].jobs > 0)) { seen[r] = 1; js.push([r, 0]); } }
  const outs = []; for (const nb of S.neighbors) if (nb.conn) outs.push([nb.stub[0], 0]);
  for (const f of S.facs) if (f.t === 'port' && f.conn) { const r = nearestRoad(f); if (r >= 0) outs.push([r, 0]); }
  const J = js.length ? dijkstra(js, pass, cost) : null, O = outs.length ? dijkstra(outs, pass, cost) : null, O0 = outs.length ? dijkstra(outs, pass, j => (S.road[j] === 2 ? 0.75 : 1) * (S.rail[j] ? 1.6 : 1)) : null;
  const ch = S.facs.find(f => f.t === 'cityhall'); const mk = [...outs]; if (ch) { const r = nearestRoad(ch); if (r >= 0) mk.push([r, 0]); }
  const M = mk.length ? dijkstra(mk, pass, () => 1) : null;
  for (let i = 0; i < N; i++) { const r = D.accRoad[i]; D.distOut[i] = O && r >= 0 ? O.dist[r] + D.accDist[i] : 1e9; D.distOut0[i] = O0 && r >= 0 ? O0.dist[r] + D.accDist[i] : 1e9; D.distMkt[i] = M && r >= 0 ? M.dist[r] + D.accDist[i] : 1e9; }
  const fl = D.flow, fL = fl.workers > 0 ? fl.localFilled / fl.workers : 0, fO = fl.workers > 0 ? fl.outCommute / fl.workers : 0;
  let tw = 0, tt = 0; const outKm = Math.min(...S.neighbors.filter(n => n.conn).map(n => n.dist), 20);
  for (let i = 0; i < N; i++) {
    const p = tilePop(i); if (!p) continue; const r = D.accRoad[i]; if (r < 0) continue;
    const share = 0.75 - D.cov.station[i] * 0.45 - D.cov.bus[i] * 0.12; const w = p * 0.5;
    const walk = (P, amt) => { let j = r, g = 0; while (j >= 0 && g++ < 2000) { next[j] += amt; j = P.par[j]; } };
    if (J && fL > 0 && J.dist[r] < 1e8) { walk(J, w * fL * share); tw += w * fL; tt += w * fL * (10 + J.dist[r] * 0.18); }
    if (O && fO > 0 && O.dist[r] < 1e8) { walk(O, w * fO * share); const rail = D.cov.station[i] > 0 && D.railLinks.size ? 0.7 : 1; tw += w * fO; tt += w * fO * (10 + O.dist[r] * 0.18 + outKm * 2.0 * rail); }
  }
  for (let i = 0; i < N; i++) cong[i] = S.road[i] ? next[i] / cap(i) : 0;
  D.traffic = next; D.avgCommute = tw > 0 ? tt / tw : 0;
  let c = 0, n = 0; for (let i = 0; i < N; i++) if (S.road[i] && next[i] > 0) { c += Math.min(2, cong[i]); n++; } D.avgCong = n ? c / n : 0;
}
function nearestRoad(f) { const d = FDEF[f.t]; for (let y = f.y - 2; y < f.y + d.h + 2; y++) for (let x = f.x - 2; x < f.x + d.w + 2; x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = y * W + x; if (S.road[i] && D.comp[i] === D.mainComp) return i; } return -1; }

/* ---------- 需要（雇用・ハフモデル・経済基盤） ---------- */
function computeDemand() {
  const t = D.tot, pop = t.pop, workers = pop * 0.5, e = S.econ.index;
  const conn = S.neighbors.filter(n => n.conn);
  let outCap = 0, inLabor = 0;
  for (const nb of S.neighbors) { const rl = D.railLinks.has(nb.id); if (!nb.conn && !rl) continue; const rb = nb.conn ? (rl ? 1.6 : 1) : 0.6; // 鉄道だけでつながった市町も通勤先になる
    outCap += nb.jobs * 0.012 * rb * (14 / Math.max(6, nb.dist)) * 0.9 * e * DF().cap * (S.theme === 'bed' ? 1.5 : 1); /* ベッドタウンは隣町への通勤が主役 */ inLabor += nb.pop * 0.5 * 0.012 * rb; }
  const localFilled = Math.min(workers, t.jobs), outCommute = Math.min(workers - localFilled, outCap), unemployed = Math.max(0, workers - localFilled - outCommute);
  const inCommute = Math.min(Math.max(0, t.jobs - localFilled), inLabor);
  D.flow = { workers, localFilled, outCommute, inCommute, unemployed, unempRate: workers > 0 ? unemployed / workers : 0, dayNight: pop > 0 ? (pop + inCommute - outCommute) / pop : 1, outCap, inLabor, vacant: Math.max(0, t.jobs - localFilled - inCommute) };
  const ok = D.mainComp >= 0 && hasHall();
  // 住宅
  let r = 0;
  if (ok) {
    r = clamp((t.jobs + outCap - workers) / Math.max(150, workers * 0.25), -1, 1);
    if (conn.length) r += 0.12;
    if (S.theme === 'bed') r += 0.08; r += S.boost.res || 0; if (S.facs.some(f => f.t === 'stadium' && f.conn)) r += 0.06; // 大学など、住む理由が増える誘致
    r -= (S.rates.res - 6) * 0.1 + (S.rates.prop - 1.4) * 0.22;
    D.svc = (avgCovOverPop('school') + avgCovOverPop('hospital') + avgCovOverPop('police') + avgCovOverPop('fire') + avgCovOverPop('park')) / 5; r += D.svc * 0.25; // 公共サービスが整った街には人が集まる
    r += (S.approval - 50) / 250;
    if (D.avgCommute > 45) r -= (D.avgCommute - 45) / 60;
    if (D.util.waterShort) r = Math.min(r, -0.3);
  }
  // 商業：ハフモデル（最寄品 λ=3、買回品 λ=1.5）
  const bigOn = k => S.facs.some(f => f.t === k && f.conn);
  const A = (bigOn('stadium') ? 400 : 0) + t.jc + 20 + (S.theme === 'trade' ? 40 : 0) + (S.boost.shop > S.month ? 60 : 0) + S.facs.filter(f => f.t === 'michinoeki' && f.conn).length * 40 + (S.boost.com || 0);
  let r1 = 0, r2 = 0; for (const nb of S.neighbors) { const k = nb.conn ? 1 : 0.35; r1 += k * nb.retail / Math.pow(nb.dist, 3); r2 += k * nb.retail / Math.pow(nb.dist, 1.5); }
  const s1 = (A / 3.4) / (A / 3.4 + r1), s2 = (A / 1.84) / (A / 1.84 + r2); const share = 0.6 * s1 + 0.4 * s2;
  let inflow = 0; for (const nb of conn) inflow += nb.pop * 0.4 * (A / Math.pow(nb.dist, 1.5)) / (A / Math.pow(nb.dist, 1.5) + nb.retail / 1.84);
  const tour = (bigOn('stadium') && conn.length ? 1500 : 0) + (S.theme === 'tour' && conn.length ? 400 : 0) + (S.agree.tour ? 900 : 0) + S.facs.filter(f => f.t === 'michinoeki' && f.conn).length * 500 * (conn.length ? 1 : 0) * (S.boost.tourDown > S.month ? 0.6 : 1);
  const reqC = (pop * share + inflow + tour) * 0.12 * (0.85 + 0.15 * e);
  D.localShare = pop > 0 ? share : 0; D.reqC = reqC;
  let c = ok ? clamp((reqC - t.jc) / Math.max(12, t.jc * 0.3), -1, 1) - (S.rates.corp - 6) * 0.05 : 0;
  // 業務：中心地理論の需要閾値（人口1,500人）
  const edu = pop > 0 ? avgCovOverPop('school') : 0;
  const reqO = pop < 1500 ? 0 : (pop * 0.05 * (0.5 + 0.5 * edu) + (D.railLinks.size ? pop * 0.02 : 0) + pop * 0.03 * clamp((pop - 6000) / 14000, 0, 1)) * e + (S.boost.off || 0) + (S.facs.some(f => f.t === 'ic' && f.conn) ? 400 : 0);
  let o = ok ? clamp((reqO - t.jo) / Math.max(30, t.jo * 0.3), -1, 1) - (S.rates.corp - 6) * 0.08 : 0;
  // 工業：外部市場（基盤産業）
  const years = S.month / 12;
  let mkt = (conn.length ? 250 : 0) + conn.reduce((a, n) => a + n.jobs * 0.003, 0) + (S.facs.some(f => f.t === 'port' && f.conn) ? 1800 : 0) + (D.railLinks.size ? 200 : 0);
  mkt *= e * (1 + years * 0.03) * DF().cap; mkt += S.neighbors.filter(n => !n.conn && D.railLinks.has(n.id)).reduce((a, n) => a + n.jobs * 0.0015, 0); if (S.boost.factory) mkt += S.boost.factory; if (S.facs.some(f => f.t === 'ic' && f.conn)) mkt += 1500; mkt += S.boost.ind || 0;
  D.mktI = mkt;
  let i = ok ? clamp((mkt - t.ji) / Math.max(30, t.ji * 0.3), -1, 1) - (S.rates.corp - 6) * 0.1 : 0;
  // 農業
  const mktA = 150 + pop * 0.01 + conn.reduce((a2, n) => a2 + n.pop * 0.0005, 0) + (S.agree.tour ? 60 : 0);
  let a = ok ? clamp((mktA - t.ja) / Math.max(20, t.ja * 0.3), -1, 1) : 0;
  const nw = S.mode === 'free' ? { r: 0.8, c: 0.7, o: 0.7, i: 0.7, a: 0.6 } : { r, c, o, i, a }; /* 自由モード：区画を指定すれば育つ */
  for (const k in nw) D.dem[k] = D.dem[k] * 0.55 + nw[k] * 0.45;
}
function avgCovOverPop(s) { let a = 0, p = 0; for (let i = 0; i < N; i++) { const q = tilePop(i); if (q) { a += q * D.cov[s][i]; p += q; } } return p ? a / p : 0; }

/* ---------- 成長（付け値地代・ウェーバー・チューネン） ---------- */
function targetLevel(z, i) {
  const lv = S.mode === 'free' ? Math.min(1, D.lv[i] + 0.18) : D.lv[i]; /* 自由につくる：地価が低くても育ちやすい */
  if (z === 1) return 1 + (lv > 0.42 ? 1 : 0) + (lv > 0.7 ? 1 : 0);
  if (z === 2) return lv < 0.35 ? 1 : lv < 0.62 ? 2 : 3;
  if (z === 3) return D.popNear[i] < (S.mode === 'free' ? 0.35 : 0.8) ? 0 : 1 + (lv > 0.55 ? 1 : 0) + (lv > 0.85 ? 1 : 0);
  if (z === 4) return lv < 0.45 ? 0 : lv < 0.68 ? 1 : lv < 0.92 ? 2 : 3;
  if (z === 5) { const d0 = D.distOut0[i], sc = 1 - Math.min(1, (d0 + 0.35 * Math.max(0, D.distOut[i] - d0)) / 160); let t = sc > 0.05 ? 1 + (sc > 0.55 ? 1 : 0) + (sc > 0.8 ? 1 : 0) : 0; if (lv > 0.9) t = Math.min(t, 1); return t; }
  if (z === 6) {
    const dm = D.distMkt[i], profit = T.fert[i] * 1.1 - 0.2 - Math.min(1, dm / 160) * 0.5 - floodEff(i) * 0.1;
    D.crop[i] = dm < 25 ? 0 : dm < 60 ? 1 : 2;
    let t = profit > 0 ? 1 + (profit > 0.25 ? 1 : 0) + (profit > 0.5 ? 1 : 0) : 0; if (lv > 0.75) t = Math.min(t, 1); return t;
  }
  return 0;
}
// 区画が建たない（育たない）理由。調べる画面と警告で使う
function whyNot(i) {
  const z = S.zone[i]; if (!z) return ''; const l = S.lvl[i], k = zKey(z);
  if (!hasHall()) return '役場がない';
  if (D.accDist[i] > (z === 6 ? 5 : 3)) return '道路から遠い';
  if (D.util.waterShort && z <= 5) return '水不足';
  const tg = targetLevel(z, i); if (l < tg && D.dem[k] <= 0.02) return '需要がない';
  if (l < tg) return '';
  if (z === 3 && D.popNear[i] < 0.8) return '周りに住む人がいない';
  if (z === 4) return '地価が低い（業務地は地価の高い中心部向き）';
  if (z === 5) { if (D.distOut0[i] > 1e8) return '隣町・港へ道路が通じていない'; if (D.distOut[i] - D.distOut0[i] > 40) return '外への道が渋滞'; if (D.distOut0[i] > 140) return '外への出口から遠い'; if (D.lv[i] > 0.9) return '地価が高すぎる'; }
  if (z === 6) return '市場から遠い・土がやせている';
  if (l > 0) return '地価が上がれば大きくなる';
  return '';
}
function grow() {
  const ch = hasHall(), u = D.util;
  let built = 0;
  for (let i = 0; i < N; i++) {
    const z = S.zone[i]; if (!z) continue;
    const l = S.lvl[i], k = zKey(z), dem = D.dem[k];
    if (l > 0 && (!ch || D.accDist[i] > 5) && S.hamlet != null && Math.abs(i % W - S.hamlet % W) <= 5 && Math.abs(((i / W) | 0) - ((S.hamlet / W) | 0)) <= 3) continue; /* 最初の集落は、役場とつながるまでそのまま残る */
    if (!ch && l > 0) continue;
    let tgt = (ch && D.accDist[i] <= (z === 6 ? 5 : 3)) ? targetLevel(z, i) : 0;
    if (u.waterShort && z <= 5) tgt = Math.min(tgt, l);
    if (l < tgt && dem > 0.02) { if (rnd() < (0.05 + 0.3 * dem) * (S.month < 36 ? 0.5 : 1) * (u.waterTight && z <= 5 ? 0.5 : 1)) { if (!S.lvl[i]) { S.born[i] = S.month || 1; ensureTown(i); } S.lvl[i]++; S.cleared[i] = 1; built++; } }
    /* 減るときはゆっくり（1段だけ上回る建物はほとんど壊れない）：数か月で人口が乱高下しないように */
    else if (l > tgt) { if (rnd() < (l - tgt >= 2 ? 0.035 : 0.01)) S.lvl[i]--; }
    else if (l > 0 && dem < -0.35) { if (rnd() < 0.012 * -dem) S.lvl[i]--; }
    if (S.lvl[i] > 0 && u.waterShort && z <= 5 && rnd() < 0.02 * (1 - u.waterRatio)) S.lvl[i]--;
  }
  return built;
}

/* ---------- 財政 ---------- */
function bondPayment(b) { const r = b.rate / 12; return b.principal * r / (1 - Math.pow(1 + r, -b.term)); }
function standardTax() { const t = D.tot; return t.pop * 0.3 + D.asset * 0.014 / 12 + (t.jc + t.jo + t.ji) * 0.1; }
function monthlyFinance() {
  const t = D.tot, e = S.econ.index, f = D.flow, u = D.util;
  const rev = {
    res: (t.pop + (t.popLow || 0) * 0.5) * 0.3 * (S.rates.res / 6) * (0.8 + 0.2 * e) * (1 - f.unempRate * 0.6),
    prop: D.asset * (S.rates.prop / 100) / 12 + (S.boost.tax || 0), /* データセンターなど大きな設備の固定資産税 */
    corp: (t.jc + t.jo + t.ji) * 0.1 * (S.rates.corp / 6) * e * (S.boost.taxBreak > S.month ? 0.85 : 1),
    fee: Math.min(u.waterDem, u.water) * 0.01,
    power: S.facs.reduce((a, x) => a + (FDEF[x.t].power && x.conn ? FDEF[x.t].power : 0), 0),
    grant: S.grant / 12,
    other: S.events.garbageDeal ? 3300 : 0,
    fare: 0,
  };
  // 停留所の周り4マスの住民・従業者を、そのマスを通る路線の数で分け合う（同じ道に何本引いても客は増えない）
  const catchOf = r => { const seen = new Set(); for (const st of r.stops) { const cx = st % W, cy = (st / W) | 0; for (let y = cy - 4; y <= cy + 4; y++) for (let x = cx - 4; x <= cx + 4; x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; if (Math.hypot(x - cx, y - cy) <= 4) seen.add(y * W + x); } } return seen; };
  const cts = (S.bus || []).map(catchOf), share = new Map(); for (const c of cts) for (const i of c) share.set(i, (share.get(i) || 0) + 1);
  let busCost = 0; (S.bus || []).forEach((r, k) => { let c = 0;
    for (const i of cts[k]) { const z = S.zone[i], l = S.lvl[i]; if (z && l) c += (ZDEF[z].pop[l] + ZDEF[z].jobs[l] * 0.5) / share.get(i); }
    r.riders = Math.round(c * 0.08 * (r.stops.length >= 3 ? 1 : 0.6)); r.fare = r.riders * 0.55; r.cost = (120 + r.path.length * 5) * (polOn('kotsu') ? 0.5 : 1); rev.fare += r.fare; busCost += r.cost; });
  let fac = 0; for (const x of S.facs) fac += FDEF[x.t].up;
  let bond = 0; for (const b of S.bonds) bond += bondPayment(b);
  let agr = 0; for (const a of AGREEMENTS) if (S.agree[a.id]) agr += a.fee + a.feePerPop * t.pop + (a.id === 'water' ? Math.max(0, Math.min(20000, u.waterDem - (u.water - 20000))) * 0.008 : 0);
  if (S.events.forestFund) agr += 250;
  const exp = {
    fac, road: t.roads * 1.5 + t.aves * 3 + t.bridges * 8 + t.rails * 0.5,
    welfare: t.pop * 0.22, bond, agr, bus: busCost, buy: u.buyWater * 0.025 + u.buyWaste * 0.04,
    interest: S.funds < 0 ? -S.funds * 0.002 : 0,
  };
  const R = Object.values(rev).reduce((a, b) => a + b, 0), X = Object.values(exp).reduce((a, b) => a + b, 0);
  S.funds += R - X;
  for (const b of S.bonds) { const p = bondPayment(b), it = b.principal * b.rate / 12; b.principal -= (p - it); b.term--; }
  S.bonds = S.bonds.filter(b => b.term > 0 && b.principal > 1);
  D.fin = { rev, exp, R, X, net: R - X };
  const stdRev = standardTax() * 12 + S.grant;
  D.debtRatio = stdRev > 0 ? bond * 12 / stdRev * 100 : (bond > 0 ? 99 : 0);
  S.streak = R - X >= 0 ? S.streak + 1 : 0;
}
function annualGrant() {
  const t = D.tot; let fu = 0; for (const f of S.facs) if (f.conn) fu += FDEF[f.t].up;
  const need = (t.pop * 0.42 + (t.roads + t.aves) * 1.2 + fu * 0.55 + (hasHall() ? 300 : 0)) * 12;
  const inc = 0.75 * standardTax() * 12;
  D.fiscalIdx = need > 0 ? inc / need : 0;
  S.grant = Math.max(0, need - inc) * 0.92 * DF().grant * (polOn('zaisei') ? 0.85 : 1); S.fiscalIdx = D.fiscalIdx;
}
function debtRatioWith(extra) { // 起債したら実質公債費比率がいくつになるか（標準財政規模は最低12億円とみなす）
  const stdRev = Math.max(120000, standardTax() * 12 + S.grant); let pay = 0; for (const b of S.bonds) pay += bondPayment(b); if (extra) pay += bondPayment(extra);
  return pay * 12 / stdRev * 100;
}
function debtTotal() { return S.bonds.reduce((a, b) => a + b.principal, 0); }
function issueBond(amount) {
  const rate = 0.008 + Math.max(0, D.debtRatio - 10) * 0.0005, nb = { principal: amount, rate, term: 120 }, after = debtRatioWith(nb);
  if (after >= 25) return `起債すると実質公債費比率が${after.toFixed(1)}%になり、25%（早期健全化基準）を超えるため起債できません。税収を増やすか返済を進めましょう。`;
  S.bonds.push(nb); S.funds += amount; D.debtRatio = after; HOOK.tip('bond');
  return null;
}
function repayBond() { if (!S.bonds.length) return '地方債の残高はありません。'; const b = S.bonds[0]; if (S.funds < b.principal) return '繰上償還する資金が足りません。'; S.funds -= b.principal; S.bonds.shift(); return null; }

/* ---------- 支持率・関係 ---------- */
function updateApproval() {
  const t = D.tot; if (t.pop < 50) { S.approval += (60 - S.approval) * 0.1; return; }
  const polAp = polOn('datsutanso') && S.facs.some(f => f.t === 'solar' && f.conn) ? 2 : 0;
  let s = 55; const ap = []; const add = (k, v) => { s += v; if (v) ap.push([k, v]); };
  add('学校・病院・警察・消防・公園', avgCovOverPop('school') * 8 + avgCovOverPop('hospital') * 8 + avgCovOverPop('police') * 5 + avgCovOverPop('fire') * 5 + avgCovOverPop('park') * 6);
  add('失業', -Math.min(18, D.flow.unempRate * 80)); // 失業の不満は18まで
  // 税への不満は過去2年ほどの平均で効く（最後だけ減税しても、すぐには支持は戻らない）
  const tp = (S.rates.res - 6) * 6 + (S.rates.prop - 1.4) * 18; S.taxMem = (S.taxMem ?? tp) + (tp - (S.taxMem ?? tp)) / 24; add('税率', -Math.max(S.taxMem, tp * 0.5));
  add('戸建てのゆとり', (t.popLow || 0) / Math.max(1, t.pop) * 8); // 戸建てのゆとりある住環境
  if (D.util.untreated > 2000) add('下水の未処理', -Math.min(6, D.util.untreated / 4000)); // 生活排水が川や海を汚す
  add('通勤時間・渋滞', -(Math.max(0, D.avgCommute - 35) * 0.5 + (D.avgCong > 0.9 ? 6 : 0)));
  let pp = 0; for (let i = 0; i < N; i++) { const q = tilePop(i); if (q) pp += q * D.pol[i]; } add('工場などの汚染', -pp / Math.max(1, t.pop) * 40);
  if (D.util.wasteShort) add('ごみ処理の不足', -(4 + 20 * (1 - D.util.wasteRatio)));
  if (D.util.waterShort) add('水不足', -(4 + 18 * (1 - D.util.waterRatio)));
  if (polAp) add('脱炭素の取り組み', polAp);
  D.apParts = ap;
  S.approval = clamp(S.approval + (clamp(s, 0, 100) - S.approval) * 0.15, 0, 100);
  (S.apHist = S.apHist || []).push(Math.round(S.approval)); if (S.apHist.length > 12) S.apHist.shift();
}
function updateNeighbors(yearly) {
  const pop = D.tot.pop, u = D.util;
  for (const nb of S.neighbors) {
    let d = (50 - nb.rel) * 0.003;
    for (const a of AGREEMENTS) if (S.agree[a.id] && a.partner === nb.id) d += 0.15;
    if (nb.id === 'shiomi' && u.untreated > 3000) d -= 0.12 * Math.min(3, u.untreated / 5000);
    if (nb.stub) { const p = D.pol[nb.stub[0]]; if (p > 0.25) d -= p * 0.3; }
    if (nb.conn) d += 0.03;
    nb.rel = clamp(nb.rel + d, 0, 100); if (S.mode === 'free') nb.rel = Math.max(nb.rel, 50); /* 自由モードでは隣町と険悪にならない */
    if (nb.rel < 15) for (const a of AGREEMENTS) if (S.agree[a.id] && a.partner === nb.id) { S.agree[a.id] = false; HOOK.toast(`${nb.name}が「${a.name}」を打ち切った`, '関係が悪くなりすぎました。下水処理場や汚染の対策で関係を戻しましょう。'); chron(`${nb.name}との「${a.name}」が解消`); }
    if (yearly) { nb.pop = Math.round(nb.pop * (1 + nb.growth)); nb.jobs = Math.round(nb.jobs * (1 + nb.growth)); }
    if (nb.justConn) { nb.justConn = false; HOOK.toast(`${nb.name}と道路でつながった`, '通勤・買い物・物流の行き来が始まります。'); HOOK.tip(nb.id === 'togo' ? 'straw' : 'unemp'); }
  }
  void pop;
}

/* ---------- 災害・イベント ---------- */
function disasters() {
  if (S.tut >= 0) return; // チュートリアル中は災害を起こさない
  const m = S.month % 12 + 1;
  if (m >= 6 && m <= 10 && ernd() < 0.03 * DF().dis) {
    let dmg = 0, n = 0;
    for (let i = 0; i < N; i++) { const f = floodEff(i); if (f < 0.3 || (!S.lvl[i] && D.facAt[i] < 0)) continue;
      if (S.lvl[i] && ernd() < f * 0.8) { dmg += ZDEF[S.zone[i]].val[S.lvl[i]] * 0.15; S.lvl[i]--; n++; } }
    const kind = m >= 8 ? '台風' : '梅雨前線の大雨';
    if (n > 0) { S.funds -= dmg * 0.3; S.approval = Math.max(0, S.approval - Math.min(15, n * 0.3));
      HOOK.event({ title: `${kind}で浸水被害`, body: `浸水リスクの高い低地で ${n} 棟が被害を受けました。災害復旧費として約${fmtMoney(dmg * 0.3)}を支出します。被害の出た場所を「浸水リスク」表示で確かめ、堤防を築くか、その場所の用途を見直しましょう。`, tip: 'hazard', choices: [{ t: '了解' }] });
      HOOK.tip('levee'); }
  }
  const bl = D.tot.built; if (bl > 20) {
    const p = (0.006 + bl / 60000) * (S.agree.fire ? 0.7 : 1) * DF().dis;
    if (ernd() < p) { for (let k = 0; k < 40; k++) { const i = (ernd() * N) | 0; if (!S.lvl[i] || D.cov.fire[i] > 0.5) continue;
      const x = i % W, y = (i / W) | 0; let c = 0;
      for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) { if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx;
        if (S.lvl[j] && (j === i || ernd() < (D.cov.fire[j] > 0 ? 0.15 : 0.5) * (S.agree.fire ? 0.7 : 1))) { S.lvl[j] = 0; c++; } }
      HOOK.toast('火災が発生', `${c} マスの建物が焼失しました。消防署の範囲外です。`); HOOK.tip('fire'); break; } }
  }
}
/* ---------- 地形ならではの、まれな出来事：津波・漂着ごみ（海）、土砂崩れ（山） ---------- */
function terrainHazards() {
  if (S.month < 12 || !hasHall() || S.tut >= 0) return; const ev = S.events, dis = DF().dis, y = S.month / 12;
  let sea = 0; for (let i = 0; i < N; i += 7) if (T.water[i] === 2) sea += 7;
  if (sea > 200) {
    // 津波：とてもまれ。海から3マス以内・標高5m未満の建物が被害。堤防がそばにあれば防げる
    if (ernd() < 0.0008 * dis) {
      const near = new Uint8Array(N); const q = []; for (let i = 0; i < N; i++) if (T.water[i] === 2) { near[i] = 1; q.push(i); }
      for (let d = 2; d <= 4; d++) { const nq = []; for (const i of q) { const x = i % W, yy = (i / W) | 0; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = yy + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (!near[j] && !T.water[j]) { near[j] = d; nq.push(j); } } } q.length = 0; q.push(...nq); }
      let n = 0, dmg = 0, saved = 0;
      for (let i = 0; i < N; i++) { if (!near[i] || near[i] < 2 || T.elev[i] >= 5 || !S.lvl[i]) continue; const x = i % W, yy = (i / W) | 0; let lv = false;
        for (let k = -2; k <= 2 && !lv; k++) for (let l = -2; l <= 2; l++) { const nx = x + k, ny = yy + l; if (nx >= 0 && ny >= 0 && nx < W && ny < H && S.levee[ny * W + nx]) { lv = true; break; } }
        if (lv) { saved++; continue; } dmg += ZDEF[S.zone[i]].val[S.lvl[i]] * 0.3; S.lvl[i] = Math.max(0, S.lvl[i] - 2); n++; }
      S.funds -= dmg * 0.4; S.approval = Math.max(0, S.approval - Math.min(20, 4 + n * 0.3)); chron('津波が到達');
      HOOK.event({ title: '津波が到達', body: `沖合の地震で津波が発生し、海沿いの低い土地（標高5m未満）に押し寄せました。${n ? `${n}マスの建物が被害を受け、復旧費として約${fmtMoney(dmg * 0.4)}を支出します。` : '建物の被害はありませんでした。'}${saved ? `堤防が${saved}マスを守りました。` : ''}海沿いの低地は「浸水リスク」表示や標高を確かめ、堤防や高台への誘導を考えましょう。`, tip: 'hazard', choices: [{ t: 'わかった' }] });
    } else if (ernd() < 0.0015) HOOK.toast('津波注意報（被害なし）', '遠くの地震で、海沿いに津波注意報が出ました。今回は被害はありません。海沿いの低地は高さを確かめておきましょう。');
    // 海洋プラスチックの漂着
    if (y >= 2 && ernd() < 0.006 && (!ev.plastic || S.month - ev.plastic > 36)) { ev.plastic = S.month;
      HOOK.event({ title: '海岸にプラスチックごみが大量に漂着', body: '季節風と海流で、ペットボトルや漁具などのプラスチックごみが海岸に大量に打ち上げられました。多くは外国や上流の町から流れてきたもので、どこの責任かはっきりしません。放っておくと観光客が減り、住民の不満もたまります。', tip: 'plastic',
        choices: [{ t: '市で回収する（3,000万円）', cost: 3000, fx: () => { S.funds -= 3000; S.approval = Math.min(100, S.approval + 2); } },
          { t: '潮見市と共同で回収・発生源の対策を国に要望（1,500万円）', cost: 1500, fx: () => { S.funds -= 1500; S.neighbors[1].rel += 6; } },
          { t: 'しばらく様子を見る', fx: () => { S.approval = Math.max(0, S.approval - 4); S.boost.tourDown = S.month + 12; } }] }); }
  }
  // 土砂崩れ：大雨の季節に、急斜面（傾斜25%超）のすぐ下の建物や道路で
  const m = S.month % 12 + 1;
  if (m >= 6 && m <= 10 && ernd() < 0.01 * dis) {
    const c = []; for (let i = 0; i < N; i++) { if (!S.lvl[i] && !S.road[i]) continue; const x = i % W, yy = (i / W) | 0;
      for (const [dx, dy] of DIRS) { const nx = x + dx, ny = yy + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && T.slopeP[ny * W + nx] > 25 && T.elev[ny * W + nx] > T.elev[i]) { c.push(i); break; } } }
    if (c.length && ernd() < Math.min(1, c.length / 30)) { const i0 = c[(ernd() * c.length) | 0], x0 = i0 % W, y0 = (i0 / W) | 0; let nb = 0, nr = 0;
      for (let yy = y0 - 1; yy <= y0 + 1; yy++) for (let x = x0 - 1; x <= x0 + 1; x++) { if (x < 0 || yy < 0 || x >= W || yy >= H) continue; const j = yy * W + x; if (ernd() < 0.6 || j === i0) { if (S.lvl[j]) { S.lvl[j] = 0; nb++; } if (S.road[j] && !S.neighbors.some(n => n.stub && n.stub.includes(j))) { S.road[j] = 0; nr++; } } }
      if (nb + nr) { const cost = nr * 1500 + nb * 300; S.funds -= cost; D.dirtyNet = true; D.ver++; S.approval = Math.max(0, S.approval - Math.min(8, 2 + nb));
        HOOK.event({ title: '大雨で土砂崩れ', body: `急な斜面が崩れ、${nb ? `建物${nb}マス` : ''}${nb && nr ? 'と' : ''}${nr ? `道路${nr}マス` : ''}が土砂に埋まりました。${nr ? '道路は消えたので、引き直してください（通行止めの先の施設は動かなくなっています）。' : ''}応急対応に約${fmtMoney(cost)}を支出します。急斜面のすぐ下は、土砂災害警戒区域として開発を控えるのが基本です。`, tip: 'landslide', choices: [{ t: 'わかった' }] });
        chron('大雨で土砂崩れ'); } }
  }
}
function neighborEvents() {
  if (S.gen) return;
  const y = S.month / 12, pop = D.tot.pop, ev = S.events, togo = S.neighbors[0], shiomi = S.neighbors[1], oku = S.neighbors[2], hongo = S.neighbors[3];
  if (!evGap()) return;
  if (!ev.mall && y >= 3 && togo.conn && pop > 1500 && ernd() < 0.04) { ev.mall = 1; ev.lastEv = S.month; togo.retail = Math.round(togo.retail * 1.35);
    HOOK.event({ title: '東郷市に大型ショッピングモールが開業', body: '東郷市の郊外、幹線道路沿いに延床面積10万㎡級のモールが開業しました。買回品の客が流れ、地元購買率が下がりそうです。', tip: 'mall',
      choices: [{ t: '地元商店街を支援する（3億円・2年間）', cost: 30000, fx: () => { S.funds -= 30000; S.boost.shop = S.month + 24; } }, { t: '様子を見る' }] }); }
  if (!ev.fish && pop > 3000 && D.util.untreated > 2500 && ernd() < 0.06) { ev.fish = 1; ev.lastEv = S.month;
    HOOK.event({ title: '潮見市の漁協から抗議', body: '河口付近で水質が悪化し、ノリ養殖や漁獲に影響が出ていると潮見市が訴えています。あなたのまちの生活排水が、未処理のまま川へ流れています。', tip: 'watersheds',
      choices: [{ t: '3年以内に下水処理場を建てると約束する', fx: () => { shiomi.rel += 5; S.promise = { kind: 'sewage', due: S.month + 36 }; } },
        { t: '補償金を払う（2億円）', cost: 20000, fx: () => { S.funds -= 20000; shiomi.rel += 8; } }, { t: '取り合わない', fx: () => { shiomi.rel -= 15; } }] }); }
  if (S.promise && S.promise.kind === 'sewage') { if (S.facs.some(f => f.t === 'sewage' && f.conn)) { shiomi.rel += 10; S.promise = null; HOOK.toast('潮見市との約束を果たした', '関係が改善しました。'); }
    else if (S.month > S.promise.due) { shiomi.rel -= 25; S.promise = null; HOOK.toast('潮見市との約束を破った', '関係が大きく悪化しました。'); } }
  if (!ev.forest && y >= 2 && oku.conn && ernd() < 0.03) { ev.forest = 1; ev.lastEv = S.month;
    HOOK.event({ title: '奥沢町から水源林保全の協力依頼', body: '上流の奥沢町が、水源となる森林の間伐・保全費用の一部負担（月250万円）を求めています。', tip: 'watersheds',
      choices: [{ t: '協力する', fx: () => { ev.forestFund = 1; oku.rel += 15; } }, { t: '断る', fx: () => { oku.rel -= 10; } }] }); }
  if (!ev.factory && y >= 4 && D.tot.emptyI >= 6 && D.dem.i > 0 && ernd() < 0.05) { ev.factory = 1; ev.lastEv = S.month;
    HOOK.event({ title: '大手メーカーの工場が進出先を検討中', body: '従業員500人規模の工場が、あなたのまちと東郷市を比べています。補助金を出せば誘致できる見込みが高まります。空いている工業地が必要です。', tip: 'tax_corp',
      choices: [{ t: '補助金10億円を出す（成功率75%）', cost: 100000, fx: () => { S.funds -= 100000; if (ernd() < 0.75) { S.boost.factory = (S.boost.factory || 0) + 500; HOOK.toast('工場の誘致に成功', '工業需要が大きく伸びます。'); } else { togo.jobs += 500; HOOK.toast('工場は東郷市に決まった', '補助金は返ってきません…'); } } },
        { t: '補助金なしで交渉（成功率25%）', fx: () => { if (ernd() < 0.25) { S.boost.factory = (S.boost.factory || 0) + 500; HOOK.toast('工場の誘致に成功', '工業需要が大きく伸びます。'); } else togo.jobs += 500; } }, { t: '見送る' }] }); }
  if (!ev.garbage && y >= 3 && hongo.rel >= 45 && S.facs.some(f => f.t === 'garbage' && f.conn) && ernd() < 0.05) { ev.garbage = 1; ev.lastEv = S.month;
    HOOK.event({ title: '本郷村からごみ処理の受託依頼', body: '本郷村が自前の清掃工場を閉じ、ごみ処理（約3,000人分）を有償で受託してほしいと申し入れてきました。年約4億円（月330万円）の収入になりますが、処理能力を使います。', tip: 'wide',
      choices: [{ t: '受託する', fx: () => { ev.garbageDeal = 1; hongo.rel += 15; } }, { t: '断る', fx: () => { hongo.rel -= 5; } }] }); }
  if (y >= 2 && ernd() < 0.006) { const up = ernd() < 0.5; S.econ.shock = (S.econ.shock || 0) + (up ? 0.12 : -0.15);
    HOOK.toast(up ? '景気が上向いている' : '景気後退の兆し', up ? '企業の業績が改善し、税収と工業需要が伸びます。' : '工業需要と法人課税の税収が落ち込みます。'); }
}

/* ---------- ミッション ---------- */
function myMissions() { return MISSIONS.filter(m => !m.theme || m.theme === S.theme); }
function checkMissions() {
  const t = D.tot, chk = {
    hall: hasHall(), link: S.neighbors.some(n => n.conn), p500: t.pop >= 500, water: S.facs.some(f => (f.t === 'well' || f.t === 'waterworks') && f.conn) || !!S.agree.water,
    school: S.facs.some(f => f.t === 'school' && f.conn), p2000: t.pop >= 2000, agree: Object.values(S.agree).some(Boolean), local: t.pop > 300 && D.localShare >= 0.5,
    p5000: t.pop >= 5000, black: S.streak >= 12, rail: D.railLinks.size > 0, daynight: t.pop >= 3000 && D.flow.dayNight >= 1, p10000: t.pop >= 10000,
    fin: t.pop >= 5000 && D.fiscalIdx >= 0.8, p30000: t.pop >= 30000, p40000: t.pop >= 40000, city: !!S.isCity,
    ic: S.facs.some(f => f.t === 'ic' && f.conn), stadium: S.facs.some(f => f.t === 'stadium' && f.conn), transfer: !!(D.stLines && Object.values(D.stLines).some(a => a.length >= 2) && S.facs.some(f => f.t === 'station' && f.active && D.stLines[f.id] && D.stLines[f.id].length >= 2)),
    th_bed: t.pop >= 15000 && t.popLow / t.pop >= 0.4, th_ind: t.ji >= 2000, th_trade: t.pop >= 5000 && D.localShare >= 0.7,
    th_tour: S.facs.some(f => f.t === 'michinoeki' && f.conn) && S.facs.filter(f => (f.t === 'park' || f.t === 'bigpark') && f.conn).length >= 3, th_rail: S.facs.filter(f => f.t === 'station' && f.active).length >= 3,
  };
  for (const m of myMissions()) if (!S.missions[m.id] && chk[m.id]) { S.missions[m.id] = S.month + 1; S.funds += m.r; HOOK.toast('達成: ' + m.t, m.r ? `国・県の補助金 ${fmtMoney(m.r)} を受け取った` : 'つぎの目標へ'); }
}

/* ---------- 最初の集落：「ゼロから」でも、川の近くの平地に家が十数軒ある ---------- */
function seedHamlet(lv = 0) {
  const SL = [7, 10, 14, 20][lv], FL = [0.3, 0.45, 0.6, 0.8][lv];
  const ok = i => !T.water[i] && T.slopeP[i] < SL && floodEff(i) < FL && !S.road[i] && !S.rail[i] && !S.zone[i];
  let best = null, bs = -1;
  for (let y = 14; y < H - 16; y++) for (let x = 16; x < W - 18; x++) {
    let good = true, sc = 0;
    for (let yy = y - 1; yy <= y + 3 && good; yy++) for (let xx = x - 5; xx <= x + 5; xx++) { const i = yy * W + xx; if (!ok(i)) { good = false; break; } sc += (1 - T.slopeP[i] / 8) * (1 - floodEff(i)); }
    if (!good) continue; for (let yy = y - 4; yy <= y - 2 && good; yy++) for (let xx = x + 6; xx <= x + 8; xx++) if (!ok(yy * W + xx)) good = false; /* 役場を建てる余地 */
    if (!good) continue; sc *= (T.dRiver[y * W + x] < 16 ? 1.25 : 1) * (1 - Math.hypot(x - W / 2, y - H / 2) / Math.hypot(W, H));
    if (sc > bs) { bs = sc; best = [x, y]; } }
  if (!best) return lv < 3 ? seedHamlet(lv + 1) : 0; const [x, y] = best; let pop = 0;
  for (let xx = x - 5; xx <= x + 5; xx++) { const i = y * W + xx; S.road[i] = 1; S.cleared[i] = 1; }
  for (const yy of [y - 1, y + 1]) for (let xx = x - 4; xx <= x + 4; xx++) { if (xx === x) continue; const i = yy * W + xx; S.zone[i] = 1; S.lvl[i] = hash2(xx, yy, 5) < 0.35 ? 2 : 1; S.born[i] = 1; S.cleared[i] = 1; pop += ZDEF[1].pop[S.lvl[i]]; }
  for (let yy = y + 2; yy <= y + 3; yy++) for (let xx = x - 4; xx <= x; xx++) { const i = yy * W + xx; S.zone[i] = 6; S.lvl[i] = 1; S.born[i] = 1; S.cleared[i] = 1; }
  S.hamlet = y * W + x; S.hamletPop = pop; ensureTown(y * W + x); D.dirtyNet = true; D.ver++;
  return pop;
}

/* ---------- 1か月進める ---------- */
function tick() {
  if (D.dirtyNet) rebuildNetwork();
  if (D.dirtyCov) rebuildCoverage();
  S.econ.phase += 6.283 / 96; S.econ.shock = (S.econ.shock || 0) * 0.97;
  S.econ.index = clamp(1 + 0.08 * Math.sin(S.econ.phase) + S.econ.shock, 0.7, 1.3);
  const free = S.mode === 'free'; D.preInc = true; /* この月の処理中の出来事は、表示上は進んだ後の月として記録 */
  recomputeTotals(); computeDemand(); computeFields(); grow(); recomputeTotals(); computeTraffic(); monthlyFinance(); if (free) { S.funds = 1e9; S.approval = 80; D.apParts = []; S.bonds = []; } else updateApproval();
  updateNeighbors(S.month % 12 === 11);
  ernd = monthRng(S.seed, S.month); if (!free) { disasters(); terrainHazards(); policyEvents(); neighborEvents(); investEvents(); }
  S.month++; D.preInc = false;
  if (S.month % 12 === 0) { annualGrant(); const ys = S.yearStart || { pop: 0, funds: S.funds };
    for (const m of [1000, 3000, 5000, 10000, 20000, 30000, 50000, 100000]) if (ys.pop < m && D.tot.pop >= m) chron(`人口が${m.toLocaleString()}人を突破`);
    HOOK.year && HOOK.year(yearOf(S.month - 1), D.tot.pop - ys.pop, S.funds - ys.funds); S.yearStart = { pop: D.tot.pop, funds: S.funds }; }
  if (S.month === 1) annualGrant();
  /* 市制施行：人口3万人で「町」から「市」へ */
  if (!free && !S.isCity && !S.gen && !S.events.cityAsk && D.tot.pop >= 30000 && S.month % 12 === 3) { S.events.cityAsk = 1; if (/市$/.test(S.name)) S.isCity = 1; else { const nn = S.name.replace(/(町|村)$/, '') + '市';
    HOOK.event({ urgent: true, title: '🎉 市になる条件がそろいました', body: `人口が3万人を超え、「市制施行」ができるようになりました。${nn}になると、役場は市役所になり、住民の誇りも高まります（支持率+5）。`, tip: null,
      choices: [{ t: `「${nn}」になる`, fx: () => { const old = S.name; S.name = nn; S.isCity = 1; S.approval = Math.min(100, S.approval + 5); chron(`市制施行：${old}が${nn}になる`); D.ver++; if (D.fnc) D.fnc.clear(); } }, { t: '町のままでいる', fx: () => { S.isCity = 1; } }] }); } }
  if (D.util.wasteSoon && !S.events.warnGomi) { S.events.warnGomi = 1; HOOK.toast('もうすぐごみが処理しきれなくなります', '人口2,000人を超えると、ごみ処理が足りないと支持率と地価が下がります。清掃工場か、潮見市との広域ごみ処理の協定を準備しましょう。'); }
  if (!free) checkMissions(); tipTriggers(); if (typeof legacyTick === 'function') legacyTick(); if (typeof lifeTick === 'function') lifeTick(); if (typeof folksTick === 'function') { folksTick(); stampsTick(); } if (typeof voicesTick === 'function') voicesTick();
  S.hist.push({ m: S.month, pop: D.tot.pop, net: Math.round(D.fin.net), funds: Math.round(S.funds), jobs: D.tot.jobs }); if (S.hist.length > 600) S.hist.shift();
  if (!free && S.approval < 20 && D.tot.pop > 500) { S.lowAp++; if (S.lowAp === 6) HOOK.tip('recall'); if (S.lowAp >= 12) { S.lowAp = 0; S.recalls = (S.recalls || 0) + 1; S.approval = 45; chron('リコールが成立し、首長が交代');
    const msg = `支持率20%未満が1年続き、住民投票で解職が決まりました。新しい首長のもとで支持率は45%から再スタートしますが、${S.diff === 'easy' ? '「かんたん」なので総合点は減りません' : `総合点から${fmtN0(RECALL_PENALTY)}点が引かれます`}（${S.recalls}回目）。`;
    if (DF().go) HOOK.gameover('リコール成立', msg); else HOOK.toast('リコール成立', msg); } } else S.lowAp = 0;
  if (S.funds < -300000 && !S.events.saisei && DF().go) { S.events.saisei = 1; HOOK.gameover('財政再生団体に', '資金不足が30億円を超え、国の管理下で財政再建を進めることになりました。続けて遊ぶこともできます。'); }
  D.ver++;
}
function tipTriggers() {
  const t = D.tot, tp = HOOK.tip;
  if (t.pop > 0) tp('restax'); if (t.pop > 200) tp('bedtown'); if (t.jc > 0) tp('huff'); if (t.jo > 0) tp('christaller');
  if (t.ji > 0) tp('weber'); if (t.ja > 0) tp('thunen'); if (S.month >= 12) tp('kofuzei'); if (t.pop > 800) tp('proptax');
  if (D.avgCong > 0.7) tp('bpr'); if (t.crossings > 0) tp('crossing'); if (t.pop > 1500) tp('economicbase'); if (t.pop > 2000) tp('landprice');
  if (D.util.wasteShort) tp('wide'); if (t.ji > 50) tp('wind'); if (t.jo > 200) tp('agglomeration'); if (S.rates.res > 6.5) tp('tiebout');
  if (t.pop > 3000 && (t.roads + t.aves) / Math.max(1, t.pop) > 0.08) tp('compact'); if (t.jo > 0 || t.jc > 300) tp('bidrent');
  if (D.flow.unempRate > 0.08 && t.pop > 300) tp('unemp');
}

/* ---------- 建設 ---------- */
function tileBlockedForZone(i) { return T.water[i] || S.road[i] || S.rail[i] || D.facAt[i] >= 0 || S.levee[i]; }
function compensation(i) { const z = S.zone[i]; if (!z) return 0; return (S.lvl[i] ? ZDEF[z].val[S.lvl[i]] * 0.5 : 0) + (S.lvl[i] ? D.price[i] * 2500 / 10000 * 0.3 : 0); }
/* ---------- 国の政策：期間つきの補助と規制 ---------- */
const POLICIES = {
  kosodate: { n: '子育て支援の交付金', kind: '補助', d: '小中学校・病院の建設費が半額になります。', m: 36, tip: 'kokuhojo' },
  bousai: { n: '国土強靱化（防災・減災）の交付金', kind: '補助', d: '堤防の建設費が半額になります。', m: 36, tip: 'levee' },
  datsutanso: { n: '脱炭素先行地域の選定', kind: '補助', d: 'メガソーラーの建設費が半額になり、毎月少し支持率が上がります。', m: 36, tip: 'kokuhojo' },
  kotsu: { n: '地域公共交通の補助', kind: '補助', d: 'バスの運行費の半分を国が補助します。', m: 36, tip: 'bus' },
  sousei: { n: '地方創生の交付金', kind: '補助', d: '人口が増えている自治体に、すぐに3億円が交付されます。', m: 1, tip: 'kokuhojo' },
  noten: { n: '農地転用の規制強化', kind: '規制', d: '農地を、住宅・商業・工業などのほかの用途に変えられません。', m: 36, tip: 'thunen' },
  zaisei: { n: '地方財政の引き締め', kind: '規制', d: '地方交付税が15%減ります。', m: 24, tip: 'kofuzei' },
  kiken: { n: '災害の危険がある区域での開発抑制', kind: '規制', d: '浸水リスクが高いマスと、傾斜10%を超えるマスに新しく住宅を指定できません。', m: 36, tip: 'levee' },
};
const polOn = k => !!(S.policy && S.policy[k] > S.month);
function costMul(kind) { // 補助による建設費の倍率
  if (kind === 'school' || kind === 'hospital') return polOn('kosodate') ? 0.5 : 1;
  if (kind === 'levee') return polOn('bousai') ? 0.5 : 1;
  if (kind === 'solar') return polOn('datsutanso') ? 0.5 : 1;
  return 1;
}
/* ---------- 企業誘致：中盤に伸びが止まったときの「次の一手」 ---------- */
// 人口の伸びが2年で4%未満に止まると、まちの条件に合った誘致の話が来やすくなる（伸びていても、たまに来る）
const INVEST = [
  { k: 'seimitsu', ok: () => D.tot.pop >= 600, title: '精密機器メーカーが新工場の候補地を探しています', body: '従業員約400人の工場です。高速道路や港への出やすさと、まとまった工業用地を重視しています。', fx: { ind: 400 }, cost: 40000, p: [0.85, 0.5], tip: 'weber', need: '工業地' },
  { k: 'butsuryu', ok: () => S.neighbors.filter(n => n.conn).length >= 2 || S.road.some(v => v === 2), title: '物流会社が配送センターの用地を探しています', body: '2つ以上の町へ道路で出られる場所を探しています。トラックの出入りが増えますが、約300人の雇用が生まれます。', fx: { ind: 300 }, cost: 20000, p: [0.9, 0.55], tip: 'weber', need: '工業地' },
  { k: 'satellite', ok: () => D.tot.pop >= 1500, title: 'IT企業がサテライトオフィスを開きたいと言っています', body: '都市の本社から一部の部署を移す計画です。家賃の安さと、住みやすさ（学校・公園）を見ています。', fx: { off: 250, res: 0.05 }, cost: 15000, p: [0.9, 0.6], tip: 'satellite', need: '業務地' },
  { k: 'chain', ok: () => D.tot.pop >= 3000, title: 'スーパーマーケットのチェーンが出店先を探しています', body: '地元で買い物できる人が増え、隣町へ流れていた買い物客が戻ってきます。商店街と客を取り合う面もあります。', fx: { com: 80 }, cost: 10000, p: [0.9, 0.7], tip: 'huff', need: '商業地' },
  { k: 'datacenter', ok: () => D.tot.pop >= 2500 && D.util && !D.util.waterTight, title: 'データセンターの建設計画が持ち込まれました', body: '雇用は少なめ（約150人）ですが、建物と設備が大きいので固定資産税がたくさん入ります。冷却に水を多く使います。', fx: { ind: 150, tax: 300 }, cost: 30000, p: [0.85, 0.5], tip: 'proptax', need: '工業地' },
  { k: 'hq', ok: () => D.tot.pop >= 8000 && D.railLinks.size > 0, title: '大手企業が本社機能の一部を移す候補地にしています', body: '東郷市への一極集中を避けるため、鉄道で通える地方都市に本社機能を分ける計画です。約600人のオフィスです。', fx: { off: 600 }, cost: 80000, p: [0.8, 0.35], tip: 'agglomeration', need: '業務地' },
  { k: 'univ', ok: () => D.tot.pop >= 5000, title: '大学が新しいキャンパスの誘致先を探しています', body: '学生と教職員が住み、研究所やベンチャーも集まります。用地の造成に市の負担が求められています。', fx: { res: 0.15, off: 200, com: 30 }, cost: 150000, p: [0.85, 0.3], tip: 'christaller', need: '住宅地と業務地' },
];
function evGap() { return S.month - (S.events.lastEv ?? -99) >= 18; } /* 打診や政策は1年半以上あけて来る */
function investEvents() {
  if (S.tut >= 0 || !hasHall() || D.tot.pop < 500 || !S.neighbors.some(n => n.conn)) return;
  const ev = S.events; if ((ev.investNext || 0) > S.month) return;
  const h = S.hist, past = h.length > 25 ? h[h.length - 25].pop : 0, stall = past > 0 && D.tot.pop < past * 1.04;
  if (!evGap() || ernd() > (stall ? 0.07 : 0.008)) return;
  const done = ev.invest || (ev.invest = []); const cand = INVEST.filter(o => !done.includes(o.k) && o.ok()); if (!cand.length) return;
  const o = cand[Math.floor(ernd() * cand.length)]; done.push(o.k); ev.investNext = S.month + 30; ev.lastEv = S.month;
  const win = (msg) => { for (const k in o.fx) S.boost[k] = (S.boost[k] || 0) + o.fx[k]; chron(`${o.title.replace(/が.*$/, '')}の誘致に成功`);
    HOOK.toast('誘致に成功', `${msg}需要が大きく伸びます。空いている${o.need}がないと建たないので、用意しましょう。`); };
  const lose = () => { S.neighbors[0].jobs += 300; HOOK.toast('誘致できませんでした', 'ほかの町に決まりました。次の機会を待ちましょう。'); };
  HOOK.event({ title: o.title, body: `${o.body}${stall ? '（まちの伸びが止まっている今は、大きなチャンスです）' : ''}`, tip: o.tip,
    choices: [{ t: `用地の整備費 ${fmtMoney(o.cost)} を出して誘致（成功率${Math.round(o.p[0] * 100)}%）`, cost: o.cost, fx: () => { S.funds -= o.cost; ernd() < o.p[0] ? win('') : lose(); } },
      { t: `税の優遇だけで交渉（成功率${Math.round(o.p[1] * 100)}%・5年間は法人税が少し減る）`, fx: () => { if (ernd() < o.p[1]) { S.boost.taxBreak = S.month + 60; win(''); } else lose(); } },
      { t: '見送る' }] });
}
function policyEvents() {
  if (S.month < 24 || D.tot.pop < 500 || S.tut >= 0 || !evGap() || ernd() > 0.01) return; // 人が住む前やチュートリアル中は国の政策を出さない
  const grow = S.hist.length > 13 && D.tot.pop > S.hist[S.hist.length - 13].pop;
  const cand = Object.keys(POLICIES).filter(k => !polOn(k) && (k !== 'sousei' || grow) && (k !== 'noten' || S.zone.some(z => z === 6)) && (k !== 'datsutanso' || D.tot.pop > 1000));
  if (!cand.length) return; const k = cand[(ernd() * cand.length) | 0], p = POLICIES[k];
  S.policy = S.policy || {}; S.policy[k] = S.month + p.m; S.events.lastEv = S.month;
  if (k === 'sousei') S.funds += 30000;
  const until = p.m > 1 ? `（${yearOf(S.month + p.m - 1)}年${(S.month + p.m - 1) % 12 + 1}月まで）` : '';
  HOOK.event({ title: `国の政策：${p.n}`, body: `【${p.kind}】${p.d}${until}　国の方針は自治体の都合と関係なく変わります。${p.kind === '補助' ? '期限内に使うと得です。' : '計画を見直しましょう。'}`, tip: p.tip, choices: [{ t: 'わかった' }] });
  chron(`国の${p.kind}「${p.n}」`);
}
let RAIL_ELEV = false; /* 線路を高架で引く（道路と立体交差・踏切なし） */
function pathTileCost(tool, i) {
  if (D.facAt[i] >= 0) return null;
  const wtr = T.water[i];
  if (tool === 'levee') { if (wtr || S.road[i] || S.rail[i] || S.levee[i]) return S.levee[i] ? 0 : null; return (2000 * (1 + T.slopeP[i] / 40) + compensation(i)) * costMul('levee'); }
  if (tool === 'rail' && S.rail[i]) return S.rail[i] === (RAIL_ELEV ? 2 : 1) ? 0 : null; /* 高架と地上の線路は交差できない（端でつなぐのはOK） */
  if (tool === 'road' && S.road[i]) return 0;
  if (tool === 'avenue' && S.road[i] === 2) return 0;
  if (S.levee[i]) return null;
  let c;
  if (wtr) c = { road: 15000, avenue: 30000, rail: 20000 }[tool] * (wtr === 2 ? 1.6 : 1);
  else c = { road: 1000, avenue: 2800, rail: 2000 }[tool] * (1 + T.slopeP[i] / 40) + (T.forest[i] && !S.cleared[i] ? 300 : 0);
  if (tool === 'avenue' && S.road[i] === 1) c -= T.water[i] ? 15000 : 1000;
  if (tool === 'rail' && RAIL_ELEV && !wtr) c *= 2.5; /* 高架は高い */
  return c + compensation(i);
}
// 斜めの線：縦横に1マスずつ進む階段状のマス列（地図では斜めの道として描く）
function diagPath(x0, y0, x1, y1) {
  const pts = [[x0, y0]], sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0), L = Math.hypot(x1 - x0, y1 - y0) || 1;
  const dist = (x, y) => Math.abs((x1 - x0) * (y0 - y) - (x0 - x) * (y1 - y0)) / L; let x = x0, y = y0;
  while (x !== x1 || y !== y1) { if (x === x1) y += sy; else if (y === y1) x += sx; else if (dist(x + sx, y) <= dist(x, y + sy)) x += sx; else y += sy; pts.push([x, y]); }
  return pts;
}
function linePath(x0, y0, x1, y1) {
  const step = (a, b) => { const r = [], d = a <= b ? 1 : -1; for (let v = a; ; v += d) { r.push(v); if (v === b) break; } return r; };
  const pts = [];
  if (Math.abs(x1 - x0) >= Math.abs(y1 - y0)) { for (const x of step(x0, x1)) pts.push([x, y0]); for (const y of step(y0, y1).slice(1)) pts.push([x1, y]); }
  else { for (const y of step(y0, y1)) pts.push([x0, y]); for (const x of step(x0, x1).slice(1)) pts.push([x, y1]); }
  return pts;
}
// 自動ルート：建設費＋曲がりの手間が最小になる道筋（方向つきダイクストラ）
function routePath(tool, x0, y0, x1, y1) {
  const m = 14, bx0 = Math.max(0, Math.min(x0, x1) - m), by0 = Math.max(0, Math.min(y0, y1) - m), bx1 = Math.min(W - 1, Math.max(x0, x1) + m), by1 = Math.min(H - 1, Math.max(y0, y1) + m);
  const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1, n = bw * bh * 4;
  const dist = new Float64Array(n).fill(Infinity), par = new Int32Array(n).fill(-1), tc = new Float64Array(bw * bh).fill(-2);
  const tcost = (x, y) => { const k = (y - by0) * bw + (x - bx0); if (tc[k] === -2) { const c = pathTileCost(tool, y * W + x); tc[k] = c === null ? -1 : c + 60 + (tool === 'rail' && !RAIL_ELEV && S.road[y * W + x] ? 9000 : 0) + (tool !== 'rail' && S.rail[y * W + x] ? 4000 : 0); } /* 線路は道路の上を走らない（踏切は最小限） */ return tc[k]; };
  const hk = [], hv = [];
  const push = (k, v) => { hk.push(k); hv.push(v); let c = hk.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (hk[p] <= hk[c]) break; [hk[p], hk[c]] = [hk[c], hk[p]]; [hv[p], hv[c]] = [hv[c], hv[p]]; c = p; } };
  const pop = () => { const k = hk[0], v = hv[0], lk = hk.pop(), lv = hv.pop(); if (hk.length) { hk[0] = lk; hv[0] = lv; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let mm = c; if (l < hk.length && hk[l] < hk[mm]) mm = l; if (r < hk.length && hk[r] < hk[mm]) mm = r; if (mm === c) break; [hk[mm], hk[c]] = [hk[c], hk[mm]]; [hv[mm], hv[c]] = [hv[c], hv[mm]]; c = mm; } } return [k, v]; };
  const st = tcost(x0, y0); if (st < 0) return null;
  const s0 = ((y0 - by0) * bw + (x0 - bx0)) * 4; for (let d = 0; d < 4; d++) { dist[s0 + d] = st; push(st, s0 + d); }
  const tgt = (y1 - by0) * bw + (x1 - bx0); let end = -1;
  while (hk.length) {
    const [dd, sidx] = pop(); if (dd > dist[sidx]) continue;
    const cell = sidx >> 2, dir = sidx & 3; if (cell === tgt) { end = sidx; break; }
    const cx = cell % bw + bx0, cy = ((cell / bw) | 0) + by0;
    for (let nd = 0; nd < 4; nd++) { const [dx, dy] = DIRS[nd]; const nx = cx + dx, ny = cy + dy; if (nx < bx0 || ny < by0 || nx > bx1 || ny > by1) continue;
      const c = tcost(nx, ny); if (c < 0) continue; const v = dd + c + (nd !== dir ? 350 : 0); const ni = ((ny - by0) * bw + (nx - bx0)) * 4 + nd;
      if (v < dist[ni]) { dist[ni] = v; par[ni] = sidx; push(v, ni); } }
  }
  if (end < 0) return null;
  const pts = []; for (let k = end; k >= 0; k = par[k]) { const c = k >> 2; pts.push([c % bw + bx0, ((c / bw) | 0) + by0]); }
  return pts.reverse();
}
function planPath(tool, x0, y0, x1, y1, straight) {
  if (!straight && tool !== 'levee' && (x0 !== x1 || y0 !== y1)) { const r = routePath(tool, x0, y0, x1, y1); if (r) { let cost = 0; for (const [x, y] of r) cost += pathTileCost(tool, y * W + x); return { cells: r.map(([x, y]) => [x, y, true]), cost: Math.round(cost), ok: true, routed: true }; } }
  const pts = (straight === 'diag' ? diagPath : linePath)(x0, y0, x1, y1).filter(([x, y]) => x >= 0 && y >= 0 && x < W && y < H); let cost = 0, ok = pts.length > 0; const cells = [];
  for (const [x, y] of pts) { const i = y * W + x; let c = pathTileCost(tool, i); if (c === null && tool === 'rail' && S.rail[i] && (pts[0][0] === x && pts[0][1] === y || pts[pts.length - 1][0] === x && pts[pts.length - 1][1] === y)) c = 0; /* 端は高さの違う線路にもつなげる（スロープ） */ if (c === null) { ok = false; cells.push([x, y, false]); } else { cost += c; cells.push([x, y, true]); } }
  return { cells, cost: Math.round(cost), ok };
}
function applyPath(tool, plan) {
  if (!plan.ok) return '通れないマスがあります（施設・堤防・水面など）。';
  if (plan.cost > S.funds + 0.01 && plan.cost > 0) return '資金が足りません。';
  S.funds -= plan.cost; let water = false, flood = false;
  for (const [x, y] of plan.cells) { const i = y * W + x;
    if (S.zone[i]) { S.zone[i] = 0; S.lvl[i] = 0; }
    if (S.deco[i] && DECO[S.deco[i]].on !== 'road') S.deco[i] = 0;
    S.cleared[i] = 1;
    if (tool === 'road') { if (!S.road[i]) S.road[i] = 1; } else if (tool === 'avenue') S.road[i] = 2; else if (tool === 'rail') S.rail[i] = S.rail[i] || (RAIL_ELEV ? 2 : 1); else if (tool === 'levee') S.levee[i] = 1;
    if (T.water[i]) water = true; if (T.flood[i] > 0.4) flood = true; }
  D.dirtyNet = true; D.ver++;
  if (tool === 'rail' && typeof addRailLine === 'function') addRailLine(plan.cells.map(([x, y]) => y * W + x));
  if (tool === 'rail') HOOK.tip('tod'); if (tool === 'levee') HOOK.tip('levee'); if (flood && tool !== 'levee') HOOK.tip('floodplain'); if (tool === 'rail' && plan.cells.some(([x, y]) => S.road[y * W + x])) HOOK.tip('crossing');
  return null;
}
function rectCells(x0, y0, x1, y1) { const a = [], xa = Math.max(0, Math.min(x0, x1)), xb = Math.min(W - 1, Math.max(x0, x1)), ya = Math.max(0, Math.min(y0, y1)), yb = Math.min(H - 1, Math.max(y0, y1)); for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) a.push([x, y]); return a; }
function planZone(z, x0, y0, x1, y1) {
  const cells = []; let cost = 0, n = 0;
  for (const [x, y] of rectCells(x0, y0, x1, y1)) { const i = y * W + x;
    const ok = !tileBlockedForZone(i) && T.slopeP[i] <= 15 && S.zone[i] !== z && !(polOn('noten') && S.zone[i] === 6) && !(polOn('kiken') && (z === 1 || z === 2) && (floodEff(i) > 0.6 || T.slopeP[i] > 10));
    if (ok) { cost += ZDEF[z].cost * (T.forest[i] && !S.cleared[i] ? 2 : 1) + compensation(i) * 0.6; n++; }
    cells.push([x, y, ok]); }
  return { cells, cost: Math.round(cost), ok: n > 0, n };
}
function applyZone(z, plan) {
  if (!plan.n) { const c = plan.cells.map(([x, y]) => y * W + x), same = c.filter(i => S.zone[i] === z).length;
    if (same && same >= c.length * 0.5) return `この範囲はもう${ZDEF[z].name}になっています。`;
    const road = c.filter(i => tileBlockedForZone(i)).length, steep = c.filter(i => !tileBlockedForZone(i) && T.slopeP[i] > 15).length;
    if (polOn('noten') && c.some(i => S.zone[i] === 6)) return '国の「農地転用の規制強化」の期間中は、農地をほかの用途に変えられません。';
    if (polOn('kiken') && (z === 1 || z === 2)) return '国の「災害の危険がある区域での開発抑制」で、浸水リスクが高いマスや傾斜10%超のマスに住宅を指定できません。';
    return steep > road ? '傾斜が15%を超えていて指定できません。もっと平らな場所を選んでください。' : '道路・水面・施設の上なので指定できません。'; }
  if (plan.cost > S.funds) return '資金が足りません。';
  S.funds -= plan.cost; let fl = 0, sl = 0;
  for (const [x, y, ok] of plan.cells) if (ok) { const i = y * W + x; S.zone[i] = z; S.lvl[i] = 0; S.deco[i] = 0; if (floodEff(i) > 0.4) fl++; }
  for (const [x, y, ok] of plan.cells) if (!ok && T.slopeP[y * W + x] > 15) sl++;
  D.ver++; HOOK.tip('zoning');
  if (fl) HOOK.tip('floodplain'); if (sl) HOOK.tip('slope'); if (z === 5) HOOK.tip('wind'); if (z === 6) HOOK.tip('thunen'); if (z === 4) HOOK.tip('bidrent'); if (z === 3) HOOK.tip('huff');
  return null;
}
/* 景観：道路の上（並木・アーケード）か、空いた土地（遊歩道・広場・花壇） */
function decoOk(k, i) { const d = DECO[k]; if (S.deco[i] === k) return false; if (d.on === 'road') return S.road[i] > 0 && !T.water[i];
  return !S.road[i] && !S.rail[i] && !T.water[i] && D.facAt[i] < 0 && !S.levee[i] && !(S.zone[i] && S.lvl[i]); }
function planDeco(k, x0, y0, x1, y1, straight) {
  const pts = DECO[k].on === 'path' ? (straight === 'diag' ? diagPath : linePath)(x0, y0, x1, y1).filter(([x, y]) => x >= 0 && y >= 0 && x < W && y < H) : rectCells(x0, y0, x1, y1);
  const cells = []; let n = 0; for (const [x, y] of pts) { const ok = decoOk(k, y * W + x); if (ok) n++; cells.push([x, y, ok]); }
  return { cells, n, ok: n > 0, cost: S.mode === 'free' ? 0 : n * DECO[k].cost };
}
function applyDeco(k, plan) {
  if (!plan.n) return DECO[k].on === 'road' ? 'この範囲に道路がありません。' : '建物・道路・水面の上には置けません。';
  if (plan.cost > S.funds) return '資金が足りません。';
  S.funds -= plan.cost; for (const [x, y, ok] of plan.cells) if (ok) { const i = y * W + x; S.deco[i] = k; if (S.zone[i] && !S.lvl[i]) S.zone[i] = 0; S.cleared[i] = 1; }
  D.ver++; return null;
}
function planBulldoze(x0, y0, x1, y1) {
  const cells = []; let cost = 0, n = 0; const fs = new Set();
  for (const [x, y] of rectCells(x0, y0, x1, y1)) { const i = y * W + x; const st = S.neighbors.some(nb => nb.stub && nb.stub.includes(i));
    const has = !st && (S.road[i] || S.rail[i] || S.zone[i] || S.levee[i] || S.deco[i] || D.facAt[i] >= 0 || (S.props && S.props.some(p => p.i === i)));
    if (has) { n++; cost += 100 + (S.lvl[i] ? ZDEF[S.zone[i]].val[S.lvl[i]] * 0.1 : 0); if (D.facAt[i] >= 0) fs.add(D.facAt[i]); }
    cells.push([x, y, has]); }
  return { cells, cost: Math.round(cost), ok: n > 0, n, fs, del: true };
}
// 撤去ツールのタップ：道路なら交差点から交差点までの1区間、施設ならその施設、区画ならそのマス
function planTapRemove(x, y) {
  const i0 = y * W + x, stub = i => S.neighbors.some(nb => nb.stub && nb.stub.includes(i));
  if (D.facAt[i0] >= 0) { const f = S.facs[D.facAt[i0]], d = FDEF[f.t], cells = []; for (let yy = f.y; yy < f.y + d.h; yy++) for (let xx = f.x; xx < f.x + d.w; xx++) cells.push([xx, yy, true]);
    return { cells, cost: 100 * cells.length, ok: true, n: cells.length, fs: new Set([D.facAt[i0]]), what: d.name, del: true }; }
  const key = S.road[i0] ? 'road' : S.rail[i0] ? 'rail' : S.levee[i0] ? 'levee' : null;
  if (!key) return S.zone[i0] || S.deco[i0] ? Object.assign(planBulldoze(x, y, x, y), { what: S.deco[i0] ? DECO[S.deco[i0]].name : '区画' }) : null;
  if (stub(i0)) return null;
  const A = S[key], deg = i => { let n = 0; const xx = i % W, yy = (i / W) | 0; for (const [dx, dy] of DIRS) { const nx = xx + dx, ny = yy + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && A[ny * W + nx]) n++; } return n; };
  const seen = new Set([i0]), q = [i0];
  if (deg(i0) <= 2) while (q.length) { const i = q.pop(), xx = i % W, yy = (i / W) | 0;
    for (const [dx, dy] of DIRS) { const nx = xx + dx, ny = yy + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx;
      if (!A[j] || seen.has(j) || deg(j) > 2 || stub(j) || D.facAt[j] >= 0) continue; seen.add(j); q.push(j); } }
  const cells = [...seen].map(i => [i % W, (i / W) | 0, true]);
  return { cells, cost: 100 * cells.length, ok: true, n: cells.length, fs: new Set(), what: { road: '道路', rail: '線路', levee: '堤防' }[key] + 'の1区間', only: key, del: true };
}
function applyBulldoze(plan) {
  if (!plan.n) return null; if (plan.cost > S.funds) return '資金が足りません。';
  S.funds -= plan.cost;
  for (const [x, y, ok] of plan.cells) if (ok) { const i = y * W + x; S.deco[i] = 0; if (plan.only) { S[plan.only][i] = 0; continue; } S.road[i] = 0; S.rail[i] = 0; S.zone[i] = 0; S.lvl[i] = 0; S.levee[i] = 0; }
  if (plan.fs.size) { S.facs = S.facs.filter((f, k) => !plan.fs.has(k)); rebuildFacAt(); }
  if (S.props && S.props.length && (!plan.only || plan.only === 'road')) { const gone = new Set(plan.cells.filter(c => c[2]).map(([x, y]) => y * W + x)); S.props = S.props.filter(p => !gone.has(p.i)); }
  D.dirtyNet = true; D.dirtyCov = true; D.ver++; return null;
}
function checkFac(type, x, y) {
  const d = FDEF[type]; if (x < 0 || y < 0 || x + d.w > W || y + d.h > H) return { ok: false, why: 'マップの外です' };
  if (d.unique && S.facs.some(f => f.t === type)) return { ok: false, why: `${d.name}は1つだけ建てられます` };
  let cost = d.cost * costMul(type), slope = 0;
  for (let yy = y; yy < y + d.h; yy++) for (let xx = x; xx < x + d.w; xx++) { const i = yy * W + xx;
    if (T.water[i]) return { ok: false, why: '水面には建てられません' };
    if (D.facAt[i] >= 0 || S.levee[i]) return { ok: false, why: '他の施設や堤防と重なっています' };
    if (type === 'station') { if (!S.rail[i]) return { ok: false, why: '駅は線路の上に置きます' }; if (S.road[i]) return { ok: false, why: S.rail[i] === 2 ? '高架の下が道路のマスには置けません（道路のないマスへ）' : '踏切の上には置けません' }; }
    else if (S.road[i] || S.rail[i]) return { ok: false, why: '道路・線路と重なっています' };
    slope = Math.max(slope, T.slopeP[i]); cost += compensation(i); }
  if (slope > 25) return { ok: false, why: '傾斜が急すぎます（25%超）' };
  const adj = (test) => { for (let yy = y - 1; yy <= y + d.h; yy++) for (let xx = x - 1; xx <= x + d.w; xx++) { if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; if (test(yy * W + xx)) return true; } return false; };
  if (d.minPop && D.tot.pop < d.minPop) return { ok: false, why: `人口${d.minPop.toLocaleString()}人から建てられます（いま${Math.round(D.tot.pop).toLocaleString()}人）` };
  if (d.need === 'avenue' && !adj(i => S.road[i] === 2)) return { ok: false, why: '幹線道路に接していません' };
  if (d.need === 'river' && !adj(i => T.water[i] === 1)) return { ok: false, why: '川に接していません' };
  if (d.need === 'water' && !adj(i => T.water[i] > 0)) return { ok: false, why: '川か海に接していません' };
  if (d.need === 'sea') { let c = 0; for (let yy = y - 1; yy <= y + d.h; yy++) for (let xx = x - 1; xx <= x + d.w; xx++) if (xx >= 0 && yy >= 0 && xx < W && yy < H && T.water[yy * W + xx] === 2) c++; if (c < 3) return { ok: false, why: '海に面していません' }; }
  if (d.need === 'gw' && T.gw[y * W + x] < 0.35) return { ok: false, why: `地下水が乏しい場所です（${Math.round(T.gw[y * W + x] * 100)}%）` };
  if (d.need === 'road' && !adj(i => S.road[i] > 0)) return { ok: false, why: '道路に接していません' };
  cost = Math.round(cost * (1 + slope / 30));
  return { ok: true, cost };
}
function placeFac(type, x, y) {
  const c = checkFac(type, x, y); if (!c.ok) return c.why; if (c.cost > S.funds) return '資金が足りません。';
  S.funds -= c.cost; const d = FDEF[type];
  for (let yy = y; yy < y + d.h; yy++) for (let xx = x; xx < x + d.w; xx++) { const i = yy * W + xx; S.zone[i] = 0; S.lvl[i] = 0; S.cleared[i] = 1; }
  S.facs.push({ t: type, x, y, id: S.fid++ }); if (type === 'cityhall' || !S.towns || !S.towns.length) ensureTown(y * W + x);
  if (['cityhall', 'station', 'hospital', 'port', 'bigpark', 'michinoeki', 'thermal'].includes(type) || (type === 'school' && !S.facs.some(f => f.t === 'school' && f !== S.facs[S.facs.length - 1]))) chron('{f}が開設', { f: S.facs[S.facs.length - 1].id }); rebuildFacAt(); D.dirtyNet = true; D.dirtyCov = true; D.ver++;
  const tipMap = { cityhall: 'start', park: 'parks', bigpark: 'parks', station: 'tod', thermal: 'dengen', solar: 'dengen', port: 'coast', michinoeki: 'michinoeki', sewage: 'watersheds', waterworks: 'watersheds', fire: 'fire' };
  if (tipMap[type]) HOOK.tip(tipMap[type]);
  if (T.flood[y * W + x] > 0.4) HOOK.tip('floodplain');
  return null;
}
function planBus(x0, y0, x1, y1) {
  const near = (x, y) => { let b = -1, bd = 9; for (let yy = y - 2; yy <= y + 2; yy++) for (let xx = x - 2; xx <= x + 2; xx++) { if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const i = yy * W + xx; if (!S.road[i]) continue; const d = Math.abs(xx - x) + Math.abs(yy - y); if (d < bd) { bd = d; b = i; } } return b; };
  const a = near(x0, y0), b = near(x1, y1), fail = why => ({ cells: [], ok: false, cost: 5000, why });
  if (a < 0 || b < 0) return fail('始点と終点は道路の上（2マス以内）にしてください。');
  if (a === b) return fail('始点と終点が同じです。');
  const prev = new Int32Array(N).fill(-2); prev[a] = -1; const q = [a]; let h = 0;
  while (h < q.length) { const i = q[h++]; if (i === b) break; const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (!S.road[j] || prev[j] !== -2) continue; prev[j] = i; q.push(j); } }
  if (prev[b] === -2) return fail('始点と終点が道路でつながっていません。');
  const path = []; for (let i = b; i !== -1; i = prev[i]) path.push(i); path.reverse();
  if (path.length < 6) return fail('路線が短すぎます（6マス以上）。');
  const okStop = i => !T.water[i] && !S.rail[i], stops = []; // 橋の上・踏切には停留所を置かない
  for (let k = 0; k < path.length; k += 5) { let j = k; while (j < path.length && j < k + 4 && !okStop(path[j])) j++; if (j < path.length && okStop(path[j]) && stops[stops.length - 1] !== path[j]) stops.push(path[j]); }
  const last = path[path.length - 1]; if (stops[stops.length - 1] !== last) { if (stops.length > 1 && path.length - 1 - path.indexOf(stops[stops.length - 1]) < 3) stops.pop(); stops.push(last); }
  return { cells: path.map(i => [i % W, (i / W) | 0, true]), path, stops, ok: true, cost: 5000, bus: true };
}
function applyBus(plan) {
  if (!plan.ok) return plan.why; if (plan.cost > S.funds) return '資金が足りません。';
  S.funds -= plan.cost; const no = (S.bus.reduce((m, r) => Math.max(m, r.no), 0) || 0) + 1;
  S.bus.push({ no, path: plan.path, stops: plan.stops, riders: 0 }); D.dirtyCov = true; D.ver++; HOOK.tip('bus'); chron(`バス${no}系統が開業`); return null;
}
function chron(t, ref) { if (!S.chron) S.chron = []; S.chron.push({ m: S.month + (D.preInc ? 1 : 0), t, ...(ref || {}) }); if (S.chron.length > 300) S.chron.splice(1, 1); }
function chronText(c) { // 名前は表示する時点のものを使う（後から町名が変わっても食い違わない）
  let t = c.t; if (c.f) { const f = S.facs.find(g => g.id === c.f); t = t.replace('{f}', f ? facName(f) : (c.fn || FDEF[c.ft] && FDEF[c.ft].name || '施設')); }
  if (c.tw) { const tw = S.towns.find(x => x.id === c.tw); t = t.replace('{t}', tw ? townName(tw) : ''); } return t; }
function toggleAgreement(id) {
  const a = AGREEMENTS.find(x => x.id === id), nb = S.neighbors.find(n => n.id === a.partner);
  if (S.agree[id]) { S.agree[id] = 0; nb.rel -= 8; D.dirtyCov = true; return null; }
  if (!nb.conn) return `${nb.name}と道路でつながっていません。`;
  if (nb.rel < a.minRel) return `${nb.name}との関係が足りません（${a.minRel}以上が必要）。`;
  if (a.minPop && D.tot.pop < a.minPop) return `人口${a.minPop.toLocaleString()}人以上が必要です。`;
  S.agree[id] = 1; nb.rel += 5; D.dirtyCov = true; HOOK.tip(a.tip); return null;
}

/* ---------- 保存 ---------- */
function rle(a) { const o = []; let p = a[0], c = 0; for (let i = 0; i < a.length; i++) { if (a[i] === p) c++; else { o.push(p, c); p = a[i]; c = 1; } } o.push(p, c); return o; }
function unrle(o, n, C) { const a = new (C || Uint8Array)(n); let k = 0; for (let i = 0; i < o.length; i += 2) { a.fill(o[i], k, k + o[i + 1]); k += o[i + 1]; } return a; }
const ARR = ['road', 'rail', 'zone', 'lvl', 'levee', 'cleared', 'deco'];
function serialize() { const o = { ...S }; for (const k of ARR) o[k] = rle(S[k]); o.born = rle(S.born); o.facs = S.facs.map(f => ({ t: f.t, x: f.x, y: f.y, id: f.id })); return o; }
function deserialize(o) {
  T = genTerrain(o.seed); S = { ...o }; for (const k of ARR) S[k] = o[k] ? unrle(o[k], N) : new Uint8Array(N);
  S.neighbors = o.neighbors.map(n => ({ ...n })); S.names = o.names || {}; S.towns = o.towns || []; S.bus = o.bus || []; S.chron = o.chron || []; S.pins = o.pins || []; S.props = o.props || [];
  S.born = o.born ? unrle(o.born, N, Uint16Array) : new Uint16Array(N);
  if (!o.born) for (let i = 0; i < N; i++) if (S.lvl[i]) S.born[i] = 1;
  initDerived();
  if (!o.towns) { for (const f of S.facs) ensureTown(f.y * W + f.x); for (let i = 0; i < N; i++) if (S.lvl[i]) ensureTown(i); }
}
const RECALL_PENALTY = 3000; const fmtN0 = v => Math.round(v).toLocaleString();
function apAvg() { const h = S.apHist || []; return h.length ? h.reduce((a, b) => a + b, 0) / h.length : S.approval; }
function score() { const t = D.tot; const ms = myMissions().filter(m => S.missions[m.id]).length;
  // 資金は「資金−地方債残高」で数える（借金して貯めても点は増えない）
  /* 人口は「住みやすさ」で重みづけ：支持率が高く、失業が少ないほど1人あたりの点が高い（人口だけ増やす作戦が最強にならない） */
  const sat = 0.7 + 0.6 * apAvg() / 100, un = Math.max(0, ((D.flow && D.flow.unempRate) || 0) - 0.05), rail = (D.lines || []).reduce((a, L) => a + (L.riders || 0), 0);
  const parts = { pop: Math.round(t.pop * sat * (1 - un)), jobs: Math.round(t.jobs), rail, ms: ms * 1000, money: Math.round(Math.max(0, S.funds - debtTotal()) / 200), recall: S.diff === 'easy' ? 0 : -(S.recalls || 0) * RECALL_PENALTY, req: S.req ? S.req.done.length * 2000 : 0 };
  return { total: Object.values(parts).reduce((a, b) => a + b, 0), parts, ms }; }
function fmtMoney(v) { const s = v < 0 ? '−' : ''; v = Math.abs(v); if (v >= 10000) return s + (v / 10000).toFixed(v >= 100000 ? 0 : 1) + '億円'; return s + Math.round(v).toLocaleString() + '万円'; }
if (typeof module !== 'undefined') module.exports = {};
