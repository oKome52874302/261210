'use strict';
/* ===== 描画：地形図スタイル（等高線・地図記号・用途地域色） ===== */
const R = { cv: null, ctx: null, dpr: 1, cam: { x: 0, y: 0, z: 1 }, terr: null, ovc: null, dirty: true, ov: 'none', hover: -1, preview: null, sel: -1, dark: false, vw: 0, vh: 0 };
const PAL = {
  light: { sea: '#bfe3ee', seaDeep: '#8fc8dc', river: '#93cde2', riverEdge: '#5aa7c4', ink: '#13242e', contour: 'rgba(168,85,27,.32)', contour5: 'rgba(168,85,27,.6)',
    land: [[0, '#eaf2d9'], [6, '#f3f5e2'], [25, '#f8f4e0'], [70, '#f1e6c9'], [160, '#e6d3ad'], [320, '#d6bd93']], tree: '#6d9a58', treeHi: '#8fb874',
    road: '#ffffff', roadCase: '#8d877a', ave: '#f6cf5f', aveCase: '#9a7417', bridge: '#2b3a42', pad: '#e8e3d6', wall: '#f6f1e7', label: '#13242e', labelBg: 'rgba(251,251,242,.92)' },
  dark: { sea: '#0f2b38', seaDeep: '#0a1f29', river: '#1d5068', riverEdge: '#2f7a99', ink: '#e8eef0', contour: 'rgba(214,150,96,.22)', contour5: 'rgba(214,150,96,.42)',
    land: [[0, '#1d2b27'], [6, '#212f2a'], [25, '#26322b'], [70, '#2d332a'], [160, '#363629'], [320, '#3f3b2c']], tree: '#3f6a3a', treeHi: '#5b8a4f',
    road: '#cfd4d2', roadCase: '#53605f', ave: '#d9ab3a', aveCase: '#6d5310', bridge: '#9fb3bd', pad: '#2a3533', wall: '#d9d3c6', label: '#e8eef0', labelBg: 'rgba(13,28,36,.9)' },
};
const P = () => R.dark ? PAL.dark : PAL.light;
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function lerpC(a, b, t) { return a.map((v, k) => Math.round(v + (b[k] - v) * t)); }
function landColor(m) {
  const L = P().land; if (m <= L[0][0]) return hex2rgb(L[0][1]);
  for (let k = 1; k < L.length; k++) if (m <= L[k][0]) return lerpC(hex2rgb(L[k - 1][1]), hex2rgb(L[k][1]), (m - L[k - 1][0]) / (L[k][0] - L[k - 1][0]));
  return hex2rgb(L[L.length - 1][1]);
}

