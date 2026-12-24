'use strict';
// 道路・線路を「ひと続きの線」にまとめ、階段状の所は直線に単純化して描く（縦横のマスでも斜めの道に見える）
function rdp(pts, eps) {
  if (pts.length < 3) return pts; const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1], L = Math.hypot(bx - ax, by - ay) || 1; let md = 0, mi = 0;
  for (let k = 1; k < pts.length - 1; k++) { const d = Math.abs((bx - ax) * (ay - pts[k][1]) - (ax - pts[k][0]) * (by - ay)) / L; if (d > md) { md = d; mi = k; } }
  return md > eps ? rdp(pts.slice(0, mi + 1), eps).slice(0, -1).concat(rdp(pts.slice(mi), eps)) : [pts[0], pts[pts.length - 1]];
}
function netChains(has, cls) { // cls(i)：線の種類（違えば別の線にする）
  const deg = i => { const x = i % W, y = (i / W) | 0; let n = 0; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && has(ny * W + nx)) n++; } return n; };
  const nb = i => { const x = i % W, y = (i / W) | 0, r = []; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && has(ny * W + nx)) r.push(ny * W + nx); } return r; };
  const node = i => deg(i) !== 2 || nb(i).some(j => cls(j) !== cls(i)), used = new Set(), out = [], ek = (a, b) => a < b ? a * N + b : b * N + a;
  const walk = (a, b) => { const path = [a, b]; used.add(ek(a, b)); let prev = a, cur = b;
    while (!node(cur)) { const nx = nb(cur).find(j => j !== prev); if (nx === undefined || used.has(ek(cur, nx))) break; used.add(ek(cur, nx)); path.push(nx); prev = cur; cur = nx; if (cur === a) break; }
    return path; };
  for (let i = 0; i < N; i++) { if (!has(i)) continue; const ns = nb(i);
    if (!ns.length) { out.push({ c: cls(i), t: [i] }); continue; }
    if (node(i)) for (const j of ns) if (!used.has(ek(i, j))) out.push({ c: cls(j) === cls(i) ? cls(i) : Math.min(cls(i), cls(j)), t: walk(i, j) }); }
  for (let i = 0; i < N; i++) if (has(i)) for (const j of nb(i)) if (!used.has(ek(i, j))) out.push({ c: cls(i), t: walk(i, j) }); // 輪になった線
  const ctr = i => [(i % W) * TS + TS / 2, ((i / W) | 0) * TS + TS / 2];
  for (const ch of out) { const pts = ch.t.map(ctr); ch.p = ch.t.length > 2 ? rdp(pts, TS * 1.25) : pts;
    // 地図の端に接する線は端まで伸ばす
    for (const k of [0, ch.t.length - 1]) { const i = ch.t[k], x = i % W, y = (i / W) | 0, [cx, cy] = ctr(i); const e = x === 0 ? [0, cy] : x === W - 1 ? [W * TS, cy] : y === 0 ? [cx, 0] : y === H - 1 ? [cx, H * TS] : null; if (e) ch.edge = (ch.edge || []).concat([[cx, cy, ...e]]); } }
  return out;
}
function arrSig(a) { let h = 0; for (let i = 0; i < a.length; i++) if (a[i]) h = (h * 31 + i * 7 + a[i]) | 0; return h; }
let _nc = {}; const _railCols = [];
function chainsCached(key, ver, has, cls) { if (_nc[key] && _nc[key].v === ver) return _nc[key].c; const c = netChains(has, cls); _nc[key] = { v: ver, c }; return c; }
let _rc = { key: null, map: new Map() };
function railColors() { // 路線ごとの色（駅からたどれる線路に色を付ける）
  const rk = (D.lines || []).map(L => L.id + L.color).join(); if (_rc.key === D.lines && _rc.ck === rk) return _rc.map; const m = new Map(); _rc = { key: D.lines, ck: rk, map: m }; /* 色を変えたら塗り直す */
  if (S.rlines) { for (const L of D.lines || []) for (const i of L.path) if (!m.has(i)) m.set(i, L.color); return m; } /* 路線網：路線ごとに、その路線の線路だけを塗る */
  for (const L of D.lines || []) { const q = []; for (const f of L.stations) { const d = FDEF[f.t]; for (let y = f.y - 1; y <= f.y + d.h; y++) for (let x = f.x - 1; x <= f.x + d.w; x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = y * W + x; if (S.rail[i] && !m.has(i)) { m.set(i, L.color); q.push(i); } } }
    while (q.length) { const i = q.pop(), x = i % W, y = (i / W) | 0; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (S.rail[j] && !m.has(j)) { m.set(j, L.color); q.push(j); } } } }
  return m;
}
/* ===== 描画：地形図スタイル（等高線・地図記号・用途地域色） ===== */
const R = { cv: null, ctx: null, dpr: 1, cam: { x: 0, y: 0, z: 1 }, terr: null, ovc: null, dirty: true, ov: 'none', hover: -1, preview: null, sel: -1, dark: false, vw: 0, vh: 0, style: 'atlas' };
const PAL = {
  light: { sea: '#bfe3ee', seaDeep: '#8fc8dc', river: '#93cde2', riverEdge: '#5aa7c4', ink: '#13242e', contour: 'rgba(168,85,27,.32)', contour5: 'rgba(168,85,27,.6)',
    land: [[0, '#eaf2d9'], [6, '#f3f5e2'], [25, '#f8f4e0'], [70, '#f1e6c9'], [160, '#e6d3ad'], [320, '#d6bd93']], tree: '#6d9a58', treeHi: '#8fb874',
    road: '#ffffff', roadCase: '#8d877a', ave: '#f6cf5f', aveCase: '#9a7417', bridge: '#2b3a42', pad: '#e8e3d6', wall: '#f6f1e7', label: '#13242e', labelBg: 'rgba(251,251,242,.92)' },
  dark: { sea: '#0f2b38', seaDeep: '#0a1f29', river: '#1d5068', riverEdge: '#2f7a99', ink: '#e8eef0', contour: 'rgba(214,150,96,.22)', contour5: 'rgba(214,150,96,.42)',
    land: [[0, '#1d2b27'], [6, '#212f2a'], [25, '#26322b'], [70, '#2d332a'], [160, '#363629'], [320, '#3f3b2c']], tree: '#3f6a3a', treeHi: '#5b8a4f',
    road: '#cfd4d2', roadCase: '#53605f', ave: '#d9ab3a', aveCase: '#6d5310', bridge: '#9fb3bd', pad: '#2a3533', wall: '#d9d3c6', label: '#e8eef0', labelBg: 'rgba(13,28,36,.9)' },
};
const ATL = {
  light: { sea: '#a9d6ea', seaDeep: '#93c9e0', river: '#a9d6ea', riverEdge: '#7db3cc', ink: '#1d2a30', land: [[0, '#f6f5ef'], [40, '#f4f2ea'], [120, '#eeeadc'], [320, '#e6dfca']], tree: '#cfe5bb',
    street: '#ffffff', streetCase: '#a9a59a', major: '#fbe17a', majorCase: '#c9a43c', ave: '#f5a68b', aveCase: '#cc7a60', bridge: '#3b4a52', rail: '#8b9094',
    town: '#2b2b2b', halo: 'rgba(255,255,255,.92)', fac: '#3d4a50', area: '#2b6aa6', road: '#8a4a1f', water: '#2a76a6', cross: '#2560ad', pad: '#ecebe4' },
  dark: { sea: '#163746', seaDeep: '#112d3a', river: '#1d4a5e', riverEdge: '#2e6a85', ink: '#e8eef0', land: [[0, '#1e2325'], [40, '#212625'], [120, '#272924'], [320, '#2f2e27']], tree: '#23372a',
    street: '#4b5254', streetCase: '#2a3032', major: '#7d6a2c', majorCase: '#a88a2c', ave: '#7f4a3b', aveCase: '#b16a52', bridge: '#9fb3bd', rail: '#8d979b',
    town: '#eef2f3', halo: 'rgba(18,24,27,.9)', fac: '#c9d3d7', area: '#8fbfe8', road: '#e0a77c', water: '#7cc0e4', cross: '#3d7bd0', pad: '#2a2f31' },
};
// ナビ地図（ウェブ地図ふう）：平らな薄い地面、白い道に細い灰色のふち、黄色い幹線、うすい色の街区と建物の形、色つきの丸いアイコン
ATL.web = { sea: '#aadaff', seaDeep: '#9fd3fb', river: '#aadaff', riverEdge: '#94c9f2', ink: '#202124', land: [[0, '#f5f3ef'], [60, '#f3f1ec'], [160, '#eeebe3'], [320, '#e7e4da']], tree: '#cbe8c4',
  street: '#ffffff', streetCase: '#d5d8dc', major: '#ffffff', majorCase: '#bfc4ca', ave: '#fcd56b', aveCase: '#e8b33c', bridge: '#9aa0a6', rail: '#9aa0a6',
  town: '#5f6368', halo: 'rgba(255,255,255,.96)', fac: '#5f6368', area: '#5f6368', road: '#5f6368', water: '#3f7cc0', cross: '#5f6368', pad: '#eef0f2' };
ATL.webDark = { sea: '#17263c', seaDeep: '#142236', river: '#1c3150', riverEdge: '#22395a', ink: '#e8eaed', land: [[0, '#242f3e'], [60, '#263241'], [160, '#2a3543'], [320, '#2f3947']], tree: '#263c3f',
  street: '#566173', streetCase: '#1b2330', major: '#68748a', majorCase: '#1f2835', ave: '#746855', aveCase: '#1f2835', bridge: '#5b6676', rail: '#7d8794',
  town: '#9ca5b3', halo: 'rgba(23,32,44,.92)', fac: '#9ca5b3', area: '#9ca5b3', road: '#9ca5b3', water: '#6f9ad1', cross: '#9ca5b3', pad: '#2c3644' };
const WEB = () => R.style === 'web';
const A = () => WEB() ? (R.dark ? ATL.webDark : ATL.web) : R.dark ? ATL.dark : ATL.light;
const P = () => R.dark ? PAL.dark : PAL.light;
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function lerpC(a, b, t) { return a.map((v, k) => Math.round(v + (b[k] - v) * t)); }
function landColor(m) {
  const L = R.style !== 'topo' ? A().land : P().land; if (m <= L[0][0]) return hex2rgb(L[0][1]);
  for (let k = 1; k < L.length; k++) if (m <= L[k][0]) return lerpC(hex2rgb(L[k - 1][1]), hex2rgb(L[k][1]), (m - L[k - 1][0]) / (L[k][0] - L[k - 1][0]));
  return hex2rgb(L[L.length - 1][1]);
}

