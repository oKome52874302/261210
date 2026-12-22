/* ---------- ナビ地図の「拡大すると見えてくる」細かい描き込みと、街を歩くモード ----------
   拡大率が大きいときだけ描く：建物の形・屋根、道路の中央線と横断歩道、公園の木、建物名・番地。
   名前と形はマス目の位置から決まるので、同じ街ならいつ見ても同じ。 */

const DZ = { shape: 2.2, road: 2.0, zebra: 2.6, label: 2.6, num: 3.6 };
const BLD = {
  apt: ['メゾン', 'コーポ', 'ハイツ', 'レジデンス', 'パレス', 'ヴィラ', 'グランデ', 'サンハイツ', 'ガーデン', 'テラス'],
  aptS: ['ハイツ', 'マンション', 'コート', 'ヒルズ', '荘', 'ハウス', 'レジデンス'],
  shop: ['パン工房こむぎ', 'フラワーショップ花音', 'まちの本屋', 'クリーニング白鳥', 'ヘアサロンLuce', 'くすりのみどり', '100円ショップ', '居酒屋とりや', 'カフェ木洩れ日', 'ラーメン一番星', '和菓子 松月堂', 'メガネのひかり', '自転車のサイクル堂', '整骨院', 'こども歯科', '学習塾 明星ゼミ', '八百屋 まるやま', '精肉店 たなか', '鮮魚 魚よし', '文具のミヤタ'],
  sur: ['山田', '中村', '小林', '加藤', '吉田', '佐々木', '松本', '井上', '木村', '清水', '森', '池田', '橋本', '石井', '前田', '藤田', '岡田', '長谷川', '村上', '近藤'],
  off: ['第一ビル', '第二ビル', 'センタービル', 'スクエア', 'タワー', '会館', 'プラザ', 'ビルディング'],
  fac: ['製作所', '工業', '精機', '化成', '物流センター', '倉庫', '食品工場', '印刷'],
};
const hp = (a, r) => a[Math.floor(r * a.length) % a.length];
const roadDir = (x, y) => { for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && S.road[ny * W + nx]) return [dx, dy]; } return [0, 1]; };
const townAt = i => D.townOf && D.townOf[i] >= 0 ? townName(S.towns[D.townOf[i]]) : cityBase();