function buildTerrain() {
  const c = document.createElement('canvas'); c.width = W * TS; c.height = H * TS; const g = c.getContext('2d');
  const img = g.createImageData(W, H), d = img.data, p = P();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; let col;
    if (T.water[i]) col = landColor(1); // 水面は後で上書き（にじみ防止）
    else {
      col = landColor(T.elev[i]);
      const ex = T.elev[Math.max(0, i - 1)] - T.elev[Math.min(N - 1, i + 1)], ey = T.elev[Math.max(0, i - W)] - T.elev[Math.min(N - 1, i + W)];
      const sh = clamp((ex + ey) / 40, -0.22, 0.22); col = col.map(v => clamp(Math.round(v * (1 + sh)), 0, 255));
    }
    d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255;
  }
  const s = document.createElement('canvas'); s.width = W; s.height = H; s.getContext('2d').putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.drawImage(s, 0, 0, W * TS, H * TS);
  // 水面ははっきり
  for (let i = 0; i < N; i++) if (T.water[i]) { const x = i % W, y = (i / W) | 0; g.fillStyle = `rgb(${(T.water[i] === 2 ? lerpC(hex2rgb(p.sea), hex2rgb(p.seaDeep), clamp(-T.elev[i] / 30, 0, 1)) : hex2rgb(p.river)).join(',')})`; g.fillRect(x * TS, y * TS, TS, TS); }
  // 等高線（10m、50mごとに太線）
  const lvl = v => v < 0 ? -1 : Math.floor(v / 10);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (T.water[i]) continue; const a = lvl(T.elev[i]);
    for (const [dx, dy] of [[1, 0], [0, 1]]) { const nx = x + dx, ny = y + dy; if (nx >= W || ny >= H) continue; const j = ny * W + nx; if (T.water[j]) continue; const b = lvl(T.elev[j]);
      if (a === b) continue; const m = Math.max(a, b); g.strokeStyle = m % 5 === 0 ? p.contour5 : p.contour; g.lineWidth = m % 5 === 0 ? 1.4 : 0.8; g.beginPath();
      if (dx) { g.moveTo((x + 1) * TS, y * TS); g.lineTo((x + 1) * TS, (y + 1) * TS); } else { g.moveTo(x * TS, (y + 1) * TS); g.lineTo((x + 1) * TS, (y + 1) * TS); } g.stroke(); }
  }
  // 水際線
  g.strokeStyle = p.riverEdge; g.lineWidth = 1.2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!T.water[i]) continue;
    for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; if (T.water[ny * W + nx]) continue;
      g.beginPath(); const X = x * TS, Y = y * TS; if (dx === 1) { g.moveTo(X + TS, Y); g.lineTo(X + TS, Y + TS); } if (dx === -1) { g.moveTo(X, Y); g.lineTo(X, Y + TS); } if (dy === 1) { g.moveTo(X, Y + TS); g.lineTo(X + TS, Y + TS); } if (dy === -1) { g.moveTo(X, Y); g.lineTo(X + TS, Y); } g.stroke(); } }
  // 波・流れのしるし
  g.strokeStyle = R.dark ? 'rgba(150,200,220,.25)' : 'rgba(255,255,255,.55)'; g.lineWidth = 1;
  for (let i = 0; i < N; i++) if (T.water[i] === 2 && hash2(i, 3, 1) < 0.06) { const x = (i % W) * TS, y = ((i / W) | 0) * TS + 8; g.beginPath(); g.moveTo(x + 2, y); g.quadraticCurveTo(x + 5, y - 3, x + 8, y); g.quadraticCurveTo(x + 11, y + 3, x + 14, y); g.stroke(); }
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
    const n = [0, 2, 3, 4][l]; const spots = [[1, 1], [9, 2], [2, 9], [9, 9]];
    g.fillStyle = R.dark ? '#24302c' : '#e9eedb'; g.fillRect(X, Y, TS, TS);
    for (let k = 0; k < n; k++) { const [sx, sy] = spots[(k + Math.floor(h * 4)) % 4]; const rc = ROOFS[Math.floor(hash2(x * 4 + k, y, 3) * ROOFS.length)];
      const hx = X + sx, hy = Y + sy, w = 6, d = 5; g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(hx + 1, hy + 1, w, d);
      g.fillStyle = p.wall; g.fillRect(hx, hy + 2, w, d - 2); g.fillStyle = rc; g.fillRect(hx, hy - 1, w, 3); g.fillStyle = shade(rc, 0.75); g.fillRect(hx, hy + 1, w, 1.5); }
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
    else { g.fillStyle = mark; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(X + 4 + k * 4, Y + 5 + (k % 2) * 5, 1, 0, 7); g.fill(); } }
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
    case 'water': txt('水'); break; case 'well': txt('井'); break; case 'sewage': txt('下'); break; case 'garbage': txt('清'); break; case 'michi': txt('道'); break;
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
  if (f.t === 'park' || f.t === 'bigpark') { g.fillStyle = FCOL[f.t]; g.fillRect(X + 1, Y + 1, w - 2, h - 2); g.fillStyle = '#5f9a4d'; for (let k = 0; k < d.w * d.h * 2; k++) { g.beginPath(); g.arc(X + 3 + hash2(f.id, k, 1) * (w - 6), Y + 3 + hash2(f.id, k, 2) * (h - 6), 2, 0, 7); g.fill(); } }
  else if (f.t === 'solar') { g.fillStyle = FCOL.solar; for (let yy = Y + 3; yy < Y + h - 3; yy += 5) g.fillRect(X + 3, yy, w - 6, 3.5); }
  else if (f.t === 'station') { g.fillStyle = R.dark ? '#d9d3c6' : '#fff'; g.fillRect(X + 2, Y + 4, w - 4, h - 8); g.strokeStyle = p.ink; g.lineWidth = 1.2; g.strokeRect(X + 2, Y + 4, w - 4, h - 8); }
  else { const hh = d.w >= 3 ? 7 : d.w >= 2 ? 5 : 3; box(g, X + 3, Y + 4, w - 6, h - 7, hh, FCOL[f.t], shade(FCOL[f.t], 0.78));
    if (f.t === 'thermal') { g.fillStyle = '#7b8086'; g.fillRect(X + w - 10, Y - 12, 4, 18); g.fillStyle = 'rgba(170,170,170,.5)'; g.beginPath(); g.arc(X + w - 6, Y - 15, 4, 0, 7); g.fill(); }
    if (f.t === 'waterworks' || f.t === 'sewage') { g.fillStyle = R.dark ? '#2f6f88' : '#7fc0da'; g.beginPath(); g.arc(X + w * 0.3, Y + h * 0.65, 4, 0, 7); g.fill(); } }
  if (f.t !== 'station') drawSymbol(g, d.sym, X + w / 2, Y + h / 2 - (d.w >= 2 ? 3 : 1), d.w >= 2 ? 6.5 : 5);
  if (!f.conn || (f.t === 'station' && !f.active)) { g.strokeStyle = '#d6127e'; g.lineWidth = 1.5; g.setLineDash([3, 2]); g.strokeRect(X + 1, Y + 1, w - 2, h - 2); g.setLineDash([]); }
}

