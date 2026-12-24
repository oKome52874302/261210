/* ---------- 目線モード：歩いている場所から見た街の景色 ----------
   外部ライブラリなしの軽い3D表示（高さのあるマス目を光線でたどる方式）。
   1マス（地図の1マス）を 4×4 の小マスに分け、家・マンション・お店・ビル・工場・公共施設を高さのある箱にする。
   小マスの一辺は 6m とみなす（家は 12m 四方・高さ 7m ほど）。 */
const V3 = { sub: 4, m: 6, eye: 1.6, fov: 1.15, far: 72 };
const V3C = { /* 色 [r,g,b] */
  road: [112, 116, 122], ave: [96, 100, 108], walk: [190, 186, 178], line: [235, 235, 230], grass: [150, 186, 112], yard: [176, 196, 140], lot: [205, 198, 182], dirt: [190, 172, 140],
  farm: [196, 176, 112], farm2: [170, 150, 92], water: [78, 140, 200], rail: [150, 138, 122], plaza: [214, 210, 202], park: [140, 190, 110], sand: [222, 208, 170],
};
const V3FAC = { cityhall: [[226, 222, 214], 16], school: [[236, 226, 200], 12], hospital: [[246, 246, 244], 22], police: [[214, 220, 232], 10], fire: [[214, 92, 80], 10], station: [[232, 234, 238], 9], michinoeki: [[214, 170, 120], 7],
  waterworks: [[200, 210, 214], 7], sewage: [[196, 204, 200], 7], garbage: [[200, 196, 190], 20], thermal: [[190, 190, 194], 26], stadium: [[220, 222, 226], 18], ic: [[170, 174, 180], 4], port: [[200, 190, 170], 12], well: [[170, 170, 170], 2], solar: [[60, 80, 120], 1.2] };
const hx3 = (a, b, s) => hash2(a, b, s);