/* 建物の形（drawLotWeb から呼ぶ）：低層は家1〜2軒（四角かL字＋屋根の棟）、中高層は棟とベランダ、商業は日よけ、業務はビル、工業はのこぎり屋根 */
function detailLot(g, i, x, y, z, l, c, dk) {
  const X = x * TS, Y = y * TS, h1 = hash2(x, y, 7), h2 = hash2(x, y, 9), h3 = hash2(x, y, 13);
  const fill = dk ? c[3] : c[1], edge = dk ? 'rgba(255,255,255,.10)' : 'rgba(60,64,67,.22)', roof = dk ? 'rgba(255,255,255,.07)' : 'rgba(60,64,67,.10)';
  const [rdx, rdy] = roadDir(x, y);
  g.lineWidth = 0.5; g.strokeStyle = edge;
  const rect = (x0, y0, w, d, f = fill) => { g.fillStyle = f; g.beginPath(); g.rect(X + x0, Y + y0, w, d); g.fill(); g.stroke(); };
  if (z === 1) {
    /* 家：大きさ・位置・形をばらつかせ、整列した「集合体」に見えないように */
    const n = l >= 3 && h3 < 0.5 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const s = (n === 2 ? [0, 5, 5.5, 6] : [0, 6.5, 8, 9.5])[l] * (0.85 + hash2(x, y, 20 + k) * 0.3), d = s * (0.7 + hash2(x, y, 30 + k) * 0.35);
      let ox = n === 2 ? (k ? TS - s - 1.5 : 1.5) : 2 + h1 * (TS - 4 - s), oy = n === 2 ? (k ? 1.5 + h2 * (TS - d - 3) : TS - d - 1.5 - h2 * 2) : 2 + h2 * (TS - 4 - d);
      if (rdy === 1 && n === 1) oy = TS - d - 2.2; if (rdy === -1 && n === 1) oy = 2.2; /* 道路側に寄せて建てる（庭は奥） */
      const tone = dk ? fill : ['#e4e2dc', '#e1e3e7', '#e6e0d8', '#dde2e0'][Math.floor(hash2(x, y, 40 + k) * 4)];
      if (hash2(x, y, 50 + k) < 0.3) { /* L字の家 */ g.fillStyle = tone; g.beginPath(); g.moveTo(X + ox, Y + oy); g.lineTo(X + ox + s, Y + oy); g.lineTo(X + ox + s, Y + oy + d * 0.55); g.lineTo(X + ox + s * 0.55, Y + oy + d * 0.55); g.lineTo(X + ox + s * 0.55, Y + oy + d); g.lineTo(X + ox, Y + oy + d); g.closePath(); g.fill(); g.stroke(); }
      else { rect(ox, oy, s, d, tone); g.strokeStyle = roof; g.beginPath(); if (s > d) { g.moveTo(X + ox + 1, Y + oy + d / 2); g.lineTo(X + ox + s - 1, Y + oy + d / 2); } else { g.moveTo(X + ox + s / 2, Y + oy + 1); g.lineTo(X + ox + s / 2, Y + oy + d - 1); } g.stroke(); g.strokeStyle = edge; }
    }
  } else if (z === 2) {
    const d = [0, 6, 7.5, 10][l], vert = rdx !== 0;
    if (vert) rect((TS - d) / 2, 1.5, d, TS - 3); else rect(1.5, (TS - d) / 2, TS - 3, d);
    g.strokeStyle = roof; g.beginPath(); /* ベランダの線：細く、うすく */
    if (vert) for (let k = 1; k < 4; k++) { g.moveTo(X + (TS - d) / 2 + 0.8, Y + 1.5 + k * (TS - 3) / 4); g.lineTo(X + (TS + d) / 2 - 0.8, Y + 1.5 + k * (TS - 3) / 4); }
    else for (let k = 1; k < 4; k++) { g.moveTo(X + 1.5 + k * (TS - 3) / 4, Y + (TS - d) / 2 + 0.8); g.lineTo(X + 1.5 + k * (TS - 3) / 4, Y + (TS + d) / 2 - 0.8); }
    g.stroke();
  } else if (z === 3) {
    const m = [0, 2.5, 2, 1.5][l]; rect(m, m, TS - m * 2, TS - m * 2);
    const aw = ['#e8a87c', '#9cc5a1', '#a3bfe0', '#e3c46b', '#d9a0b8'][Math.floor(h1 * 5)]; g.fillStyle = dk ? shade(aw, 0.55) : aw; /* 日よけ（道路側） */
    if (rdy) g.fillRect(X + m, rdy > 0 ? Y + TS - m - 1.6 : Y + m, TS - m * 2, 1.6); else g.fillRect(rdx > 0 ? X + TS - m - 1.6 : X + m, Y + m, 1.6, TS - m * 2);
  } else if (z === 4) {
    const m = [0, 2.5, 1.8, 1.2][l]; g.fillStyle = dk ? 'rgba(0,0,0,.35)' : 'rgba(60,64,67,.13)'; g.fillRect(X + m + 1.2, Y + m + 1.2, TS - m * 2, TS - m * 2); /* 影で高さを出す */
    rect(m, m, TS - m * 2, TS - m * 2); g.strokeStyle = roof; g.strokeRect(X + m + 2.5, Y + m + 2.5, TS - m * 2 - 5, TS - m * 2 - 5);
    if (l >= 3) { g.fillStyle = roof; g.fillRect(X + TS / 2 - 1.5, Y + TS / 2 - 1.5, 3, 3); } /* 屋上の設備 */
  } else if (z === 5) {
    const m = 1.2; rect(m, m, TS - m * 2, TS - m * 2); g.strokeStyle = roof; g.beginPath(); /* のこぎり屋根 */
    for (let k = 0; k < 4; k++) { const yy = Y + m + 1 + k * (TS - 2 * m - 2) / 4; g.moveTo(X + m + 1, yy + 3); g.lineTo(X + TS - m - 1, yy); }
    g.stroke();
  }
}

