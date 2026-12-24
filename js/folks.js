'use strict';
/* ---------- 住民キャラ：名前と性格のある住民。歩いているときに出会い、ちいさな「お願い」をくれる ---------- */
const FOLK_GIVEN = ['はるか', 'ゆうと', 'さくら', 'そうた', 'みお', 'けんじ', 'ちよ', 'たけし', 'あおい', 'まこと', 'ひなた', 'しげる', 'えみ', 'りく', 'ふみ', 'かずお'];
const FOLK_FACE = ['👵', '👴', '👩', '👨', '🧑', '👧', '👦', '👩‍🦳', '🧓', '👨‍🦱'];
const FOLK_TRAIT = {
  flower: { n: '花好き', hello: ['お花、育ててるんですよ', '季節の花を見るのが楽しみで'], wish: '家の近くに花壇があったらうれしいな', tool: 'deco6', r: 5, ok: (i, r) => near(i, r, j => S.deco[j] === 6) },
  sakura: { n: '桜好き', hello: ['春が待ちどおしいね', '桜の下でお弁当を食べたいなあ'], wish: '近くに桜並木がほしいなあ', tool: 'deco2', r: 6, ok: (i, r) => near(i, r, j => S.deco[j] === 2) },
  train: { n: '鉄道好き', hello: ['列車の音を聞くと元気が出るんです', '駅名標、集めてます'], wish: '歩いて行ける所に駅ができたら毎日乗るのに', tool: 'station', r: 8, ok: (i, r) => near(i, r, j => D.facAt[j] >= 0 && S.facs[D.facAt[j]].t === 'station') },
  food: { n: '食いしん坊', hello: ['おいしいお店、知りません？', '今日のお昼は何にしよう'], wish: '近くにお店が増えたらうれしい', tool: 'z3', r: 5, ok: (i, r) => near(i, r, j => S.zone[j] === 3 && S.lvl[j] > 0) },
  kids: { n: '子育て中', hello: ['子どもが元気すぎて…', '保育園のお迎えの途中です'], wish: '子どもを遊ばせられる公園が近くにほしい', tool: 'park', r: 6, ok: (i, r) => near(i, r, j => D.facAt[j] >= 0 && /park/.test(S.facs[D.facAt[j]].t)) },
  night: { n: '夜型', hello: ['夜の散歩が日課です', '星がきれいな夜が好き'], wish: '帰り道に街灯があると安心なんだけど', tool: 'p_lamp', r: 3, ok: (i, r) => nearProp(i, r, 'lamp') },
  history: { n: '物知り', hello: ['この辺りは昔、宿場だったんですよ', '町の歴史を調べてまして'], wish: '町の名所になるような銅像か鳥居があったらなあ', tool: 'p_statue', r: 7, ok: (i, r) => nearProp(i, r, 'statue') || nearProp(i, r, 'torii') },
  walker: { n: '散歩好き', hello: ['今日は1万歩が目標です', 'いい天気ですね'], wish: 'ひと休みできるベンチか遊歩道がほしいな', tool: 'p_bench', r: 5, ok: (i, r) => nearProp(i, r, 'bench') || near(i, r, j => S.deco[j] === 4) },
};
function near(i, r, f) { const x = i % W, y = (i / W) | 0; for (let yy = Math.max(0, y - r); yy <= Math.min(H - 1, y + r); yy++) for (let xx = Math.max(0, x - r); xx <= Math.min(W - 1, x + r); xx++) if (Math.hypot(xx - x, yy - y) <= r && f(yy * W + xx)) return true; return false; }
function nearProp(i, r, t) { const x = i % W, y = (i / W) | 0; return (S.props || []).some(p => p.t === t && Math.hypot(p.i % W - x, ((p.i / W) | 0) - y) <= r); }
function folkRnd(k) { return hash2(k * 17 + 3, k * 29 + 11, S.seed + 4242); }
/* 住民をつくる（街ごとに決まる）。住宅のあるマスに住む */
function ensureFolks() {
  if (S.folks && S.folks.length) { for (const f of S.folks) if (!(S.zone[f.home] === 1 || S.zone[f.home] === 2) || !S.lvl[f.home]) { const h = pickHome(f.id); if (h >= 0) f.home = h; } return S.folks; }
  const homes = []; for (let i = 0; i < N; i++) if ((S.zone[i] === 1 || S.zone[i] === 2) && S.lvl[i] && D.accDist[i] <= 2) homes.push(i);
  if (homes.length < 10) return (S.folks = []);
  const keys = Object.keys(FOLK_TRAIT), sur = typeof BLD !== 'undefined' ? BLD.sur : ['山田', '中村', '小林'], used = new Set(); S.folks = [];
  const far = h => [...used].every(u => Math.hypot(u % W - h % W, ((u / W) | 0) - ((h / W) | 0)) >= 7), usedSur = new Set();
  for (let k = 0; k < 8; k++) { let home = homes[Math.floor(folkRnd(k) * homes.length)]; for (let t = 1; !far(home) && t < 60; t++) home = homes[Math.floor(folkRnd(k + t * 31) * homes.length)]; used.add(home);
    let sn = sur[Math.floor(folkRnd(k + 100) * sur.length)]; for (let t = 1; usedSur.has(sn) && t < 30; t++) sn = sur[Math.floor(folkRnd(k + 100 + t * 7) * sur.length)]; usedSur.add(sn);
    S.folks.push({ id: k, name: sn + ' ' + FOLK_GIVEN[Math.floor(folkRnd(k + 200) * FOLK_GIVEN.length)], face: FOLK_FACE[Math.floor(folkRnd(k + 300) * FOLK_FACE.length)], trait: keys[k % keys.length], home, hearts: 0, met: false, wish: null, wait: Math.floor(folkRnd(k + 400) * 6) }); }
  return S.folks;
}
function pickHome(k) { const c = []; for (let i = 0; i < N; i++) if ((S.zone[i] === 1 || S.zone[i] === 2) && S.lvl[i]) c.push(i); return c.length ? c[Math.floor(folkRnd(k + S.month) * c.length)] : -1; }
/* 毎月：お願いの達成を確かめる・新しいお願い */
function folksTick() {
  if (S.mode !== 'free' || !S.folks || !S.folks.length) { if (S.mode === 'free' && S.month % 6 === 0) ensureFolks(); return; }
  for (const f of S.folks) {
    const tr = FOLK_TRAIT[f.trait];
    if (f.wish) { if (tr.ok(f.home, tr.r)) { f.wish = null; f.hearts = Math.min(5, f.hearts + 1); if (typeof R !== 'undefined' && R.folkMark === f.home) R.folkMark = null; f.wait = 8 + Math.floor(folkRnd(f.id + S.month) * 10); f.thanks = S.month;
        if (typeof pushVoice === 'function') pushVoice({ who: `${f.face} ${f.name}さん`, t: vThanks(f), i: f.home, mood: '+', folk: f.id }); if (HOOK.toast) HOOK.toast(`${f.face} ${f.name}さんのお願いがかないました`, `なかよし度 ${'♥'.repeat(f.hearts)}${'♡'.repeat(5 - f.hearts)}`); } continue; }
    if (f.met && --f.wait <= 0 && !tr.ok(f.home, tr.r)) f.wish = { m: S.month };
    else if (f.met && f.wait <= 0) f.wait = 12; /* もう満たされている：しばらくしてから */
  }
}
function vThanks(f) { const t = { flower: '花壇、ありがとう！ 毎朝水をあげてます🌷', sakura: '桜並木ができた！ 春がたのしみ🌸', train: '駅ができた！ さっそく乗ってきました🚃', food: '新しいお店、さっそく行ってきた😋', kids: '公園、子どもが大よろこびです', night: '街灯のおかげで夜道が明るくなりました💡', history: '名所ができて、町の自慢がふえました', walker: 'ひと休みできる場所ができた。散歩がもっと楽しい' }; return t[f.trait]; }
/* 歩いている人のそばにいる住民（家から2マス以内） */
function folkNear(px, py) { if (!S.folks) return null; let best = null, bd = 2.6; for (const f of S.folks) { const d = Math.hypot(f.home % W + 0.5 - px, ((f.home / W) | 0) + 0.5 - py); if (d < bd) { bd = d; best = f; } } return best; }
function folkHello(f) { const tr = FOLK_TRAIT[f.trait], se = { spring: '春ですね', summer: '暑いですね', autumn: 'すずしくなりましたね', winter: '寒いですね' }[seasonOf()]; return (f.met ? `${se}。` : 'はじめまして！ ') + tr.hello[(S.month + f.id) % tr.hello.length] + '。'; }
/* ---------- まちのスタンプ帳：ゆるい目標。期限も罰もなし ---------- */
const cnt = f => { let n = 0; for (let i = 0; i < N; i++) if (f(i)) n++; return n; };
const facN = t => S.facs.filter(f => t instanceof RegExp ? t.test(f.t) : f.t === t).length;
const propN = t => (S.props || []).filter(p => p.t === t).length;
const STAMPS = [
  { k: 'pop1', ic: '🏠', n: '人口1万人', h: '住宅地を広げよう', ok: () => D.tot.pop >= 10000 },
  { k: 'pop3', ic: '🏙️', n: '人口3万人', h: '高層の住宅や駅前の開発で', ok: () => D.tot.pop >= 30000 },
  { k: 'sta3', ic: '🚉', n: '駅が3つ', h: '鉄道で駅を置く', ok: () => facN('station') >= 3 },
  { k: 'line2', ic: '🔀', n: '2つの路線', h: '線路をもう1本引いて駅を2つ', ok: () => (D.lines || []).length >= 2 },
  { k: 'elev', ic: '🌉', n: '高架の線路', h: '鉄道を選んで「高架：あり」', ok: () => cnt(i => S.rail[i] === 2) >= 5 },
  { k: 'sakura', ic: '🌸', n: '桜並木 1km', h: '道路に桜並木を10マス', ok: () => cnt(i => S.deco[i] === 2) >= 10 },
  { k: 'namiki', ic: '🌳', n: '並木道 2km', h: '道路に並木を20マス', ok: () => cnt(i => S.deco[i] === 1) >= 20 },
  { k: 'arcade', ic: '🛍️', n: '商店街', h: 'アーケードを5マス', ok: () => cnt(i => S.deco[i] === 3) >= 5 },
  { k: 'park3', ic: '🌲', n: '公園が3つ', h: '公園を置く', ok: () => facN(/park/) >= 3 },
  { k: 'flower', ic: '🌷', n: '花の街', h: '花壇を8マス', ok: () => cnt(i => S.deco[i] === 6) >= 8 },
  { k: 'plaza', ic: '⛲', n: '噴水のある広場', h: '広場を2×2以上で', ok: () => cnt(i => S.deco[i] === 5) >= 4 },
  { k: 'lamp', ic: '💡', n: '明るい夜道', h: '街灯を10本', ok: () => propN('lamp') >= 10 },
  { k: 'statue', ic: '🗿', n: '町の名所', h: '銅像か時計台を置く', ok: () => propN('statue') + propN('clock') >= 1 },
  { k: 'bench', ic: '🪑', n: 'ひと休み', h: 'ベンチを5つ', ok: () => propN('bench') >= 5 },
  { k: 'pin', ic: '📍', n: '思い出の場所', h: '「書き込み」で3か所', ok: () => (S.pins || []).length >= 3 },
  { k: 'friend', ic: '🤝', n: 'はじめての知り合い', h: '「歩く」で住民と話す', ok: () => (S.folks || []).some(f => f.met) },
  { k: 'wish', ic: '💌', n: 'お願いをかなえた', h: '住民のお願いを1つ', ok: () => (S.folks || []).some(f => f.hearts > 0) },
  { k: 'best', ic: '💖', n: 'なかよし', h: 'ひとりと なかよし度3', ok: () => (S.folks || []).some(f => f.hearts >= 3) },
  { k: 'fest', ic: '🎆', n: 'お祭りの街', h: '季節のお祭りを3回', ok: () => Object.values(S.festN || {}).reduce((a, b) => a + b, 0) >= 3 },
  { k: 'walk', ic: '👟', n: 'さんぽ 5km', h: '「歩く」で歩いた距離の合計', ok: () => (S.walkKm || 0) >= 5 },
];
function stampsTick(silent) {
  if (S.mode !== 'free') return; S.stamps = S.stamps || {}; const got = [];
  for (const s of STAMPS) if (!S.stamps[s.k]) { let ok = false; try { ok = s.ok(); } catch (e) { } if (ok) { S.stamps[s.k] = S.month; got.push(s); } }
  if (!silent) for (const s of got.slice(0, 2)) { if (HOOK.toast) HOOK.toast(`${s.ic} スタンプ「${s.n}」をもらいました`, `スタンプ帳 ${Object.keys(S.stamps).length}/${STAMPS.length}`); }
  return got;
}
function stampNext() { /* まだのスタンプから、次のおすすめを1つ */ const s = STAMPS.find(s => !(S.stamps || {})[s.k]); return s || null; }
