'use strict';
/* ---------- 季節・天気・まちのできごと ----------
   季節：3〜5月 春、6〜8月 夏、9〜11月 秋、12〜2月 冬。桜は3〜4月だけ咲き、秋は紅葉、冬は雪が積もる。
   天気：月ごとに地図番号から決まる（友達と同じ番号なら同じ天気）。梅雨の6月は雨が多く、1〜2月は雪が多い。
   できごと：引っ越し・お店の開店・季節のお祭り。遊びは止めず、地図の吹き出しと「まちの声」に流れる。 */

function seasonOf(m) { const mo = (m ?? S.month) % 12 + 1; return mo >= 3 && mo <= 5 ? 'spring' : mo >= 6 && mo <= 8 ? 'summer' : mo >= 9 && mo <= 11 ? 'autumn' : 'winter'; }
const WEATHER = { sun: { ic: '☀️', n: '晴れ' }, cloud: { ic: '☁️', n: 'くもり' }, rain: { ic: '☔', n: '雨' }, snow: { ic: '❄️', n: '雪' } };
function weatherOf(m) {
  m = m ?? S.month; const mo = m % 12 + 1, r = monthRng((S.seed || 1) * 31 + 7, m)();
  const pr = mo === 6 ? 0.7 : mo === 9 ? 0.4 : mo === 7 || mo === 8 ? 0.25 : 0.25, ps = mo === 1 || mo === 2 ? 0.5 : mo === 12 ? 0.3 : 0;
  if (r < ps) return 'snow'; if (r < ps + pr) return 'rain'; if (r < ps + pr + 0.2) return 'cloud'; return 'sun';
}
/* 雪が積もっているか（1〜2月はたいてい、12月は雪の月だけ） */
function snowCover(m) { m = m ?? S.month; const mo = m % 12 + 1; return mo === 1 || mo === 2 || weatherOf(m) === 'snow'; }

/* 木の色：[明るい色, 影の色]。kind：'tree'（ふつうの木）/ 'sakura' */
function treeCols(kind, dk) {
  const mo = S.month % 12 + 1, se = seasonOf();
  if (kind === 'sakura' && (mo === 3 || mo === 4)) return dk ? ['#a0607a', '#7a4a5e'] : ['#f5b3c8', '#ec97b2'];
  if (se === 'autumn' && mo >= 10) return kind === 'sakura' ? (dk ? ['#8a4a34', '#6a3826'] : ['#e08a5a', '#c96a40']) : dk ? ['#8a6a2a', '#6a4e1e'] : ['#e8b04a', '#d08a34'];
  if (se === 'winter') return snowCover() ? (dk ? ['#8a9096', '#6a7076'] : ['#eef2f4', '#cfd6da']) : dk ? ['#5a4a3c', '#46382c'] : ['#b9a88f', '#9c8a70'];
  if (kind === 'sakura' && mo === 5) return dk ? ['#3a6a34', '#2c5428'] : ['#86c06a', '#6aa855'];
  return dk ? ['#2f5a2c', '#264a24'] : se === 'summer' ? ['#5a9e48', '#45853a'] : ['#7ab860', '#5f9e4c'];
}

/* 地図：季節の地面（紅葉した森・雪） */
function drawSeasonGround(g) {
  const se = seasonOf(), mo = S.month % 12 + 1, snow = se === 'winter' && snowCover(), aut = se === 'autumn' && mo >= 10;
  if (!snow && !aut) return; const key = (snow ? 's' : 'a') + D.ver + (R.dark ? 'd' : 'l');
  if (R.seasonKey !== key) { R.seasonKey = key; if (!R.sc) { R.sc = document.createElement('canvas'); R.sc.width = W; R.sc.height = H; }
    const sg = R.sc.getContext('2d'), img = sg.createImageData(W, H);
    for (let i = 0; i < N; i++) { if (T.water[i]) continue; const forest = T.forest[i] && !S.cleared[i] && !S.zone[i] && !S.road[i] && D.facAt[i] < 0;
      if (snow) { img.data[i * 4] = 250; img.data[i * 4 + 1] = 252; img.data[i * 4 + 2] = 255; img.data[i * 4 + 3] = R.dark ? 60 : forest ? 175 : 150; }
      else if (forest) { const h = hash2(i % W, (i / W) | 0, 71); img.data[i * 4] = h < 0.5 ? 226 : 214; img.data[i * 4 + 1] = h < 0.5 ? 150 : 110; img.data[i * 4 + 2] = 50; img.data[i * 4 + 3] = R.dark ? 70 : 120; } }
    sg.putImageData(img, 0, 0); }
  const z = R.cam.z * R.dpr; g.imageSmoothingEnabled = true; g.filter = `blur(${Math.max(1, 4 * z)}px)`; g.drawImage(R.sc, 0, 0, W * TS, H * TS); g.filter = 'none';
}