/* 道路の細部：幹線の中央線、交差点の横断歩道、公園の木 */
function drawDetailWorld(g, x0, y0, x1, y1) {
  const z = R.cam.z; if (!WEB() || z < DZ.road) return;
  const dk = R.dark, line = dk ? 'rgba(255,255,255,.35)' : '#ffffff';
  /* 幹線道路の中央線（白い破線） */
  const ver = arrSig(S.road) + ':' + arrSig(T.water) + ':true:' + (D.majorV || 0);
  const chs = chainsCached('road', ver, i => S.road[i] > 0, i => (T.water[i] ? 3 : 0) + (S.road[i] === 2 ? 2 : D.major && D.major[i] ? 1 : 0));
  g.strokeStyle = dk ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.95)'; g.lineWidth = 0.7; g.setLineDash([3, 2.5]); g.lineCap = 'butt'; g.beginPath();
  for (const ch of chs) { if (ch.c % 3 !== 2) continue; const p0 = ch.p; g.moveTo(p0[0][0], p0[0][1]); for (let k = 1; k < p0.length; k++) g.lineTo(p0[k][0], p0[k][1]); }
  g.stroke(); g.setLineDash([]);
  for (let y = Math.max(1, y0); y <= Math.min(H - 2, y1); y++) for (let x = Math.max(1, x0); x <= Math.min(W - 2, x1); x++) {
    const i = y * W + x;
    /* 横断歩道：3方向以上に道がのびる交差点（幹線がからむところ）の、各方向の入口 */
    if (z >= DZ.zebra && S.road[i] && !T.water[i]) {
      /* 腕＝その方向に2マス以上つづく道。並んで走る道（横にも道がある）は交差点に数えない */
      const isArm = (dx, dy) => { const j = i + dy * W + dx, j2 = i + 2 * (dy * W + dx); if (!S.road[j] || !S.road[j2]) return false; const l1 = j + dx * W + dy, l2 = j - dx * W - dy; return !(S.road[l1] && S.road[l2]); };
      const arms = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => isArm(dx, dy));
      if (arms.length >= 3 && (S.road[i] === 2 || arms.some(([dx, dy]) => S.road[i + dy * W + dx] === 2))) {
        const cx = x * TS + TS / 2, cy = y * TS + TS / 2; g.fillStyle = line;
        for (const [dx, dy] of arms) { const rw = S.road[i + dy * W + dx] === 2 ? 10 : 6, off = TS / 2 + 1.2;
          for (let s = -rw / 2 + 0.8; s < rw / 2 - 0.4; s += 1.6) { if (dx) g.fillRect(cx + dx * off - 1.4, cy + s, 2.8, 0.8); else g.fillRect(cx + s, cy + dy * off - 1.4, 0.8, 2.8); } }
      }
    }
  }
  /* 公園の木：大きさと位置をばらつかせた丸を少しだけ */
  if (z >= DZ.shape) for (const f of S.facs) { if (f.t !== 'park' && f.t !== 'bigpark') continue; const d = FDEF[f.t]; if (f.x + d.w < x0 || f.x > x1 || f.y + d.h < y0 || f.y > y1) continue;
    const n = d.w * d.h * 2; for (let k = 0; k < n; k++) { const rx = hash2(f.x * 7 + k, f.y, 61), ry = hash2(f.x, f.y * 7 + k, 62); if (Math.abs(rx - 0.5) < 0.08 || Math.abs(ry - 0.5) < 0.08) continue; /* 十字の小道はあける */
      const r = 1.6 + hash2(k, f.x + f.y, 63) * 1.4; g.fillStyle = dk ? 'rgba(80,130,90,.55)' : 'rgba(110,170,100,.55)'; g.beginPath(); g.arc((f.x + 0.3 + rx * (d.w - 0.6)) * TS, (f.y + 0.3 + ry * (d.h - 0.6)) * TS, r, 0, 7); g.fill(); } }
}

