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
const PIN_T = [{ id: 'spot', n: '名所', c: '#d6127e', g: '★' }, { id: 'shop', n: 'お店', c: '#e07b00', g: '店' }, { id: 'food', n: '食べ物', c: '#c0392b', g: '食' }, { id: 'home', n: '家', c: '#2f7d4a', g: '家' }, { id: 'school', n: '学校', c: '#1e6fd9', g: '学' }, { id: 'memo', n: 'メモ', c: '#4f5b62', g: 'メ' }];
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
    if (/(.)\1/.test(n)) continue; /* 「美園園」のような重ね字は使わない */
    if (!S.towns.some(t => t.name === n) && !S.neighbors.some(nb => nb.name.startsWith(n))) return n;
  }
  return '新町' + S.towns.length;
}
function ensureTown(i) {
  if (!S.towns) S.towns = [];
  const x = i % W, y = (i / W) | 0;
  for (const t of S.towns) if (Math.hypot(t.x - x, t.y - y) < 11) return;
  const name = S.towns.length === 0 ? '本町' : genTownName(x, y, S.month);
  S.towns.push({ id: S.towns.length + 1, x, y, name, born: S.month }); if (S.towns.length > 1) chron('{t}に人が住み始める', { tw: S.towns[S.towns.length - 1].id });
}
const townName = t => nameOf('t' + t.id, t.name);
function riverName() { return nameOf('river', rpick(NM.pre, hash2(1, 2, S.seed)) + rpick('見田瀬野沢井'.split(''), hash2(3, 4, S.seed)) + '川'); }
function seaName() { return nameOf('sea', (S.neighbors.find(n => n.id === 'shiomi') || { name: '潮見市' }).name.replace(/(市|町|村)$/, '') + '湾'); }
function facName(f) {
  if (D.fnc && D.fnc.has(f.id)) return D.fnc.get(f.id); let v = facName0(f);
  if (f.t === 'station' && !(S.names && S.names['f' + f.id])) { /* 駅名は町じゅうで重ならないように */ const k = S.facs.indexOf(f), used = new Set(S.facs.filter((g, j) => g.t === 'station' && j < k).map(g => facName(g)));
    if (used.has(v)) { const b = v.replace(/駅$/, ''); v = ['新' + b, '東' + b, '西' + b, b + '中央', '北' + b, '南' + b, b + '2'].map(n => n + '駅').find(n => !used.has(n)) || v; } }
  if (D.fnc) D.fnc.set(f.id, v); return v;
}
function facName0(f) {
  const t = D.townOf && D.townOf[f.y * W + f.x] >= 0 ? townName(S.towns[D.townOf[f.y * W + f.x]]) : cityBase();
  const c = cityBase(), same = S.facs.filter(g => g.t === f.t), first = same[0] === f;
  if (f.t === 'station' && D.townOf) { const tk = D.townOf[f.y * W + f.x], sib = same.filter(g => D.townOf[g.y * W + g.x] === tk), k = sib.indexOf(f);
    if (k > 0) { const o = sib[0], dx = f.x - o.x, dy = f.y - o.y, dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '東' : '西') : (dy > 0 ? '南' : '北');
      const cand = [dir + t, '新' + t, t + '中央', '北' + t, '南' + t, '東' + t, '西' + t]; const used = new Set(same.slice(0, same.indexOf(f)).map(g => facName(g).replace(/駅$/, '')));
      return nameOf('f' + f.id, (cand.find(n => !used.has(n)) || t + (k + 1)) + '駅'); } }
  const k0 = same.indexOf(f), ord = n => n ? '第' + NM.kan[n + 1] : '';
  const mk = o => ({
    cityhall: S.name + (/市$/.test(S.name) ? '役所' : '役場'), school: t + o + '小', hospital: first ? c + '中央病院' : t + o + '病院', police: first ? c + '警察署' : t + o + '交番',
    fire: first ? c + '消防署' : t + o + '出張所', park: t + o + '公園', bigpark: t + o + '中央公園', well: '第' + (k0 + 1) + '水源', waterworks: t + o + '浄水場', sewage: t + o + '浄化センター',
    garbage: c + o + 'クリーンセンター', station: t + '駅', michinoeki: '道の駅 ' + t + o, solar: t + o + 'ソーラー発電所', thermal: c + o + '火力発電所', port: c + o + '港',
  }[f.t] || FDEF[f.t].name);
  const used = new Set(same.slice(0, k0).map(g => facName(g)));
  let def = mk(''); for (let n = 1; used.has(def) && n < 11; n++) def = mk(ord(n));
  return nameOf('f' + f.id, def);
}