/* 地図・目線の上に降る雨と雪（画面座標）。動いている間は描き直しを続ける */
function drawWeatherFx(g, w, h, now, scale = 1) {
  const wt = weatherOf(); if (wt !== 'rain' && wt !== 'snow') return false; if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const t = now / 1000;
  if (wt === 'rain') { g.fillStyle = R.dark ? 'rgba(20,30,50,.12)' : 'rgba(70,90,120,.10)'; g.fillRect(0, 0, w, h);
    g.strokeStyle = R.dark ? 'rgba(170,190,220,.45)' : 'rgba(110,130,160,.45)'; g.lineWidth = 1.1 * scale; g.beginPath();
    const n = Math.round(w * h / 9000); for (let k = 0; k < n; k++) { const sx = (hash2(k, 1, 81) * w + t * 90 * scale) % w, sy = (hash2(k, 2, 82) * h + t * (700 + hash2(k, 3, 83) * 300) * scale) % h; g.moveTo(sx, sy); g.lineTo(sx - 3 * scale, sy + 14 * scale); } g.stroke(); }
  else { g.fillStyle = 'rgba(255,255,255,.88)';
    const n = Math.round(w * h / 7000); for (let k = 0; k < n; k++) { const sp = 30 + hash2(k, 3, 83) * 40, sx = (hash2(k, 1, 81) * w + Math.sin(t * 1.3 + k) * 14 * scale + w) % w, sy = (hash2(k, 2, 82) * h + t * sp * scale) % h, r = (1.2 + hash2(k, 4, 84) * 1.8) * scale; g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill(); } }
  return true;
}

/* ---------- まちのできごと ---------- */
const FEST = {
  sakura: { mo: 4, ic: '🌸', n: '桜まつり' }, hanabi: { mo: 8, ic: '🎆', n: '花火大会' }, aki: { mo: 10, ic: '🏮', n: '秋まつり' },
  shotengai: { mo: 11, ic: '🛍️', n: '商店街まつり' }, illumi: { mo: 12, ic: '✨', n: 'イルミネーション' },
};
function festSpot(k) { /* お祭りの会場：桜並木・川や海に近い公園・商店街・広場・役場の前 */
  const dg = S.deco ? decoGroups() : [], fac = t => S.facs.find(f => f.t === t && f.conn), ctr = f => (f.y + 1) * W + f.x + 1;
  if (k === 'sakura') { const i = S.deco.findIndex(v => v === 2); if (i >= 0) return i; const p = fac('bigpark') || fac('park'); return p ? ctr(p) : -1; }
  if (k === 'hanabi') { let best = -1, bd = 1e9; const h = fac('cityhall'); if (!h) return -1; for (let i = 0; i < N; i++) if (T.water[i] && S.road[i] === 0) { const d = Math.hypot(i % W - h.x, ((i / W) | 0) - h.y); if (d < bd) { bd = d; best = i; } } return bd < 30 ? best : ctr(h); }
  if (k === 'shotengai') return dg.length ? dg[0].mid : -1;
  if (k === 'illumi') { const pl = S.deco.findIndex(v => v === 5); if (pl >= 0) return pl; if (dg.length) return dg[0].mid; const st = fac('station'); return st ? ctr(st) : -1; }
  const p = D.poi && D.poi.find(q => q.type === 'shrine' || q.type === 'temple'); if (p) return p.y * W + p.x; const h = fac('cityhall'); return h ? ctr(h) : -1;
}
function happen(t, i, ic) { if (typeof pushVoice === 'function') pushVoice({ who: `${ic} まちのできごと`, t, i, mood: '+' }); }
function lifeTick() {
  if (!S || S.gen || S.tut >= 0 || D.tot.pop < 30) return;
  const mo = S.month % 12 + 1, rr = monthRng((S.seed || 1) * 13 + 5, S.month);
  /* お祭り：月が変わったら始まり、その月のあいだ続く */
  if (S.fest && S.fest.until <= S.month) S.fest = null;
  for (const k in FEST) { const F = FEST[k]; if (F.mo !== mo || S.fest) continue;
    if (k === 'shotengai' && !(S.deco && S.deco.some(v => v === 3))) continue; if (k === 'aki' && S.deco && S.deco.some(v => v === 3)) continue;
    if (k === 'illumi' && D.tot.pop < 1500) continue; if (D.tot.pop < 300) continue;
    const i = festSpot(k); if (i < 0) continue; S.festN = S.festN || {}; S.festN[k] = (S.festN[k] || 0) + 1;
    const name = k === 'shotengai' ? decoGroups()[0].name.replace(/商店街$/, '') + '商店街まつり' : `${S.name.replace(/(町|村|市)$/, '')}${F.n}`; /* 「〜商店街商店街まつり」にならないように */
    S.fest = { k, i, name, ic: F.ic, n: S.festN[k], until: S.month + 1 };
    happen(`${S.festN[k] === 1 ? '第1回' : `第${S.festN[k]}回`} ${name}が開かれています！`, i, F.ic); if (S.festN[k] === 1) chron(`第1回 ${name}`); break; }
  /* 引っ越し：今月できた家から */
  if (rr() < 0.45) { const c = []; for (let k = 0; k < 300 && c.length < 4; k++) { const i = (rr() * N) | 0; if ((S.zone[i] === 1 || S.zone[i] === 2) && S.lvl[i] && S.born[i] >= S.month - 2) c.push(i); }
    if (c.length) { const i = c[(rr() * c.length) | 0], sur = BLD.sur[(rr() * BLD.sur.length) | 0], fam = ['さん一家（4人）', 'さん夫婦', 'さん（ひとり暮らし）', 'さん一家（3人）', 'さん一家（5人・犬1匹）'][(rr() * 5) | 0];
      happen(`${sur}${fam}が ${addressOf(i).replace(S.name + ' ', '')} に引っ越してきました`, i, '🏠'); } }
  /* 開店：新しくできたお店 */
  if (D.poi) { const seen = S.poiSeen || (S.poiSeen = D.poi.map(p => p.key)), set = new Set(seen), fresh = D.poi.filter(p => !set.has(p.key));
    const nm = S.poiNames || (S.poiNames = D.poi.map(p => p.name)), nset = new Set(nm); for (const p of fresh) S.poiSeen.push(p.key); if (S.poiSeen.length > 3000) S.poiSeen.splice(0, S.poiSeen.length - 3000);
    const nw = fresh.filter(p => !nset.has(p.name)); /* 同じ名前のお店は1度だけ知らせる */ for (const p of nw) nm.push(p.name); if (nm.length > 2000) nm.splice(0, nm.length - 2000);
    if (nw.length && S.month > 3) { const p = nw[0]; happen(`${p.name}が ${addressOf(p.y * W + p.x).replace(S.name + ' ', '')} にオープン！`, p.y * W + p.x, '🎉'); }
  }
}

