'use strict';
/* ---------- 住民キャラ：名前と性格のある住民。歩いているときに出会い、ちいさな「お願い」をくれる ---------- */
const FOLK_GIVEN = ['はるか', 'ゆうと', 'さくら', 'そうた', 'みお', 'けんじ', 'ちよ', 'たけし', 'あおい', 'まこと', 'ひなた', 'しげる', 'えみ', 'りく', 'ふみ', 'かずお'];
const FOLK_FACE = ['👵', '👴', '👩', '👨', '🧑', '👧', '👦', '👩‍🦳', '🧓', '👨‍🦱'];
const FOLK_FACES = { はるか: ['👩', '👧'], さくら: ['👩', '👧'], みお: ['👧', '👩'], ちよ: ['👵'], あおい: ['👩', '🧑'], ひなた: ['🧑', '👧'], えみ: ['👩', '👩‍🦳'], ふみ: ['👵', '👩‍🦳'], ゆうと: ['👦', '👨'], そうた: ['👦', '👨'], けんじ: ['👨', '👨‍🦱'], たけし: ['👨', '🧓'], まこと: ['👨', '🧑'], しげる: ['👴', '🧓'], りく: ['👦'], かずお: ['👴', '🧓'] };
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
/* お願いは5段階。かなえるたびに次のお願いが来て、なかよし度が上がる */
const nd = (c, n = 1) => (i, r) => cntNear(i, r, j => S.deco[j] === c) >= n, np = (t, n = 1) => (i, r) => (S.props || []).filter(p => p.t === t && Math.hypot(p.i % W - i % W, ((p.i / W) | 0) - ((i / W) | 0)) <= r).length >= n,
  nf = re => (i, r) => near(i, r, j => D.facAt[j] >= 0 && re.test(S.facs[D.facAt[j]].t)), nz = (z, lv = 1, n = 1) => (i, r) => cntNear(i, r, j => S.zone[j] === z && S.lvl[j] >= lv) >= n, any = (...fs) => (i, r) => fs.some(f => f(i, r));
