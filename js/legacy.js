'use strict';
/* ---------- 「街を引き継ぐ」モード ----------
   課題を抱えた街を自動でつくり、住民・商工会・県からの依頼を期限つきで順にこなす。
   地形番号が同じなら、ほぼ同じ街になる（建物の育ち方に少しだけ乱数が入る）。 */

const LEGACY_TYPES = [
  { k: 'oldtown', n: '宿場町の名残', d: '旧街道沿いに古い町並みが続く町です。道は細く、下水も鉄道もありません。', ok: () => true,
    core: 34, blocks: 2, reqs: ['sewage', 'bypass', 'fire', 'station', 'michi', 'grow20', 'park3'] },
  { k: 'sprawl', n: '膨らみすぎた郊外', d: '大都市・東郷市へ通う人の家が一気に広がった街です。仕事が少なく、バスも学校も足りません。', ok: () => true,
    core: 10, blocks: 5, reqs: ['bus2', 'jobs', 'school', 'station', 'park3', 'hospital'] },
  { k: 'port', n: 'さびれた港町', d: '工場が去り、空き地が目立つ港町です。海に近い低い土地に家が並び、高潮が心配です。', ok: () => T.water.some(v => v === 2),
    core: 20, blocks: 2, reqs: ['levee', 'indjobs', 'hospital', 'michi', 'water', 'grow10', 'bus2'] },
  { k: 'river', n: '水害に悩む川沿いの町', d: '川の両岸に広がった町です。堤防がなく、川を渡る橋も1本だけです。', ok: () => T.riverPath.length > 40,
    core: 20, blocks: 2, reqs: ['levee', 'bridge2', 'waterworks', 'school', 'station', 'bus2'] },
];

const nfmt = v => Math.round(v).toLocaleString('ja-JP');
const facOn = t => S.facs.some(f => f.t === t && f.conn);
const builtFlood = () => { let n = 0; for (let i = 0; i < N; i++) if (S.lvl[i] && floodEff(i) > 0.4) n++; return n; };
function riverCrossings() { const seen = new Uint8Array(N); let c = 0;
  for (let i = 0; i < N; i++) { if (seen[i] || !S.road[i] || T.water[i] !== 1) continue; c++; const q = [i]; seen[i] = 1;
    while (q.length) { const j = q.pop(), x = j % W, y = (j / W) | 0; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const k = ny * W + nx; if (!seen[k] && S.road[k] && T.water[k] === 1) { seen[k] = 1; q.push(k); } } } }
  return c; }
const base = () => S.req.base;
const at = () => S.req.at || S.req.base; // 依頼が届いた時点の人口・工業の雇用（そこから増やす）
const snapAt = () => ({ pop: D.tot.pop, ji: Math.round(Math.max(D.tot.ji, D.mktI || 0)) });