/* 小マスの地図をつくる（街が変わったら作り直す） */
function build3D() {
  const n = V3.sub, SW = W * n, SH = H * n, N3 = SW * SH;
  const sk = D.ver + ':' + seasonOf() + (snowCover() ? 's' : ''), g = R.v3 || (R.v3 = {}); if (g.ver === sk && g.sw === SW) return g;
  const SNOW = seasonOf() === 'winter' && snowCover(), AUT = seasonOf() === 'autumn' && S.month % 12 + 1 >= 10;
  g.ver = sk; g.sw = SW; g.sh = SH; g.h = new Float32Array(N3); g.wc = new Uint8Array(N3 * 3); g.fc = new Uint8Array(N3 * 3); g.k = new Uint8Array(N3); g.trees = [];
  const setF = (j, c) => { g.fc[j * 3] = c[0]; g.fc[j * 3 + 1] = c[1]; g.fc[j * 3 + 2] = c[2]; };
  const setB = (j, h, c, k) => { g.h[j] = h / V3.m; g.wc[j * 3] = c[0]; g.wc[j * 3 + 1] = c[1]; g.wc[j * 3 + 2] = c[2]; g.k[j] = k; };
  const rd = (x, y) => x >= 0 && y >= 0 && x < W && y < H && S.road[y * W + x] > 0;
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const i = ty * W + tx, z = S.zone[i], l = S.lvl[i];
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const j = (ty * n + b) * SW + tx * n + a; let c;
      if (S.road[i]) { const edgeL = a === 0 && !rd(tx - 1, ty), edgeR = a === n - 1 && !rd(tx + 1, ty), edgeT = b === 0 && !rd(tx, ty - 1), edgeB = b === n - 1 && !rd(tx, ty + 1);
        c = edgeL || edgeR || edgeT || edgeB ? (T.water[i] ? V3C.road : V3C.walk) : S.road[i] === 2 ? V3C.ave : V3C.road;
        if (T.water[i] && (edgeL || edgeR || edgeT || edgeB)) setB(j, 1.1, [200, 204, 210], 9); /* 橋の欄干 */ }
      else if (T.water[i]) c = V3C.water;
      else if (S.rail[i]) c = V3C.rail;
      else if (z === 6) c = (b % 2) ? V3C.farm : V3C.farm2;
      else if (z && l) c = z === 1 ? V3C.yard : z === 2 ? V3C.yard : V3C.plaza;
      else if (z) c = V3C.lot;
      else c = V3C.grass;
      if (SNOW && !S.road[i] && !T.water[i] && !S.rail[i]) c = [236 - (a + b) % 2 * 6, 240 - (a + b) % 2 * 4, 244]; else if (AUT && c === V3C.grass) c = [176, 172, 112];
      const dc = S.deco ? S.deco[i] : 0; /* 景観 */
      if (dc === 3 && S.road[i]) c = (a + b) % 2 ? [204, 176, 146] : [190, 160, 132];
      else if (dc === 4) c = (a + b) % 2 ? [222, 204, 170] : [212, 194, 160];
      else if (dc === 5) c = (a + b) % 2 ? [228, 224, 214] : [214, 208, 196];
      else if (dc === 6) { const pal = [[236, 96, 140], [250, 200, 50], [180, 100, 190], [230, 80, 80], [245, 245, 245], [110, 170, 80]]; c = pal[Math.floor(hx3(tx * 4 + a, ty * 4 + b, 55) * pal.length)]; }
      setF(j, c);
    }
    { const dc = S.deco ? S.deco[i] : 0; const rd2 = (x, y) => x >= 0 && y >= 0 && x < W && y < H && S.road[y * W + x] > 0;
      if ((dc === 1 || dc === 2) && S.road[i]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (rd2(tx + dx, ty + dy)) continue; for (const t of [0.25, 0.75]) g.trees.push([(tx + (dx ? (dx > 0 ? 0.94 : 0.06) : t)) * n, (ty + (dy ? (dy > 0 ? 0.94 : 0.06) : t)) * n, 0.85, dc === 2 ? 1 : 0]); }
      if (dc === 5 && decoGroups() && R.decoG.fount.has(i)) for (const [a, b] of [[1, 1], [2, 1], [1, 2], [2, 2]]) setB((ty * n + b) * SW + tx * n + a, 0.9, [150, 190, 228], 9); /* 噴水 */
    }
    /* 建物 */
    if (z && l && z !== 6 && D.facAt[i] < 0) {
      const [rdx, rdy] = roadDir(tx, ty), h1 = hx3(tx, ty, 7), h2 = hx3(tx, ty, 9);
      let a0 = 1, b0 = 1, aw = 2, bw = 2, hm = 7, col, kind = z;
      if (z === 1) { hm = [0, 6, 7, 8][l] + h2 * 1.5; col = [[240, 236, 226], [228, 220, 204], [214, 206, 196], [238, 238, 240], [222, 212, 190]][Math.floor(h1 * 5)];
        if (rdy === 1) b0 = 2; else if (rdy === -1) b0 = 0; else if (rdx === 1) a0 = 2; else a0 = 0; }
      else if (z === 2) { hm = [0, 12, 21, 36][l]; col = [[238, 236, 230], [226, 230, 236], [236, 228, 214]][Math.floor(h1 * 3)]; if (rdx) { a0 = 1; aw = 2; b0 = 0; bw = 4; } else { a0 = 0; aw = 4; b0 = 1; bw = 2; } }
      else if (z === 3) { hm = [0, 7, 10, 16][l]; col = [[236, 224, 206], [228, 214, 200], [220, 226, 230], [240, 232, 220]][Math.floor(h1 * 4)]; a0 = 0; b0 = 0; aw = 4; bw = 4; if (rdy === 1) { b0 = 1; bw = 3; } else if (rdy === -1) bw = 3; else if (rdx === 1) { a0 = 1; aw = 3; } else aw = 3; }
      else if (z === 4) { hm = [0, 18, 36, 66][l] + h2 * 8; col = [[150, 170, 190], [176, 186, 196], [140, 156, 170], [200, 204, 210]][Math.floor(h1 * 4)]; a0 = 0; b0 = 0; aw = 3; bw = 3; if (rdx === -1) a0 = 1; if (rdy === -1) b0 = 1; }
      else if (z === 5) { hm = 10 + l * 2; col = [[196, 200, 204], [186, 190, 186], [210, 206, 196]][Math.floor(h1 * 3)]; a0 = 0; b0 = 0; aw = 4; bw = 3; if (rdy === -1) b0 = 1; }
      for (let b = b0; b < b0 + bw; b++) for (let a = a0; a < a0 + aw; a++) { const j = (ty * n + b) * SW + tx * n + a; setB(j, hm, col, kind); }
      if (z === 1 && l >= 2) g.trees.push([(tx + (a0 === 0 ? 0.85 : 0.15)) * n, (ty + (b0 === 0 ? 0.85 : 0.15)) * n, 0.8]); /* 庭木 */
    }
    else if (!z && !S.road[i] && !T.water[i] && !S.rail[i] && D.facAt[i] < 0 && T.forest[i] && !S.cleared[i]) {
      for (let k = 0; k < 3; k++) if (hx3(tx * 3 + k, ty, 31) < 0.8) g.trees.push([(tx + 0.15 + hx3(tx, ty * 5 + k, 32) * 0.7) * n, (ty + 0.15 + hx3(tx * 5 + k, ty, 33) * 0.7) * n, 1 + hx3(tx, ty, 34) * 0.6]); }
  }
  /* 公共施設 */
  for (const f of S.facs) { const d = FDEF[f.t]; const x0 = f.x * n, y0 = f.y * n, x1 = (f.x + d.w) * n, y1 = (f.y + d.h) * n;
    if (f.t === 'park' || f.t === 'bigpark') { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const j = y * SW + x; setF(j, (Math.abs(x - (x0 + x1) / 2) < 0.8 || Math.abs(y - (y0 + y1) / 2) < 0.8) ? V3C.sand : V3C.park); }
      const nt = d.w * d.h * 3; for (let k = 0; k < nt; k++) { const tx = x0 + 0.5 + hx3(f.x * 9 + k, f.y, 41) * (x1 - x0 - 1), ty = y0 + 0.5 + hx3(f.x, f.y * 9 + k, 42) * (y1 - y0 - 1); if (Math.abs(tx - (x0 + x1) / 2) > 1 && Math.abs(ty - (y0 + y1) / 2) > 1) g.trees.push([tx, ty, 1.1 + hx3(k, f.x, 43) * 0.5]); } continue; }
    const spec = V3FAC[f.t] || [[210, 210, 210], 8], ins = f.t === 'solar' ? 0 : 1;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const j = y * SW + x, ti = ((y / n) | 0) * W + ((x / n) | 0);
      if (S.rail[ti]) { const a = x % n, b = y % n, horiz = S.rail[ti - 1] || S.rail[ti + 1]; if ((horiz ? b : a) === 0 || (horiz ? b : a) === n - 1) setB(j, 1.1, [214, 214, 208], 9); else setF(j, V3C.rail); continue; } /* 駅の線路：両側にホーム */
      setF(j, V3C.plaza); if (x >= x0 + ins && x < x1 - ins && y >= y0 + ins && y < y1 - ins) setB(j, spec[1], spec[0], f.t === 'station' ? 7 : 6); } }
  return g;
}