const W_ = (wish, tool, r, ok) => ({ wish, tool, r, ok });
const FOLK_STEPS = {
  flower: [W_('家の近くに花壇があったらうれしいな', 'deco6', 5, nd(6)), W_('近くの道に桜並木があったら、春が楽しみになるなあ', 'deco2', 6, nd(2)), W_('花を見ながら休める公園がほしいな', 'park', 6, nf(/park/)), W_('シンボルになる大きな木を植えてほしいな', 'p_bigtree', 6, np('bigtree')), W_('花壇をもっと増やして、花の町にしたい！（4マス）', 'deco6', 6, nd(6, 4))],
  sakura: [W_('近くに桜並木がほしいなあ', 'deco2', 6, nd(2)), W_('桜並木をもっと長くしてほしい（5マス）', 'deco2', 8, nd(2, 5)), W_('お花見ができる広場がほしいな', 'deco5', 7, nd(5)), W_('桜の下にベンチがあったら最高', 'p_bench', 6, np('bench')), W_('町じゅう桜でいっぱいに！（桜並木12マス）', 'deco2', 12, nd(2, 12))],
  train: [W_('歩いて行ける所に駅ができたら毎日乗るのに', 'station', 8, nf(/station/)), W_('乗り換えができる2本目の路線がほしい！', 'rail', 99, () => (D.lines || []).length >= 2), W_('高架の線路って、かっこいいよね（5マス）', 'rail', 99, () => cntAll(i => S.rail[i] === 2) >= 5), W_('駅前に時計台があったら待ち合わせにぴったり', 'p_clock', 10, np('clock')), W_('駅がもっと増えたらいいな（駅5つ）', 'station', 99, () => S.facs.filter(f => f.t === 'station').length >= 5)],
  food: [W_('近くにお店が増えたらうれしい', 'z3', 5, nz(3)), W_('もう少し大きなお店も近くにほしいな', 'z3', 7, nz(3, 2, 2)), W_('雨でも歩ける商店街（アーケード）がほしい', 'deco3', 9, nd(3)), W_('のどがかわいたときの自販機がほしい', 'p_vending', 5, np('vending')), W_('食べ歩きできる広場があったらなあ', 'deco5', 8, nd(5))],
  kids: [W_('子どもを遊ばせられる公園が近くにほしい', 'park', 6, nf(/park/)), W_('公園で見守るときのベンチがほしいな', 'p_bench', 6, np('bench')), W_('通学路に街灯があると安心です', 'p_lamp', 6, np('lamp')), W_('歩いて通える学校が近くにあれば', 'school', 10, nf(/school/)), W_('親子でお散歩できる遊歩道がほしいな', 'deco4', 9, nd(4))],
  night: [W_('帰り道に街灯があると安心なんだけど', 'p_lamp', 3, np('lamp')), W_('街灯をもう少し増やしてほしいな（3本）', 'p_lamp', 5, np('lamp', 3)), W_('夜でもにぎやかな商店街があったらなあ', 'deco3', 9, nd(3)), W_('夜空に映える時計台があったらすてき', 'p_clock', 9, np('clock')), W_('夜道をもっと明るく！（街灯8本）', 'p_lamp', 9, np('lamp', 8))],
  history: [W_('町の名所になるような銅像か鳥居があったらなあ', 'p_statue', 7, any(np('statue'), np('torii'))), W_('鳥居のある小さな神社がほしいな', 'p_torii', 8, np('torii')), W_('昔の宿場みたいに、道に並木があったらいいな', 'deco1', 8, nd(1, 3)), W_('町を見守る大きな木を植えてほしい', 'p_bigtree', 8, np('bigtree')), W_('町の歴史を語れる時計台がほしい', 'p_clock', 10, np('clock'))],
  walker: [W_('ひと休みできるベンチか遊歩道がほしいな', 'p_bench', 5, any(np('bench'), nd(4))), W_('川や公園をめぐる遊歩道がほしい（3マス）', 'deco4', 9, nd(4, 3)), W_('木かげを歩ける並木道があったらなあ', 'deco1', 7, nd(1, 3)), W_('散歩の途中で水が買える自販機を', 'p_vending', 6, np('vending')), W_('ゴールにしたくなる広場がほしい', 'deco5', 9, nd(5))],
};
function folkWish(f) { const st = FOLK_STEPS[f.trait] || []; return st[Math.min(f.stage || 0, st.length - 1)]; }
function cntNear(i, r, f) { const x = i % W, y = (i / W) | 0; let n = 0; for (let yy = Math.max(0, y - r); yy <= Math.min(H - 1, y + r); yy++) for (let xx = Math.max(0, x - r); xx <= Math.min(W - 1, x + r); xx++) if (Math.hypot(xx - x, yy - y) <= r && f(yy * W + xx)) n++; return n; }
function cntAll(f) { let n = 0; for (let i = 0; i < N; i++) if (f(i)) n++; return n; }
function near(i, r, f) { const x = i % W, y = (i / W) | 0; for (let yy = Math.max(0, y - r); yy <= Math.min(H - 1, y + r); yy++) for (let xx = Math.max(0, x - r); xx <= Math.min(W - 1, x + r); xx++) if (Math.hypot(xx - x, yy - y) <= r && f(yy * W + xx)) return true; return false; }
function nearProp(i, r, t) { const x = i % W, y = (i / W) | 0; return (S.props || []).some(p => p.t === t && Math.hypot(p.i % W - x, ((p.i / W) | 0) - y) <= r); }
function folkRnd(k) { return hash2(k * 17 + 3, k * 29 + 11, S.seed + 4242); }
/* 住民をつくる（街ごとに決まる）。住宅のあるマスに住む */
function ensureFolks() {
  if (S.folks && S.folks.length) { fixFaces(); for (const f of S.folks) if (!(S.zone[f.home] === 1 || S.zone[f.home] === 2) || !S.lvl[f.home]) { const h = pickHome(f.id); if (h >= 0) f.home = h; } return S.folks; }
  const homes = []; for (let i = 0; i < N; i++) if ((S.zone[i] === 1 || S.zone[i] === 2) && S.lvl[i] && D.accDist[i] <= 2) homes.push(i);
  if (homes.length < 10) return (S.folks = []);
  const keys = Object.keys(FOLK_TRAIT), sur = typeof BLD !== 'undefined' ? BLD.sur : ['山田', '中村', '小林'], used = new Set(); S.folks = [];
  const far = h => [...used].every(u => Math.hypot(u % W - h % W, ((u / W) | 0) - ((h / W) | 0)) >= 7), usedSur = new Set();
  for (let k = 0; k < 8; k++) { let home = homes[Math.floor(folkRnd(k) * homes.length)]; for (let t = 1; !far(home) && t < 60; t++) home = homes[Math.floor(folkRnd(k + t * 31) * homes.length)]; used.add(home);
    let sn = sur[Math.floor(folkRnd(k + 100) * sur.length)]; for (let t = 1; usedSur.has(sn) && t < 30; t++) sn = sur[Math.floor(folkRnd(k + 100 + t * 7) * sur.length)]; usedSur.add(sn);
    S.folks.push({ id: k, name: sn + ' ' + FOLK_GIVEN[Math.floor(folkRnd(k + 200) * FOLK_GIVEN.length)], face: null, trait: keys[k % keys.length], home, hearts: 0, met: false, wish: null, wait: Math.floor(folkRnd(k + 400) * 6) }); }
  fixFaces(); return S.folks;
}
function fixFaces() { for (const f of S.folks || []) { const g = f.name.split(' ')[1], a = FOLK_FACES[g]; if (a && !a.includes(f.face)) f.face = a[f.id % a.length]; else if (!f.face) f.face = FOLK_FACE[f.id % FOLK_FACE.length]; } }
function pickHome(k) { const c = []; for (let i = 0; i < N; i++) if ((S.zone[i] === 1 || S.zone[i] === 2) && S.lvl[i]) c.push(i); return c.length ? c[Math.floor(folkRnd(k + S.month) * c.length)] : -1; }
/* 毎月：お願いの達成を確かめる・新しいお願い */
function folksTick() {
  if (S.mode !== 'free' || !S.folks || !S.folks.length) { if (S.mode === 'free' && S.month % 6 === 0) ensureFolks(); return; }
  for (const f of S.folks) {
    if (f.stage == null) f.stage = f.hearts || 0;
    if (!((S.zone[f.home] === 1 || S.zone[f.home] === 2) && S.lvl[f.home])) { const h = nearHome(f.home); if (h >= 0) { f.home = h; f.wish = f.wish ? { m: S.month } : null; /* 家がなくなったら近くへ引っ越す */
      if (f.met && typeof pushVoice === 'function') pushVoice({ who: `${f.face} ${f.name}さん`, t: `${addressOf(h).replace(S.name + ' ', '')}に引っ越しました。これからもよろしくね！`, i: h, mood: '0', folk: f.id });  if (f.met && f.wish && HOOK.toast) HOOK.toast(`${f.face} ${f.name}さんが引っ越しました`, 'お願いの場所が変わりました。地図のピンク色の円を見てください'); if (typeof R !== 'undefined' && R.folkMark != null && f.wish) R.folkMark = h; } }
    const w = folkWish(f); if (!w) continue;
    if (f.wish) { if (w.ok(f.home, w.r)) folkThanks(f, w); continue; }
    if (!f.met || f.stage >= (FOLK_STEPS[f.trait] || []).length) continue;
    if (--f.wait <= 0) { if (w.ok(f.home, w.r)) folkThanks(f, w); else f.wish = { m: S.month }; }
  }
}
function folkThanks(f, w) {
  f.wish = null; f.hearts = Math.min(5, (f.hearts || 0) + 1); f.stage = (f.stage || 0) + 1; f.lastTool = w.tool; f.thanks = S.month; f.wait = 6 + Math.floor(folkRnd(f.id + S.month) * 8);
  if (typeof R !== 'undefined' && R.folkMark === f.home) R.folkMark = null;
  if (typeof pushVoice === 'function') pushVoice({ who: `${f.face} ${f.name}さん`, t: vThanks(f), i: f.home, mood: '+', folk: f.id });
  if (HOOK.toast) HOOK.toast(`${f.face} ${f.name}さんのお願いがかないました`, `なかよし度 ${'♥'.repeat(f.hearts)}${'♡'.repeat(5 - f.hearts)}${f.hearts >= 5 ? '　大のなかよし！' : ''}`);
}
function nearHome(i0) { const x0 = i0 % W, y0 = (i0 / W) | 0; let best = -1, bd = 1e9; for (let i = 0; i < N; i++) if ((S.zone[i] === 1 || S.zone[i] === 2) && S.lvl[i] && !(S.folks || []).some(f => f.home === i)) { const d = Math.hypot(i % W - x0, ((i / W) | 0) - y0); if (d < bd) { bd = d; best = i; } } return best; }
const THANKS = { deco6: '花壇、ありがとう！ 毎朝水をあげてます🌷', deco2: '桜並木、ありがとう！ 春がたのしみ🌸', park: '公園、ありがとう！ 毎日行ってます🌳', station: '駅ができた！ さっそく乗ってきました🚃', rail: '新しい線路、見に行ってきました🚃', z3: '新しいお店、さっそく行ってきた😋', deco3: 'アーケード、雨の日もうれしい☔', p_vending: '自販機、さっそく使いました🥤', deco5: '広場、気持ちいいね☀️', p_bench: 'ベンチでひと休みしてます🪑', p_lamp: '街灯のおかげで夜道が明るくなりました💡', school: '学校が近くて助かります🏫', deco4: '遊歩道、毎日歩いてます👟', p_clock: '時計台、待ち合わせにぴったり🕰️', p_statue: '名所ができて、町の自慢がふえました', p_torii: '鳥居の前で手を合わせてきました⛩️', deco1: '並木道、木かげが気持ちいい🌳', p_bigtree: '大きな木、町のシンボルですね🌳' };
function vThanks(f) { return THANKS[f.lastTool] || 'ありがとう！ この町がもっと好きになりました'; }
/* 歩いている人のそばにいる住民（家から2マス以内） */
function folkNear(px, py) { if (!S.folks) return null; let best = null, bd = 2.6; for (const f of S.folks) { const d = Math.hypot(f.home % W + 0.5 - px, ((f.home / W) | 0) + 0.5 - py); if (d < bd) { bd = d; best = f; } } return best; }
function folkHello(f, first) { const tr = FOLK_TRAIT[f.trait], se = { spring: '春ですね', summer: '暑いですね', autumn: 'すずしくなりましたね', winter: '寒いですね' }[seasonOf()]; return (!first ? `${se}。` : 'はじめまして！ ') + tr.hello[(S.month + f.id) % tr.hello.length] + '。'; }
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
  for (const s of STAMPS) if (!S.stamps[s.k]) { let ok = false; try { ok = s.ok(); } catch (e) { } if (ok) { S.stamps[s.k] = S.month || 0.01; got.push(s); } }
  if (!silent) for (const s of got.slice(0, 2)) { if (HOOK.toast) HOOK.toast(`${s.ic} スタンプ「${s.n}」をもらいました`, `スタンプ帳 ${Object.keys(S.stamps).length}/${STAMPS.length}`); }
  return got;
}
function stampNext() { /* まだのスタンプから、自分の手でとれるものを先におすすめ */ const left = STAMPS.filter(s => !(S.stamps || {})[s.k]); return left.find(s => !/^pop|fest/.test(s.k)) || left[0] || null; }