// 依頼：from（だれから）・t（題）・b（本文）・m（期限の月数）・pay（補助金・万円）・tool（ガイドで選ぶ道具）・ok（達成条件）・p（進み具合）
const REQS = {
  sewage: { from: '川沿いの町内会', t: '下水処理場をつくる', b: '生活排水がそのまま川に流れて、夏になるとにおいます。下水処理場をつくってください。', m: 48, pay: 150000, tool: 'sewage', tip: 'watersheds', ok: () => facOn('sewage'), p: () => facOn('sewage') ? '完成' : '未着手' },
  bypass: { from: '商工会', t: '旧街道の渋滞をなくす', b: '旧街道に車が集中して、お店の前がいつも渋滞しています。幹線道路で別のルートをつくってください。', m: 48, pay: 100000, tool: 'avenue', tip: 'bpr',
    ok: () => S.road.filter(v => v === 2).length >= 25, p: () => `幹線道路 ${S.road.filter(v => v === 2).length} ／ 25マス` },
  fire: { from: '消防団', t: '消防署を建てる', b: '古い木造の家が密集していて、火事が起きると広がります。消防署を建ててください。', m: 36, pay: 50000, tool: 'fire', tip: 'fire', ok: () => facOn('fire'), p: () => facOn('fire') ? '完成' : '未着手' },
  station: { from: '県の交通政策課', t: '鉄道を通して駅をつくる', b: '車がないと暮らせない状態を変えたいと考えています。隣町までの線路と駅をつくってください。', m: 72, pay: 200000, tool: 'rail', tip: 'tod', ok: () => facOn('station'), p: () => S.rail.some(v => v) ? (S.facs.some(f => f.t === 'station') ? '駅を隣町か他の駅とつなぐ' : '線路あり・駅がまだ') : '未着手' },
  michi: { from: '観光協会', t: '道の駅をつくる', b: '通り過ぎる車に寄ってもらえる場所がありません。幹線沿いに道の駅をつくってください。', m: 48, pay: 60000, tool: 'michinoeki', tip: 'michinoeki', ok: () => facOn('michinoeki'), p: () => facOn('michinoeki') ? '完成' : '未着手' },
  grow20: { from: '議会', t: '人口を2割増やす', b: '若い世代が出て行き、人口が減りそうです。住みたくなる街にして、人口を2割増やしてください。', m: 96, pay: 150000, tool: 'z1', tip: 'tiebout', ok: () => D.tot.pop >= at().pop * 1.2, p: () => `人口 ${nfmt(D.tot.pop)} ／ ${nfmt(Math.round(at().pop * 1.2))}人` },
  grow10: { from: '議会', t: '人口を1割増やす', b: '人口が減り続けています。流れを変えて、人口を1割増やしてください。', m: 96, pay: 150000, tool: 'z1', tip: 'economicbase', ok: () => D.tot.pop >= at().pop * 1.1, p: () => `人口 ${nfmt(D.tot.pop)} ／ ${nfmt(Math.round(at().pop * 1.1))}人` },
  park3: { from: '子育て世代の会', t: '公園を3つ以上にする', b: '子どもが安心して遊べる場所が足りません。公園を増やしてください。', m: 36, pay: 30000, tool: 'park', tip: 'parks', ok: () => S.facs.filter(f => (f.t === 'park' || f.t === 'bigpark') && f.conn).length >= 3, p: () => `公園 ${S.facs.filter(f => (f.t === 'park' || f.t === 'bigpark') && f.conn).length} ／ 3` },
  garbage: { from: '住民', t: 'ごみ処理を確保する', b: 'ごみの収集が追いつかず、集積所があふれています。清掃工場をつくるか、近くの市と協定を結んでください。', m: 24, pay: 50000, tool: 'garbage', tip: 'wide', ok: () => !D.util.wasteShort && !D.util.wasteSoon, p: () => `処理できる割合 ${Math.round(D.util.wasteRatio * 100)}%` },
  bus2: { from: '高齢者クラブ', t: 'バス路線を2本以上にする', b: '免許を返したら、買い物にも病院にも行けません。バスを走らせてください。', m: 36, pay: 40000, tool: 'bus', tip: 'bus', ok: () => (S.bus || []).length >= 2, p: () => `バス ${(S.bus || []).length} ／ 2路線` },
  jobs: { from: '商工会', t: '失業率を8%未満にする', b: '街の中に働く場所がほとんどありません。仕事を増やして、失業を減らしてください。', m: 72, pay: 120000, tool: 'z5', tip: 'unemp', ok: () => D.flow.unempRate < 0.08, p: () => `失業率 ${Math.round(D.flow.unempRate * 1000) / 10}%` },
  school: { from: 'PTA', t: '学校に通いやすくする', b: '学校が遠くて、子どもが長い距離を歩いています。住民の8割が学校の範囲に入るようにしてください。', m: 48, pay: 80000, tool: 'school', tip: 'tiebout', ok: () => avgCovOverPop('school') >= 0.8, p: () => `学校の範囲 ${Math.round(avgCovOverPop('school') * 100)}% ／ 80%` },
  hospital: { from: '医師会', t: '病院を建てる', b: '救急車が隣の市まで走っています。街の中に病院をつくってください。', m: 60, pay: 100000, tool: 'hospital', tip: 'christaller', ok: () => facOn('hospital'), p: () => facOn('hospital') ? '完成' : '未着手' },
  levee: { from: '自主防災会', t: '浸水しやすい家を半分にする', b: '大雨や高潮のたびに床下まで水が来ます。堤防をつくるか、危ない土地から移ってもらうなどして、浸水しやすい家を半分にしてください。', m: 60, pay: 120000, tool: 'levee', tip: 'levee',
    ok: () => S.levee.filter(v => v).length >= 6 && builtFlood() <= Math.max(5, base().flood * 0.5), p: () => `浸水しやすい建物 ${builtFlood()} ／ 目標 ${Math.max(5, Math.round(base().flood * 0.5))}以下` },
  indjobs: { from: '港の組合', t: '工業の雇用を300人増やす', b: '工場が閉まって、港のまわりが空き地だらけです。工場や物流の仕事を呼び戻してください。', m: 72, pay: 120000, tool: 'z5', tip: 'weber', ok: () => D.tot.ji >= at().ji + 300, p: () => `工業の雇用 ${nfmt(D.tot.ji)} ／ ${nfmt(at().ji + 300)}人` },
  water: { from: '水道課', t: '水に2割の余裕をつくる', b: '夏になると水が足りなくなりそうです。浄水場か井戸を増やして、2割の余裕をつくってください。', m: 36, pay: 50000, tool: 'waterworks', tip: 'watersheds', ok: () => D.util.water >= D.util.waterDem * 1.2, p: () => `供給 ${nfmt(D.util.water)} ／ 必要 ${nfmt(Math.round(D.util.waterDem * 1.2))}人分` },
  bridge2: { from: '対岸の町内会', t: '川に2本目の橋をかける', b: '橋が1本しかなく、朝はいつも渋滞。事故があると向こう岸に行けなくなります。', m: 48, pay: 80000, tool: 'road', tip: 'bpr', ok: () => riverCrossings() >= 2, p: () => `橋 ${riverCrossings()} ／ 2本` },
  waterworks: { from: '水道課', t: '浄水場をつくる', b: '井戸の水位が下がっています。川から取る浄水場をつくってください。', m: 48, pay: 80000, tool: 'waterworks', tip: 'watersheds', ok: () => facOn('waterworks'), p: () => facOn('waterworks') ? '完成' : '未着手' },
};

