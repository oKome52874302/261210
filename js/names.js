'use strict';
/* ===== 地名・施設名・お店・交差点名（空想地図らしさ） =====
   地名は「いつ・どんな地形の上に」できた町かで決まる：川沿いは〜川・〜瀬、海辺は〜浜、高台は〜台・〜坂、
   古い町は漢字2文字、開発の遅い郊外は「〜が丘」「〜台」のような戦後の住宅地名になる。 */
const NM = {
  pre: '目七菱古馬鶴柳若桜梅松竹宮石岩寺杉栗稲早赤白黒金月鷹鹿藤葛榎桑萩芦荻熊神御堀久角市根元亀蓮椿槙井矢谷大小高長浅深横平柴牧越水五三八千'.split(''),
  suf: { river: '川瀬島橋渡江津'.split(''), sea: '浜浦崎洲津'.split(''), hill: '山坂尾台根峰'.split(''), flat: '田野原町沢作'.split(''), forest: '森林木沢谷'.split(''), any: '町崎原田見塚屋部倉池井島'.split('') },
  modA: ['緑', '若葉', '桜', '希望', '光', '朝日', '青葉', '美園', '富士見', 'けやき', 'ひばり', 'つつじ', '藤', '泉', '日の出', '旭', '白樺', 'すずかけ', '松風', '花園'],
  modB: ['台', 'が丘', 'ヶ丘', '町', '野', '台', '園'],
  tA: '慶円光正法善龍宝常長西東妙明浄永福安泰興'.split(''), tB: '徳光福泉林雲行念照源楽願生覚'.split(''),
  shrine: ['八幡', '稲荷', '天満', '白山', '熊野', '日枝', '諏訪', '山王'],
  conv: [{ n: 'ハートマート', c: '#e2502f', a: 'H' }, { n: 'デイリーポート', c: '#2a7fd4', a: 'D' }, { n: 'サンエイ', c: '#2e9e5b', a: 'S' }, { n: 'ミニット', c: '#f29a1d', a: 'm' }],
  sup: ['マルト', 'フレッシュいちば', 'スーパーさかえ', 'いなほ屋'],
  bank: ['{c}信金', 'あおば銀行', '中央銀行', '{c}農協'],
  gas: ['ミナト石油', 'サンライズ石油', 'ひかり石油'],
  rest: ['ファミリー亭', 'うどん処たけ', '珈琲ほたる', 'らーめん大吉', 'すし丸', '焼肉かぐら'],
  kan: ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'],
};
const BUSC_L = ['#c2006b', '#0a7a33', '#1a5fbd', '#b86400', '#6a35a0', '#00807f'];
const POI_DEF = {
  conv: { sp: 7, max: 60 }, sup: { sp: 12, max: 20 }, bank: { sp: 8, max: 15 }, gas: { sp: 14, max: 15 },
  post: { sp: 16, max: 12 }, temple: { sp: 16, max: 12 }, shrine: { sp: 18, max: 10 }, rest: { sp: 9, max: 25 },
};
const rpick = (a, r) => a[Math.floor(r * a.length) % a.length];
const cityBase = () => (S.name || 'あさひ町').replace(/(市|町|村)$/, '');
const nameOf = (key, def) => (S.names && S.names[key]) || def;