/* ---------- 地図に載せるものをまとめて計算 ---------- */
function computeNames() {
  if (!S.towns) S.towns = []; D.fnc = new Map();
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
  const byTown = {}, best = {}; for (const c of cells.values()) { if (c.n >= 4) (byTown[c.k] = byTown[c.k] || []).push(c); if (!best[c.k] || c.n > best[c.k].n) best[c.k] = c; }
  for (const k in best) if (!byTown[k]) byTown[k] = [best[k]];
  D.chome = new Map(); const labels = [];
  for (const k in byTown) {
    const arr = byTown[k].sort((a, b) => Math.hypot(a.cx, a.cy) - Math.hypot(b.cx, b.cy)), nm = townName(S.towns[k]);
    arr.forEach((c, j) => { c.no = arr.length > 1 ? j + 1 : 0; D.chome.set(k + ':' + c.cx + ':' + c.cy, c.no); labels.push({ t: 'chome', x: c.sx / c.n, y: c.sy / c.n, text: c.no ? `${nm}(${c.no})` : nm, pri: 30 + Math.min(20, c.n), town: k, main: j === 0 }); });
  }
  // 施設名
  for (const f of S.facs) { const d = FDEF[f.t]; labels.push({ t: f.t === 'station' ? 'station' : 'fac', x: f.x + d.w / 2 - 0.5, y: f.y + d.h + 0.1, text: facName(f), pri: f.t === 'station' ? 90 : f.t === 'cityhall' ? 85 : 50 }); }
  // 団地・工業団地・商店街（同じ用途のかたまり）
  const seen = new Uint8Array(N), usedA = new Set();
  for (let s = 0; s < N; s++) {
    const z = S.zone[s]; if (seen[s] || !S.lvl[s] || !(z === 2 || z === 5 || z === 3)) continue;
    const q = [s]; seen[s] = 1; let sx = 0, sy = 0, n = 0, hi = 0;
    while (q.length) { const i = q.pop(), x = i % W, y = (i / W) | 0; sx += x; sy += y; n++; if (S.lvl[i] >= 2) hi++;
      for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (!seen[j] && S.zone[j] === z && S.lvl[j]) { seen[j] = 1; q.push(j); } } }
    if (n < 5) continue;
    const cx = Math.round(sx / n), cy = Math.round(sy / n), k = townOf[cy * W + cx], tn = k >= 0 ? townName(S.towns[k]) : cityBase(), r = hash2(cx, cy, S.seed + 5);
    const text = z === 2 ? (S.towns[k] && S.towns[k].born >= 96 ? rpick(['グリーンハイツ', 'パークタウン', 'サンハイツ'], r) + tn : tn + '団地') : z === 5 ? (n >= 12 ? tn + '工業団地' : tn + rpick(['製作所', '工業', '精機', '化成'], r)) : (hi >= 3 ? tn + rpick(['商店街', '銀座', '名店街'], r) : '');
    let tx = text; if (tx && usedA.has(tx)) { const alt = z === 2 ? [tn + '第二団地', tn + '東団地', tn + '西団地', tn + '南団地', tn + '北団地', tn + 'ニュータウン'] : z === 5 ? [tn + '第二工業団地', tn + '東工業団地', tn + '産業団地'] : [tn + '中央商店街', tn + '駅前商店街', tn + '本通り商店街'];
      tx = alt.find(a => !usedA.has(a)) || ''; } usedA.add(tx); const text2 = tx;
    if (text2) labels.push({ t: 'area', x: sx / n, y: sy / n - 0.6, text: nameOf('a' + cx + '_' + cy, text2), pri: 40, key: 'a' + cx + '_' + cy });
  }
  // 主要道路（交通量が多い2車線道路は黄色に）
  D.majorV = (D.majorV || 0) + 1; D.major = new Uint8Array(N); for (let i = 0; i < N; i++) if (S.road[i] === 1 && D.traffic[i] > 200) D.major[i] = 1;
  { // 黄色い道が細切れにならないように：まっすぐ続く区間の隙間（3マスまで）を埋め、4マス未満の切れ端は消す
    const M = D.major, isR = i => S.road[i] >= 1;
    for (const [dx, dy] of [[1, 0], [0, 1]]) for (let i = 0; i < N; i++) { if (!M[i] && !(S.road[i] === 2)) continue; const x = i % W, y = (i / W) | 0;
      for (let g = 1; g <= 4; g++) { const nx = x + dx * g, ny = y + dy * g; if (nx >= W || ny >= H) break; const j = ny * W + nx; if (!isR(j)) break; if (g > 1 && (M[j] || S.road[j] === 2)) { for (let k = 1; k < g; k++) { const q = (y + dy * k) * W + x + dx * k; if (S.road[q] === 1) M[q] = 1; } break; } if (M[j] || S.road[j] === 2) break; } }
    const seen = new Uint8Array(N);
    for (let s0 = 0; s0 < N; s0++) { if (!M[s0] || seen[s0]) continue; const comp = [s0], st = [s0]; seen[s0] = 1; let touch = false;
      while (st.length) { const i = st.pop(), x = i % W, y = (i / W) | 0; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (S.road[j] === 2) touch = true; if (M[j] && !seen[j]) { seen[j] = 1; comp.push(j); st.push(j); } } }
      if (comp.length < 4 && !touch) for (const i of comp) M[i] = 0; }
  }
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
  const named = [], usedX = new Set();
  for (const i of sig) {
    const x = i % W, y = (i / W) | 0; if (named.some(j => Math.hypot(j % W - x, ((j / W) | 0) - y) < 7)) continue;
    let text = '';
    const st = stn.find(f => Math.hypot(f.x - x, f.y - y) <= 4); const k = townOf[i];
    if (st) text = facName(st).replace(/駅$/, '') + '駅' + (st.x < x ? '東' : st.x > x ? '西' : st.y < y ? '南' : '北') + '口';
    else if (hall && Math.hypot(hall.x - x, hall.y - y) <= 4) text = (/市$/.test(S.name) ? '市役所' : '役場') + '前';
    else if (k >= 0) { const t = S.towns[k], no = D.chome.get(k + ':' + Math.floor((x - t.x + 3) / 6) + ':' + Math.floor((y - t.y + 3) / 6)); text = townName(t) + (no ? (NM.kan[no] || no) + '丁目' : rpick(['北', '南', '東', '西', '口'], hash2(x, y, 3))); }
    if (usedX.has(text)) text += rpick(['北', '南', '東', '西'], hash2(x, y, 4)); if (usedX.has(text)) continue; usedX.add(text);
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
  const poi = [], occ = new Set(), usedP = new Set();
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
      else if (type === 'bank') { const bk = rpick(NM.bank, r2).replace('{c}', cityBase()); name = bk + (usedP.has(bk + ' 本店') ? ' ' + tn + '支店' : ' 本店'); }
      else if (type === 'gas') name = rpick(NM.gas, r2);
      else if (type === 'post') name = tn + '郵便局';
      else if (type === 'temple') name = rpick(NM.tA, r2) + rpick(NM.tB, hash2(x, y, 99)) + '寺';
      else if (type === 'shrine') name = (r2 < 0.5 ? tn : rpick(NM.shrine, hash2(x, y, 5))) + '神社';
      else name = rpick(NM.rest, r2);
      if (type !== 'conv' && type !== 'gas' && usedP.has(name)) { const alt = type === 'rest' ? NM.rest.map(n => n + ' ' + tn + '店') : [name.replace(/店$/, '') + '東店', name.replace(/店$/, '') + '西店', name + '2号店']; name = alt.find(a => !usedP.has(a)); if (!name) continue; }
      usedP.add(name); poi.push({ type, x, y, i, name: nameOf('p' + i, name), ic, key: 'p' + i }); occ.add(i); c++;
    }
  }
  D.poi = poi;
  for (const p of poi) labels.push({ t: 'poi', x: p.x, y: p.y, text: p.name, pri: p.type === 'temple' || p.type === 'shrine' ? 38 : 35, poi: p });
  // バス停の名前（施設前 → 交差点名 → 町名＋丁目）
  D.stopName = new Map(); const usedS = new Set();
  for (const r of S.bus || []) for (const st of r.stops) { if (D.stopName.has(st)) continue; const x = st % W, y = (st / W) | 0; let n = '';
    const f = S.facs.find(f => { const d = FDEF[f.t]; return x >= f.x - 2 && x < f.x + d.w + 2 && y >= f.y - 2 && y < f.y + d.h + 2; });
    if (f) n = f.t === 'cityhall' ? (/市$/.test(S.name) ? '市役所前' : '役場前') : facName(f) + '前';
    if (!n) { const c = labels.find(l => l.t === 'cross' && Math.abs(l.x - x) <= 2 && Math.abs(l.y + 0.9 - y) <= 2); if (c) n = c.text; }
    if (!n) { const k = townOf[st]; if (k >= 0) { const t = S.towns[k], no = D.chome.get(k + ':' + Math.floor((x - t.x + 3) / 6) + ':' + Math.floor((y - t.y + 3) / 6)); n = townName(t) + (no ? (NM.kan[no] || no) + '丁目' : ''); } else n = cityBase() + '口'; }
    const base = n.replace(/前$/, ''), cand = /前$/.test(n) ? [n, base + '入口', base + '北', base + '南', base + '東', base + '西'] : [n, n + '北', n + '南', n + '東', n + '西', n + '入口'];
    let m = cand.find(c => !usedS.has(c)) || n + usedS.size; usedS.add(m); D.stopName.set(st, nameOf('s' + st, m)); }
  for (const r of S.bus || []) for (const st of r.stops) labels.push({ t: 'stop', x: st % W, y: ((st / W) | 0) + 0.75, text: '◉ ' + D.stopName.get(st), pri: 34, col: BUSC_L[(r.no - 1) % BUSC_L.length] });
  for (const r of S.bus || []) { const a = r.stops[0], b = r.stops[r.stops.length - 1]; r.label = `${D.stopName.get(a)} ⇄ ${D.stopName.get(b)}`; }
  computeLines();
  for (const L of D.lines) { const t = L.tiles[Math.floor(L.tiles.length / 2)]; labels.push({ t: 'line', x: t % W + 0.9, y: ((t / W) | 0) - 0.9, text: L.name, pri: 58, col: L.color }); }
  for (const p of S.props || []) if (p.t === 'statue' && S.names['pr' + p.i]) labels.push({ t: 'fac', x: p.i % W + 0.5, y: ((p.i / W) | 0) + 1.2, text: S.names['pr' + p.i], pri: 52 });
  for (const p of S.pins || []) labels.push({ t: 'pin', x: p.i % W, y: ((p.i / W) | 0) - 1.25, text: p.text, pri: 95, pin: p });
  D.labels = labels.sort((a, b) => b.pri - a.pri);
  D.namesVer = D.ver;
}
function addressOf(i) {
  if (!D.townOf) return ''; const k = D.townOf[i]; if (k < 0) return S.name;
  const t = S.towns[k], x = i % W, y = (i / W) | 0, no = D.chome && D.chome.get(k + ':' + Math.floor((x - t.x + 3) / 6) + ':' + Math.floor((y - t.y + 3) / 6));
  return `${S.name} ${townName(t)}${no ? NM.kan[no] ? NM.kan[no] + '丁目' : no + '丁目' : ''}`;
}