// 同じ番号なら同じ街になる乱数
function prng(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function genLegacy(seed, name, diff, want, size) {
  const SZ = { s: 0.45, m: 1, l: 1.9 }[size] || 1; /* 街の大きさ（自由につくる） */
  newState(seed, name, undefined, diff, 'free');
  const rr = prng(seed * 7 + 13), ri = (a, b) => a + Math.floor(rr() * (b - a + 1));
  const types = LEGACY_TYPES.filter(t => t.ok()), L0 = types[Math.floor(rr() * types.length)], L = (want && LEGACY_TYPES.find(t => t.k === want && t.ok())) || L0; /* 選んだ雰囲気（その地形で無理なら地図番号まかせ） */
  const hooks = {}; for (const k of ['tip', 'toast', 'event', 'gameover', 'year']) { hooks[k] = HOOK[k]; HOOK[k] = () => { }; }
  S.funds = 1e9; S.gen = 1; S.tut = 0; S.month = 0;
  try {
    // 1. 役場：型ごとに好む場所が違う（川沿い・海沿い・中心）
    let best = null, bs = -1e9;
    for (let y = 10; y < H - 10; y += 1) for (let x = 14; x < W - 14; x += 1) {
      if (!checkFac('cityhall', x, y).ok) continue; const i = y * W + x;
      let sc = -T.slopeP[i] * 0.3 - Math.hypot(x - W / 2, y - H / 2) * 0.05 + rr() * 0.6;
      if (L.k === 'river') sc += -Math.abs(T.dRiver[i] - 4) * 0.6; else if (L.k === 'port') sc += -Math.abs(T.dSea[i] - 6) * 0.5; else sc += -T.flood[i] * 6;
      if (sc > bs) { bs = sc; best = [x, y]; } }
    if (!best) best = [W / 2 | 0, H / 2 | 0];
    const [hx, hy] = best; placeFac('cityhall', hx, hy);
    const road = (tool, x0, y0, x1, y1, straight) => { const pl = planPath(tool, x0, y0, x1, y1, straight); if (pl && pl.ok !== false && pl.cells.length) { applyPath(tool, pl); return true; } return false; };
    // 2. 旧街道：役場から近い隣町2つへ（郊外型は東郷市へ幹線道路）
    const ends = S.neighbors.filter(n => n.stub).map(n => ({ n, s: n.stub[n.stub.length - 1] })).map(o => ({ ...o, d: Math.hypot(o.s % W - hx, ((o.s / W) | 0) - hy) })).sort((a, b) => a.d - b.d);
    const kaido = [];
    const pick = [ends.find(o => o.n.id === 'togo'), ...ends.filter(o => o.n.id !== 'togo').slice(0, 1)].filter(Boolean); // 大都市への道は必ずある
    pick.forEach((o, k) => { const tool = L.k === 'sprawl' && o.n.id === 'togo' ? 'avenue' : 'road'; if (road(tool, hx + 2, hy + 1, o.s % W, (o.s / W) | 0)) kaido.push(o.n.id); });
    if (L.k === 'sprawl' && !kaido.includes('togo')) { const tg = S.neighbors.find(n => n.id === 'togo'); if (tg && tg.stub) { const s = tg.stub[tg.stub.length - 1]; road('avenue', hx + 2, hy + 1, s % W, (s / W) | 0); } }
    S.month = 0; rebuildNetwork();
    // 3. 古い中心部：街道から短い路地を枝分かれさせる
    const nearHall = r => { const a = []; for (let y = hy - r; y <= hy + r; y++) for (let x = hx - r; x <= hx + r; x++) { if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; if (S.road[y * W + x] && Math.hypot(x - hx, y - hy) <= r) a.push([x, y]); } return a; };
    const branch = (pts, n, len0, len1) => { for (let k = 0, tries = 0; k < n && tries < n * 8; tries++) {
      const [x, y] = pts()[Math.floor(rr() * pts().length)] || [hx + 2, hy + 1]; const [dx, dy] = DIRS[ri(0, 3)], L2 = ri(len0, len1);
      const x1 = x + dx * L2, y1 = y + dy * L2; if (x1 < 2 || y1 < 2 || x1 >= W - 2 || y1 >= H - 2) continue;
      const pl = planPath('road', x, y, x1, y1, true); if (!pl.ok) continue;
      // 既存の道路とぴったり並ぶ道は作らない（太い帯になるのを防ぐ）
      let side = 0; for (const [cx, cy] of pl.cells.slice(1, -1)) { const px = -dy, py = dx; if (S.road[(cy + py) * W + cx + px] || S.road[(cy - py) * W + cx - px]) side++; }
      if (side > 1 || pl.cells.slice(1).some(([cx, cy]) => T.slopeP[cy * W + cx] > 14)) continue;
      applyPath('road', pl); k++; } };
    branch(() => nearHall(SZ > 1 ? 12 : 9), Math.round(L.core * SZ), 3, 7);
    branch(() => nearHall(SZ > 1 ? 20 : 14), Math.round(L.core * 0.4 * SZ), 4, 8);
    rebuildNetwork();
    // 4. 区画：古い中心部（住宅と、街道沿いの商店）
    const kaidoSet = new Set(); for (let i = 0; i < N; i++) if (S.road[i] && Math.hypot(i % W - hx, ((i / W) | 0) - hy) <= 7) kaidoSet.add(i);
    const zoneTile = (z, i) => { if (S.zone[i] || S.road[i] || S.rail[i] || T.water[i] || D.facAt[i] >= 0 || T.slopeP[i] > 15) return; S.zone[i] = z; S.lvl[i] = 0; S.cleared[i] = 1; };
    const zoneAround = (r0, pick) => { for (let i = 0; i < N; i++) { if (!S.road[i]) continue; const x = i % W, y = (i / W) | 0; const d = Math.hypot(x - hx, y - hy); if (d > r0) continue;
      for (let yy = y - 2; yy <= y + 2; yy++) for (let xx = x - 2; xx <= x + 2; xx++) { if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; const z = pick(j, d); if (z) zoneTile(z, j); } } };
    zoneAround(SZ < 1 ? 11 : SZ > 1 ? 22 : 16, (j, d) => (d <= 8 && [...DIRS].some(([dx, dy]) => kaidoSet.has(j + dy * W + dx))) ? 3 : (L.k === 'port' && T.dSea[j] <= 4 && d > 6) ? 5 : 1);
    const era = (m, from, to) => { for (let i = 0; i < N; i++) if (S.zone[i] && !S.born[i]) S.born[i] = m; };
    era(1);
    // 5. 高度成長期以降：郊外の住宅団地（碁盤の目）・工業地
    S.month = 200;
    const flatOK = (x, y, w, h) => { let bad = 0; for (let yy = y; yy <= y + h; yy++) for (let xx = x; xx <= x + w; xx++) { if (xx < 2 || yy < 2 || xx >= W - 2 || yy >= H - 2) return false; const i = yy * W + xx; if (T.water[i] || S.road[i] || D.facAt[i] >= 0 || S.zone[i]) bad += 3; else if (T.slopeP[i] > 10) bad++; else if (L.k !== 'river' && L.k !== 'port' && T.flood[i] > 0.5) bad++; } return bad < (w + 1) * (h + 1) * 0.08; };
    let made = 0;
    for (let tries = 0; tries < 600 && made < Math.round(L.blocks * SZ); tries++) {
      const ang = rr() * 6.283, dist = ri(14, SZ > 1 ? 40 : 30), w = ri(10, 16), h = ri(7, 11), x0 = Math.round(hx + Math.cos(ang) * dist - w / 2), y0 = Math.round(hy + Math.sin(ang) * dist * 0.75 - h / 2);
      if (!flatOK(x0, y0, w, h)) continue;
      for (let yy = y0; yy <= y0 + h; yy += 4) road('road', x0, yy, x0 + w, yy, true);
      for (let xx = x0; xx <= x0 + w; xx += 6) road('road', xx, y0, xx, y0 + h, true);
      // 一番近い既存の道路へつなぐ
      let bd = 1e9, bp = null; for (let i = 0; i < N; i++) { if (!S.road[i]) continue; const x = i % W, y = (i / W) | 0; if (x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h) continue; const d = Math.hypot(x - (x0 + w / 2), y - (y0 + h / 2)); if (d < bd) { bd = d; bp = [x, y]; } }
      if (bp) { const cx = bp[0] < x0 ? x0 : bp[0] > x0 + w ? x0 + w : bp[0], cy = bp[1] < y0 ? y0 : bp[1] > y0 + h ? y0 + h : bp[1]; road(L.k === 'sprawl' && made === 0 ? 'avenue' : 'road', bp[0], bp[1], cx, cy); }
      const big = L.k === 'sprawl' || L.k === 'river' ? made === 1 : false;
      for (let yy = y0; yy <= y0 + h; yy++) for (let xx = x0; xx <= x0 + w; xx++) zoneTile(big ? 2 : L.k === 'port' && made === 0 ? 5 : 1, yy * W + xx);
      made++; }
    if (L.k === 'sprawl') { let k = 0; for (let i = 0; i < N && k < 26; i++) if (S.road[i] === 2) { const x = i % W, y = (i / W) | 0; if (Math.hypot(x - hx, y - hy) > 18) continue; for (const [dx, dy] of DIRS) { const j = (y + dy) * W + x + dx; if (j >= 0 && j < N && !S.zone[j]) { zoneTile(3, j); k++; } } } }
    // 働く場所：街道の出口寄りに工業地（港町は海沿い）、外側の肥えた土地に農地
    if (L.k !== 'sprawl') { let k = 0; const lim = Math.round((L.k === 'port' ? 70 : 40) * SZ);
      for (let i = 0; i < N && k < lim; i++) { if (!S.road[i]) continue; const x = i % W, y = (i / W) | 0, d = Math.hypot(x - hx, y - hy); if (d < 9 || d > 18) continue; if (L.k === 'port' ? T.dSea[i] > 6 : !kaido.length) continue;
        for (let yy = y - 2; yy <= y + 2; yy++) for (let xx = x - 2; xx <= x + 2; xx++) { if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue; const j = yy * W + xx; if (!S.zone[j]) { zoneTile(5, j); if (S.zone[j]) k++; } } } }
    if (L.k === 'oldtown' || L.k === 'river') { let k = 0;
      for (let i = 0; i < N && k < 110 * SZ; i++) { if (!S.road[i]) continue; const x = i % W, y = (i / W) | 0, d = Math.hypot(x - hx, y - hy); if (d < 15 || d > 32) continue;
        for (let yy = y - 4; yy <= y + 4; yy++) for (let xx = x - 4; xx <= x + 4; xx++) { if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue; const j = yy * W + xx; if (!S.zone[j] && T.fert[j] > 0.45 && T.slopeP[j] < 8) { zoneTile(6, j); if (S.zone[j]) k++; } } } }
    era(100);
    // 6. 公共施設：役場の近くに最低限。型ごとに「足りないもの」を残す
    rebuildNetwork();
    const near = (type, cx, cy, r0 = 3, r1 = 22) => { for (let r = r0; r <= r1; r++) for (let k = 0; k < 40; k++) { const a = rr() * 6.283, x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
      if (!checkFac(type, x, y).ok) continue; const d = FDEF[type]; let ok = false; for (let yy = y - 2; yy < y + d.h + 2 && !ok; yy++) for (let xx = x - 2; xx < x + d.w + 2; xx++) if (xx >= 0 && yy >= 0 && xx < W && yy < H && S.road[yy * W + xx] && D.accDist[yy * W + xx] === 0) { ok = true; break; }
      if (ok && !placeFac(type, x, y)) return true; } return false; };
    if (L.k === 'port') { /* 港町：海辺に港（港湾）を置いて、道路でつなぐ */
      let best = null, bd = 1e9; for (let y = 2; y < H - 4; y++) for (let x = 2; x < W - 4; x++) { const d = Math.hypot(x + 1 - hx, y + 1 - hy); if (d < 6 || d > 34 || d >= bd) continue; if (checkFac('port', x, y).ok) { best = [x, y]; bd = d; } }
      if (best && !placeFac('port', best[0], best[1])) { rebuildNetwork(); const [px, py] = best; let tgt = null, td = 1e9;
        for (let i = 0; i < N; i++) { if (!S.road[i] || D.accDist[i] !== 0) continue; const d = Math.hypot(i % W - px - 1, ((i / W) | 0) - py - 1); if (d < td) { td = d; tgt = i; } }
        let st = null; for (const [ox, oy] of [[1, -1], [1, 3], [-1, 1], [3, 1], [0, -1], [2, -1], [0, 3], [2, 3]]) { const x = px + ox, y = py + oy; if (x >= 0 && y >= 0 && x < W && y < H && pathTileCost('road', y * W + x) !== null && !T.water[y * W + x]) { st = [x, y]; break; } }
        if (tgt != null && st) { const pl = planPath('road', st[0], st[1], tgt % W, (tgt / W) | 0, false); if (pl.ok) { S.funds += pl.cost; applyPath('road', pl); } } } }
    near('school', hx, hy, 4);
    if (L.k !== 'sprawl') near('park', hx, hy, 2);
    near('police', hx, hy, 2);
    if (L.k !== 'oldtown') near('fire', hx, hy, 3);
    if (L.k === 'oldtown' || L.k === 'river') { /* 井戸だけ */ } else if (T.riverPath.length > 20) { const rp = T.riverPath.find(i => Math.hypot(i % W - hx, ((i / W) | 0) - hy) < 30); if (rp !== undefined) near('waterworks', rp % W, (rp / W) | 0, 1, 10); }
    S.agree.gomi = 1; // 隣の市とのごみ処理協定は前の首長が結んでいた
    // 7. いっぺんに育てる：地価などを計算してから、区画を目標の大きさの5〜10割まで
    const settle = () => { rebuildNetwork(); rebuildCoverage(); recomputeTotals(); computeDemand(); computeFields(); };
    settle();
    for (let pass = 0; pass < 2; pass++) { for (let i = 0; i < N; i++) { const z = S.zone[i]; if (!z || D.accDist[i] > 3) continue; const tg = targetLevel(z, i); if (!tg) continue;
      let lv = Math.max(1, Math.round(tg * (0.5 + 0.5 * rr()))); if (L.k === 'port' && z === 5 && rr() < 0.55) lv = 0; // 港町：工場の跡地が空いている
      if (lv > S.lvl[i]) { S.lvl[i] = lv; S.month = S.born[i] > 50 ? 200 : 0; ensureTown(i); } }
      settle(); }
    // 水は井戸で（型によってはぎりぎり）
    const wantWater = L.k === 'port' ? 1.08 : 1.15;
    for (let k = 0; k < 6 && D.util.water < D.util.waterDem * wantWater; k++) { let ok = false; for (let tries = 0; tries < 60 && !ok; tries++) { const x = ri(hx - 25, hx + 25), y = ri(hy - 18, hy + 18); if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || T.gw[y * W + x] < 0.45) continue; ok = near('well', x, y, 0, 3); } settle(); if (!ok) break; }
    if (D.util.water < D.util.waterDem && T.riverPath.length > 20) { const rp = T.riverPath.find(i => Math.hypot(i % W - hx, ((i / W) | 0) - hy) < 35); if (rp !== undefined) near('waterworks', rp % W, (rp / W) | 0, 1, 12); settle(); }
    if (D.util.water < D.util.waterDem * 1.04) S.agree.water = 1; // 井戸も川も足りない土地は、広域水道に入っていた
    // 少しだけ時間を進めて、需要・財政・地名をなじませる
    S.month = 200; for (let k = 0; k < 24; k++) tick();
    // 街の大きさ：選んだ大きさの人口の幅に収める（大きすぎれば外側の区画を外し、小さければ建物を育てる）
    const band = { s: [1500, 3200], m: [4000, 6800], l: [8000, 12500] }[size];
    if (band) { recomputeTotals();
      const grow = () => { for (let i = 0; i < N; i++) { const z = S.zone[i]; if (!z || D.accDist[i] > 3) continue; const tg = targetLevel(z, i); if (tg > S.lvl[i]) { S.lvl[i] = tg; ensureTown(i); } } settle(); recomputeTotals(); };
      for (let r = 14, k = 0; D.tot.pop < band[0] && k < 7; k++, r += 6) { /* 足りなければ、道路沿いに住宅を足す（中心に近いほど高層） */
        if (k >= 2) for (let t = 0; t < 30; t++) { const ang = rr() * 6.283, dist = ri(12, r + 8), w = ri(8, 13), h = ri(6, 9), x0 = Math.round(hx + Math.cos(ang) * dist - w / 2), y0 = Math.round(hy + Math.sin(ang) * dist * 0.75 - h / 2);
          if (!flatOK(x0, y0, w, h)) continue; for (let yy = y0; yy <= y0 + h; yy += 4) road('road', x0, yy, x0 + w, yy, true); for (let xx = x0; xx <= x0 + w; xx += 6) road('road', xx, y0, xx, y0 + h, true);
          let bd = 1e9, bp = null; for (let i = 0; i < N; i++) { if (!S.road[i]) continue; const x = i % W, y = (i / W) | 0; if (x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h) continue; const d = Math.hypot(x - (x0 + w / 2), y - (y0 + h / 2)); if (d < bd) { bd = d; bp = [x, y]; } }
          if (bp) road('road', bp[0], bp[1], Math.min(Math.max(bp[0], x0), x0 + w), Math.min(Math.max(bp[1], y0), y0 + h)); for (let yy = y0; yy <= y0 + h; yy++) for (let xx = x0; xx <= x0 + w; xx++) zoneTile(1, yy * W + xx); break; }
        rebuildNetwork(); zoneAround(r, (j, d) => d < 8 ? 2 : 1); grow(); }
      if (false) { for (let i = 0; i < N; i++) { const z = S.zone[i]; if (!z || D.accDist[i] > 3) continue; const tg = targetLevel(z, i); if (tg > S.lvl[i]) { S.lvl[i] = tg; ensureTown(i); } } settle(); }
      if (D.tot.pop > band[1]) { const tl = []; for (let i = 0; i < N; i++) if (S.zone[i]) tl.push([Math.hypot(i % W - hx, ((i / W) | 0) - hy), i]); tl.sort((a, b) => b[0] - a[0]);
        for (let k = 0; k < tl.length && D.tot.pop > band[1];) { for (let n = 0; n < 24 && k < tl.length; n++, k++) { const i = tl[k][1]; S.zone[i] = 0; S.lvl[i] = 0; } recomputeTotals(); }
        settle(); } }
    recomputeTotals(); if (D.util.water < D.util.waterDem * 1.06) S.agree.water = 1; // なじませた後も水が足りなければ、広域水道に入っていたことにする
  } finally { for (const k in hooks) HOOK[k] = hooks[k]; S.gen = 0; }
  // 引き継ぎ時点を「いま」にする
  S.month = 0; S.hist = []; S.events = {}; S.chron = []; S.missions = {}; S.policy = {}; S.boost = {}; S.lowAp = 0; S.recalls = 0;
  for (const t of S.towns) t.born = 0; for (const n of S.neighbors) { n.justConn = false; n.everConn = !!n.conn; }
  for (let it = 0, ch = true; ch && it < 40; it++) { ch = false; for (let i = 0; i < N; i++) { if (!S.road[i] || T.water[i] !== 2) continue; const x = i % W, y = (i / W) | 0; let d = 0; for (const [dx, dy] of DIRS) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && S.road[yy * W + xx]) d++; } if (d <= 1) { S.road[i] = 0; ch = true; } } } /* 海に突き出た行き止まりの道は消す */
  rebuildNetwork();
  S.funds = { easy: 400000, normal: 200000, hard: 80000 }[diff] || 200000; S.approval = 52; S.tut = -1; S.mode = 'legacy'; S.legacy = L.k;
  recomputeTotals(); computeDemand();
  { const hk = {}; for (const k of ['tip', 'toast', 'event']) { hk[k] = HOOK[k]; HOOK[k] = () => { }; } const f0 = S.funds; checkMissions(); S.funds = f0; for (const k in hk) HOOK[k] = hk[k]; } // 前の首長の時代に達成済みの目標は、補助金なしで済みにする
  S.req = { list: [], i: 0, start: 0, done: [], failed: [], base: { pop: D.tot.pop, ji: Math.round(Math.max(D.tot.ji, D.mktI || 0)), flood: builtFlood() } }; // 工業は空き工場が埋まる分を見込んで、そこから+300人
  S.req.list = L.reqs.filter(k => !REQS[k].ok() && !(k === 'levee' && S.req.base.flood < 15)).slice(0, 6); // 浸水しやすい家が少ない街には、堤防の依頼を出さない
  S.yearStart = { pop: D.tot.pop, funds: S.funds };
  chron(`${L.n}「${S.name}」を引き継ぐ（人口 ${D.tot.pop.toLocaleString()}人）`);
  return L;
}