/* 1枚描く。cv：表示用キャンバス。cam：{x,y（小マス単位）, a（向き）} */
function render3D(cv, cam) {
  const g3 = build3D(), SW = g3.sw, SH = g3.sh;
  const dpr = R.dpr || 1, outW = cv.width, outH = cv.height;
  const w = Math.max(200, Math.min(480, Math.round(outW / dpr / 2.2))), h = Math.round(w * outH / outW);
  if (!R.v3buf || R.v3buf.width !== w || R.v3buf.height !== h) { R.v3buf = document.createElement('canvas'); R.v3buf.width = w; R.v3buf.height = h; R.v3img = R.v3buf.getContext('2d').createImageData(w, h); }
  const img = R.v3img, px = img.data, night = !!R.night, hz = Math.round(h * 0.5) + (cam.pitch || 0) * h, focal = (w / 2) / Math.tan(V3.fov / 2), eye = (cam.eye || V3.eye) / V3.m;
  const dirX = Math.cos(cam.a), dirY = Math.sin(cam.a), plX = -dirY * Math.tan(V3.fov / 2), plY = dirX * Math.tan(V3.fov / 2);
  const wt = weatherOf(), grey = wt === 'rain' || wt === 'snow' || wt === 'cloud';
  const skyT = night ? [12, 20, 48] : grey ? (wt === 'rain' ? [128, 136, 148] : [170, 178, 188]) : [118, 176, 232], skyH = night ? [44, 58, 98] : grey ? [206, 210, 216] : [214, 232, 246], fog = skyH, amb = night ? 0.42 : wt === 'rain' ? 0.86 : 1;
  const zb = R.v3z && R.v3z.length === w ? R.v3z : (R.v3z = new Float32Array(w));
  const put = (o, r, g, b) => { px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = 255; };
  for (let x = 0; x < w; x++) {
    const camX = 2 * x / w - 1, rx = dirX + plX * camX, ry = dirY + plY * camX;
    let mx = Math.floor(cam.x), my = Math.floor(cam.y); const ddx = Math.abs(1 / rx) || 1e9, ddy = Math.abs(1 / ry) || 1e9, sx = rx < 0 ? -1 : 1, sy = ry < 0 ? -1 : 1;
    let sdx = (rx < 0 ? cam.x - mx : mx + 1 - cam.x) * ddx, sdy = (ry < 0 ? cam.y - my : my + 1 - cam.y) * ddy;
    let ybuf = h, d0 = 0.05, side = 0; zb[x] = V3.far;
    for (let step = 0; step < 400 && ybuf > 0; step++) {
      const d1 = Math.min(sdx, sdy), inb = mx >= 0 && my >= 0 && mx < SW && my < SH, j = inb ? my * SW + mx : -1, ch = inb ? g3.h[j] : 0;
      const fogT = Math.min(1, Math.max(0, (d0 - V3.far * 0.35) / (V3.far * 0.65)));
      if (ch > 0 && d0 > 0.05) { /* 壁（手前の面） */
        if (zb[x] === V3.far && ch > eye) zb[x] = d0;
        const yb = hz + eye * focal / d0, yt = hz + (eye - ch) * focal / d0, y0 = Math.max(0, Math.floor(yt)), y1 = Math.min(ybuf, Math.ceil(yb));
        if (y1 > y0) { const wx = side === 0 ? cam.y + d0 * ry : cam.x + d0 * rx, k = g3.k[j], sh = (side ? 0.86 : 1) * amb;
          const cr = g3.wc[j * 3], cg = g3.wc[j * 3 + 1], cb = g3.wc[j * 3 + 2], uM = wx * V3.m;
          for (let y = y0; y < y1; y++) { const zM = (eye - (y - hz) * d0 / focal) * V3.m; let r = cr, gg = cg, b = cb;
            if (k && k !== 9) { /* 窓：3m ごとの階・3m ごとの柱 */
              const fu = uM / 3 - Math.floor(uM / 3), fv = zM / 3 - Math.floor(zM / 3), fl = Math.floor(zM / 3), win = fu > 0.22 && fu < 0.78 && fv > 0.32 && fv < 0.78 && zM < ch * V3.m - 0.6 && zM > 0.6;
              if (k === 3 && fl === 0) { if (fv > 0.1 && fv < 0.85 && fu > 0.08 && fu < 0.92) { r = night ? 250 : 160; gg = night ? 226 : 196; b = night ? 160 : 214; } else if (fv >= 0.85) { const aw = [[232, 120, 80], [80, 160, 110], [70, 130, 200], [220, 180, 60]][Math.floor(hx3(Math.floor(wx), 3, 5) * 4)]; r = aw[0]; gg = aw[1]; b = aw[2]; } }
              else if (k === 4 && zM > 0.6 && zM < ch * V3.m - 0.6) { const f2 = uM / 2 - Math.floor(uM / 2); if (f2 > 0.12 && f2 < 0.9 && fv > 0.2 && fv < 0.92) { const lit = night && hx3(Math.floor(uM / 2), fl, 17) < 0.55; r = lit ? 255 : 110; gg = lit ? 232 : 140; b = lit ? 170 : 170; } }
              else if (k === 5) { if (fv > 0.7 && fl === Math.floor(ch * V3.m / 3) - 1 && fu > 0.1) { r = 150; gg = 170; b = 190; } }
              else if (win) { const lit = night && hx3(Math.floor(uM / 3), fl + Math.floor(wx * 0.37), 11) < 0.45; r = lit ? 255 : 120; gg = lit ? 220 : 150; b = lit ? 150 : 180; }
            }
            const lit2 = night && r > 240 ? 1 / amb : 1; r = r * sh * lit2; gg = gg * sh * lit2; b = b * sh * lit2;
            const ff = fogT; put((y * w + x) * 4, r + (fog[0] - r) * ff, gg + (fog[1] - gg) * ff, b + (fog[2] - b) * ff); }
          ybuf = Math.min(ybuf, y0); }
        if (ch < eye) { /* 低いもの（欄干など）の上面 */ const ya = hz + (eye - ch) * focal / d1, yN = Math.max(0, Math.floor(ya)); for (let y = yN; y < Math.min(ybuf, Math.ceil(hz + (eye - ch) * focal / d0)); y++) put((y * w + x) * 4, g3.wc[j * 3] * 0.9 * amb, g3.wc[j * 3 + 1] * 0.9 * amb, g3.wc[j * 3 + 2] * 0.9 * amb); ybuf = Math.min(ybuf, yN); }
      } else if (ch <= 0) { /* 地面 */
        const ya = hz + eye * focal / d1, yN = Math.max(0, Math.floor(ya)), yE = Math.min(ybuf, Math.ceil(hz + eye * focal / d0));
        if (yE > yN) { let cr = 130, cg = 160, cb = 100; if (inb) { cr = g3.fc[j * 3]; cg = g3.fc[j * 3 + 1]; cb = g3.fc[j * 3 + 2]; }
          for (let y = yN; y < yE; y++) { const dd = eye * focal / Math.max(0.5, y - hz), ff = Math.min(1, Math.max(0, (dd - V3.far * 0.35) / (V3.far * 0.65)));
            let r = cr * amb, gg = cg * amb, b = cb * amb;
            if (night && inb && S.road[((my / V3.sub) | 0) * W + ((mx / V3.sub) | 0)]) { const lx = (cam.x + dd * rx) % 4, ly = (cam.y + dd * ry) % 4, lamp = Math.max(0, 1 - Math.hypot(lx - 2, ly - 2) / 2.2); r += 90 * lamp; gg += 74 * lamp; b += 30 * lamp; } /* 街灯の明かり */
            put((y * w + x) * 4, r + (fog[0] - r) * ff, gg + (fog[1] - gg) * ff, b + (fog[2] - b) * ff); } }
        ybuf = Math.min(ybuf, yN);
      }
      if (d0 > V3.far) break;
      d0 = d1; if (sdx < sdy) { sdx += ddx; mx += sx; side = 0; } else { sdy += ddy; my += sy; side = 1; }
    }
    let mt = hz; { /* 遠くの山並み：地形の高さを遠くまでたどって、いちばん高く見える角度 */ const tx0 = cam.x / V3.sub, ty0 = cam.y / V3.sub, e0 = T.elev[clamp(Math.floor(ty0), 0, H - 1) * W + clamp(Math.floor(tx0), 0, W - 1)] + (cam.eye || V3.eye); let best = -1;
      const rl = Math.hypot(rx, ry); for (let dT = 8; dT < 260; dT += dT < 60 ? 3 : 7) { const qx = tx0 + rx / rl * dT, qy = ty0 + ry / rl * dT; let e = T.elev[clamp(Math.floor(qy), 0, H - 1) * W + clamp(Math.floor(qx), 0, W - 1)]; if (qx < 0 || qy < 0 || qx >= W || qy >= H) e = Math.max(e, 60 + 140 * (0.5 + 0.5 * Math.sin(Math.atan2(ry, rx) * 5 + 1.3) * Math.sin(Math.atan2(ry, rx) * 3.1))); const s2 = (e - e0) / (dT * 100 * rl / rl); if (s2 > best) best = s2; }
      if (best > 0) mt = Math.max(0, hz - best * focal * 0.9); }
    for (let y = 0; y < ybuf; y++) { const t = Math.min(1, Math.max(0, y / Math.max(1, hz))); const o = (y * w + x) * 4;
      if (y >= mt && y < hz + 2) { const k = night ? [30, 40, 66] : [150 + (hz - y) * 0.2, 170 + (hz - y) * 0.1, 192]; put(o, k[0], k[1], k[2]); continue; }
      if (y >= hz) put(o, fog[0], fog[1], fog[2]); else put(o, skyT[0] + (skyH[0] - skyT[0]) * t, skyT[1] + (skyH[1] - skyT[1]) * t, skyT[2] + (skyH[2] - skyT[2]) * t); }
  }
  if (night) for (let k = 0; k < 60; k++) { const sx = Math.floor(hx3(k, 1, 91) * w), sy = Math.floor(hx3(k, 2, 92) * hz * 0.8), o = (sy * w + sx) * 4; if (px[o] < 60) put(o, 230, 230, 250); } /* 星 */
  R.v3buf.getContext('2d').putImageData(img, 0, 0);
  const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(R.v3buf, 0, 0, outW, outH);
  /* 木・人・看板（遠い順に） */
  const sc = outW / w, sp = [], proj = (wx, wy) => { const rx = wx - cam.x, ry = wy - cam.y, inv = 1 / (plX * dirY - dirX * plY), tx = inv * (dirY * rx - dirX * ry), tz = inv * (-plY * rx + plX * ry); if (tz < 0.3) return null; return { sx: (w / 2) * (1 + tx / tz), d: tz }; };
  for (const t of g3.trees) { if (Math.abs(t[0] - cam.x) > 40 || Math.abs(t[1] - cam.y) > 40) continue; const p = proj(t[0], t[1]); if (p && p.d < V3.far) sp.push({ ...p, t: 'tree', s: t[2], sak: t[3] }); }
  if (S.deco) for (const a of decoGroups()) for (let q = 0; q < a.cells.length; q += 5) { const c = a.cells[q], p = proj((c % W + 0.5) * V3.sub, (((c / W) | 0) + 0.5) * V3.sub); if (p && p.d < 40) sp.push({ ...p, t: 'arc', name: a.name }); }
  for (const q of S.props || []) { const p = proj((q.i % W + 0.5) * V3.sub, (((q.i / W) | 0) + 0.5) * V3.sub); if (p && p.d < 30) sp.push({ ...p, t: 'prop', k: q.t }); }
  if (S.folks) for (const f of S.folks) { const p = proj((f.home % W + 0.5) * V3.sub, (((f.home / W) | 0) + 0.5) * V3.sub); if (p && p.d < 25) sp.push({ ...p, t: 'folk', ic: f.met ? f.face : '❔', wish: f.met && f.wish, name: f.met ? f.name.split(' ')[0] + 'さん' : '' }); }
  for (const n of R.npcs || []) { const p = proj(n.x / TS * V3.sub + (n.dy || 0) * 0.9, n.y / TS * V3.sub - (n.dx || 0) * 0.9); if (p && p.d < 40) sp.push({ ...p, t: 'npc', col: n.col }); }
  if (D.poi) for (const q of D.poi) { const p = proj((q.x + 0.5) * V3.sub, (q.y + 0.5) * V3.sub); if (p && p.d < 36) sp.push({ ...p, t: 'sign', name: q.name, col: (POIW[q.type] || ['#5f6368'])[0] }); }
  for (const f of S.facs) { const d = FDEF[f.t]; if (f.t === 'well') continue; const p = proj((f.x + d.w / 2) * V3.sub, (f.y + d.h / 2) * V3.sub); if (p && p.d < 60) sp.push({ ...p, t: 'fac', name: facName(f), h: (V3FAC[f.t] || [0, 8])[1], st: f.t === 'station' }); }
  for (const L of D.lines || []) for (let k = 0; k < trainCount(L); k++) { if (cam.skip && cam.skip.id === L.id && cam.skip.k === k) continue; const s = trainState(L, k), p = proj(s.x / TS * V3.sub, s.y / TS * V3.sub); if (p && p.d < 60) sp.push({ ...p, t: 'train', col: L.color }); }
  sp.sort((a, b) => b.d - a.d);
  for (const s of sp) { const col = Math.floor(s.sx); if (col < -50 || col > w + 50) continue; const zc = zb[Math.max(0, Math.min(w - 1, col))], X = s.sx * sc, ff = Math.min(1, Math.max(0, (s.d - V3.far * 0.35) / (V3.far * 0.65)));
    const yG = (hz + eye * focal / s.d) * sc, unit = focal / s.d / V3.m * sc; /* 1m の画面上の長さ */
    if (s.t === 'arc') { if (s.d > zc + 1) continue; /* アーケードの屋根と看板 */ const y5 = (hz + (eye - 5 / V3.m) * focal / s.d) * sc, ww = 4 * V3.sub * V3.m * unit * 0.5; g.globalAlpha = 0.9 - ff * 0.6; g.fillStyle = night ? '#7a5a3a' : '#f3c47e'; g.fillRect(X - ww, y5 - 0.6 * unit, ww * 2, 0.6 * unit); g.fillStyle = night ? '#ffd27a' : '#d9663a'; const fs = clamp(unit * 1.3, 11, 24); g.font = `800 ${fs}px "BIZ UDPGothic",sans-serif`; const tw = g.measureText(s.name).width + 16; g.beginPath(); g.roundRect(X - tw / 2, y5 - 0.6 * unit - fs - 10, tw, fs + 10, 4); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.name, X, y5 - 0.6 * unit - fs / 2 - 5); g.fillStyle = night ? '#5a4030' : '#c9a070'; g.fillRect(X - ww, y5, 0.4 * unit, yG - y5); g.fillRect(X + ww - 0.4 * unit, y5, 0.4 * unit, yG - y5); g.globalAlpha = 1; continue; }
    if (s.t === 'train') { if (s.d > zc + 1) continue; const hh = 3.6 * unit, ww = 9 * unit; g.globalAlpha = 1 - ff * 0.8; g.fillStyle = '#e9edf0'; g.beginPath(); g.roundRect(X - ww / 2, yG - hh - 0.3 * unit, ww, hh, hh * 0.18); g.fill(); g.fillStyle = s.col; g.fillRect(X - ww / 2, yG - hh * 0.42, ww, hh * 0.16); g.fillStyle = night ? '#ffe9a8' : '#5b7a99'; for (let q = -3; q <= 3; q++) g.fillRect(X + q * ww / 7.6 - ww / 22, yG - hh * 0.86, ww / 11, hh * 0.3); g.globalAlpha = 1; continue; }
    if (s.t === 'tree') { if (s.d > zc + 0.5) continue; const hh = 6 * s.s * unit, r = 2.4 * s.s * unit; g.globalAlpha = 1 - ff * 0.8; g.fillStyle = night ? '#3a2e22' : '#7a5a3a'; g.fillRect(X - r * 0.12, yG - hh * 0.55, r * 0.24, hh * 0.55); const tc = treeCols(s.sak ? 'sakura' : 'tree', night); g.fillStyle = tc[1]; g.beginPath(); g.ellipse(X + r * 0.08, yG - hh * 0.66, r, hh * 0.38, 0, 0, 7); g.fill(); g.fillStyle = tc[0]; g.beginPath(); g.ellipse(X - r * 0.06, yG - hh * 0.72, r * 0.9, hh * 0.33, 0, 0, 7); g.fill(); g.globalAlpha = 1; }
    else if (s.t === 'prop') { if (s.d > zc + 0.5) continue; const u = unit; g.globalAlpha = 1 - ff * 0.6;
      if (s.k === 'lamp') { g.fillStyle = '#50565c'; g.fillRect(X - u * 0.05, yG - u * 3.2, u * 0.1, u * 3.2); g.fillStyle = night ? '#ffe7a0' : '#f4f1e6'; g.beginPath(); g.arc(X, yG - u * 3.25, u * 0.22, 0, 7); g.fill(); if (night) { const gr = g.createRadialGradient(X, yG - u * 3.2, 0, X, yG - u * 3.2, u * 2.2); gr.addColorStop(0, 'rgba(255,220,140,.5)'); gr.addColorStop(1, 'rgba(255,220,140,0)'); g.fillStyle = gr; g.fillRect(X - u * 2.2, yG - u * 5.4, u * 4.4, u * 4.4); } }
      else if (s.k === 'bench') { g.fillStyle = '#8a5a3a'; g.fillRect(X - u * 0.8, yG - u * 0.55, u * 1.6, u * 0.14); g.fillRect(X - u * 0.8, yG - u * 0.95, u * 1.6, u * 0.12); g.fillStyle = '#444'; g.fillRect(X - u * 0.7, yG - u * 0.55, u * 0.08, u * 0.55); g.fillRect(X + u * 0.62, yG - u * 0.55, u * 0.08, u * 0.55); }
      else if (s.k === 'vending') { g.fillStyle = '#c8302c'; g.fillRect(X - u * 0.35, yG - u * 1.8, u * 0.7, u * 1.8); g.fillStyle = '#f6f6f6'; g.fillRect(X - u * 0.26, yG - u * 1.65, u * 0.52, u * 0.7); }
      else if (s.k === 'post') { g.fillStyle = '#d2302a'; g.beginPath(); g.roundRect(X - u * 0.25, yG - u * 1.3, u * 0.5, u * 1.3, [u * 0.25, u * 0.25, 0, 0]); g.fill(); }
      else if (s.k === 'torii') { g.fillStyle = '#d2412e'; g.fillRect(X - u * 1.5, yG - u * 3.4, u * 0.2, u * 3.4); g.fillRect(X + u * 1.3, yG - u * 3.4, u * 0.2, u * 3.4); g.fillRect(X - u * 1.6, yG - u * 2.8, u * 3.2, u * 0.2); g.fillStyle = '#2a2a2a'; g.fillRect(X - u * 2, yG - u * 3.6, u * 4, u * 0.3); }
      else if (s.k === 'clock') { g.fillStyle = '#d9cdb5'; g.fillRect(X - u * 0.45, yG - u * 6, u * 0.9, u * 6); g.fillStyle = '#3a4f6a'; g.beginPath(); g.moveTo(X - u * 0.6, yG - u * 6); g.lineTo(X, yG - u * 6.9); g.lineTo(X + u * 0.6, yG - u * 6); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(X, yG - u * 5.2, u * 0.32, 0, 7); g.fill(); g.strokeStyle = '#333'; g.lineWidth = Math.max(1, u * 0.05); g.beginPath(); g.moveTo(X, yG - u * 5.2); g.lineTo(X, yG - u * 5.42); g.moveTo(X, yG - u * 5.2); g.lineTo(X + u * 0.16, yG - u * 5.2); g.stroke(); }
      else if (s.k === 'statue') { g.fillStyle = '#b8b2a6'; g.fillRect(X - u * 0.7, yG - u * 1, u * 1.4, u); g.fillStyle = '#6b5a3a'; g.fillRect(X - u * 0.25, yG - u * 2.4, u * 0.5, u * 1.4); g.beginPath(); g.arc(X, yG - u * 2.65, u * 0.25, 0, 7); g.fill(); }
      else if (s.k === 'bigtree') { const hh = 14 * unit, r = 5.5 * unit, tc = treeCols('tree', night); g.fillStyle = night ? '#3a2e22' : '#6a4a32'; g.fillRect(X - r * 0.1, yG - hh * 0.5, r * 0.2, hh * 0.5); g.fillStyle = tc[1]; g.beginPath(); g.ellipse(X, yG - hh * 0.68, r, hh * 0.36, 0, 0, 7); g.fill(); }
      g.globalAlpha = 1; }
    else if (s.t === 'folk') { if (s.d > zc + 0.5) continue; const u = unit, fs = Math.max(10, u * 1.6); g.font = `${fs}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillText(s.ic, X, yG); if (s.wish) g.fillText('💬', X + fs * 0.6, yG - fs * 0.9);
      if (s.name && s.d < 14) { g.font = `700 ${Math.max(10, u * 0.5)}px "BIZ UDPGothic",sans-serif`; g.fillStyle = '#e0457b'; g.fillText(s.name, X, yG - fs * 1.05); } }
    else if (s.t === 'npc') { if (s.d > zc + 0.5) continue; const hh = 1.7 * unit; g.fillStyle = s.col; g.beginPath(); g.roundRect(X - hh * 0.16, yG - hh * 0.8, hh * 0.32, hh * 0.62, hh * 0.08); g.fill(); g.fillStyle = night ? '#a88' : '#f2d2b6'; g.beginPath(); g.arc(X, yG - hh * 0.9, hh * 0.12, 0, 7); g.fill(); g.fillStyle = '#444'; g.fillRect(X - hh * 0.12, yG - hh * 0.2, hh * 0.09, hh * 0.2); g.fillRect(X + hh * 0.03, yG - hh * 0.2, hh * 0.09, hh * 0.2); }
    else { if (s.d > zc + 2.5 && s.t === 'sign') continue; const y = s.t === 'sign' ? yG - 4.2 * unit : (hz + (eye - s.h / V3.m - 0.3) * focal / s.d) * sc, fs = clamp(unit * (s.t === 'sign' ? 1.4 : 2.2), 11, 22);
      g.font = `700 ${fs}px "BIZ UDPGothic",sans-serif`; const tw = g.measureText(s.name).width + 14, bh = fs + 10; g.globalAlpha = 1 - ff * 0.7;
      g.fillStyle = s.st ? '#1a73e8' : s.t === 'fac' ? 'rgba(32,33,36,.78)' : '#fff'; g.strokeStyle = s.col || 'transparent'; g.lineWidth = 2; g.beginPath(); g.roundRect(X - tw / 2, y - bh, tw, bh, 6); g.fill(); if (s.t === 'sign') g.stroke();
      if (s.t === 'sign') { g.fillStyle = s.col; g.fillRect(X - 1, y, 2, Math.max(0, yG - y)); }
      g.fillStyle = s.t === 'sign' ? '#202124' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((s.st ? '🚉 ' : '') + s.name, X, y - bh / 2 + 1); g.globalAlpha = 1; } }
  drawWeatherFx(g, outW, outH, performance.now(), R.dpr || 1); /* 雨・雪 */
}

/* 目線モードでの移動：前後に歩き、左右は向きを変える。建物と水には入れない */
function walk3Free(x, y) { const g3 = R.v3; if (!g3) return true; const sx = Math.floor(x / TS * V3.sub), sy = Math.floor(y / TS * V3.sub); if (sx < 0 || sy < 0 || sx >= g3.sw || sy >= g3.sh) return false; return g3.h[sy * g3.sw + sx] <= 0 && walkable(x, y); }
function walk3Step(dt, dir) {
  const w = R.walk; if (!w || !dir) return false; const [turn, fwd] = dir; let moved = false;
  if (turn) { w.a += turn * 1.9 * dt / 1000; moved = true; }
  if (fwd) { const s = 0.8 * TS * dt / 1000 * (fwd > 0 ? 1 : -0.6), nx = w.x + Math.cos(w.a) * s, ny = w.y + Math.sin(w.a) * s, ox = w.x, oy = w.y;
    if (walk3Free(nx, ny)) { w.x = nx; w.y = ny; } else if (walk3Free(nx, w.y)) w.x = nx; else if (walk3Free(w.x, ny)) w.y = ny;
    w.dist += Math.hypot(w.x - ox, w.y - oy); moved = true; }
  return moved;
}