/* 地図にお祭りの飾り（花火・ちょうちん・光）を描く。動きがあれば true */
function drawFest(g, now) {
  const f = S.fest; if (!f || f.i < 0) return false; const cam = R.cam, x = ((f.i % W) + 0.5) * TS, y = (((f.i / W) | 0) + 0.5) * TS;
  const sx = (x - cam.x) * cam.z, sy = (y - cam.y) * cam.z; if (sx < -200 || sy < -200 || sx > R.vw + 200 || sy > R.vh + 200) return false;
  const t = now / 1000, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (f.k === 'hanabi' && R.night && !reduce) { for (let b = 0; b < 3; b++) { const ph = (t * 0.5 + b / 3) % 1, cx = sx + (hash2(b, Math.floor(t * 0.5 + b / 3), 91) - 0.5) * 160, cy = sy - 70 - hash2(b, Math.floor(t * 0.5 + b / 3), 92) * 60, r = 8 + ph * 46, col = ['#ffcf4a', '#ff6b8a', '#7ad0ff'][b];
      g.globalAlpha = 1 - ph; g.strokeStyle = col; g.lineWidth = 2; for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.stroke(); } } g.globalAlpha = 1; }
  if (f.k === 'illumi' || f.k === 'aki' || f.k === 'shotengai' || (f.k === 'hanabi' && !R.night)) { for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, rx = sx + Math.cos(a) * 26, ry = sy + Math.sin(a) * 14, on = reduce || Math.sin(t * 3 + k) > -0.3;
      g.fillStyle = f.k === 'illumi' ? (on ? ['#ffe27a', '#9ad8ff', '#ffffff'][k % 3] : 'rgba(255,255,255,.2)') : (on ? '#ff7043' : '#c0583a'); g.beginPath(); g.arc(rx, ry, f.k === 'illumi' ? 2.6 : 3.6, 0, 7); g.fill(); } }
  const txt = `${f.ic} ${f.name}`; g.font = '700 13px "BIZ UDPGothic",sans-serif'; const tw = g.measureText(txt).width + 18;
  g.fillStyle = R.dark ? 'rgba(40,30,20,.92)' : 'rgba(255,248,235,.95)'; g.strokeStyle = '#e0833a'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(sx - tw / 2, sy + 18, tw, 24, 12); g.fill(); g.stroke();
  g.fillStyle = R.dark ? '#ffd9a8' : '#8a4a12'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, sx, sy + 30.5);
  return !reduce;
}