/* ---------- 読みがな（駅名標用）：地名を生成に使った部品から読みを組み立てる ---------- */
const YOMI_H = { 目: 'め', 七: 'なな', 菱: 'ひし', 古: 'ふる', 馬: 'うま', 鶴: 'つる', 柳: 'やなぎ', 若: 'わか', 桜: 'さくら', 梅: 'うめ', 松: 'まつ', 竹: 'たけ', 宮: 'みや', 石: 'いし', 岩: 'いわ', 寺: 'てら', 杉: 'すぎ', 栗: 'くり', 稲: 'いな', 早: 'はや', 赤: 'あか', 白: 'しら', 黒: 'くろ', 金: 'かな', 月: 'つき', 鷹: 'たか', 鹿: 'しか', 藤: 'ふじ', 葛: 'くず', 榎: 'えの', 桑: 'くわ', 萩: 'はぎ', 芦: 'あし', 荻: 'おぎ', 熊: 'くま', 神: 'かみ', 御: 'み', 堀: 'ほり', 久: 'く', 角: 'かど', 市: 'いち', 根: 'ね', 元: 'もと', 亀: 'かめ', 蓮: 'はす', 椿: 'つばき', 槙: 'まき', 井: 'い', 矢: 'や', 谷: 'たに', 大: 'おお', 小: 'こ', 高: 'たか', 長: 'なが', 浅: 'あさ', 深: 'ふか', 横: 'よこ', 平: 'ひら', 柴: 'しば', 牧: 'まき', 越: 'こし', 水: 'みず', 五: 'ご', 三: 'み', 八: 'や', 千: 'ち',
  緑: 'みどり', 若葉: 'わかば', 希望: 'きぼう', 光: 'ひかり', 朝日: 'あさひ', 青葉: 'あおば', 美園: 'みその', 富士見: 'ふじみ', 泉: 'いずみ', 日の出: 'ひので', 旭: 'あさひ', 白樺: 'しらかば', 松風: 'まつかぜ', 花園: 'はなぞの', 本町: 'ほんまち', 岩井: 'いわい' };