/* 建物名と番地（画面座標）。重なる文字は出さない */
function bldName(i, x, y) {
  const z = S.zone[i], l = S.lvl[i], r = hash2(x, y, 71), r2 = hash2(y, x, 72), tn = townAt(i);
  if (z === 2 && l >= 2) return r < 0.5 ? hp(BLD.apt, r2) + tn : tn + hp(BLD.aptS, r2);
  if (z === 3) return hp(BLD.shop, r2);
  if (z === 4 && l >= 2) return r < 0.55 ? hp(BLD.sur, r2) + 'ビル' : tn + hp(BLD.off, r2);
  if (z === 5 && l >= 1) return (r < 0.5 ? hp(BLD.sur, r2) : tn) + hp(BLD.fac, hash2(x, y, 73));
  return null;
}
function drawDetailLabels(g) {
  const z = R.cam.z; if (!WEB() || z < DZ.label) return;
  const cam = R.cam, x0 = Math.max(0, Math.floor(cam.x / TS)), y0 = Math.max(0, Math.floor(cam.y / TS)), x1 = Math.min(W - 1, Math.ceil((cam.x + R.vw / z) / TS)), y1 = Math.min(H - 1, Math.ceil((cam.y + R.vh / z) / TS));
  const boxes = (R.lblBoxes || []).slice(), hit = b => boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]), dk = R.dark;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x, zz = S.zone[i]; if (!zz || !S.lvl[i] || zz === 6 || D.facAt[i] >= 0) continue;
    const sx = ((x + 0.5) * TS - cam.x) * z, sy = ((y + 0.5) * TS - cam.y) * z;
    if (zz === 1) { if (z < DZ.num) continue; const no = 1 + Math.floor(hash2(x, y, 81) * 28); g.font = '500 10px "BIZ UDPGothic",sans-serif'; const tw = g.measureText(no).width + 4, b = [sx - tw / 2, sy - 6, sx + tw / 2, sy + 6]; if (hit(b)) continue; boxes.push(b); g.fillStyle = dk ? 'rgba(220,226,232,.55)' : 'rgba(95,99,104,.75)'; g.fillText(no, sx, sy); continue; }
    if (hash2(x, y, 74) > (zz === 3 ? 0.5 : 0.75)) continue; /* 全部には名前を付けない */
    const nm = bldName(i, x, y); if (!nm) continue; g.font = `600 ${zz === 3 ? 10.5 : 11}px "BIZ UDPGothic",sans-serif`; const tw = g.measureText(nm).width + 6, b = [sx - tw / 2, sy - 7, sx + tw / 2, sy + 7]; if (hit(b)) continue; boxes.push(b);
    const col = { 2: dk ? '#a8c0d8' : '#4a6886', 3: dk ? '#f0b98f' : '#b0602c', 4: dk ? '#c7bde6' : '#6a5aa0', 5: dk ? '#b8bcc6' : '#5f6368' }[zz];
    g.lineWidth = 3; g.strokeStyle = dk ? 'rgba(20,28,38,.85)' : 'rgba(255,255,255,.9)'; g.strokeText(nm, sx, sy); g.fillStyle = col; g.fillText(nm, sx, sy);
  }
}

/* 縮尺バー（ナビ地図：1マス＝100m） */
function drawScaleBar(g) {
  if (!WEB() || R.walk) return; const pxPerM = R.cam.z * TS / 100; let m = 1000; for (const c of [20, 50, 100, 200, 500, 1000, 2000]) if (c * pxPerM >= 60) { m = c; break; }
  const sm = R.vw < 600 || R.vh < 500, w = m * pxPerM, x = sm ? 14 : R.vw / 2 - w / 2, y = R.vh - (sm ? 70 : 16), dk = R.dark;
  g.strokeStyle = dk ? '#e8eaed' : '#3c4043'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y - 5); g.stroke();
  g.font = '600 11px "BIZ UDPGothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillStyle = dk ? '#e8eaed' : '#3c4043'; g.fillText(m >= 1000 ? m / 1000 + 'km' : m + 'm', x + w / 2, y - 3);
}