// 毎月：いまの依頼を達成したか・期限が来たかを見る
function legacyTick() {
  const q = S.req; if (!q || q.i >= q.list.length) return;
  const R = REQS[q.list[q.i]];
  const next = () => { q.i++; q.start = S.month; q.at = snapAt();
    if (q.i < q.list.length) { const N2 = REQS[q.list[q.i]]; HOOK.event({ title: `新しい依頼：${N2.t}`, body: `${N2.from}から「${N2.b}」　期限：${N2.m / 12}年・達成すると補助金 ${fmtMoney(N2.pay)}`, tip: N2.tip, choices: [{ t: '引き受ける' }] }); }
    else HOOK.event({ title: 'すべての依頼が終わりました', body: `達成 ${q.done.length} ／ ${q.list.length}。総合点に 1件 2,000点 が入っています。このあとも自由に街づくりを続けられます。`, choices: [{ t: 'わかった' }] }); };
  if (R.ok()) { S.funds += R.pay; S.approval = Math.min(100, S.approval + 5); q.done.push(q.list[q.i]); chron(`依頼「${R.t}」を達成`); HOOK.toast('依頼を達成！', `${R.t}　補助金 ${fmtMoney(R.pay)}・支持率 +5`); next(); }
  else if (S.month - q.start >= R.m) { S.approval = Math.max(0, S.approval - 6); q.failed.push(q.list[q.i]); chron(`依頼「${R.t}」は期限切れ`); HOOK.toast('依頼の期限が切れました', `${R.t}　支持率 −6`); next(); }
}
function reqNow() { const q = S.req; if (!q || q.i >= q.list.length) return null; const R = REQS[q.list[q.i]], left = R.m - (S.month - q.start); return { R, left, n: q.i + 1, of: q.list.length }; }
const leftText = m => m >= 12 ? `${Math.floor(m / 12)}年${m % 12 ? (m % 12) + 'か月' : ''}` : `${Math.max(0, m)}か月`;
/* 自由モード：用意した街を先に「なじませて」おく。放っておくだけで人口が何倍にもなるのを防ぎ、自分が足したぶんだけ街が育つようにする */
function settleFree(months = 48) {
  const m0 = S.month, hk = { toast: HOOK.toast, event: HOOK.event, tip: HOOK.tip, lineOpen: HOOK.lineOpen };
  HOOK.toast = () => { }; HOOK.event = () => { }; HOOK.tip = () => { }; HOOK.lineOpen = null; const g0 = S.gen; S.gen = true;
  try { for (let m = 0; m < months; m++) { tick(); } } finally { Object.assign(HOOK, hk); S.gen = g0; }
  S.month = m0; S.chron = []; S.voices = []; S.festN = {}; S.stamps = {}; S.hist = []; S.folks = []; S.walkKm = 0; S.poiSeen = null; S.poiNames = null; D.linesSeen = null;
  recomputeTotals();
}