/* ---------- メイン描画 ---------- */
function draw() {
  const g = R.ctx, p = P(), cam = R.cam, dpr = R.dpr;
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = p.sea; g.fillRect(0, 0, R.cv.width, R.cv.height);
  const z = cam.z * dpr; g.setTransform(z, 0, 0, z, -cam.x * z, -cam.y * z);
  g.imageSmoothingEnabled = true; g.drawImage(R.terr, 0, 0);
  const x0 = Math.max(0, Math.floor(cam.x / TS) - 1), y0 = Math.max(0, Math.floor(cam.y / TS) - 1);
  const x1 = Math.min(W - 1, Math.ceil((cam.x + R.vw / cam.z) / TS) + 1), y1 = Math.min(H - 1, Math.ceil((cam.y + R.vh / cam.z) / TS) + 2);
  // 森林・堤防
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x;
    if (T.forest[i] && !S.cleared[i] && !S.zone[i] && !S.road[i] && !S.rail[i] && D.facAt[i] < 0) {
      if (R.cam.z < 0.55) { g.fillStyle = p.tree + '88'; g.fillRect(x * TS, y * TS, TS, TS); continue; }
      for (let k = 0; k < 2; k++) { const tx = x * TS + 4 + hash2(x, y, k) * 8, ty = y * TS + 4 + hash2(y, x, k + 5) * 8; g.fillStyle = 'rgba(0,0,0,.12)'; g.beginPath(); g.arc(tx + 1.2, ty + 1.2, 3.2, 0, 7); g.fill(); g.fillStyle = p.tree; g.beginPath(); g.arc(tx, ty, 3.2, 0, 7); g.fill(); g.fillStyle = p.treeHi; g.beginPath(); g.arc(tx - 1, ty - 1, 1.4, 0, 7); g.fill(); }
    }
    if (S.levee[i]) { const X = x * TS, Y = y * TS; g.fillStyle = R.dark ? '#5a4a36' : '#cdb48a'; g.fillRect(X + 2, Y + 2, TS - 4, TS - 4); g.strokeStyle = '#a8551b'; g.lineWidth = 1.2; g.strokeRect(X + 2, Y + 2, TS - 4, TS - 4); for (let k = 4; k < TS - 2; k += 3) { g.beginPath(); g.moveTo(X + k, Y + 2); g.lineTo(X + k, Y + 5); g.stroke(); } }
  }
  // 区画（空き地と農地）
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (S.zone[i] && (!S.lvl[i] || S.zone[i] === 6)) drawBuilding(g, i, x, y); }
  // 道路
  const roadPass = (casing) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x, r = S.road[i]; if (!r) continue;
      const w = (r === 2 ? 10 : 7) + (casing ? (T.water[i] ? 4 : 2) : 0), cx = x * TS + TS / 2, cy = y * TS + TS / 2;
      g.fillStyle = casing ? (T.water[i] ? p.bridge : r === 2 ? p.aveCase : p.roadCase) : (r === 2 ? p.ave : p.road);
      g.fillRect(cx - w / 2, cy - w / 2, w, w);
      for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) { if (casing || true) { if (dx) g.fillRect(dx > 0 ? cx : cx - TS / 2, cy - w / 2, TS / 2, w); else g.fillRect(cx - w / 2, dy > 0 ? cy : cy - TS / 2, w, TS / 2); } continue; }
        const j = ny * W + nx; if (!S.road[j]) continue; const ww = Math.min(w, (Math.min(r, S.road[j]) === 2 ? 10 : 7) + (casing ? (T.water[i] ? 4 : 2) : 0));
        if (dx) g.fillRect(dx > 0 ? cx : cx - TS / 2, cy - ww / 2, TS / 2 + 0.5, ww); else g.fillRect(cx - ww / 2, dy > 0 ? cy : cy - TS / 2, ww, TS / 2 + 0.5); }
    }
  };
  roadPass(true); roadPass(false);
  // 鉄道（JR記号風：黒白の破線）
  for (const pass of [0, 1]) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x; if (!S.rail[i]) continue; const cx = x * TS + TS / 2, cy = y * TS + TS / 2;
    g.strokeStyle = pass ? '#fff' : (R.dark ? '#cfd6d8' : '#1b1b1b'); g.lineWidth = pass ? 1.6 : 3.6; g.setLineDash(pass ? [4, 4] : []); g.lineCap = 'butt';
    let any = false;
    for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; const edge = nx < 0 || ny < 0 || nx >= W || ny >= H; if (!edge && !S.rail[ny * W + nx]) continue; any = true; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + dx * TS / 2, cy + dy * TS / 2); g.stroke(); }
    if (!any) { g.beginPath(); g.moveTo(cx - 5, cy); g.lineTo(cx + 5, cy); g.stroke(); }
    g.setLineDash([]);
  }
  // 建物（奥から手前へ）
  const fdone = new Set();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x;
    if (S.zone[i] && S.lvl[i] && S.zone[i] !== 6) drawBuilding(g, i, x, y);
    const fk = D.facAt[i]; if (fk >= 0 && !fdone.has(fk)) { const f = S.facs[fk]; if (f.y + FDEF[f.t].h - 1 === y && f.x + FDEF[f.t].w - 1 === x) { fdone.add(fk); drawFacility(g, f); } }
  }
  for (let k = 0; k < S.facs.length; k++) if (!fdone.has(k)) { const f = S.facs[k]; const d = FDEF[f.t]; if (f.x + d.w - 1 >= x0 && f.x <= x1 && f.y + d.h - 1 >= y0 && f.y <= y1) drawFacility(g, f); }
  // オーバーレイ
  if (R.ov !== 'none') drawOverlay(g);
  // 選択・ホバー・プレビュー
  if (R.preview) {
    const pv = R.preview;
    for (const [x, y, ok] of pv.cells) { g.fillStyle = ok ? 'rgba(58,157,74,.35)' : 'rgba(214,18,126,.38)'; g.fillRect(x * TS, y * TS, TS, TS); }
    if (pv.fac) { const d = FDEF[pv.fac]; g.strokeStyle = pv.ok ? '#3a9d4a' : '#d6127e'; g.lineWidth = 2; g.strokeRect(pv.x * TS, pv.y * TS, d.w * TS, d.h * TS);
      if (d.r) { g.setLineDash([5, 4]); g.beginPath(); g.arc((pv.x + d.w / 2) * TS, (pv.y + d.h / 2) * TS, d.r * TS, 0, 7); g.stroke(); g.setLineDash([]); } }
  }
  if (R.sel >= 0) { g.strokeStyle = '#d6127e'; g.lineWidth = 2; g.strokeRect((R.sel % W) * TS + 1, ((R.sel / W) | 0) * TS + 1, TS - 2, TS - 2); }
  if (R.hover >= 0 && !R.preview) { g.strokeStyle = R.dark ? 'rgba(255,255,255,.7)' : 'rgba(19,36,46,.6)'; g.lineWidth = 1; g.strokeRect((R.hover % W) * TS + .5, ((R.hover / W) | 0) * TS + .5, TS - 1, TS - 1); }
  // 隣接市町のラベル（画面座標）
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const nb of S.neighbors) {
    if (!nb.stub) continue; const sx = (nb.ex * TS + TS / 2 - cam.x) * cam.z, sy = (nb.ey * TS + TS / 2 - cam.y) * cam.z;
    const txt = `${nb.name}  ${nb.dist}km`; g.font = '700 13px "BIZ UDPGothic",sans-serif'; const tw = g.measureText(txt).width + 26;
    let bx = sx - tw / 2, by = sy - 13; if (nb.dx === -1) bx = sx - tw - 4; if (nb.dx === 1) bx = sx + 4; if (nb.dy === 1) by = sy + 8;
    bx = clamp(bx, 6, R.vw - tw - 6); by = clamp(by, 6, R.vh - 32);
    g.fillStyle = p.labelBg; g.strokeStyle = nb.conn ? '#3a9d4a' : (R.dark ? '#6b7a80' : '#9aa5aa'); g.lineWidth = 1.5;
    g.beginPath(); g.roundRect(bx, by, tw, 26, 6); g.fill(); g.stroke();
    g.fillStyle = nb.conn ? '#3a9d4a' : '#9aa5aa'; g.beginPath(); g.arc(bx + 12, by + 13, 4, 0, 7); g.fill();
    g.fillStyle = p.label; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, bx + 21, by + 14);
  }
  R.dirty = false;
}
const OVS = {
  none: { n: 'なし' },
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
function rampColor(ramp, t) {
  const seg = (ramp.length - 1) * t, k = Math.min(ramp.length - 2, Math.floor(seg)), u = seg - k;
  const pa = ramp[k], pb = ramp[k + 1]; const a = hex2rgb(pa.slice(0, 7)), b = hex2rgb(pb.slice(0, 7));
  const aa = pa.length > 7 ? 0 : 1, ab = pb.length > 7 ? 0 : 1;
  return [...lerpC(a, b, u), aa + (ab - aa) * u];
}
function drawOverlay(g) {
  const o = OVS[R.ov]; if (!R.ovc) { R.ovc = document.createElement('canvas'); R.ovc.width = W; R.ovc.height = H; }
  const c = R.ovc.getContext('2d'), img = c.createImageData(W, H), d = img.data;
  for (let i = 0; i < N; i++) { const v = o.f(i); if (v < 0) continue; const [r, gg, b, a] = rampColor(o.ramp, clamp(v, 0, 1)); d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = Math.round(a * 255 * 0.72); }
  c.putImageData(img, 0, 0);
  if (o.road) { for (let i = 0; i < N; i++) { if (!S.road[i]) continue; const [r, gg, b] = rampColor(o.ramp, clamp(o.f(i), 0, 1)); g.fillStyle = `rgb(${r},${gg},${b})`; g.fillRect((i % W) * TS + 4, ((i / W) | 0) * TS + 4, TS - 8, TS - 8); } return; }
  g.imageSmoothingEnabled = false; g.drawImage(R.ovc, 0, 0, W * TS, H * TS); g.imageSmoothingEnabled = true;
}
function screenToTile(sx, sy) { const wx = R.cam.x + sx / R.cam.z, wy = R.cam.y + sy / R.cam.z; return [Math.floor(wx / TS), Math.floor(wy / TS)]; }
function clampCam() { const c = R.cam, mw = W * TS, mh = H * TS, vw = R.vw / c.z, vh = R.vh / c.z;
  c.x = vw >= mw ? (mw - vw) / 2 : clamp(c.x, -vw * 0.3, mw - vw * 0.7); c.y = vh >= mh ? (mh - vh) / 2 : clamp(c.y, -vh * 0.3, mh - vh * 0.7); }
function zoomAt(sx, sy, f) { const c = R.cam, wx = c.x + sx / c.z, wy = c.y + sy / c.z; c.z = clamp(c.z * f, 0.35, 4); c.x = wx - sx / c.z; c.y = wy - sy / c.z; clampCam(); R.dirty = true; }
function centerOn(tx, ty, z) { const c = R.cam; if (z) c.z = z; c.x = tx * TS - R.vw / c.z / 2; c.y = ty * TS - R.vh / c.z / 2; clampCam(); R.dirty = true; }