/* ---------- 街を歩く ---------- */
const WALK_SPEED = 2.4; /* マス/秒（1マス＝100mの縮尺で、ゲームらしく速め） */
function walkable(x, y) { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); if (tx < 0 || ty < 0 || tx >= W || ty >= H) return false; const i = ty * W + tx; return !T.water[i] || S.road[i] > 0; }
function walkSpawn(tx, ty) { /* タップした場所の近くの道路（なければ陸地）に降りる */
  let best = null, bd = 1e9;
  for (let y = ty - 4; y <= ty + 4; y++) for (let x = tx - 4; x <= tx + 4; x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = y * W + x, d = Math.hypot(x - tx, y - ty) - (S.road[i] ? 2 : 0); if ((S.road[i] || !T.water[i]) && d < bd) { bd = d; best = [x, y]; } }
  return best;
}
function walkNpcs(w) { /* 歩く人：近くの道路の上を行き来する（人の多い街ほど多い） */
  const want = clamp(Math.round(4 + D.tot.pop / 1500), 4, 18), cx = Math.floor(w.x / TS), cy = Math.floor(w.y / TS);
  R.npcs = (R.npcs || []).filter(n => Math.hypot(n.x / TS - cx, n.y / TS - cy) < 14);
  for (let t = 0; R.npcs.length < want && t < 60; t++) { const x = cx + Math.floor((Math.random() - 0.5) * 20), y = cy + Math.floor((Math.random() - 0.5) * 16); if (x < 0 || y < 0 || x >= W || y >= H || !S.road[y * W + x]) continue;
    R.npcs.push({ x: (x + 0.5) * TS, y: (y + 0.5) * TS, tx: x, ty: y, col: ['#e57373', '#64b5f6', '#81c784', '#ffb74d', '#ba68c8', '#4db6ac'][Math.floor(Math.random() * 6)], sp: 0.5 + Math.random() * 0.6, side: (Math.random() < 0.5 ? -1 : 1) * 3.4 }); }
  for (const n of R.npcs) { const gx = (n.tx + 0.5) * TS, gy = (n.ty + 0.5) * TS, d = Math.hypot(gx - n.x, gy - n.y);
    if (d < 0.6) { const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => { const x = n.tx + dx, y = n.ty + dy; return x >= 0 && y >= 0 && x < W && y < H && S.road[y * W + x] && !(dx === -n.dx && dy === -n.dy && Math.random() < 0.85); });
      if (opts.length) { const [dx, dy] = opts[Math.floor(Math.random() * opts.length)]; n.dx = dx; n.dy = dy; n.tx += dx; n.ty += dy; } }
    else { const s = n.sp * TS / 60; n.x += (gx - n.x) / d * Math.min(s, d); n.y += (gy - n.y) / d * Math.min(s, d); } }
}
function drawWalk(g) { /* ワールド座標で、歩く人と自分（青い点と向き） */
  const w = R.walk; if (!w) return; const z = R.cam.z;
  for (const n of R.npcs || []) { const px = n.x + (n.dy || 0) * n.side, py = n.y - (n.dx || 0) * n.side; g.fillStyle = n.col; g.strokeStyle = '#fff'; g.lineWidth = 0.4; g.beginPath(); g.arc(px, py, 1.1, 0, 7); g.fill(); g.stroke(); }
  const r = 7 / z, a = w.a; g.fillStyle = 'rgba(66,133,244,.22)'; g.beginPath(); g.moveTo(w.x, w.y); g.arc(w.x, w.y, r * 3.6, a - 0.55, a + 0.55); g.closePath(); g.fill();
  g.fillStyle = 'rgba(66,133,244,.16)'; g.beginPath(); g.arc(w.x, w.y, r * 1.9, 0, 7); g.fill();
  g.fillStyle = '#4285f4'; g.strokeStyle = '#fff'; g.lineWidth = 2.4 / z; g.beginPath(); g.arc(w.x, w.y, r, 0, 7); g.fill(); g.stroke();
  if (w.goal) { g.strokeStyle = '#4285f4'; g.lineWidth = 1.6 / z; g.setLineDash([3 / z, 3 / z]); g.beginPath(); g.moveTo(w.x, w.y); g.lineTo(w.goal[0], w.goal[1]); g.stroke(); g.setLineDash([]); g.fillStyle = '#ea4335'; g.beginPath(); g.arc(w.goal[0], w.goal[1], 3.2 / z, 0, 7); g.fill(); }
}
/* 1フレーム進める。dir：キー・ボタンの向き [dx,dy]（なければ目的地へ） */
function walkStep(dt, dir) {
  const w = R.walk; if (!w) return false; let vx = 0, vy = 0;
  if (dir && (dir[0] || dir[1])) { w.goal = null; const l = Math.hypot(dir[0], dir[1]); vx = dir[0] / l; vy = dir[1] / l; }
  else if (w.goal) { const dx = w.goal[0] - w.x, dy = w.goal[1] - w.y, d = Math.hypot(dx, dy); if (d < 2) w.goal = null; else { vx = dx / d; vy = dy / d; } }
  if (!vx && !vy) { walkNpcs(w); return false; }
  const s = WALK_SPEED * TS * dt / 1000, nx = w.x + vx * s, ny = w.y + vy * s;
  const ox = w.x, oy = w.y;
  if (walkable(nx, ny)) { w.x = nx; w.y = ny; } else if (walkable(nx, w.y)) w.x = nx; else if (walkable(w.x, ny)) w.y = ny; else w.goal = null; /* 水辺では止まる（壁ぞいにすべる） */
  w.a = Math.atan2(vy, vx); w.dist += Math.hypot(w.x - ox, w.y - oy); walkNpcs(w); return true;
}
/* いまいる場所の説明（住所・目の前のもの） */
function walkInfo() {
  const w = R.walk, tx = Math.floor(w.x / TS), ty = Math.floor(w.y / TS), i = ty * W + tx, out = { addr: addressOf(i) || S.name, near: null, st: null, what: '' };
  const fk = D.facAt[i]; if (fk >= 0) out.what = facName(S.facs[fk]);
  else if (S.road[i]) out.what = T.water[i] ? '橋の上' : S.road[i] === 2 ? '幹線道路' : '道路';
  else if (S.zone[i]) out.what = S.lvl[i] ? ({ 1: '住宅街', 2: 'マンションの前', 3: '商店の前', 4: 'オフィス街', 5: '工場の前', 6: '畑' })[S.zone[i]] : '空き地'; else out.what = T.forest[i] && !S.cleared[i] ? '森の中' : '野原';
  const bn = S.zone[i] && S.lvl[i] ? bldName(i, tx, ty) : null; if (bn) out.what += `（${bn}）`;
  let bd = 1.6; if (D.poi) for (const p of D.poi) { const d = Math.hypot(p.x + 0.5 - w.x / TS, p.y + 0.5 - w.y / TS); if (d < bd) { bd = d; out.near = p; } }
  let sd = 2.2; for (const f of S.facs) if (f.t === 'station') { const d = Math.hypot(f.x + 0.5 - w.x / TS, f.y + 0.5 - w.y / TS); if (d < sd) { sd = d; out.st = f; } }
  return out;
}