function genTownName(x, y, era) {
  const i = y * W + x;
  for (let k = 0; k < 40; k++) {
    const r = j => hash2(x * 7 + k * 31, y * 13 + j, S.seed + 991);
    let n;
    if (era >= 96 && r(1) < 0.55) n = rpick(NM.modA, r(2)) + rpick(NM.modB, r(3));
    else {
      const suf = T.dSea[i] <= 5 ? NM.suf.sea : T.dRiver[i] <= 3 ? NM.suf.river : T.elev[i] > 60 ? NM.suf.hill : T.forest[i] ? NM.suf.forest : (r(4) < 0.5 ? NM.suf.flat : NM.suf.any);
      n = rpick(NM.pre, r(5)) + rpick(suf, r(6));
      if (r(7) < 0.12) n = rpick(['北', '南', '東', '西', '新', '上', '下', '中'], r(8)) + n;
    }
    if (!S.towns.some(t => t.name === n) && !S.neighbors.some(nb => nb.name.startsWith(n))) return n;
  }
  return '新町' + S.towns.length;
}
function ensureTown(i) {
  if (!S.towns) S.towns = [];
  const x = i % W, y = (i / W) | 0;
  for (const t of S.towns) if (Math.hypot(t.x - x, t.y - y) < 11) return;
  const name = S.towns.length === 0 ? '本町' : genTownName(x, y, S.month);
  S.towns.push({ id: S.towns.length + 1, x, y, name, born: S.month }); if (S.towns.length > 1) chron(`${name}に人が住み始める`);
}
const townName = t => nameOf('t' + t.id, t.name);
function riverName() { return nameOf('river', rpick(NM.pre, hash2(1, 2, S.seed)) + rpick('見田瀬野沢井'.split(''), hash2(3, 4, S.seed)) + '川'); }
function seaName() { return nameOf('sea', (S.neighbors.find(n => n.id === 'shiomi') || { name: '潮見市' }).name.replace(/(市|町|村)$/, '') + '湾'); }
function facName(f) {
  const t = D.townOf && D.townOf[f.y * W + f.x] >= 0 ? townName(S.towns[D.townOf[f.y * W + f.x]]) : cityBase();
  const c = cityBase(), same = S.facs.filter(g => g.t === f.t), first = same[0] === f;
  const def = {
    cityhall: S.name + (/市$/.test(S.name) ? '役所' : '役場'), school: t + '小', hospital: first ? c + '中央病院' : t + '病院', police: first ? c + '警察署' : t + '交番',
    fire: first ? c + '消防署' : t + '出張所', park: t + '公園', bigpark: t + '中央公園', well: '第' + (same.indexOf(f) + 1) + '水源', waterworks: t + '浄水場', sewage: t + '浄化センター',
    garbage: c + 'クリーンセンター', station: t + '駅', michinoeki: '道の駅 ' + t, solar: t + 'ソーラー発電所', thermal: c + '火力発電所', port: c + '港',
  }[f.t] || FDEF[f.t].name;
  return nameOf('f' + f.id, def);
}