const YOMI_T = { 川: 'かわ', 瀬: 'せ', 島: 'しま', 橋: 'はし', 渡: 'わたり', 江: 'え', 津: 'つ', 浜: 'はま', 浦: 'うら', 崎: 'さき', 洲: 'す', 山: 'やま', 坂: 'さか', 尾: 'お', 台: 'だい', 根: 'ね', 峰: 'みね', 田: 'た', 野: 'の', 原: 'はら', 町: 'まち', 沢: 'さわ', 作: 'さく', 森: 'もり', 林: 'ばやし', 木: 'き', 谷: 'や', 見: 'み', 塚: 'づか', 屋: 'や', 部: 'べ', 倉: 'くら', 池: 'いけ', 井: 'い', が丘: 'がおか', ヶ丘: 'がおか', 園: 'えん', 湾: 'わん', 口: 'ぐち', 前: 'まえ' };
const YOMI_D = { 北: 'きた', 南: 'みなみ', 東: 'ひがし', 西: 'にし', 新: 'しん', 上: 'かみ', 下: 'しも', 中: 'なか' };
const YOMI_X = { 三木: 'みき', 小川: 'おがわ', 小田: 'おだ', 神田: 'かんだ', 神崎: 'かんざき', 黒田: 'くろだ', 宮崎: 'みやざき', 長谷: 'はせ', 五島: 'ごとう', 石田: 'いしだ', 岩田: 'いわた', 高田: 'たかだ', 小島: 'こじま', 宮島: 'みやじま', 金沢: 'かなざわ', 熊谷: 'くまがや', 越谷: 'こしがや', 長田: 'ながた', 平田: 'ひらた', 大川: 'おおかわ', 早川: 'はやかわ', 古川: 'ふるかわ', 黒川: 'くろかわ', 白川: 'しらかわ', 宮川: 'みやがわ', 鶴見: 'つるみ', 神津: 'こうづ', 大津: 'おおつ', 市川: 'いちかわ', 長崎: 'ながさき', 高崎: 'たかさき', 柴崎: 'しばさき', 石崎: 'いしざき', 松崎: 'まつざき', 岩崎: 'いわさき', 宮沢: 'みやざわ', 大沢: 'おおさわ', 平塚: 'ひらつか', 大塚: 'おおつか', 石橋: 'いしばし', 高橋: 'たかはし', 小林: 'こばやし', 若林: 'わかばやし', 千田: 'せんだ', 八島: 'やしま', 七島: 'ななしま' };
const REND = { 田: 'だ', 川: 'がわ', 崎: 'ざき', 島: 'じま', 沢: 'ざわ', 坂: 'ざか', 橋: 'ばし', 倉: 'ぐら' };
function yomi(name) { return yomiParts(name).join(''); }
function yomiParts(name) {
  let s = name.replace(/駅$/, ''), out = '', parts = []; const cut = () => { if (out) parts.push(out); out = ''; };
  const rend = hash2(name.length, name.charCodeAt(0), name.charCodeAt(name.length - 1)) < 0.45;
  for (let L = Math.min(3, s.length); L >= 2; L--) { const t = s.slice(-L); if (YOMI_X[t] && (s.length === L || YOMI_D[s[0]] && s.length === L + 1)) { const pre = s.slice(0, s.length - L); const o = [...(pre ? [YOMI_D[pre]] : []), YOMI_X[t]]; o.dir = pre ? 1 : 0; return o; } }
  const kana = c => /[ぁ-ゖー]/.test(c);
  let n = 0; const take = dict => { for (let L = 3; L >= 1; L--) { const p = s.slice(0, L); if (dict[p]) { let r = dict[p]; if (dict === YOMI_T && n === 1 && L === 1 && REND[p] && rend) r = REND[p]; if (p === 'ヶ丘' || p === 'が丘') { out += r; s = s.slice(L); n++; return true; } cut(); out = r; s = s.slice(L); n++; return true; } }
    if (s && kana(s[0])) { cut(); while (s && kana(s[0])) { out += s[0]; s = s.slice(1); } n++; return true; } return false; };
  if (s.length > 1 && YOMI_D[s[0]] && !YOMI_H[s.slice(0, 2)]) { parts.push(YOMI_D[s[0]]); parts.dir = 1; s = s.slice(1); }
  if (!take(YOMI_H) && !take(YOMI_T)) return [];
  while (s) if (!take(YOMI_T) && !take(YOMI_H)) return [];
  cut();
  // 「本」「みどり」＋「がおか」のように続けて読む部品はくっつける
  const o = []; for (const p of parts) { if (o.length && /^(が|ヶ)/.test(p)) o[o.length - 1] += p; else o.push(p); } o.dir = parts.dir; return o;
}
function romajiName(name) { // 駅名標用：「北」「新」などの後と、母音が続く所はハイフンで区切る（Kita-Senju, Suzukake-en）
  const ps = yomiParts(name); if (!ps.length) return '';
  const rs = ps.map(p => romaji(p).toLowerCase()); let o = rs[0];
  for (let k = 1; k < rs.length; k++) { const prev = o.slice(-1), nx = rs[k][0]; if (k === 1 && ps.dir) o += '-' + rs[k].charAt(0).toUpperCase() + rs[k].slice(1); else if (/[aiueo]/.test(nx) && /[aiueon]/.test(prev)) o += '-' + rs[k]; else o += rs[k]; }
  o = o.replace(/n(?=[bmp])/g, 'm'); return o.charAt(0).toUpperCase() + o.slice(1);
}
const KANA_R = { きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo', しゃ: 'sha', しゅ: 'shu', しょ: 'sho', ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho', にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo', ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo', みゃ: 'mya', みゅ: 'myu', みょ: 'myo', りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo', ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo', じゃ: 'ja', じゅ: 'ju', じょ: 'jo', びゃ: 'bya', びゅ: 'byu', びょ: 'byo', ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo' };
'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ'.split('').forEach((c, k) =>
  KANA_R[c] = 'a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no ha hi fu he ho ma mi mu me mo ya yu yo ra ri ru re ro wa o n ga gi gu ge go za ji zu ze zo da ji zu de do ba bi bu be bo pa pi pu pe po'.split(' ')[k]);
function romaji(h) {
  let o = '';
  for (let k = 0; k < h.length; k++) {
    if (h[k] === 'っ') { const n = KANA_R[h.slice(k + 1, k + 3)] || KANA_R[h[k + 1]] || ''; o += n[0] === 'c' ? 't' : n[0] || ''; continue; }
    const two = KANA_R[h.slice(k, k + 2)]; if (two) { o += two; k++; continue; }
    if (h[k] === 'ー') continue; o += KANA_R[h[k]] || '';
  }
  o = o.replace(/ou/g, 'o').replace(/uu/g, 'u').replace(/oo(?=.)/g, 'o').replace(/n(?=[bmp])/g, 'm');
  return o.charAt(0).toUpperCase() + o.slice(1);
}

/* ---------- 鉄道の路線：線路のつながりから駅の並び順を求める ---------- */
const LINEC = ['#00933f', '#e4007f', '#0a6fd1', '#e07b00', '#7b3fb5', '#00a0a0'];
function computeLinesAuto() {
  const rc = new Int32Array(N).fill(-1), comps = [];
  for (let s = 0; s < N; s++) { if (!S.rail[s] || rc[s] >= 0) continue; const c = []; rc[s] = comps.length; const q = [s];
    while (q.length) { const i = q.pop(); c.push(i); const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (S.rail[j] && rc[j] < 0) { rc[j] = comps.length; q.push(j); } } }
    comps.push(c); }
  const deg = i => { const x = i % W, y = (i / W) | 0; let d = 0; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) d++; else if (S.rail[ny * W + nx]) d++; } return d; };
  const edgeNb = i => { const x = i % W, y = (i / W) | 0; const e = x === W - 1 ? 'E' : x === 0 ? 'W' : y === 0 ? 'N' : ''; if (!e) return null;
    const c = S.neighbors.filter(n => (n.edge === 'NE' ? 'N' : n.edge) === e); return c.sort((a, b) => Math.hypot(a.ex - x, a.ey - y) - Math.hypot(b.ex - x, b.ey - y))[0] || null; };
  const lines = []; D.stLine = {};
  comps.forEach(c => {
    const st = S.facs.filter(f => f.t === 'station' && rc[f.y * W + f.x] === comps.indexOf(c)); if (!st.length) return;
    const ends = c.filter(i => deg(i) <= 1 || edgeNb(i)), xs = c.map(i => i % W), ys = c.map(i => (i / W) | 0), horiz = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
    const key = i => horiz ? i % W : (i / W) | 0, start = (ends.length ? ends : c).reduce((m, i) => key(i) < key(m) ? i : m);
    const dist = new Map([[start, 0]]), q = [start];
    for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W, y = (i / W) | 0; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (S.rail[j] && !dist.has(j)) { dist.set(j, dist.get(i) + 1); q.push(j); } } }
    st.sort((a, b) => dist.get(a.y * W + a.x) - dist.get(b.y * W + b.x));
    /* 列車が走る道筋：いちばん遠い端から、距離が1ずつ減る隣をたどって起点まで戻る */
    const farEnd = c.reduce((m, i) => dist.get(i) > dist.get(m) ? i : m, start), path = [farEnd];
    for (let i = farEnd; dist.get(i) > 0;) { const x = i % W, y = (i / W) | 0; let nx2 = -1;
      for (const [dx, dy] of DIRS) { const ax = x + dx, ay = y + dy; if (ax < 0 || ay < 0 || ax >= W || ay >= H) continue; const j = ay * W + ax; if (dist.get(j) === dist.get(i) - 1) { nx2 = j; break; } }
      if (nx2 < 0) break; path.push(nx2); i = nx2; }
    path.reverse();
    const far = c.reduce((m, i) => dist.get(i) > dist.get(m) ? i : m, start);
    const nbA = edgeNb(start), nbB = far !== start ? edgeNb(far) : null, id = Math.min(...st.map(f => f.id)), k = lines.length;
    const nm = nameOf('L' + id, (nbA || nbB) ? (nbB || nbA).name.replace(/(市|町|村)$/, '') + '線' : cityBase() + '線');
    const L = { id, name: nm, color: LINEC[k % LINEC.length], code: String.fromCharCode(65 + k), stations: st, from: nbA, to: nbB, tiles: c, path, riders: 0 };
    for (const f of st) { f.riders = stationRiders(f); L.riders += f.riders; }
    st.forEach((f, n) => D.stLine[f.id] = { line: L, idx: n });
    lines.push(L);
  });
  D.lines = lines;
}
/* 駅の1日の乗車人数（目安）：半径8マスの住民と働く人から、近いほど多く数える */
/* ---------- 路線網：線路はドラッグ1回ごとに「路線」として記録（S.rlines）。交差しても別の路線のまま ---------- */
function computeLines() {
  if (!S.rlines && S.rail.some(v => v)) { computeLinesAuto(); S.rlines = (D.lines || []).filter(L => L.path && L.path.length > 1).map((L, k) => ({ id: k + 1, t: L.path.slice() })); S.rlid = S.rlines.length + 1; }
  if (S.rlines) computeLinesNet(); else computeLinesAuto();
  const lines = D.lines;
  /* 開業した路線の駅名は固定する（あとから町名が変わっても、駅名は勝手に変わらない） */
  for (const L of lines) if (L.stations.some(f => f.active)) for (const f of L.stations) if (f.active && !(S.names && S.names['f' + f.id])) { S.names = S.names || {}; S.names['f' + f.id] = facName(f); }
  /* 開業の知らせ：駅が動き出した路線を初めて見たとき（読み込み直後の1回目は記録だけ） */
  const open = lines.filter(L => L.stations.some(f => f.active));
  if (!D.linesSeen) { D.linesSeen = new Set(open.map(L => L.id)); return; }
  for (const L of open) if (!D.linesSeen.has(L.id)) { D.linesSeen.add(L.id); if (!S.gen && HOOK.lineOpen) HOOK.lineOpen(L); }
}
const near1 = (a, b) => Math.abs(a % W - b % W) <= 1 && Math.abs(((a / W) | 0) - ((b / W) | 0)) <= 1;
/* 線路を引いたら路線に記録：既存の路線の端から続けて引けば、その路線を延ばす */
function addRailLine(tiles) {
  if (!S.rlines) { if (S.rail.some((v, i) => v && !tiles.includes(i))) { computeLinesAuto(); S.rlines = (D.lines || []).filter(L => L.path && L.path.length > 1).map((L, k) => ({ id: k + 1, t: L.path.slice() })); S.rlid = S.rlines.length + 1; } else { S.rlines = []; S.rlid = 1; } }
  const t = tiles.filter((v, k) => k === 0 || v !== tiles[k - 1]); if (t.length < 2) return; const a = t[0], b = t[t.length - 1];
  for (const L of S.rlines) { const lt = L.t, s0 = lt[0], s1 = lt[lt.length - 1];
    if (near1(s1, a)) { L.t = lt.concat(t.filter(i => i !== s1)); return; } if (near1(s1, b)) { L.t = lt.concat(t.slice().reverse().filter(i => i !== s1)); return; }
    if (near1(s0, b)) { L.t = t.filter(i => i !== s0).concat(lt); return; } if (near1(s0, a)) { L.t = t.slice().reverse().filter(i => i !== s0).concat(lt); return; } }
  S.rlines.push({ id: S.rlid++, t });
}
function computeLinesNet() {
  const lines = []; D.stLine = {}; D.stLines = {}; const stAt = new Map(S.facs.filter(f => f.t === 'station').map(f => [f.y * W + f.x, f]));
  const edgeNb = i => { const x = i % W, y = (i / W) | 0; const e = x === W - 1 ? 'E' : x === 0 ? 'W' : y === 0 ? 'N' : ''; if (!e) return null; return S.neighbors.filter(n => (n.edge === 'NE' ? 'N' : n.edge) === e).sort((p, q) => Math.hypot(p.ex - x, p.ey - y) - Math.hypot(q.ex - x, q.ey - y))[0] || null; };
  for (const rl of S.rlines) {
    /* 撤去された所があれば、残っているいちばん長いひと続きを使う */
    let best = [], cur = []; for (const i of rl.t) { if (S.rail[i] && (!cur.length || near1(cur[cur.length - 1], i))) cur.push(i); else { if (cur.length > best.length) best = cur; cur = S.rail[i] ? [i] : []; } } if (cur.length > best.length) best = cur;
    let path = best; if (path.length < 2) continue;
    const a = path[0], b = path[path.length - 1], horiz = Math.abs(a % W - b % W) >= Math.abs(((a / W) | 0) - ((b / W) | 0));
    if (horiz ? a % W > b % W : a > b) path = path.slice().reverse();
    const st = [], seen = new Set(); for (const i of path) { const f = stAt.get(i); if (f && !seen.has(f.id)) { seen.add(f.id); st.push(f); } } if (!st.length) continue;
    const k = lines.length, id = 1000 + rl.id, nbA = edgeNb(path[0]), nbB = edgeNb(path[path.length - 1]);
    const nm = nameOf('L' + id, (nbA || nbB) ? (nbB || nbA).name.replace(/(市|町|村)$/, '') + '線' : cityBase() + (k ? ['', '中央', '環状', T.water.some(v => v === 2) ? '臨海' : '北部', '山手', '南北'][k % 6] || k + 1 : '') + '線');
    const L = { id, name: nm, color: LINEC[k % LINEC.length], code: String.fromCharCode(65 + k), stations: st, from: nbA, to: nbB, tiles: path, path, riders: 0 };
    st.forEach((f, n) => { if (!D.stLine[f.id]) D.stLine[f.id] = { line: L, idx: n }; (D.stLines[f.id] = D.stLines[f.id] || []).push(L); });
    lines.push(L);
  }
  /* 同じ名前の路線ができたら、2本目以降に番号をつける */
  const used = new Map(); for (const L of lines) { const n = used.get(L.name) || 0; used.set(L.name, n + 1); if (n && !(S.names && S.names['L' + L.id])) L.name = L.name.replace(/線$/, '') + ['', '第二', '第三', '第四'][n] + '線'; }
  for (const L of lines) if (S.lcol && S.lcol[L.id]) L.color = S.lcol[L.id]; /* 自分で選んだ路線の色 */
  for (const f of S.facs) if (f.t === 'station') f.riders = D.stLines[f.id] ? stationRiders(f) : 0;
  for (const L of lines) { for (const f of L.stations) L.riders += f.riders / D.stLines[f.id].length; L.riders = Math.round(L.riders); }
  D.lines = lines;
}
function stationRiders(f) {
  if (!f.active) return 0; let v = 0;
  for (let y = Math.max(0, f.y - 8); y <= Math.min(H - 1, f.y + 8); y++) for (let x = Math.max(0, f.x - 8); x <= Math.min(W - 1, f.x + 8); x++) {
    const d = Math.hypot(x - f.x, y - f.y); if (d > 8) continue; const i = y * W + x, z = S.zone[i], l = S.lvl[i]; if (!z || !l) continue;
    v += (ZDEF[z].pop[l] * 0.22 + ZDEF[z].jobs[l] * 0.18) * (1 - d / 9); }
  return Math.round(v * (D.railLinks && D.railLinks.size ? 1.3 : 1) / 10) * 10;
}
function stationSignData(f) {
  const s = D.stLine && D.stLine[f.id]; const nm = facName(f).replace(/駅$/, ''), y = nameOf('y' + f.id, yomi(nm));
  if (!s) return { nm, y, ro: S.names && S.names['y' + f.id] ? romaji(y) : romajiName(nm), prev: '', next: '', no: '', color: '#666', line: '' };
  const L = s.line, st = L.stations, pn = st[s.idx - 1], nx = st[s.idx + 1], short = g => facName(g).replace(/駅$/, '');
  return { nm, y, ro: S.names && S.names['y' + f.id] ? romaji(y) : romajiName(nm), prev: pn ? short(pn) : L.from ? L.from.name + '方面' : '', next: nx ? short(nx) : L.to ? L.to.name + '方面' : '', no: (D.stLines && D.stLines[f.id] && D.stLines[f.id].length > 1 ? D.stLines[f.id] : [L]).map(M => M.code + String(M.stations.indexOf(f) + 1).padStart(2, '0')).join('/'), color: L.color, line: L.name };
}