function buildTerrain() {
  const c = document.createElement('canvas'); c.width = W * TS; c.height = H * TS; const g = c.getContext('2d');
  const img = g.createImageData(W, H), d = img.data, at = R.style !== 'topo', p = at ? A() : P();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; let col;
    if (T.water[i]) col = landColor(1); // 水面は後で上書き（にじみ防止）
    else {
      col = landColor(T.elev[i]);
      const ex = T.elev[Math.max(0, i - 1)] - T.elev[Math.min(N - 1, i + 1)], ey = T.elev[Math.max(0, i - W)] - T.elev[Math.min(N - 1, i + W)];
      const sm = WEB() ? 0.025 : at ? 0.06 : 0.22, sh = clamp((ex + ey) / (at ? 90 : 40), -sm, sm); col = col.map(v => clamp(Math.round(v * (1 + sh)), 0, 255));
    }
    d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255;
  }
  const s = document.createElement('canvas'); s.width = W; s.height = H; s.getContext('2d').putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.drawImage(s, 0, 0, W * TS, H * TS);
  // 水面：マス目のカクカクを消すため、水のマスを拡大・ぼかしてからしきい値で切り抜く
  { const mk = document.createElement('canvas'); mk.width = W; mk.height = H; const mg = mk.getContext('2d'), mi = mg.createImageData(W, H);
    for (let i = 0; i < N; i++) { mi.data[i * 4] = T.water[i] ? 255 : 0; mi.data[i * 4 + 1] = T.water[i] === 2 ? 255 : 0; mi.data[i * 4 + 2] = T.water[i] === 2 ? clamp(Math.round(-T.elev[i] * 8), 0, 255) : 0; mi.data[i * 4 + 3] = 255; }
    mg.putImageData(mi, 0, 0);
    const bw = W * TS, bh = H * TS, bc = document.createElement('canvas'); bc.width = bw; bc.height = bh; const bgc = bc.getContext('2d');
    bgc.imageSmoothingEnabled = true; bgc.filter = 'blur(6px)'; bgc.drawImage(mk, 0, 0, bw, bh);
    const m = bgc.getImageData(0, 0, bw, bh).data, out = g.getImageData(0, 0, bw, bh), o = out.data;
    const sea = hex2rgb(p.sea), deep = hex2rgb(p.seaDeep), riv = hex2rgb(p.river), edge = hex2rgb(p.riverEdge);
    for (let k = 0, n = bw * bh; k < n; k++) { const v = m[k * 4]; if (v < 128) continue; const q = k * 4;
      const col = v < 146 ? edge : m[q + 1] > 110 ? lerpC(sea, deep, m[q + 2] / 255) : riv; o[q] = col[0]; o[q + 1] = col[1]; o[q + 2] = col[2]; }
    g.putImageData(out, 0, 0); }
  // 等高線（10m、50mごとに太線）
  const lvl = v => v < 0 ? -1 : Math.floor(v / 10);
  if (!at) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (T.water[i]) continue; const a = lvl(T.elev[i]);
    for (const [dx, dy] of [[1, 0], [0, 1]]) { const nx = x + dx, ny = y + dy; if (nx >= W || ny >= H) continue; const j = ny * W + nx; if (T.water[j]) continue; const b = lvl(T.elev[j]);
      if (a === b) continue; const m = Math.max(a, b); g.strokeStyle = m % 5 === 0 ? p.contour5 : p.contour; g.lineWidth = m % 5 === 0 ? 1.4 : 0.8; g.beginPath();
      if (dx) { g.moveTo((x + 1) * TS, y * TS); g.lineTo((x + 1) * TS, (y + 1) * TS); } else { g.moveTo(x * TS, (y + 1) * TS); g.lineTo((x + 1) * TS, (y + 1) * TS); } g.stroke(); }
  }
  // 波・流れのしるし
  g.strokeStyle = R.dark ? 'rgba(150,200,220,.25)' : 'rgba(255,255,255,.55)'; g.lineWidth = 1;
  if (!at) for (let i = 0; i < N; i++) if (T.water[i] === 2 && hash2(i, 3, 1) < 0.06) { const x = (i % W) * TS, y = ((i / W) | 0) * TS + 8; g.beginPath(); g.moveTo(x + 2, y); g.quadraticCurveTo(x + 5, y - 3, x + 8, y); g.quadraticCurveTo(x + 11, y + 3, x + 14, y); g.stroke(); }
  R.terr = c; R.dirty = true;
}