/* ---------- 地図に載せるものをまとめて計算 ---------- */
function computeNames() {
  if (!S.towns) S.towns = [];
  const dev = i => S.lvl[i] > 0 || D.facAt[i] >= 0;
  // 町の所属（最寄りの町、14マス以内）
  const townOf = new Int16Array(N).fill(-1);
  if (S.towns.length) for (let i = 0; i < N; i++) {
    if (T.water[i]) continue; const x = i % W, y = (i / W) | 0; let b = -1, bd = 14;
    for (let k = 0; k < S.towns.length; k++) { const t = S.towns[k], d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; b = k; } }
    townOf[i] = b;
  }
  D.townOf = townOf;
  // 丁目：町の中心から6マス区画、中心に近い順に1丁目から
  const cells = new Map();
  for (let i = 0; i < N; i++) { const k = townOf[i]; if (k < 0 || !dev(i)) continue; const t = S.towns[k], x = i % W, y = (i / W) | 0;
    const cx = Math.floor((x - t.x + 3) / 6), cy = Math.floor((y - t.y + 3) / 6), key = k + ':' + cx + ':' + cy;
    let c = cells.get(key); if (!c) { c = { k, cx, cy, n: 0, sx: 0, sy: 0 }; cells.set(key, c); } c.n++; c.sx += x; c.sy += y; }
  const byTown = {}; for (const c of cells.values()) if (c.n >= 4) (byTown[c.k] = byTown[c.k] || []).push(c);
  D.chome = new Map(); const labels = [];
  for (const k in byTown) {
    const arr = byTown[k].sort((a, b) => Math.hypot(a.cx, a.cy) - Math.hypot(b.cx, b.cy)), nm = townName(S.towns[k]);
    arr.forEach((c, j) => { c.no = arr.length > 1 ? j + 1 : 0; D.chome.set(k + ':' + c.cx + ':' + c.cy, c.no); labels.push({ t: 'chome', x: c.sx / c.n, y: c.sy / c.n, text: c.no ? `${nm}(${c.no})` : nm, pri: 30 + Math.min(20, c.n), town: k, main: j === 0 }); });
  }
  // 施設名
  for (const f of S.facs) { const d = FDEF[f.t]; labels.push({ t: f.t === 'station' ? 'station' : 'fac', x: f.x + d.w / 2 - 0.5, y: f.y + d.h + 0.1, text: facName(f), pri: f.t === 'station' ? 90 : f.t === 'cityhall' ? 85 : 50 }); }
  // 団地・工業団地・商店街（同じ用途のかたまり）
  const seen = new Uint8Array(N);
  for (let s = 0; s < N; s++) {
    const z = S.zone[s]; if (seen[s] || !S.lvl[s] || !(z === 2 || z === 5 || z === 3)) continue;
    const q = [s]; seen[s] = 1; let sx = 0, sy = 0, n = 0, hi = 0;
    while (q.length) { const i = q.pop(), x = i % W, y = (i / W) | 0; sx += x; sy += y; n++; if (S.lvl[i] >= 2) hi++;
      for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (!seen[j] && S.zone[j] === z && S.lvl[j]) { seen[j] = 1; q.push(j); } } }
    if (n < 5) continue;
    const cx = Math.round(sx / n), cy = Math.round(sy / n), k = townOf[cy * W + cx], tn = k >= 0 ? townName(S.towns[k]) : cityBase(), r = hash2(cx, cy, S.seed + 5);
    const text = z === 2 ? (S.towns[k] && S.towns[k].born >= 96 ? rpick(['グリーンハイツ', 'パークタウン', 'サンハイツ'], r) + tn : tn + '団地') : z === 5 ? (n >= 12 ? tn + '工業団地' : tn + rpick(['製作所', '工業', '精機', '化成'], r)) : (hi >= 3 ? tn + rpick(['商店街', '銀座', '名店街'], r) : '');
    if (text) labels.push({ t: 'area', x: sx / n, y: sy / n - 0.6, text: nameOf('a' + cx + '_' + cy, text), pri: 40, key: 'a' + cx + '_' + cy });
  }
  // 主要道路（交通量が多い2車線道路は黄色に）
  D.major = new Uint8Array(N); for (let i = 0; i < N; i++) if (S.road[i] === 1 && D.traffic[i] > 200) D.major[i] = 1;
  // 信号のある交差点と交差点名
  const big = i => S.road[i] === 2 || D.major[i];
  const sig = []; const stn = S.facs.filter(f => f.t === 'station'), hall = S.facs.find(f => f.t === 'cityhall');
  for (let i = 0; i < N; i++) {
    if (!S.road[i]) continue; const x = i % W, y = (i / W) | 0; let deg = 0, b = big(i);
    for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (S.road[j]) { deg++; if (big(j)) b = true; } }
    const hz = (x > 0 && S.road[i - 1]) || (x < W - 1 && S.road[i + 1]), vt = (y > 0 && S.road[i - W]) || (y < H - 1 && S.road[i + W]);
    if (deg >= 3 && b && hz && vt && !sig.some(j => Math.abs(j % W - x) + Math.abs(((j / W) | 0) - y) < 4)) sig.push(i);
  }
  D.signals = sig;
  const named = [];
  for (const i of sig) {
    const x = i % W, y = (i / W) | 0; if (named.some(j => Math.hypot(j % W - x, ((j / W) | 0) - y) < 7)) continue;
    let text = '';
    const st = stn.find(f => Math.hypot(f.x - x, f.y - y) <= 4); const k = townOf[i];
    if (st) text = facName(st).replace(/駅$/, '') + '駅' + (st.x < x ? '東' : st.x > x ? '西' : st.y < y ? '南' : '北') + '口';
    else if (hall && Math.hypot(hall.x - x, hall.y - y) <= 4) text = (/市$/.test(S.name) ? '市役所' : '役場') + '前';
    else if (k >= 0) { const t = S.towns[k], no = D.chome.get(k + ':' + Math.floor((x - t.x + 3) / 6) + ':' + Math.floor((y - t.y + 3) / 6)); text = townName(t) + (no ? no : rpick(['北', '南', '東', '西', '口'], hash2(x, y, 3))); }
    if (!text) continue; named.push(i); labels.push({ t: 'cross', x, y: y - 0.9, text: nameOf('x' + i, text), pri: 45, key: 'x' + i });
  }
  // 街道名（隣町への道）
  for (const nb of S.neighbors) if (nb.stub && nb.conn) { const i = nb.stub[2]; labels.push({ t: 'road', x: i % W + (nb.dx ? 0 : 0.9), y: ((i / W) | 0) + (nb.dy ? 0 : -0.9), text: nameOf('r' + nb.id, nb.name.replace(/(市|町|村)$/, '') + '街道'), pri: 60, vert: !!nb.dy }); }
  // 幹線道路の直線区間に「〜通」（同じ名前は使い回さない）
  const used = new Set(); const uniq = (base, k) => { const alt = [base + '通', base + '大通', '中央通', '駅前通', base + '本通', '新' + base + '通']; for (const a of alt) if (!used.has(a)) { used.add(a); return a; } return base + '通' + k; };
  for (const horiz of [true, false]) {
    const outer = horiz ? H : W, inner = horiz ? W : H;
    for (let a = 0; a < outer; a++) { let run = 0;
      for (let b = 0; b <= inner; b++) { const i = b < inner ? (horiz ? a * W + b : b * W + a) : -1;
        if (i >= 0 && S.road[i] === 2) { run++; continue; }
        if (run >= 9) { const mid = b - Math.ceil(run / 2), mi = horiz ? a * W + mid : mid * W + a, k = townOf[mi];
          labels.push({ t: 'road', x: horiz ? mid : a + 0.9, y: horiz ? a - 0.9 : mid, text: nameOf('v' + mi, uniq(k >= 0 ? townName(S.towns[k]) : cityBase(), mi)), pri: 55, vert: !horiz, key: 'v' + mi }); }
        run = 0; } }
  }
  // 川と海
  const rp = T.riverPath; for (const f of [0.3, 0.62, 0.88]) { const i = rp[Math.floor(rp.length * f)]; if (i === undefined) continue; labels.push({ t: 'river', x: i % W + 1.3, y: (i / W) | 0, text: riverName(), pri: 70, vert: true }); }
  let sx = 0, sy = 0, sn = 0; for (let i = 0; i < N; i++) if (T.water[i] === 2 && T.dSea[i] === 0 && T.elev[i] < -10) { sx += i % W; sy += (i / W) | 0; sn++; }
  if (sn) labels.push({ t: 'sea', x: sx / sn, y: sy / sn, text: seaName(), pri: 75 });
  // お店・寺社（間隔をあけて、条件に合うマスの中からハッシュの高い順に）
  const poi = [], occ = new Set();
  const adjAve = i => { const x = i % W, y = (i / W) | 0; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (S.road[j] === 2 || D.major[j]) return true; } return false; };
  const nearSt = i => D.cov.station[i] > 0.3 || (hall && Math.hypot(hall.x - i % W, hall.y - ((i / W) | 0)) < 10);
  const born = S.born || new Uint16Array(N);
  const rules = {
    conv: i => (S.zone[i] <= 3) && S.lvl[i] && D.accDist[i] <= 1,
    sup: i => S.zone[i] === 3 && S.lvl[i] >= 2,
    bank: i => (S.zone[i] === 3 || S.zone[i] === 4) && S.lvl[i] >= 2 && nearSt(i),
    gas: i => (S.zone[i] === 3 || S.zone[i] === 5) && S.lvl[i] && adjAve(i),
    post: i => S.zone[i] <= 3 && S.lvl[i] && D.accDist[i] <= 1,
    temple: i => S.zone[i] === 1 && S.lvl[i] && born[i] > 0 && born[i] <= 60,
    shrine: i => (S.zone[i] === 1 || S.zone[i] === 6) && S.lvl[i] && born[i] > 0 && born[i] <= 72,
    rest: i => S.zone[i] === 3 && S.lvl[i] && adjAve(i),
  };
  let ti = 0;
  for (const type in rules) {
    ti++; const cand = []; for (let i = 0; i < N; i++) if (rules[type](i)) cand.push([hash2(i % W, (i / W) | 0, S.seed + ti * 17), i]);
    cand.sort((a, b) => b[0] - a[0]); const P = POI_DEF[type]; let c = 0;
    for (const [r, i] of cand) {
      if (c >= P.max) break; if (occ.has(i)) continue; const x = i % W, y = (i / W) | 0;
      if (poi.some(p => p.type === type && Math.hypot(p.x - x, p.y - y) < P.sp)) continue;
      const k = townOf[i], tn = k >= 0 ? townName(S.towns[k]) : cityBase(), r2 = hash2(y, x, 77);
      let name, ic;
      if (type === 'conv') { const ch = rpick(NM.conv, r2); ic = ch; name = ch.n; }
      else if (type === 'sup') name = rpick(NM.sup, r2) + ' ' + tn + '店';
      else if (type === 'bank') name = rpick(NM.bank, r2).replace('{c}', cityBase()) + (r2 < 0.5 ? '' : ' ' + tn + '支店');
      else if (type === 'gas') name = rpick(NM.gas, r2);
      else if (type === 'post') name = tn + '郵便局';
      else if (type === 'temple') name = rpick(NM.tA, r2) + rpick(NM.tB, hash2(x, y, 99)) + '寺';
      else if (type === 'shrine') name = (r2 < 0.5 ? tn : rpick(NM.shrine, hash2(x, y, 5))) + '神社';
      else name = rpick(NM.rest, r2);
      poi.push({ type, x, y, i, name: nameOf('p' + i, name), ic, key: 'p' + i }); occ.add(i); c++;
    }
  }
  D.poi = poi;
  for (const p of poi) labels.push({ t: 'poi', x: p.x, y: p.y, text: p.name, pri: p.type === 'temple' || p.type === 'shrine' ? 38 : 35, poi: p });
  // バス停の名前（施設前 → 交差点名 → 町名＋丁目）
  D.stopName = new Map(); const usedS = new Set();
  for (const r of S.bus || []) for (const st of r.stops) { if (D.stopName.has(st)) continue; const x = st % W, y = (st / W) | 0; let n = '';
    const f = S.facs.find(f => { const d = FDEF[f.t]; return x >= f.x - 2 && x < f.x + d.w + 2 && y >= f.y - 2 && y < f.y + d.h + 2; });
    if (f) n = f.t === 'cityhall' ? (/市$/.test(S.name) ? '市役所前' : '役場前') : f.t === 'station' ? facName(f) + '前' : facName(f).replace(/^第\d+/, '') + '前';
    if (!n) { const c = labels.find(l => l.t === 'cross' && Math.abs(l.x - x) <= 2 && Math.abs(l.y + 0.9 - y) <= 2); if (c) n = c.text; }
    if (!n) { const k = townOf[st]; if (k >= 0) { const t = S.towns[k], no = D.chome.get(k + ':' + Math.floor((x - t.x + 3) / 6) + ':' + Math.floor((y - t.y + 3) / 6)); n = townName(t) + (no ? (NM.kan[no] || no) + '丁目' : ''); } else n = cityBase() + '口'; }
    let m = n; for (const sfx of ['', '北', '南', '東', '西', '入口', '中央']) { m = n + sfx; if (!usedS.has(m)) break; } usedS.add(m); D.stopName.set(st, nameOf('s' + st, m)); }
  for (const r of S.bus || []) for (const st of r.stops) labels.push({ t: 'stop', x: st % W, y: ((st / W) | 0) + 0.75, text: '◉ ' + D.stopName.get(st), pri: 34, col: BUSC_L[(r.no - 1) % BUSC_L.length] });
  for (const r of S.bus || []) { const a = r.stops[0], b = r.stops[r.stops.length - 1]; r.label = `${D.stopName.get(a)} ⇄ ${D.stopName.get(b)}`; }
  D.labels = labels.sort((a, b) => b.pri - a.pri);
  D.namesVer = D.ver;
}
function addressOf(i) {
  if (!D.townOf) return ''; const k = D.townOf[i]; if (k < 0) return S.name;
  const t = S.towns[k], x = i % W, y = (i / W) | 0, no = D.chome && D.chome.get(k + ':' + Math.floor((x - t.x + 3) / 6) + ':' + Math.floor((y - t.y + 3) / 6));
  return `${S.name} ${townName(t)}${no ? NM.kan[no] ? NM.kan[no] + '丁目' : no + '丁目' : ''}`;
}