/* ---------- 景観（並木・桜並木・アーケード・遊歩道・広場・花壇） ---------- */
function decoGroups() { /* アーケードのまとまりごとに名前を付ける（街が変わったら作り直す） */
  if (R.decoG && R.decoG.ver === D.ver) return R.decoG.list; const seen = new Uint8Array(N), list = [];
  const fount = new Set();
  for (let i0 = 0; i0 < N; i0++) { const k0 = S.deco[i0]; if ((k0 !== 3 && k0 !== 5) || seen[i0]) continue; const q = [i0], cells = []; seen[i0] = 1;
    while (q.length) { const i = q.pop(); cells.push(i); const x = i % W, y = (i / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (S.deco[j] === k0 && !seen[j]) { seen[j] = 1; q.push(j); } } }
    if (k0 === 5) { if (cells.length >= 6) { let sx = 0, sy = 0; for (const c of cells) { sx += c % W; sy += (c / W) | 0; } sx /= cells.length; sy /= cells.length; let best = cells[0], bd = 1e9; for (const c of cells) { const d = Math.hypot(c % W - sx, ((c / W) | 0) - sy); if (d < bd) { bd = d; best = c; } } fount.add(best); } continue; }
    const mid = cells[Math.floor(cells.length / 2)]; list.push({ cells, mid, name: (S.names && S.names['arc' + mid]) || townAt(mid).replace(/[0-9０-９一二三四五六七八九十]+丁目$/, '') + '商店街' }); }
  R.decoG = { ver: D.ver, list, fount }; return list;
}
function drawDeco(g, x0, y0, x1, y1) {
  if (!S.deco) return; const dk = R.dark, z = R.cam.z, segs = [];
  const has = (x, y, k) => x >= 0 && y >= 0 && x < W && y < H && S.deco[y * W + x] === k, rd = (x, y) => x >= 0 && y >= 0 && x < W && y < H && S.road[y * W + x] > 0;
  for (let y = Math.max(0, y0 - 1); y <= Math.min(H - 1, y1 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(W - 1, x1 + 1); x++) {
    const i = y * W + x, k = S.deco[i]; if (!k) continue; const X = x * TS, Y = y * TS, h = hash2(x, y, 51);
    if (k === 5) { g.fillStyle = dk ? '#4a4740' : '#ece5d6'; g.fillRect(X, Y, TS, TS); if (z > 1.4) { g.strokeStyle = dk ? 'rgba(0,0,0,.25)' : 'rgba(150,130,100,.22)'; g.lineWidth = 0.5; g.strokeRect(X + 0.5, Y + 0.5, TS / 2 - 1, TS / 2 - 1); g.strokeRect(X + TS / 2 + 0.5, Y + TS / 2 + 0.5, TS / 2 - 1, TS / 2 - 1); }
      if (decoGroups() && R.decoG.fount.has(i)) { g.fillStyle = '#fff'; g.beginPath(); g.arc(X + 8, Y + 8, 6.5, 0, 7); g.fill(); g.fillStyle = dk ? '#4f8fc0' : '#8cc8f0'; g.beginPath(); g.arc(X + 8, Y + 8, 5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(X + 8, Y + 8, 1.6, 0, 7); g.fill(); } }
    else if (k === 6) { g.fillStyle = dk ? '#2f4a2a' : '#cfe6b6'; g.fillRect(X, Y, TS, TS); const pal = ['#f06292', '#ffca28', '#ba68c8', '#ef5350', '#ffffff', '#ff8a65'];
      for (let q = 0; q < 2; q++) { g.fillStyle = pal[Math.floor(hash2(x * 3 + q, y, 52) * pal.length)]; g.globalAlpha = dk ? 0.7 : 1; g.beginPath(); g.ellipse(X + 4 + hash2(x, y * 3 + q, 53) * 8, Y + 4 + hash2(x * 7 + q, y, 54) * 8, 4.2, 3, h * 3, 0, 7); g.fill(); } g.globalAlpha = 1; }
    else if (k === 4) { let any = false; for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) if (has(x + dx, y + dy, 4)) { segs.push([X + 8, Y + 8, X + 8 + dx * TS, Y + 8 + dy * TS]); any = true; }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (rd(x + dx, y + dy)) segs.push([X + 8, Y + 8, X + 8 + dx * 8, Y + 8 + dy * 8]); if (!any) segs.push([X + 8, Y + 8, X + 8.01, Y + 8]); }
    else if (k === 3) { const horiz = rd(x - 1, y) || rd(x + 1, y); g.fillStyle = dk ? 'rgba(160,110,60,.55)' : 'rgba(246,196,120,.82)'; g.fillRect(X, Y, TS, TS); g.fillStyle = dk ? 'rgba(220,160,90,.4)' : 'rgba(225,120,70,.55)';
      for (let q = 0; q < 4; q++) horiz ? g.fillRect(X + q * 4 + 1, Y + 1, 1.6, TS - 2) : g.fillRect(X + 1, Y + q * 4 + 1, TS - 2, 1.6); }
    else if (k === 1 || k === 2) { const sak = k === 2, c1 = sak ? (dk ? '#a0607a' : '#f5b3c8') : (dk ? '#2f5a2c' : '#6aaa55'), c2 = sak ? (dk ? '#7a4a5e' : '#ec97b2') : (dk ? '#264a24' : '#4f9244');
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (rd(x + dx, y + dy)) continue; for (const t of [(dx + dy > 0) === ((x + y) % 2 === 0) ? 0.3 : 0.7]) { const px = dx ? X + (dx > 0 ? TS - 1.5 : 1.5) : X + t * TS, py = dy ? Y + (dy > 0 ? TS - 1.5 : 1.5) : Y + t * TS;
        g.fillStyle = c2; g.beginPath(); g.arc(px + 0.8, py + 0.8, 3.6, 0, 7); g.fill(); g.fillStyle = c1; g.beginPath(); g.arc(px, py, 3.4, 0, 7); g.fill(); } } }
  }
  if (segs.length) { g.lineCap = 'round'; for (const [w, c] of [[7, dk ? '#5c5140' : '#d4bf98'], [5, dk ? '#7a6b52' : '#f4e8cf']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (const s of segs) { g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); } g.stroke(); } g.lineCap = 'butt'; }
  if (z >= 0.9) for (const a of decoGroups()) { if (a.cells.length < 2) continue; const x = a.mid % W, y = (a.mid / W) | 0; if (x < x0 - 3 || x > x1 + 3 || y < y0 - 3 || y > y1 + 3) continue;
    const fs = 12 / z; g.font = `700 ${fs}px "BIZ UDPGothic",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3 / z; g.strokeStyle = dk ? '#1b1b1b' : '#fff'; g.strokeText(a.name, x * TS + 8, y * TS + 8); g.fillStyle = dk ? '#ffcf8a' : '#b3541e'; g.fillText(a.name, x * TS + 8, y * TS + 8); }
}