/* ---------- 部品 ---------- */
function box(g, x, y, w, d, h, top, front) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x + 1.5, y + 1.5, w, d); g.fillStyle = front; g.fillRect(x, y + d - h, w, h); g.fillStyle = top; g.fillRect(x, y - h, w, d); }
function shade(hex, k) { const c = hex2rgb(hex).map(v => clamp(Math.round(v * k), 0, 255)); return `rgb(${c.join(',')})`; }
const ROOFS = ['#c4664a', '#6b7c97', '#8a5a44', '#557a62', '#b98747', '#7d6a8f'];
function drawBuilding(g, i, x, y, z) {
  const zz = S.zone[i], l = S.lvl[i], h = hash2(x, y, 7), X = x * TS, Y = y * TS, p = P(), simple = R.cam.z < 0.55;
  const zc = ZDEF[zz].color;
  if (!l) {
    if (zz === 6) { g.fillStyle = R.dark ? 'rgba(120,110,70,.35)' : 'rgba(205,190,140,.45)'; g.fillRect(X + 1, Y + 1, TS - 2, TS - 2); }
    g.fillStyle = zc + '2a'; g.fillRect(X, Y, TS, TS); g.strokeStyle = zc + 'b0'; g.lineWidth = 1; if (!simple) g.setLineDash([3, 2]); g.strokeRect(X + 1.5, Y + 1.5, TS - 3, TS - 3); g.setLineDash([]); return;
  }
  if (simple && zz !== 6) { g.fillStyle = zc; g.fillRect(X + 1, Y + 1, TS - 2, TS - 2); return; }
  if (zz === 1) {
    const rc = ROOFS[Math.floor(h * ROOFS.length)], w = [0, 8, 10, 12][l], d = [0, 7, 8, 10][l];
    const hx = X + (TS - w) / 2 + (h - 0.5) * 2, hy = Y + (TS - d) / 2 + 1;
    g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(hx + 1.5, hy + 1.5, w, d);
    g.fillStyle = p.wall; g.fillRect(hx, hy + d * 0.45, w, d * 0.55);
    g.fillStyle = rc; g.fillRect(hx, hy - 1, w, d * 0.5 + 1); g.fillStyle = shade(rc, 0.78); g.fillRect(hx, hy + d * 0.3, w, d * 0.2);
  } else if (zz === 2) {
    const hh = [0, 4, 9, 17][l]; const top = R.dark ? '#c7cbbd' : '#ecebdf', fr = R.dark ? '#8f9488' : '#c9c6b6';
    box(g, X + 2, Y + 4, 12, 10, hh, top, fr);
    g.fillStyle = R.dark ? 'rgba(255,230,160,.55)' : 'rgba(80,100,120,.45)';
    for (let r = Y + 14 - hh + 2; r < Y + 13; r += 3) g.fillRect(X + 3, r, 10, 1);
    g.fillStyle = '#a3c228'; g.fillRect(X + 2, Y + 4 - hh, 12, 1.5);
  } else if (zz === 3) {
    const hh = [0, 3, 6, 11][l], w = [0, 11, 12, 14][l], d = [0, 8, 11, 13][l], ox = X + (TS - w) / 2, oy = Y + (TS - d) / 2 + 1;
    box(g, ox, oy, w, d, hh, R.dark ? '#d9c3cb' : '#f6e3e8', R.dark ? '#9a7d88' : '#dcb7c2');
    g.fillStyle = '#e8618c'; g.fillRect(ox, oy + d - hh, w, 2);
    if (l === 3) { g.fillStyle = '#fff'; g.fillRect(ox + 3, oy - hh + 3, w - 6, 3); }
  } else if (zz === 4) {
    const hh = [0, 9, 17, 28][l], w = [0, 10, 11, 12][l], ox = X + (TS - w) / 2, oy = Y + 3;
    box(g, ox, oy, w, w, hh, R.dark ? '#7fa6c4' : '#bcd6ea', R.dark ? '#3c5f7c' : '#7aa3c6');
    g.fillStyle = R.dark ? 'rgba(255,240,180,.5)' : 'rgba(255,255,255,.5)'; for (let r = oy + w - hh + 2; r < oy + w - 1; r += 3) g.fillRect(ox + 1, r, w - 2, 1);
    g.fillStyle = '#a8307a'; g.fillRect(ox, oy - hh, w, 1.5);
  } else if (zz === 5) {
    const hh = [0, 3, 4, 5][l];
    box(g, X + 1, Y + 4, 13, 10, hh, R.dark ? '#8d949a' : '#d5d9dc', R.dark ? '#5d646a' : '#a7aeb4');
    g.strokeStyle = R.dark ? '#5d646a' : '#9aa2a8'; g.lineWidth = 1; if (l >= 2) for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(X + 2 + k * 3, Y + 4 - hh + 3); g.lineTo(X + 4 + k * 3, Y + 4 - hh); g.stroke(); }
    g.fillStyle = '#3f8fd2'; g.fillRect(X + 1, Y + 13 - hh, 13, 1.5);
    if (l === 3) { g.fillStyle = R.dark ? '#9aa' : '#8b9196'; g.fillRect(X + 11, Y - 6, 2.5, 10); g.fillStyle = 'rgba(160,160,160,.5)'; g.beginPath(); g.arc(X + 14, Y - 8, 2.5, 0, 7); g.fill(); }
  } else if (zz === 6) {
    const crop = D.crop[i], mo = S.month % 12 + 1; let base, mark;
    if (crop === 0) { base = R.dark ? '#3e5a33' : '#9cc26b'; mark = R.dark ? '#5d7f48' : '#6f9b44'; }
    else if (crop === 1) { base = mo >= 4 && mo <= 5 ? (R.dark ? '#2f5a5a' : '#b6d9cf') : mo >= 6 && mo <= 8 ? (R.dark ? '#3f6a33' : '#8fc062') : mo >= 9 && mo <= 10 ? (R.dark ? '#7a6a2a' : '#e2c25a') : (R.dark ? '#4a4233' : '#d8c9a2'); mark = R.dark ? 'rgba(255,255,255,.25)' : 'rgba(60,80,40,.45)'; }
    else { base = R.dark ? '#46583a' : '#c5d996'; mark = R.dark ? '#5f7a4a' : '#a3be6e'; }
    g.fillStyle = base; g.fillRect(X + 0.5, Y + 0.5, TS - 1, TS - 1);
    g.strokeStyle = mark; g.lineWidth = 1;
    if (crop === 1) { for (const dx of [5, 11]) { g.beginPath(); g.moveTo(X + dx - 1, Y + 5); g.lineTo(X + dx - 1, Y + 11); g.moveTo(X + dx + 1, Y + 5); g.lineTo(X + dx + 1, Y + 11); g.stroke(); } }
    else if (crop === 0) { for (let r = 3; r < TS; r += 3) { g.beginPath(); g.moveTo(X + 2, Y + r); g.lineTo(X + TS - 2, Y + r); g.stroke(); } }
    else { g.beginPath(); g.moveTo(X + 2, Y + 8); g.lineTo(X + TS - 2, Y + 8); g.stroke(); }
  }
}
function drawSymbol(g, sym, cx, cy, r) {
  const p = P(); g.fillStyle = R.dark ? '#0d1c24' : '#ffffff'; g.strokeStyle = p.ink; g.lineWidth = 1.2;
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.stroke(); g.fillStyle = p.ink; g.strokeStyle = p.ink;
  const txt = (t, s = 1) => { g.font = `700 ${r * 1.25 * s}px "BIZ UDPGothic",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, cx, cy + r * 0.08); };
  g.lineWidth = 1.1;
  switch (sym) {
    case 'hall': g.beginPath(); g.arc(cx, cy, r * 0.55, 0, 7); g.stroke(); g.beginPath(); g.arc(cx, cy, r * 0.25, 0, 7); g.stroke(); break;
    case 'school': txt('文'); break;
    case 'hospital': g.fillStyle = '#d6127e'; g.fillRect(cx - r * 0.15, cy - r * 0.55, r * 0.3, r * 1.1); g.fillRect(cx - r * 0.55, cy - r * 0.15, r * 1.1, r * 0.3); break;
    case 'police': g.beginPath(); g.moveTo(cx - r * .45, cy - r * .45); g.lineTo(cx + r * .45, cy + r * .45); g.moveTo(cx + r * .45, cy - r * .45); g.lineTo(cx - r * .45, cy + r * .45); g.stroke(); break;
    case 'fire': g.beginPath(); g.moveTo(cx, cy + r * .55); g.lineTo(cx, cy - r * .05); g.moveTo(cx - r * .45, cy - r * .5); g.quadraticCurveTo(cx - r * .45, cy - r * .05, cx, cy - r * .05); g.quadraticCurveTo(cx + r * .45, cy - r * .05, cx + r * .45, cy - r * .5); g.stroke(); break;
    case 'park': case 'bigpark': g.fillStyle = '#3a9d4a'; g.beginPath(); g.arc(cx, cy - r * .15, r * .4, 0, 7); g.fill(); g.fillRect(cx - r * .08, cy, r * .16, r * .5); break;
    case 'water': txt('水'); break; case 'well': txt('井'); break; case 'sewage': txt('下'); break; case 'garbage': txt('清'); break; case 'michi': txt('道'); break; case 'stadium': txt('競'); break; case 'ic': txt('IC', 0.72); break;
    case 'solar': g.strokeRect(cx - r * .5, cy - r * .35, r, r * .7); g.beginPath(); g.moveTo(cx, cy - r * .35); g.lineTo(cx, cy + r * .35); g.moveTo(cx - r * .5, cy); g.lineTo(cx + r * .5, cy); g.stroke(); break;
    case 'thermal': for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * .3, cy + Math.sin(a) * r * .3); g.lineTo(cx + Math.cos(a) * r * .6, cy + Math.sin(a) * r * .6); g.stroke(); } g.beginPath(); g.arc(cx, cy, r * .3, 0, 7); g.stroke(); break;
    case 'port': g.beginPath(); g.moveTo(cx, cy - r * .55); g.lineTo(cx, cy + r * .5); g.moveTo(cx - r * .35, cy - r * .25); g.lineTo(cx + r * .35, cy - r * .25); g.stroke(); g.beginPath(); g.arc(cx, cy + r * .05, r * .45, 0.2, Math.PI - 0.2); g.stroke(); break;
    case 'station': g.fillRect(cx - r * .6, cy - r * .22, r * 1.2, r * .44); break;
  }
}
const FCOL = { cityhall: '#c9b48a', school: '#d9c7a0', hospital: '#e6e0e6', police: '#b9c4d6', fire: '#e3a49a', park: '#9fcf86', bigpark: '#a7d48d', well: '#b9dbe8', waterworks: '#9cc9dc', sewage: '#a9bcc4', garbage: '#c2b8a6', station: '#e8e3d6', michinoeki: '#e6cf9a', solar: '#3d5a80', thermal: '#9b9ea3', port: '#b8c2c8' };
function drawFacility(g, f) {
  const d = FDEF[f.t], X = f.x * TS, Y = f.y * TS, w = d.w * TS, h = d.h * TS, p = P();
  g.fillStyle = p.pad; g.fillRect(X + 1, Y + 1, w - 2, h - 2);
  if (f.t === 'park' || f.t === 'bigpark') { g.fillStyle = FCOL[f.t]; g.fillRect(X + 1, Y + 1, w - 2, h - 2); g.strokeStyle = R.dark ? 'rgba(255,255,255,.25)' : 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(X + 3, Y + h / 2); g.lineTo(X + w - 3, Y + h / 2); g.moveTo(X + w / 2, Y + 3); g.lineTo(X + w / 2, Y + h - 3); g.stroke(); }
  else if (f.t === 'solar') { g.fillStyle = FCOL.solar; for (let yy = Y + 3; yy < Y + h - 3; yy += 5) g.fillRect(X + 3, yy, w - 6, 3.5); }
  else if (f.t === 'station') { g.fillStyle = R.dark ? '#d9d3c6' : '#fff'; g.fillRect(X + 2, Y + 4, w - 4, h - 8); g.strokeStyle = p.ink; g.lineWidth = 1.2; g.strokeRect(X + 2, Y + 4, w - 4, h - 8); }
  else { const hh = d.w >= 3 ? 7 : d.w >= 2 ? 5 : 3; box(g, X + 3, Y + 4, w - 6, h - 7, hh, FCOL[f.t], shade(FCOL[f.t], 0.78));
    if (f.t === 'thermal') { g.fillStyle = '#7b8086'; g.fillRect(X + w - 10, Y - 12, 4, 18); g.fillStyle = 'rgba(170,170,170,.5)'; g.beginPath(); g.arc(X + w - 6, Y - 15, 4, 0, 7); g.fill(); }
    if (f.t === 'waterworks' || f.t === 'sewage') { g.fillStyle = R.dark ? '#2f6f88' : '#7fc0da'; g.beginPath(); g.arc(X + w * 0.3, Y + h * 0.65, 4, 0, 7); g.fill(); } }
  if (f.t !== 'station') drawSymbol(g, d.sym, X + w / 2, Y + h / 2 - (d.w >= 2 ? 3 : 1), d.w >= 2 ? 6.5 : 5);
  if (!f.conn || (f.t === 'station' && !f.active)) { g.strokeStyle = '#d6127e'; g.lineWidth = 1.5; g.setLineDash([3, 2]); g.strokeRect(X + 1, Y + 1, w - 2, h - 2); g.setLineDash([]);  deadBadge(g, X + w - 2, Y + 2); }
}

/* ---------- メイン描画 ---------- */
function draw() {
  const g = R.ctx, at = R.style !== 'topo', p = P(), a = A(), cam = R.cam, dpr = R.dpr;
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = at ? a.sea : p.sea; g.fillRect(0, 0, R.cv.width, R.cv.height);
  const z = cam.z * dpr; g.setTransform(z, 0, 0, z, -cam.x * z, -cam.y * z);
  g.imageSmoothingEnabled = true; g.drawImage(R.terr, 0, 0);
  const x0 = Math.max(0, Math.floor(cam.x / TS) - 1), y0 = Math.max(0, Math.floor(cam.y / TS) - 1);
  const x1 = Math.min(W - 1, Math.ceil((cam.x + R.vw / cam.z) / TS) + 1), y1 = Math.min(H - 1, Math.ceil((cam.y + R.vh / cam.z) / TS) + 2);
  // 森林：点の集まりではなく、やわらかい面で塗る
  const fkey = D.ver + (R.dark ? 'd' : 'l') + R.style;
  if (R.forestVer !== fkey) {
    R.forestVer = fkey; if (!R.fc) { R.fc = document.createElement('canvas'); R.fc.width = W; R.fc.height = H; }
    const fg = R.fc.getContext('2d'), img = fg.createImageData(W, H), c = hex2rgb(at ? a.tree : p.tree);
    for (let i = 0; i < N; i++) { if (!(T.forest[i] && !S.cleared[i] && !S.zone[i] && !S.road[i] && !S.rail[i] && D.facAt[i] < 0)) continue;
      img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2]; img.data[i * 4 + 3] = at ? 235 : R.dark ? 150 : 105; }
    fg.putImageData(img, 0, 0);
  }
  g.imageSmoothingEnabled = true; if (at) g.filter = `blur(${Math.max(1, 5 * z)}px)`; g.drawImage(R.fc, 0, 0, W * TS, H * TS); g.filter = 'none';
  if (!(R.ls > 1)) drawSeasonGround(g);
  // 堤防
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x;
    if (S.levee[i]) { const X = x * TS, Y = y * TS; g.fillStyle = R.dark ? '#5a4a36' : '#cdb48a'; g.fillRect(X + 2, Y + 2, TS - 4, TS - 4); g.strokeStyle = '#a8551b'; g.lineWidth = 1.2; g.strokeRect(X + 2, Y + 2, TS - 4, TS - 4); for (let k = 4; k < TS - 2; k += 3) { g.beginPath(); g.moveTo(X + k, Y + 2); g.lineTo(X + k, Y + 5); g.stroke(); } }
  }
  // 区画（空き地と農地）
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (S.zone[i] && (!S.lvl[i] || S.zone[i] === 6)) (at ? drawLotAtlas : drawBuilding)(g, i, x, y); }
  if (at) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (S.zone[i] && S.lvl[i] && S.zone[i] !== 6) drawLotAtlas(g, i, x, y); }
  // 道路
  { // 道路：中心線をつないで描く（角が丸くなる）
    const bw = WEB() ? [6, 9, 11] : at ? [6, 8, 10] : [7, 7, 10], cl = i => S.road[i] === 2 ? 2 : at && D.major && D.major[i] ? 1 : 0;
    const ver = arrSig(S.road) + ':' + arrSig(T.water) + ':' + at + ':' + (D.majorV || 0);
    const chs = chainsCached('road', ver, i => S.road[i] > 0, i => (T.water[i] ? 3 : 0) + cl(i));
    const path = (list, w, col) => { if (!list.length) return; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (const ch of list) { const p0 = ch.p; g.moveTo(p0[0][0], p0[0][1]); if (p0.length === 1) g.lineTo(p0[0][0] + 0.01, p0[0][1]); for (let k = 1; k < p0.length; k++) g.lineTo(p0[k][0], p0[k][1]); for (const e of ch.edge || []) { g.moveTo(e[0], e[1]); g.lineTo(e[2], e[3]); } } g.stroke(); };
    const by = [[], [], [], [], [], []]; for (const ch of chs) by[ch.c].push(ch);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const cas = at ? [a.streetCase, a.majorCase, a.aveCase] : [p.roadCase, p.roadCase, p.aveCase], fil = at ? [a.street, a.major, a.ave] : [p.road, p.road, p.ave], bc = at ? a.bridge : p.bridge;
    const ce = WEB() ? 1.6 : 2; for (let c = 0; c < 3; c++) { g.lineCap = 'butt'; path(by[c + 3], bw[c] + (WEB() ? 3 : 4), bc); g.lineCap = 'round'; path(by[c], bw[c] + ce, cas[c]); }
    for (let c = 0; c < 3; c++) { path(by[c], bw[c], fil[c]); g.lineCap = 'butt'; path(by[c + 3], bw[c], fil[c]); g.lineCap = 'round'; }
    g.lineCap = 'butt';
  }
  // 鉄道（地図記号風：線の色＋白の破線。路線ごとに色を変える。橋は黒い縁取り）
  { const rc = railColors(), cols = _railCols, ci = c => { let k = cols.indexOf(c); if (k < 0) { cols.push(c); k = cols.length - 1; } return k; };
    const colOf = i => at ? (rc.get(i) || a.rail) : (R.dark ? '#cfd6d8' : '#1b1b1b');
    const chs = chainsCached('rail', arrSig(S.rail) + ':' + at + ':' + R.dark + ':' + (D.lines ? D.lines.map(L => L.color).join() : '') + ':' + rc.size, i => S.rail[i] > 0, i => ci(colOf(i)) * 2 + (T.water[i] || S.rail[i] === 2 ? 1 : 0)); /* 橋と高架はふちどり */
    const st = (list, w, col, dash) => { if (!list.length) return; g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); for (const ch of list) { const p0 = ch.p; g.moveTo(p0[0][0], p0[0][1]); if (p0.length === 1) g.lineTo(p0[0][0] + 8, p0[0][1]); for (let k = 1; k < p0.length; k++) g.lineTo(p0[k][0], p0[k][1]); for (const e of ch.edge || []) { g.moveTo(e[0], e[1]); g.lineTo(e[2], e[3]); } } g.stroke(); };
    g.lineCap = 'butt'; g.lineJoin = 'round'; st(chs.filter(c => c.c % 2), 8, at ? a.bridge : '#333');
    for (let k = 0; k < cols.length; k++) st(chs.filter(c => (c.c >> 1) === k), WEB() ? 3.2 : at ? 4.2 : 3.6, cols[k]);
    if (!WEB()) st(chs, at ? 1.5 : 1.6, at && R.dark ? '#2a3032' : '#fff', [4, 4]); g.setLineDash([]); }
  drawDeco(g, x0, y0, x1, y1); drawProps(g, x0, y0, x1, y1);
  // 建物（奥から手前へ）
  const fdone = new Set();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x;
    if (!at && S.zone[i] && S.lvl[i] && S.zone[i] !== 6) drawBuilding(g, i, x, y);
    const fk = D.facAt[i]; if (fk >= 0 && !fdone.has(fk)) { const f = S.facs[fk]; if (f.y + FDEF[f.t].h - 1 === y && f.x + FDEF[f.t].w - 1 === x) { fdone.add(fk); (at ? drawFacilityAtlas : drawFacility)(g, f); } }
  }
  for (let k = 0; k < S.facs.length; k++) if (!fdone.has(k)) { const f = S.facs[k]; const d = FDEF[f.t]; if (f.x + d.w - 1 >= x0 && f.x <= x1 && f.y + d.h - 1 >= y0 && f.y <= y1) (at ? drawFacilityAtlas : drawFacility)(g, f); }
  if (!(R.ls > 1)) drawDetailWorld(g, x0, y0, x1, y1);
  if (S.bus && S.bus.length) { g.lineCap = 'round'; g.lineJoin = 'round';
    S.bus.forEach((r, k) => { const off = (k % 3 - 1) * 2.4, col = BUSC[(r.no - 1) % BUSC.length]; g.beginPath();
      r.path.forEach((i, n) => { const x = (i % W) * TS + TS / 2 + off, y = ((i / W) | 0) * TS + TS / 2 + off; n ? g.lineTo(x, y) : g.moveTo(x, y); });
      const wb = WEB(); g.strokeStyle = R.dark ? 'rgba(10,20,26,.85)' : 'rgba(255,255,255,.9)'; g.lineWidth = wb ? 3.6 : 5; g.stroke(); g.strokeStyle = col; g.lineWidth = wb ? 2 : 2.8; g.setLineDash(wb ? [] : [7, 3]); g.stroke(); g.setLineDash([]);
      if (cam.z >= 0.7) for (const st of r.stops) { const x = (st % W) * TS + TS / 2 + off, y = ((st / W) | 0) * TS + TS / 2 + off; g.fillStyle = '#fff'; g.strokeStyle = col; g.lineWidth = 1.8; g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); g.stroke(); } });
    g.lineCap = 'butt'; }
  if (at && !WEB() && D.signals && cam.z >= 0.8) { // 信号：交差点の角に置く小さな丸（道路地図の信号記号）
    for (const i of D.signals) { const x = i % W, y = (i / W) | 0; if (x < x0 || x > x1 || y < y0 || y > y1) continue; const sx = x * TS + TS - 1.5, sy = y * TS + 1.5;
      g.fillStyle = R.dark ? '#e8eef0' : '#26292b'; g.beginPath(); g.arc(sx, sy, 3.2, 0, 7); g.fill(); g.fillStyle = R.dark ? '#26292b' : '#fff'; g.beginPath(); g.arc(sx, sy, 1.3, 0, 7); g.fill(); } }
  if (R.night) drawNight(g, x0, y0, x1, y1);
  drawTrains(g);
  drawWalk(g);
  // オーバーレイ
  if (R.ov !== 'none') drawOverlay(g);
  // 選択・ホバー・プレビュー
  if (R.preview) {
    const pv = R.preview;
    for (const [x, y, ok] of pv.cells) { if (pv.del && !ok) continue; g.fillStyle = pv.del ? 'rgba(217,48,37,.45)' : ok ? 'rgba(58,157,74,.35)' : 'rgba(214,18,126,.38)'; g.fillRect(x * TS, y * TS, TS, TS); if (pv.del) { g.strokeStyle = '#d93025'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x * TS + 4, y * TS + 4); g.lineTo(x * TS + TS - 4, y * TS + TS - 4); g.moveTo(x * TS + TS - 4, y * TS + 4); g.lineTo(x * TS + 4, y * TS + TS - 4); g.stroke(); } }
    if (pv.fac) { const d = FDEF[pv.fac]; g.strokeStyle = pv.ok ? '#3a9d4a' : '#d6127e'; g.lineWidth = 2; g.strokeRect(pv.x * TS, pv.y * TS, d.w * TS, d.h * TS);
      if (d.r) { g.setLineDash([5, 4]); g.beginPath(); g.arc((pv.x + d.w / 2) * TS, (pv.y + d.h / 2) * TS, d.r * TS, 0, 7); g.stroke(); g.setLineDash([]); } }
  }
  if (R.sel >= 0) { g.strokeStyle = '#d6127e'; g.lineWidth = 2; g.strokeRect((R.sel % W) * TS + 1, ((R.sel / W) | 0) * TS + 1, TS - 2, TS - 2); }
  if (R.hover >= 0 && !R.preview && !R.walk) { g.strokeStyle = R.dark ? 'rgba(255,255,255,.7)' : 'rgba(19,36,46,.6)'; g.lineWidth = 1; g.strokeRect((R.hover % W) * TS + .5, ((R.hover / W) | 0) * TS + .5, TS - 1, TS - 1); }
  // 隣接市町のラベル（画面座標）
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawLabels(g); if (!(R.ls > 1)) { drawDetailLabels(g); drawScaleBar(g); }
  for (const nb of S.neighbors) {
    if (!nb.stub) continue; const sx = (nb.ex * TS + TS / 2 - cam.x) * cam.z, sy = (nb.ey * TS + TS / 2 - cam.y) * cam.z;
    const txt = `${nb.name}  ${nb.dist}km`; g.font = '700 13px "BIZ UDPGothic",sans-serif'; const tw = g.measureText(txt).width + 26;
    let bx = sx - tw / 2, by = sy - 13; if (nb.dx === -1) { bx = sx - tw - 4; by = sy - 42; } if (nb.dx === 1) { bx = sx + 4; by = sy - 42; } if (nb.dy === 1) { bx = sx - tw - 14; by = sy - 12; } // 札は道路の入口をふさがないよう、すぐ横に
    bx = clamp(bx, 6, R.vw - tw - 6); by = clamp(by, 6, R.vh - 32);
    g.fillStyle = p.labelBg; g.strokeStyle = nb.conn ? '#3a9d4a' : (R.dark ? '#6b7a80' : '#9aa5aa'); g.lineWidth = 1.5;
    g.beginPath(); g.roundRect(bx, by, tw, 26, 6); g.fill(); g.stroke();
    g.fillStyle = nb.conn ? '#3a9d4a' : '#9aa5aa'; g.beginPath(); g.arc(bx + 12, by + 13, 4, 0, 7); g.fill();
    g.fillStyle = p.label; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, bx + 21, by + 14);
  }
  let fx = false; if (!(R.ls > 1)) { const nw = performance.now(); fx = drawFest(g, nw); fx = drawWeatherFx(g, R.vw, R.vh, nw) || fx; }
  const bub = drawBubble(g, cam) || fx;
  if (drawLinkTargets(g, cam)) { R.dirty = false; R.anim = true; return; }
  R.anim = bub; R.dirty = false;
}
const OVS = {
  none: { n: 'なし' },
  hazard: { n: 'ハザードマップ', col: hazardCol, leg: [['#f7f5a9', '浸水 0.5m未満'], ['#ffb7b7', '浸水 0.5〜3m'], ['#ff9191', '浸水 3〜5m'], ['#f285c9', '浸水 5m以上'], ['#7ec8ff', '津波'], ['#ffd600', '土砂災害警戒'], ['#e0302b', '土砂災害特別警戒']] },
  dots: { n: '人口ドット', draw: g => drawDots(g, 'pop'), leg: [['#1f5fbf', '● 1つ＝10人']] },
  jobdots: { n: '働く場所ドット', draw: g => drawDots(g, 'jobs'), leg: [['#d2462e', '● 1つ＝10人']] },
  zoning: { n: '用途地域図', col: i => { const z = S.zone[i]; if (!z) return null; const c = ZCOL[z]; return [...hex2rgb(c), S.lvl[i] ? 0.85 : 0.45]; }, leg: [['#3aa655', '低層住宅'], ['#c4d63a', '中高層住宅'], ['#f07aa6', '商業'], ['#e2503b', '業務'], ['#7fb6e6', '工業'], ['#d9cf9a', '農地']] },
  site: { n: '役場の適地', f: i => T.water[i] ? -1 : clamp(1 - T.slopeP[i] / 8, 0, 1) * (1 - floodEff(i)) * (T.dRiver[i] < 18 ? 1 : 0.6) * (T.forest[i] && !S.cleared[i] ? 0.75 : 1), ramp: ['#ffffff00', '#e2f0c8', '#8cc66a', '#2f7a2a'], lo: () => '不向き', hi: () => '平らで水害に強い' },
  lv: { n: '地価', f: i => T.water[i] ? -1 : clamp(D.lv[i] / 1.1, 0, 1), ramp: ['#fff6d5', '#f7b267', '#e8618c', '#7a1f6b'], lo: () => '1万円/㎡', hi: () => '25万円/㎡+' },
  flood: { n: '浸水リスク', f: i => T.water[i] ? -1 : floodEff(i), ramp: ['#ffffff00', '#9bd0ee', '#2f7fd0', '#173f8a'], lo: () => '低', hi: () => '高（3m以上）' },
  elev: { n: '標高', f: i => T.water[i] ? -1 : clamp(Math.sqrt(Math.max(0, T.elev[i]) / 450), 0, 1), ramp: ['#4f9f5a', '#c8d47a', '#e8c27a', '#a8551b'], lo: () => '0m', hi: () => '450m' },
  slope: { n: '傾斜', f: i => T.water[i] ? -1 : clamp(T.slopeP[i] / 30, 0, 1), ramp: ['#ffffff00', '#f5d77a', '#e07b39', '#8a1c1c'], lo: () => '0%', hi: () => '30%+（15%超は区画不可）' },
  fert: { n: '肥沃度', f: i => T.water[i] ? -1 : T.fert[i], ramp: ['#ffffff00', '#d9e8a0', '#7fb35a', '#2f6b2a'], lo: () => 'やせた土地', hi: () => '肥沃な沖積地' },
  gw: { n: '地下水', f: i => T.water[i] ? -1 : T.gw[i], ramp: ['#ffffff00', '#cfe8f0', '#6fb6d4', '#1d6f96'], lo: () => '乏しい', hi: () => '豊富（35%以上で井戸可）' },
  pol: { n: '汚染', f: i => T.water[i] ? -1 : D.pol[i], ramp: ['#ffffff00', '#d8c3a5', '#9a6a3a', '#4a2a14'], lo: () => 'なし', hi: () => '深刻' },
  traffic: { n: '交通量', road: true, f: i => S.road[i] ? clamp(D.cong[i] / 1.2, 0, 1) : -1, ramp: ['#3a9d4a', '#c8d434', '#f0a030', '#d6127e'], lo: () => 'すいている', hi: () => '渋滞' },
  access: { n: '道路アクセス', f: i => T.water[i] ? -1 : D.accDist[i] <= 3 ? 1 - D.accDist[i] / 4 : 0, ramp: ['#ffffff00', '#f3e3b0', '#e8a33c', '#c0611b'], lo: () => '圏外', hi: () => '道路沿い（3マス以内で建つ）' },
  school: { n: '学校区', f: i => T.water[i] ? -1 : D.cov.school[i], ramp: ['#ffffff00', '#d8e6f7', '#7aa7e0', '#2a5fb0'], lo: () => '範囲外', hi: () => '近い' },
  hospital: { n: '医療', f: i => T.water[i] ? -1 : D.cov.hospital[i], ramp: ['#ffffff00', '#f7d8e6', '#e07aa7', '#b02a5f'], lo: () => '範囲外', hi: () => '近い' },
  police: { n: '警察', f: i => T.water[i] ? -1 : D.cov.police[i], ramp: ['#ffffff00', '#dfe4f0', '#8b9bc9', '#3a4a8a'], lo: () => '範囲外', hi: () => '近い' },
  fire: { n: '消防', f: i => T.water[i] ? -1 : D.cov.fire[i], ramp: ['#ffffff00', '#f7dcd5', '#e07b62', '#a8321b'], lo: () => '範囲外', hi: () => '近い' },
  park: { n: '公園', f: i => T.water[i] ? -1 : D.cov.park[i], ramp: ['#ffffff00', '#dff0cf', '#86c46a', '#2f7a2a'], lo: () => '範囲外', hi: () => '近い' },
  station: { n: '駅勢圏', f: i => T.water[i] ? -1 : D.cov.station[i], ramp: ['#ffffff00', '#ead8f0', '#b07ad0', '#6a2a8a'], lo: () => '範囲外', hi: () => '駅前' },
};
const ZCOL = { 1: '#3aa655', 2: '#c4d63a', 3: '#f07aa6', 4: '#e2503b', 5: '#7fb6e6', 6: '#d9cf9a' };
// ハザードマップ：土砂（急斜面）＞浸水の深さ（4段階）＞津波（海沿いの低い土地）
function hazardCol(i) { if (T.water[i]) return null; const sl = T.slopeP[i];
  if (sl >= 35) return [224, 48, 43, 0.7]; if (sl >= 25) return [255, 214, 0, 0.65];
  const f = floodEff(i); if (f > 0.75) return [242, 133, 201, 0.75]; if (f > 0.6) return [255, 145, 145, 0.72]; if (f > 0.45) return [255, 183, 183, 0.72]; if (f > 0.3) return [247, 245, 169, 0.8];
  if (T.elev[i] < 5 && T.dSea[i] <= 4) return [126, 200, 255, 0.6]; return null; }
// ドットマップ：1つ＝10人。点の位置はマスごとに決まっている（毎回同じ）
/* ---------- 住民の声の吹き出し（画面座標）。約5秒でふわっと消える ---------- */
function drawBubble(g, cam) {
  const b = R.bubble; if (!b) return false; const age = performance.now() - b.at; if (age > 5200) { R.bubble = null; return false; }
  const sx = ((b.i % W) + .5) * TS, sy = (((b.i / W) | 0) + .5) * TS, x = (sx - cam.x) * cam.z, y = (sy - cam.y) * cam.z;
  if (x < 0 || y < 0 || x > R.vw || y > R.vh) return true;
  const a = Math.min(1, age / 250, (5200 - age) / 500); g.save(); g.globalAlpha = a;
  const txt = b.t.length > 26 ? b.t.slice(0, 25) + '…' : b.t; g.font = '600 13px "BIZ UDPGothic",sans-serif'; const tw = g.measureText(txt).width;
  g.font = '11px "BIZ UDPGothic",sans-serif'; const who = b.who.length > 24 ? b.who.slice(0, 23) + '…' : b.who; const ww = g.measureText(who).width;
  const w = Math.max(tw, ww) + 22, h = 46, bx = clamp(x - w / 2, 6, R.vw - w - 6), by = clamp(y - h - 16 - (1 - Math.min(1, age / 250)) * 6, 6, R.vh - h - 6);
  const col = b.mood === '-' ? '#d93025' : b.mood === '+' ? '#3a9d4a' : (R.dark ? '#8a979c' : '#9aa5aa');
  g.fillStyle = R.dark ? 'rgba(32,36,40,.96)' : 'rgba(255,255,255,.97)'; g.strokeStyle = col; g.lineWidth = 1.5;
  g.beginPath(); g.roundRect(bx, by, w, h, 10); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(clamp(x, bx + 12, bx + w - 12) - 6, by + h - .5); g.lineTo(x, y - 6); g.lineTo(clamp(x, bx + 12, bx + w - 12) + 6, by + h - .5); g.fill(); g.stroke();
  g.fillStyle = col; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill();
  g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = R.dark ? '#aab4b8' : '#5f6b70'; g.fillText(who, bx + 11, by + 7);
  g.font = '600 13px "BIZ UDPGothic",sans-serif'; g.fillStyle = R.dark ? '#eef2f3' : '#1d2327'; g.fillText(txt, bx + 11, by + 24);
  g.restore(); return true;
}
/* ---------- 列車：路線の色の3両編成が線路を往復し、駅で少し止まる ---------- */
const TRAIN_V = 3.2, TRAIN_DWELL = 1.1;
function trainTimeline(L) {
  if (L._tl && L._tl.n === L.path.length && L._tl.k === L.stations.length) return L._tl;
  const P = L.path, n = P.length, stIdx = new Set(), st = []; const pos = new Map(P.map((t, k) => [t, k]));
  for (const f of L.stations) { const k = pos.get(f.y * W + f.x); if (k !== undefined) { stIdx.add(k); st.push({ k, f }); } }
  st.sort((a, b) => a.k - b.k);
  const seg = []; let t = 0; const push = (a, b, d) => { seg.push({ t0: t, t1: t + d, a, b }); t += d; };
  const run = (from, to) => { const dir = to > from ? 1 : -1; let last = from;
    for (let k = from; k !== to + dir; k += dir) { if (stIdx.has(k) || k === to) { if (k !== last) push(last, k, Math.abs(k - last) / TRAIN_V); push(k, k, TRAIN_DWELL); last = k; } } };
  if (n > 1) { run(0, n - 1); run(n - 1, 0); }
  return (L._tl = { n, k: L.stations.length, seg, T: t || 1, st });
}
function trainAt(tl, t) {
  t = ((t % tl.T) + tl.T) % tl.T; let lo = 0, hi = tl.seg.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (tl.seg[m].t1 < t) lo = m + 1; else hi = m; }
  const s = tl.seg[lo]; if (!s) return { p: 0, dir: 1 }; const f = s.t1 > s.t0 ? (t - s.t0) / (s.t1 - s.t0) : 0;
  return { p: s.a + (s.b - s.a) * f, dir: s.b >= s.a ? 1 : -1 };
}
/* マスの並びを、なめらかな線に（斜めの階段をまっすぐに、角は丸く）。端は動かさない */
function smoothPath(t) { let P = t.map(i => [(i % W) + 0.5, ((i / W) | 0) + 0.5]); const n = P.length; if (n < 4) return P;
  for (let pass = 0; pass < 3; pass++) { const Q = P.map(p => p.slice()); for (let k = 1; k < n - 1; k++) { const r = Math.min(2, k, n - 1 - k); let sx = 0, sy = 0; for (let j = -r; j <= r; j++) { sx += P[k + j][0]; sy += P[k + j][1]; } Q[k] = [sx / (2 * r + 1), sy / (2 * r + 1)]; } P = Q; }
  return P; }
function pathXY(P, p) { p = clamp(p, 0, P.length - 1); if (!P._sm || P._sm.length !== P.length) P._sm = smoothPath(P); const S2 = P._sm, k = Math.floor(p), f = p - k, a = S2[k], b = S2[Math.min(P.length - 1, k + 1)];
  return [(a[0] + (b[0] - a[0]) * f) * TS, (a[1] + (b[1] - a[1]) * f) * TS]; }
function trainCount(L) { return Math.max(1, Math.min(4, Math.floor(L.stations.length / 2))); }
/* k番目の列車の今の位置・向き・次の駅・行き先 */
function trainState(L, k) {
  const tl = trainTimeline(L), { p, dir } = trainAt(tl, (R.tclock || 0) / 1000 + tl.T * k / trainCount(L)), [x, y] = pathXY(L.path, p);
  const at = tl.st.find(s => Math.abs(s.k - p) < 0.01), nx = dir > 0 ? tl.st.find(s => s.k > p + 0.01) : [...tl.st].reverse().find(s => s.k < p - 0.01);
  const end = dir > 0 ? tl.st[tl.st.length - 1] : tl.st[0], ext = dir > 0 ? L.to : L.from;
  return { p, dir, x, y, at: at && at.f, next: nx && nx.f, dest: ext ? ext.name : end && facName(end.f) };
}
function trainHit(wx, wy) {
  if (!D.lines) return null; let best = null, bd = Math.max(TS * 1.3, 34 / R.cam.z); /* 指でも当たるよう、画面上で約34pxの範囲 */
  for (const L of D.lines) { if (!L.path || L.path.length < 3 || !L.stations.some(f => f.active)) continue;
    for (let k = 0; k < trainCount(L); k++) { const s = trainState(L, k);
      for (let c = 0; c < 3; c++) { const [x, y] = pathXY(L.path, s.p - s.dir * c * 0.95), d = Math.hypot(x - wx, y - wy); if (d < bd) { bd = d; best = { id: L.id, k }; } } } }
  return best;
}
/* ---------- 夜景：地図を暗くして、家・お店・駅・街灯に明かりをともす ---------- */
function drawNight(g, x0, y0, x1, y1) {
  g.fillStyle = 'rgba(6,12,30,.66)'; g.fillRect(x0 * TS, y0 * TS, (x1 - x0 + 1) * TS, (y1 - y0 + 1) * TS);
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x, z = S.zone[i], l = S.lvl[i];
    if (z && l && z !== 6) { const n = Math.min(7, (z === 2 || z === 4 ? 2 : 1) + l), warm = z === 1 || z === 2;
      g.fillStyle = warm ? 'rgba(255,196,110,.9)' : z === 3 ? 'rgba(255,236,190,.95)' : z === 5 ? 'rgba(255,170,90,.7)' : 'rgba(210,230,255,.9)';
      for (let k = 0; k < n; k++) { if (hash2(x * 5 + k, y, 77) < 0.25) continue; g.fillRect(x * TS + 2 + hash2(x, y * 5 + k, 71) * (TS - 5), y * TS + 2 + hash2(x * 7 + k, y, 73) * (TS - 5), 1.6, 1.6); }
      if (z === 3 && l >= 2) { g.fillStyle = 'rgba(255,220,150,.10)'; g.beginPath(); g.arc(x * TS + TS / 2, y * TS + TS / 2, TS * 0.9, 0, 7); g.fill(); } }
    else if (S.road[i] === 2 && (x + y) % 2 === 0) { g.fillStyle = 'rgba(255,214,140,.55)'; g.beginPath(); g.arc(x * TS + TS / 2, y * TS + TS / 2, 1.3, 0, 7); g.fill(); }
  }
  for (const f of S.facs) { if (f.x < x0 - 3 || f.x > x1 + 3 || f.y < y0 - 3 || f.y > y1 + 3) continue; const d = FDEF[f.t], cx = (f.x + d.w / 2) * TS, cy = (f.y + d.h / 2) * TS;
    if (f.t === 'station' && f.active) { const gr = g.createRadialGradient(cx, cy, 0, cx, cy, TS * 2.2); gr.addColorStop(0, 'rgba(255,245,210,.55)'); gr.addColorStop(1, 'rgba(255,245,210,0)'); g.fillStyle = gr; g.fillRect(cx - TS * 2.2, cy - TS * 2.2, TS * 4.4, TS * 4.4); }
    else if (f.conn && f.t !== 'well') { g.fillStyle = 'rgba(200,225,255,.35)'; g.fillRect(cx - 1.5, cy - 1.5, 3, 3); } }
  g.restore();
}
function drawTrains(g) {
  R.trains = false; if (!D.lines || !D.lines.length || R.cam.z < 0.35) return;
  const t = (R.tclock || 0) / 1000;
  for (const L of D.lines) {
    if (!L.path || L.path.length < 3 || !L.stations.some(f => f.active)) continue; R.trains = true;
    const nT = trainCount(L);
    for (let k = 0; k < nT; k++) {
      const { p, dir } = trainState(L, k), fol = R.follow && R.follow.id === L.id && R.follow.k === k;
      if (R.night) { const [hx, hy] = pathXY(L.path, p - dir * 0.95), gr = g.createRadialGradient(hx, hy, 0, hx, hy, TS * 2); gr.addColorStop(0, 'rgba(255,240,180,.35)'); gr.addColorStop(1, 'rgba(255,240,180,0)'); g.fillStyle = gr; g.fillRect(hx - TS * 2, hy - TS * 2, TS * 4, TS * 4); }
      for (let c = 2; c >= 0; c--) {
        const pc = p - dir * c * 0.95, [x, y] = pathXY(L.path, pc), [x2, y2] = pathXY(L.path, pc + dir * 0.3), ang = Math.atan2(y2 - y, x2 - x);
        g.save(); g.translate(x, y); g.rotate(ang);
        g.fillStyle = L.color; g.strokeStyle = fol ? '#ffd400' : '#fff'; g.lineWidth = fol ? 2.6 : 1.6;
        g.beginPath(); g.roundRect(-TS * .44, -TS * .27, TS * .88, TS * .54, c === 0 ? [2, 6, 6, 2] : 2); g.fill(); g.stroke();
        g.fillStyle = R.night ? '#fff3b0' : 'rgba(255,255,255,.8)'; g.fillRect(-TS * .3, -TS * .08, TS * .6, TS * .16);
        g.restore();
      }
    }
  }
}
function drawDots(g, kind) { const z = R.cam.z, r = Math.max(0.9, 1.3 / Math.sqrt(z)), col = kind === 'pop' ? '#1f5fbf' : '#d2462e';
  g.fillStyle = R.dark ? 'rgba(10,14,20,.45)' : 'rgba(255,255,255,.55)'; g.fillRect(0, 0, W * TS, H * TS);
  g.fillStyle = col; g.beginPath();
  for (let i = 0; i < N; i++) { const zz = S.zone[i], l = S.lvl[i]; let v = 0;
    if (zz && l) v = kind === 'pop' ? ZDEF[zz].pop[l] : ZDEF[zz].jobs[l];
    if (!v) continue; const x = i % W, y = (i / W) | 0; let n = Math.floor(v / 10); if (hash2(x, y, 31) < (v % 10) / 10) n++;
    for (let k = 0; k < n; k++) { const px = x * TS + 1.5 + hash2(x * 3 + k, y, 41) * (TS - 3), py = y * TS + 1.5 + hash2(x, y * 3 + k, 43) * (TS - 3); g.moveTo(px + r, py); g.arc(px, py, r, 0, 6.283); } }
  for (const f of S.facs) { const d = FDEF[f.t]; if (kind !== 'jobs' || !d.jobs || !f.conn) continue; const n = Math.round(d.jobs / 20); for (let k = 0; k < n; k++) { const px = f.x * TS + 2 + hash2(f.x + k, f.y, 47) * (d.w * TS - 4), py = f.y * TS + 2 + hash2(f.x, f.y + k, 53) * (d.h * TS - 4); g.moveTo(px + r, py); g.arc(px, py, r, 0, 6.283); } }
  g.fill(); }
function rampColor(ramp, t) {
  const seg = (ramp.length - 1) * t, k = Math.min(ramp.length - 2, Math.floor(seg)), u = seg - k;
  const pa = ramp[k], pb = ramp[k + 1]; const a = hex2rgb(pa.slice(0, 7)), b = hex2rgb(pb.slice(0, 7));
  const aa = pa.length > 7 ? 0 : 1, ab = pb.length > 7 ? 0 : 1;
  return [...lerpC(a, b, u), aa + (ab - aa) * u];
}
function deadBadge(g, x, y) { const z = R.cam.z, r = Math.max(5, 7 / Math.max(z, 0.5)); g.fillStyle = '#d93025'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = r * 0.25; g.stroke(); g.fillStyle = '#fff'; g.font = `700 ${r * 1.5}px "BIZ UDPGothic",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', x, y + r * 0.08); } // 動いていない施設のしるし
function drawOverlay(g) {
  const o = OVS[R.ov]; if (o.draw) { o.draw(g); return; } if (!R.ovc) { R.ovc = document.createElement('canvas'); R.ovc.width = W; R.ovc.height = H; }
  const c = R.ovc.getContext('2d'), img = c.createImageData(W, H), d = img.data;
  if (o.col) for (let i = 0; i < N; i++) { const v = o.col(i); if (!v) continue; d[i * 4] = v[0]; d[i * 4 + 1] = v[1]; d[i * 4 + 2] = v[2]; d[i * 4 + 3] = Math.round(v[3] * 255); }
  else for (let i = 0; i < N; i++) { const v = o.f(i); if (v < 0) continue; const [r, gg, b, a] = rampColor(o.ramp, clamp(v, 0, 1)); d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = Math.round(a * 255 * 0.72); }
  c.putImageData(img, 0, 0);
  if (o.road) { for (let i = 0; i < N; i++) { if (!S.road[i]) continue; const [r, gg, b] = rampColor(o.ramp, clamp(o.f(i), 0, 1)); g.fillStyle = `rgb(${r},${gg},${b})`; g.fillRect((i % W) * TS + 4, ((i / W) | 0) * TS + 4, TS - 8, TS - 8); } return; }
  g.imageSmoothingEnabled = R.style !== 'topo'; g.drawImage(R.ovc, 0, 0, W * TS, H * TS); g.imageSmoothingEnabled = true; // 地図スタイルではなめらかに
}
function screenToTile(sx, sy) { const wx = R.cam.x + sx / R.cam.z, wy = R.cam.y + sy / R.cam.z; return [Math.floor(wx / TS), Math.floor(wy / TS)]; }
function clampCam() { const c = R.cam, mw = W * TS, mh = H * TS, vw = R.vw / c.z, vh = R.vh / c.z;
  c.x = vw >= mw ? (mw - vw) / 2 : clamp(c.x, -vw * 0.3, mw - vw * 0.7); c.y = vh >= mh ? (mh - vh) / 2 : clamp(c.y, -vh * 0.3, mh - vh * 0.7); }
function zoomAt(sx, sy, f) { const c = R.cam, wx = c.x + sx / c.z, wy = c.y + sy / c.z; c.z = clamp(c.z * f, 0.35, 7); c.x = wx - sx / c.z; c.y = wy - sy / c.z; clampCam(); R.dirty = true; }
function centerOn(tx, ty, z) { const c = R.cam; if (z) c.z = z; c.x = tx * TS - R.vw / c.z / 2; c.y = ty * TS - R.vh / c.z / 2; clampCam(); R.dirty = true; }

/* ---------- 道路地図スタイル（空想地図風） ---------- */
/* 小物：拡大したときだけ、マスの中に小さな絵で */
function drawFolks(g) { /* 住民：歩いているときは全員、ふだんはお願いのある知り合いだけ */
  if (R.spot != null) { if (S.zone[R.spot] || S.road[R.spot]) R.spot = null; else { const cx = (R.spot % W + 0.5) * TS, cy = (((R.spot / W) | 0) + 0.5) * TS; g.save(); g.strokeStyle = '#1a73e8'; g.fillStyle = 'rgba(26,115,232,.12)'; g.lineWidth = 2.5 / R.cam.z; g.setLineDash([6 / R.cam.z, 4 / R.cam.z]); g.beginPath(); g.arc(cx, cy, TS * 2.2, 0, 7); g.fill(); g.stroke(); g.restore(); } } /* おすすめの場所 */
  if (!S.folks || !S.folks.length || R.cam.z < 1.2) return; const walking = !!R.walk;
  g.save(); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const f of S.folks) { if (!walking && !(f.met && f.wish) && R.folkMark !== f.home) continue; const cx = (f.home % W + 0.5) * TS, cy = (((f.home / W) | 0) + 0.5) * TS;
    if (R.folkMark === f.home) { g.strokeStyle = '#e0457b'; g.lineWidth = 2.5 / R.cam.z; g.beginPath(); const wv = typeof folkWish === 'function' && folkWish(f), rr = wv && wv.r < 99 ? wv.r + 0.5 : 2.2; g.setLineDash([6 / R.cam.z, 4 / R.cam.z]); g.arc(cx, cy, TS * rr, 0, 7); g.stroke(); g.setLineDash([]); g.fillStyle = 'rgba(224,69,123,.07)'; g.fill(); } /* お願いの本当の範囲 */
    g.fillStyle = '#fff'; g.strokeStyle = f.met ? '#e0457b' : '#888'; g.lineWidth = 1.5 / R.cam.z * 2; g.beginPath(); g.arc(cx, cy - 6, 7.5, 0, 7); g.fill(); g.stroke();
    g.font = '10px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.fillText(f.met ? f.face : '❔', cx, cy - 5.5);
    if (f.met && f.wish) g.fillText('💬', cx + 8, cy - 13);
    if (f.met && R.cam.z >= 2) { g.font = '700 5px "BIZ UDPGothic",sans-serif'; g.fillStyle = '#e0457b'; g.fillText(f.name.split(' ')[0] + 'さん', cx, cy + 5); } }
  g.restore();
}
function drawProps(g, x0, y0, x1, y1) {
  drawFolks(g);
  if (!S.props || !S.props.length || R.cam.z < 0.9) return; const sz = Math.min(8.5, 5 + R.cam.z * 1.2); /* 家より小さく */
  g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${sz}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  for (const p of S.props) { const x = p.i % W, y = (p.i / W) | 0; if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) continue; const cx = (x + 0.5) * TS, cy = (y + 0.5) * TS;
    if (p.t === 'lamp' && R.night) { const gr = g.createRadialGradient(cx, cy, 0, cx, cy, TS * 1.1); gr.addColorStop(0, 'rgba(255,214,120,.55)'); gr.addColorStop(1, 'rgba(255,214,120,0)'); g.fillStyle = gr; g.fillRect(cx - TS * 1.1, cy - TS * 1.1, TS * 2.2, TS * 2.2); }
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(cx, cy, sz * 0.62, 0, 7); g.fill(); g.fillText(PROPS[p.t] ? PROPS[p.t].glyph : '•', cx, cy + 0.5); }
  g.restore();
}
const BUSC = ['#ff6a00', '#7cb342', '#00a3e0', '#ff4f9a', '#9c6ade', '#c0a000']; /* 鉄道の色と区別する */
const LOTA = { 1: ['#ebe9e0', '', '#2c3134', ''], 2: ['#d3e4f1', '#93b5d1', '#26394a', '#4f7896'], 3: ['#f8c8a4', '#e0905f', '#5a3a29', '#a8673f'], 4: ['#ddd4ee', '#a895c8', '#3b3450', '#7a6aa0'], 5: ['#e1dfd8', '#aca89d', '#33332f', '#6e6b63'] };
const LOTW = { 1: ['#eceef1', '#e1e3e7', '#2b3644', '#34404f'], 2: ['#e7ebf0', '#d7dde5', '#2b3748', '#36445a'], 3: ['#fdeadd', '#f5d2b8', '#3b3433', '#4d4140'], 4: ['#ebe8f5', '#d9d3ee', '#2f3145', '#3d3f58'], 5: ['#e8e8ec', '#d6d6dd', '#2d3340', '#3a404e'] };
function drawLotWeb(g, i, x, y) { // ナビ地図の街区：うすい面＋拡大すると建物の形
  const z = S.zone[i], l = S.lvl[i], X = x * TS, Y = y * TS, dk = R.dark, c = LOTW[z], h = hash2(x, y, 7);
  g.fillStyle = dk ? c[2] : c[0]; g.fillRect(X, Y, TS, TS);
  if (R.cam.z < 1.3) return;
  if (R.cam.z >= DZ.shape && !(R.ls > 1)) return detailLot(g, i, x, y, z, l, c, dk);
  g.fillStyle = dk ? c[3] : c[1]; g.strokeStyle = dk ? 'rgba(255,255,255,.06)' : 'rgba(60,64,67,.12)'; g.lineWidth = 0.8;
  const bx = (x0, y0, w, d) => { g.beginPath(); g.rect(X + x0, Y + y0, w, d); g.fill(); g.stroke(); };
  if (z === 1) { const s = [0, 6, 8, 10][l]; bx(3 + h * (TS - 6 - s), 3 + hash2(x, y, 9) * (TS - 6 - s), s, s * 0.85); }
  else if (z === 2) { const d = [0, 5, 6, 8][l]; bx(2, (TS - d) / 2, TS - 4, d); }
  else { const m = [0, 4, 3, 2][l]; bx(m, m, TS - m * 2, TS - m * 2); }
}
function drawLotAtlas(g, i, x, y) {
  const z = S.zone[i], l = S.lvl[i], X = x * TS, Y = y * TS, dk = R.dark;
  if (WEB() && l && z !== 6) return drawLotWeb(g, i, x, y);
  if (!l) { // 空き区画：うすい色の面と、区画全体の外周だけ点線で
    const c = ZDEF[z].color, sz = (nx, ny) => nx >= 0 && ny >= 0 && nx < W && ny < H && S.zone[ny * W + nx] === z;
    g.fillStyle = c + '16'; g.fillRect(X, Y, TS, TS); g.strokeStyle = c + '90'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath();
    if (!sz(x - 1, y)) { g.moveTo(X + .5, Y); g.lineTo(X + .5, Y + TS); } if (!sz(x + 1, y)) { g.moveTo(X + TS - .5, Y); g.lineTo(X + TS - .5, Y + TS); }
    if (!sz(x, y - 1)) { g.moveTo(X, Y + .5); g.lineTo(X + TS, Y + .5); } if (!sz(x, y + 1)) { g.moveTo(X, Y + TS - .5); g.lineTo(X + TS, Y + TS - .5); }
    g.stroke(); g.setLineDash([]); return; }
  if (z === 6) { const crop = D.crop[i]; g.fillStyle = WEB() ? (dk ? '#2a3a37' : '#e4f1d6') : dk ? ['#2b3727', '#28392f', '#2f3d29'][crop] : ['#eef1d4', '#e1eed2', '#e8f1cf'][crop]; g.fillRect(X, Y, TS, TS);
    if (crop === 1 && R.cam.z >= 0.9 && hash2(x, y, 11) < 0.1) { g.strokeStyle = dk ? '#6f8f6a' : '#8fae7f'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(X + 6, Y + 5); g.lineTo(X + 6, Y + 11); g.moveTo(X + 10, Y + 5); g.lineTo(X + 10, Y + 11); g.stroke(); }
    return; }
  const c = LOTA[z], fill = dk ? c[2] : (z === 3 && l === 1 ? '#fbe3d1' : c[0]), line = dk ? c[3] : c[1];
  if (z === 2) { // 団地：平行に並ぶ住棟
    const d = [0, 7, 8, 10][l]; g.fillStyle = fill; g.strokeStyle = line; g.lineWidth = 1; g.fillRect(X + 2, Y + (TS - d) / 2, TS - 4, d); g.strokeRect(X + 2.5, Y + (TS - d) / 2 + 0.5, TS - 5, d - 1); return; }
  const same = (nx, ny) => nx >= 0 && ny >= 0 && nx < W && ny < H && S.zone[ny * W + nx] === z && S.lvl[ny * W + nx] > 0 && !S.road[ny * W + nx];
  const m = 1.5, L = same(x - 1, y), Rr = same(x + 1, y), U = same(x, y - 1), Dn = same(x, y + 1);
  const x0 = X + (L ? 0 : m), x1 = X + TS - (Rr ? 0 : m), y0 = Y + (U ? 0 : m), y1 = Y + TS - (Dn ? 0 : m);
  g.fillStyle = fill; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  if (!line) return;
  g.strokeStyle = line; g.lineWidth = 1; g.beginPath();
  if (!L) { g.moveTo(x0 + .5, y0); g.lineTo(x0 + .5, y1); } if (!Rr) { g.moveTo(x1 - .5, y0); g.lineTo(x1 - .5, y1); }
  if (!U) { g.moveTo(x0, y0 + .5); g.lineTo(x1, y0 + .5); } if (!Dn) { g.moveTo(x0, y1 - .5); g.lineTo(x1, y1 - .5); } g.stroke();
}
const FCW = { park: '#c3ecb2', bigpark: '#bde8a9', school: '#f1ebdf', hospital: '#fbe3e1', cityhall: '#ecebf2', station: '#ffffff', michinoeki: '#fdeadd', solar: '#e3e8ef', port: '#e3e8ef' };
const FCA = { cityhall: '#f2e0b8', school: '#f6e8bb', hospital: '#f9dce4', police: '#e2e6ef', fire: '#f6dcd6', park: '#c8e6b3', bigpark: '#bfe2a8', well: '#dcecf2', waterworks: '#d4e7f0', sewage: '#dfe6e8', garbage: '#e6e1d6', station: '#ffffff', michinoeki: '#f4e3bd', solar: '#dbe2ec', thermal: '#e1e1e1', port: '#dfe5e9' };
function drawFacilityAtlas(g, f) {
  const d = FDEF[f.t], X = f.x * TS, Y = f.y * TS, w = d.w * TS, h = d.h * TS, dk = R.dark, base = WEB() ? (FCW[f.t] || '#eceef1') : FCA[f.t], col = dk ? shade(base, 0.3) : base, ln = dk ? shade(base, 0.55) : shade(base, 0.72);
  g.fillStyle = col; g.fillRect(X + 1, Y + 1, w - 2, h - 2); g.strokeStyle = ln; g.lineWidth = 1; g.strokeRect(X + 1.5, Y + 1.5, w - 3, h - 3);
  if (f.t === 'park' || f.t === 'bigpark') { g.strokeStyle = dk ? 'rgba(255,255,255,.18)' : '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(X + 4, Y + h / 2); g.lineTo(X + w - 4, Y + h / 2); g.moveTo(X + w / 2, Y + 4); g.lineTo(X + w / 2, Y + h - 4); g.stroke(); }
  else if (f.t === 'solar') { g.strokeStyle = dk ? '#4e6a8f' : '#8ea6c6'; g.lineWidth = 1.5; for (let yy = Y + 5; yy < Y + h - 3; yy += 6) { g.beginPath(); g.moveTo(X + 4, yy); g.lineTo(X + w - 4, yy); g.stroke(); } }
  else if (f.t === 'station') { g.fillStyle = dk ? '#3a4245' : '#fff'; g.fillRect(X + 2, Y + 4, w - 4, h - 8); g.strokeStyle = dk ? '#e8eef0' : '#1d2a30'; g.lineWidth = 1.6; g.strokeRect(X + 2, Y + 4, w - 4, h - 8); }
  else { const ix = Math.max(3, w * 0.2), iy = Math.max(3, h * 0.22); g.fillStyle = dk ? shade(base, 0.42) : shade(base, 0.9); g.fillRect(X + ix, Y + iy, w - ix * 2, h - iy * 2); g.strokeStyle = ln; g.strokeRect(X + ix + .5, Y + iy + .5, w - ix * 2 - 1, h - iy * 2 - 1); }
  if (f.t !== 'station' && R.cam.z >= 0.7) drawSymbol(g, d.sym, X + w / 2, Y + h / 2, d.w >= 2 ? 5.5 : 4.5);
  if (!f.conn || (f.t === 'station' && !f.active)) { g.strokeStyle = '#d6127e'; g.lineWidth = 1.5; g.setLineDash([3, 2]); g.strokeRect(X + 1, Y + 1, w - 2, h - 2); g.setLineDash([]);  deadBadge(g, X + w - 2, Y + 2); }
}
const POIW = { conv: ['#1a73e8', '買'], sup: ['#1a73e8', '買'], bank: ['#0f9d8f', '¥'], gas: ['#5f6368', 'G'], rest: ['#f29900', '食'], post: ['#5f6368', '〒'], temple: ['#8d6e63', '卍'], shrine: ['#8d6e63', '⛩'] };
function poiIcon(g, p, x, y) {
  if (WEB()) { const [c, t] = POIW[p.type] || ['#5f6368', '・']; g.fillStyle = c; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#fff'; g.font = '700 9px "BIZ UDPGothic",sans-serif'; g.fillText(t === '⛩' ? '鳥' : t, x, y + 0.5); return c; }
  const s = 13, h = s / 2, sq = (fill, t, round) => { g.fillStyle = fill; g.beginPath(); round ? g.arc(x, y, h, 0, 7) : g.roundRect(x - h, y - h, s, s, 3); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.stroke(); g.fillStyle = '#fff'; g.font = '700 9.5px "BIZ UDPGothic",sans-serif'; g.fillText(t, x, y + 0.5); };
  switch (p.type) {
    case 'conv': sq(p.ic.c, p.ic.a); break;
    case 'sup': sq('#e5892a', '買'); break;
    case 'bank': sq('#2f8a57', '¥', true); break;
    case 'gas': sq('#d24b2a', 'G'); break;
    case 'rest': sq('#b8433a', '食', true); break;
    case 'post': g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, h, 0, 7); g.fill(); g.strokeStyle = '#d32f2f'; g.lineWidth = 1.4; g.stroke(); g.fillStyle = '#d32f2f'; g.font = '700 10px "BIZ UDPGothic",sans-serif'; g.fillText('〒', x, y + 0.5); break;
    case 'temple': g.font = '700 13px "BIZ UDPGothic",sans-serif'; g.strokeStyle = A().halo; g.lineWidth = 3; g.strokeText('卍', x, y); g.fillStyle = A().town; g.fillText('卍', x, y); break;
    case 'shrine': { const c = A().town; g.strokeStyle = A().halo; g.lineWidth = 4; const tor = () => { g.beginPath(); g.moveTo(x - 6, y - 4); g.lineTo(x + 6, y - 4); g.moveTo(x - 4.5, y - 1); g.lineTo(x + 4.5, y - 1); g.moveTo(x - 3.5, y - 4); g.lineTo(x - 3.5, y + 6); g.moveTo(x + 3.5, y - 4); g.lineTo(x + 3.5, y + 6); g.stroke(); };
      tor(); g.strokeStyle = c; g.lineWidth = 1.5; tor(); break; }
  }
}
// まだ隣町とつながっていないとき：つなぐ先（地図の端から出ている短い道路の先）を、点滅する丸で示す
function nearestNeighbor() {
  const h = S.facs.find(f => f.t === 'cityhall'); if (!h) return null; let best = null;
  for (const nb of S.neighbors) { if (!nb.stub) continue; const e = nb.stub[2], d = Math.hypot(e % W - h.x, ((e / W) | 0) - h.y); if (!best || d < best.d) best = { nb, d: Math.round(d), x: e % W, y: (e / W) | 0 }; }
  return best;
}
function hamletTarget() { /* チュートリアル②：まだつながっていない最初の集落の道の端 */
  if (S.hamlet == null || !hasHall() || D.mainComp < 0 || D.accDist[S.hamlet] === 0 || !(S.tut >= 0 && S.tut <= 2)) return null;
  const h = S.facs.find(f => f.t === 'cityhall'), y = (S.hamlet / W) | 0, x = S.hamlet % W, ex = h.x < x ? x - 5 : x + 5; return { x: ex, y }; }
function drawLinkTargets(g, cam) {
  const hm = hamletTarget(); if (hm && !(R.ls > 1)) { const still = matchMedia('(prefers-reduced-motion: reduce)').matches, t = still ? 0.4 : (performance.now() % 1500) / 1500, sx = (hm.x * TS + TS / 2 - cam.x) * cam.z, sy = (hm.y * TS + TS / 2 - cam.y) * cam.z;
    g.strokeStyle = `rgba(255,109,0,${(1 - t) * 0.9})`; g.lineWidth = 3; g.beginPath(); g.arc(sx, sy, 8 + t * 16, 0, 7); g.stroke();
    g.fillStyle = '#ff6d00'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(sx, sy, 7, 0, 7); g.fill(); g.stroke();
    const txt = '集落の道はここ', tw = (g.font = '700 13px "BIZ UDPGothic",sans-serif', g.measureText(txt).width + 16), bx = clamp(sx - tw / 2, 6, R.vw - tw - 6), by = clamp(sy + 18, 6, R.vh - 32);
    g.fillStyle = '#ff6d00'; g.beginPath(); g.roundRect(bx, by, tw, 26, 13); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, bx + 8, by + 14); return !still; }
  if (R.ls > 1 || !hasHall() || S.neighbors.some(n => n.conn)) return false;
  const near = nearestNeighbor(), still = matchMedia('(prefers-reduced-motion: reduce)').matches, t = still ? 0.4 : (performance.now() % 1500) / 1500;
  for (const nb of S.neighbors) { if (!nb.stub) continue; const e = nb.stub[2], sx = ((e % W) * TS + TS / 2 - cam.x) * cam.z, sy = (((e / W) | 0) * TS + TS / 2 - cam.y) * cam.z, main = near && near.nb === nb;
    if (sx < -40 || sy < -40 || sx > R.vw + 40 || sy > R.vh + 40) continue;
    g.strokeStyle = `rgba(255,109,0,${(1 - t) * (main ? 0.9 : 0.6)})`; g.lineWidth = 3; g.beginPath(); g.arc(sx, sy, 8 + t * (main ? 16 : 10), 0, 7); g.stroke();
    g.fillStyle = '#ff6d00'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(sx, sy, main ? 7 : 5, 0, 7); g.fill(); g.stroke();
    if (main) { const txt = 'ここまで道路を引く', tw = (g.font = '700 13px "BIZ UDPGothic",sans-serif', g.measureText(txt).width + 16); let bx = sx - tw / 2, by = sy + 16;
      by = sy + 18; // 丸のすぐ下に（町の名前の札は丸の横に出す）
      bx = clamp(bx, 6, R.vw - tw - 6); by = clamp(by, 6, R.vh - 32);
      g.fillStyle = '#ff6d00'; g.beginPath(); g.roundRect(bx, by, tw, 26, 13); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, bx + 8, by + 14); } }
  return !still;
}
function drawLabels(g) {
  R.lblBoxes = []; if (!D.labels) return; const cam = R.cam, z = cam.z, a = A(), boxes = R.lblBoxes, k = R.ls || 1;
  const hit = b => { for (const o of boxes) if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) return true; return false; };
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const L of D.labels) {
    const t = L.t; let sz = 12, col = a.fac, text = L.text, kind = '';
    if (t === 'sea') { sz = 16; col = a.water; }
    else if (t === 'river') { if (z < 0.5) continue; sz = 14; col = a.water; }
    else if (t === 'chome') { if (z < 0.75) { if (!L.main) continue; text = text.replace(/\(\d+\)$/, ''); sz = 15; } else sz = 13; col = a.town; }
    else if (t === 'station') { sz = 14; kind = 'st'; }
    else if (t === 'fac') { if (z < 1 && !/役場|役所/.test(text)) continue; sz = 12; }
    else if (t === 'area') { if (z < 0.9) continue; col = /団地|ハイツ|タウン/.test(text) ? a.area : a.fac; }
    else if (t === 'road') { if (z < 0.8) continue; col = a.road; }
    else if (t === 'cross') { if (z < 1.3 || WEB()) continue; kind = 'x'; }
    else if (t === 'poi') { if (z < 1.3) continue; kind = 'poi'; }
    else if (t === 'stop') { if (z < 1.5) continue; sz = 12; col = R.dark ? a.town : L.col; }
    else if (t === 'line') { if (z < 0.8) continue; sz = 13; col = L.col; }
    else if (t === 'pin') { if (z < 0.45) continue; kind = 'pin'; }
    const sx = (L.x * TS + TS / 2 - cam.x) * z, sy = (L.y * TS + TS / 2 - cam.y) * z;
    if (sx < -120 || sy < -60 || sx > R.vw + 120 || sy > R.vh + 60) continue;
    sz *= k; const wt = WEB() && (t === 'chome' || t === 'area' || t === 'fac' || t === 'road' || t === 'river' || t === 'sea') ? 400 : 700; g.font = `${wt} ${sz}px "BIZ UDPGothic",sans-serif`;
    if (kind === 'pin') { // 自分の書き込み：しずく形のピン＋名前
      const pt = PIN_T.find(q => q.id === L.pin.type) || PIN_T[0], px = sx, py = sy + 1.25 * TS * z;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(px, py, 5, 2, 0, 0, 7); g.fill();
      g.fillStyle = pt.c; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(px, py); g.bezierCurveTo(px - 4, py - 8, px - 11, py - 12, px - 11, py - 20); g.arc(px, py - 20, 11, Math.PI, 0); g.bezierCurveTo(px + 11, py - 12, px + 4, py - 8, px, py); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.font = '700 12px "BIZ UDPGothic",sans-serif'; g.fillText(pt.g, px, py - 19.5);
      boxes.push([px - 12, py - 32, px + 12, py]);
      if (text) { g.font = '700 13px "BIZ UDPGothic",sans-serif'; g.textAlign = 'left'; g.strokeStyle = a.halo; g.lineWidth = 4; g.strokeText(text, px + 14, py - 20); g.fillStyle = R.dark ? '#fff' : pt.c; g.fillText(text, px + 14, py - 20); g.textAlign = 'center'; boxes.push([px + 12, py - 30, px + 16 + g.measureText(text).width, py - 10]); }
      continue;
    }
    if (kind === 'poi') {
      const ib = [sx - 8, sy - 8, sx + 8, sy + 8]; if (hit(ib)) continue; boxes.push(ib); const pc = poiIcon(g, L.poi, sx, sy);
      if (z >= (WEB() ? 1.5 : 1.8)) { g.font = '700 12px "BIZ UDPGothic",sans-serif'; const tw = g.measureText(text).width, nb = [sx + 10, sy - 8, sx + 12 + tw, sy + 8];
        if (!hit(nb)) { boxes.push(nb); g.textAlign = 'left'; g.strokeStyle = a.halo; g.lineWidth = 3.5; g.strokeText(text, sx + 11, sy + 0.5); g.fillStyle = WEB() && pc ? pc : a.fac; g.fillText(text, sx + 11, sy + 0.5); g.textAlign = 'center'; } }
      continue;
    }
    if (L.vert) {
      const chars = [...text], hgt = chars.length * sz * 1.08, b = [sx - sz / 2 - 2, sy - hgt / 2 - 2, sx + sz / 2 + 2, sy + hgt / 2 + 2]; if (hit(b)) continue; boxes.push(b);
      chars.forEach((ch, k) => { const yy = sy - hgt / 2 + sz * 1.08 * (k + 0.5); g.strokeStyle = a.halo; g.lineWidth = 3.5; g.strokeText(ch, sx, yy); g.fillStyle = col; g.fillText(ch, sx, yy); });
      continue;
    }
    const tw = g.measureText(text).width, pad = kind ? 5 : 2, b = [sx - tw / 2 - pad, sy - sz / 2 - pad, sx + tw / 2 + pad, sy + sz / 2 + pad];
    if (hit(b)) continue; boxes.push(b);
    if (kind === 'st' && WEB()) { // 駅：青い四角の電車マーク＋名前
      const ix = b[0] - 12; g.fillStyle = '#1a73e8'; g.beginPath(); g.roundRect(ix - 8, sy - 8, 16, 16, 4); g.fill(); g.fillStyle = '#fff'; g.font = `700 10px "BIZ UDPGothic",sans-serif`; g.fillText('電', ix, sy + 0.5);
      g.font = `700 ${sz}px "BIZ UDPGothic",sans-serif`; g.strokeStyle = a.halo; g.lineWidth = 3.5; g.strokeText(text, sx, sy + 0.5); g.fillStyle = R.dark ? '#8ab4f8' : '#1967d2'; g.fillText(text, sx, sy + 0.5); boxes.push([ix - 9, sy - 9, b[0], sy + 9]); }
    else if (kind === 'st') { g.fillStyle = R.dark ? '#1d2427' : '#fff'; g.strokeStyle = a.town; g.lineWidth = 1.5; g.beginPath(); g.roundRect(b[0], b[1], b[2] - b[0], b[3] - b[1], 3); g.fill(); g.stroke(); g.fillStyle = a.town; g.fillText(text, sx, sy + 0.5); }
    else if (kind === 'x') { g.fillStyle = a.cross; g.beginPath(); g.roundRect(b[0], b[1], b[2] - b[0], b[3] - b[1], 3); g.fill(); g.fillStyle = '#fff'; g.fillText(text, sx, sy + 0.5); }
    else { g.strokeStyle = a.halo; g.lineWidth = 3.5; g.strokeText(text, sx, sy + 0.5); g.fillStyle = col; g.fillText(text, sx, sy + 0.5); }
  }
}
/* 地図全体を1枚の画像に（タイトル・方位・縮尺つき） */
function devBox() { // 街のある範囲（道路・区画・線路・施設）に余白を付けた範囲。小さすぎるときは広げる
  let xa = W, ya = H, xb = -1, yb = -1;
  for (let i = 0; i < N; i++) if (S.zone[i] || D.facAt[i] >= 0 || (S.road[i] && D.traffic[i] > 30)) { const x = i % W, y = (i / W) | 0; if (x < xa) xa = x; if (x > xb) xb = x; if (y < ya) ya = y; if (y > yb) yb = y; }
  if (xb < 0) return { x: 0, y: 0, w: W, h: H };
  const m = 8; xa -= m; ya -= m; xb += m; yb += m;
  const grow = (a, b, min, max) => { if (b - a + 1 < min) { const c = (a + b) / 2; a = Math.round(c - min / 2); b = a + min - 1; } if (a < 0) { b -= a; a = 0; } if (b > max - 1) { a -= b - (max - 1); b = max - 1; } return [Math.max(0, a), b]; };
  [xa, xb] = grow(xa, xb, 56, W); [ya, yb] = grow(ya, yb, 40, H);
  return { x: xa, y: ya, w: xb - xa + 1, h: yb - ya + 1 };
}
function exportMap(s = 1.5, full, bare) {
  const keep = { ls: 1, cv: R.cv, ctx: R.ctx, cam: { ...R.cam }, vw: R.vw, vh: R.vh, dpr: R.dpr, sel: R.sel, hover: R.hover, preview: R.preview, ov: R.ov };
  const bx = full ? { x: 0, y: 0, w: W, h: H } : devBox(); s = Math.max(s, Math.min(2.6, 2600 / (bx.w * TS)));
  const c = document.createElement('canvas'); c.width = Math.round(bx.w * TS * s); c.height = Math.round(bx.h * TS * s);
  Object.assign(R, { cv: c, ctx: c.getContext('2d'), cam: { x: bx.x * TS, y: bx.y * TS, z: s }, vw: c.width, vh: c.height, dpr: 1, sel: -1, hover: -1, preview: null, ov: 'none', ls: 1.45 });
  try {
    draw(); if (bare) return c; const g = R.ctx, a = A(), bg = R.dark ? 'rgba(20,26,29,.92)' : 'rgba(255,255,255,.94)', F = (w, px) => `${w} ${px}px "BIZ UDPGothic",sans-serif`;
    const k = Math.max(1, c.width / 1500), cw = c.width / k, chh = c.height / k; g.setTransform(k, 0, 0, k, 0, 0); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = F(700, 34); const tw = Math.max(g.measureText(S.name).width, 260);
    g.fillStyle = bg; g.beginPath(); g.roundRect(24, 24, tw + 48, 104, 12); g.fill();
    g.fillStyle = a.town; g.fillText(S.name, 48, 74); g.font = F(400, 17); g.fillStyle = a.fac;
    g.fillText(`${yearOf(S.month)}年${S.month % 12 + 1}月現在　人口 ${D.tot.pop.toLocaleString()}人`, 48, 106);
    // 方位
    const nx = cw - 70, ny = 80; g.fillStyle = bg; g.beginPath(); g.arc(nx, ny, 40, 0, 7); g.fill();
    g.fillStyle = a.town; g.beginPath(); g.moveTo(nx, ny - 28); g.lineTo(nx + 11, ny + 14); g.lineTo(nx, ny + 6); g.lineTo(nx - 11, ny + 14); g.closePath(); g.fill();
    g.font = F(700, 15); g.textAlign = 'center'; g.fillText('N', nx, ny + 32);
    // 縮尺（1マス50m → 1km = 20マス）
    const px = 20 * TS * s / k, sx = 32, sy = chh - 40; g.fillStyle = bg; g.beginPath(); g.roundRect(sx - 12, sy - 34, px + 24, 52, 8); g.fill();
    g.fillStyle = a.town; g.fillRect(sx, sy, px, 5); g.fillStyle = R.dark ? '#1d2427' : '#fff'; g.fillRect(sx + px / 2, sy + 1, px / 2 - 1, 3);
    g.fillStyle = a.town; g.font = F(400, 14); g.fillText('0', sx, sy - 8); g.fillText('500m', sx + px / 2, sy - 8); g.textAlign = 'right'; g.fillText('1km', sx + px, sy - 8);
    // 凡例（地図にあるものだけ）
    if (R.style !== 'topo') {
      const items = [], has = k => { for (let i = 0; i < N; i++) if (k(i)) return true; return false; };
      const ln = (w1, c1, w2, c2, dash) => (x, y) => { g.lineCap = 'round'; g.strokeStyle = c1; g.lineWidth = w1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 36, y); g.stroke(); if (c2) { g.strokeStyle = c2; g.lineWidth = w2; g.setLineDash(dash || []); g.lineCap = dash ? 'butt' : 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 36, y); g.stroke(); g.setLineDash([]); } };
      const bx2 = (f, l) => (x, y) => { g.fillStyle = f; g.fillRect(x + 6, y - 8, 24, 16); if (l) { g.strokeStyle = l; g.lineWidth = 1.2; g.strokeRect(x + 6.5, y - 7.5, 23, 15); } };
      if (has(i => S.road[i] === 2)) items.push(['幹線道路', ln(12, a.aveCase, 9, a.ave)]);
      if (D.major && has(i => S.road[i] === 1 && D.major[i])) items.push(['主要な道', ln(10, a.majorCase, 7, a.major)]);
      if (has(i => S.road[i] === 1)) items.push(['道路', ln(8, a.streetCase, 5.5, a.street)]);
      const wb = WEB(); for (const L of D.lines || []) items.push([L.name, wb ? ln(4, L.color) : ln(5, L.color, 1.8, '#fff', [5, 5])]);
      if (!(D.lines || []).length && has(i => S.rail[i])) items.push(['鉄道', wb ? ln(4, a.rail) : ln(5, a.rail, 1.8, '#fff', [5, 5])]);
      if (S.bus && S.bus.length) items.push(['バス路線', wb ? ln(4, R.dark ? '#0a141a' : '#fff', 2, BUSC[0]) : ln(6, R.dark ? '#0a141a' : '#fff', 3, BUSC[0], [7, 3])]);
      if (!wb && D.signals && D.signals.length) items.push(['信号', (x, y) => { g.fillStyle = a.town; g.beginPath(); g.arc(x + 18, y, 5, 0, 7); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(x + 18, y, 2, 0, 7); g.fill(); }]);
      const zl = [[1, '住宅地'], [2, '団地・マンション'], [3, '商業地'], [4, 'オフィス街'], [5, '工業地']];
      for (const [z, n] of zl) if (has(i => S.zone[i] === z && S.lvl[i])) { const cc = WEB() ? LOTW[z] : LOTA[z]; items.push([n, bx2(R.dark ? cc[2] : cc[0], (R.dark ? cc[3] : cc[1]) || (R.dark ? cc[2] : cc[0]))]); }
      if (items.length) {
        g.font = F(400, 15); const lw = Math.max(...items.map(t => g.measureText(t[0]).width)) + 80, lh = 26, hh = items.length * lh + 44, lx = cw - lw - 24, ly = chh - hh - 24;
        g.fillStyle = bg; g.beginPath(); g.roundRect(lx, ly, lw, hh, 10); g.fill();
        g.textAlign = 'left'; g.fillStyle = a.town; g.font = F(700, 15); g.fillText('凡例', lx + 16, ly + 26); g.font = F(400, 15);
        items.forEach(([n, fn], k) => { const y = ly + 48 + k * lh; fn(lx + 14, y); g.fillStyle = a.town; g.textBaseline = 'middle'; g.fillText(n, lx + 60, y + 1); g.textBaseline = 'alphabetic'; });
      }
    }
  } finally { Object.assign(R, keep); R.dirty = true; }
  return c;
}
