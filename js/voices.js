'use strict';
/* ---------- 住民のつぶやき：街の状態から、住民の短い声を毎月つくる ----------
   S.voices = [{ m, who, t, i, mood }]（新しい順）。mood は '+'（うれしい）/ '-'（不満）/ '0'。 */
const VOICE_WHO = ['会社員', '高校生', '大学生', '主婦', '年金暮らし', '商店主', '保育士', '看護師', '運転手', '新社会人', '子育て中', '在宅ワーカー', '中学生', 'パート', '農家'];
const vpick = a => a[Math.floor(Math.random() * a.length)];

function voiceTile(pred) {
  /* 人が住んでいるマスを1つ選ぶ（条件があれば、それに合うマスから） */
  const c = []; for (let k = 0; k < 400; k++) { const i = Math.floor(Math.random() * N), z = S.zone[i]; if ((z === 1 || z === 2) && S.lvl[i] && (!pred || pred(i))) { c.push(i); if (c.length >= 3) break; } }
  return c.length ? vpick(c) : -1;
}
function voiceWho(i, who) {
  const a = i >= 0 ? addressOf(i).replace(S.name + ' ', '') : ''; return `${who || vpick(VOICE_WHO)}${a ? '・' + a.replace(/丁目$/, '丁目') : ''}`;
}
function nearPoi(i, types, r = 10) {
  if (!D.poi || i < 0) return null; const x = i % W, y = (i / W) | 0; let best = null, bd = r;
  for (const p of D.poi) { if (types && !types.includes(p.type)) continue; const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
  return best;
}
function nearStation(i, r = 9) {
  if (i < 0) return null; const x = i % W, y = (i / W) | 0; let best = null, bd = r;
  for (const f of S.facs) if (f.t === 'station' && f.active) { const d = Math.hypot(f.x - x, f.y - y); if (d < bd) { bd = d; best = f; } }
  return best;
}

/* 話題の候補。w：重み（0なら出ない）、i：話し手のマス、t：本文 */
function voiceTopics() {
  const u = D.util, t = D.tot, fl = D.flow, out = [], add = (w, mood, f, who) => { if (S.mode === 'free' && mood === '-') w *= 0.25; /* 自由につくる：不満は控えめ */ if (w > 0) out.push({ w, mood, f, who }); };
  const mo = S.month % 12 + 1, out1 = S.neighbors.find(n => n.conn && n.id === 'togo') || S.neighbors.find(n => n.conn);
  if (t.pop < 30) return out;
  add(u.waterShort ? 6 : 0, '-', () => vpick(['また断水…お風呂入れない', '水が出ない。役場なにしてるの', 'スーパーの水が売り切れてた😇', '洗濯できないまま3日目']));
  add(!u.waterShort && u.waterTight ? 2 : 0, '-', () => vpick(['最近シャワーの水が弱い気がする', '夏に断水しそうでこわい']));
  add(u.wasteShort ? 6 : 0, '-', () => vpick(['ごみ収集が来なくて、集積所が山になってる', 'カラスがすごい。ごみ何とかして', 'ごみの日なのに回収されてない…']));
  add(fl.unempRate > 0.08 && t.pop > 200 ? 5 : 0, '-', () => vpick(['面接、今月で10社目…', 'この町、仕事なさすぎ', `${out1 ? out1.name : '隣町'}まで働きに行くしかないかな`, 'ハローワークが混んでた']));
  add(fl.unempRate < 0.03 && t.pop > 800 ? 2 : 0, '+', () => vpick(['求人めっちゃ多い。バイトの時給上がってる', '就職すぐ決まった！']));
  add(D.avgCommute > 42 || D.avgCong > 0.9 ? 4 : 0, '-', () => vpick(['朝の渋滞えぐい。全然進まない', '通勤に1時間かかる…', '抜け道まで混んでる🚗🚗🚗', '電車があればなあ']));
  add(S.taxMem > 6 ? 3 : 0, '-', () => vpick(['住民税たかくない？', '固定資産税の通知を見て震えた', '税金上がるなら引っ越そうかな']));
  add(S.taxMem < -3 ? 2 : 0, '+', () => vpick(['税金安くて助かる', 'この町、住民税安いらしい']));
  add(u.untreated > 2000 ? 2 : 0, '-', () => vpick(['川がちょっと臭う…', '昔は川で泳げたのにね']));
  add(S.funds < 0 ? 3 : 0, '-', () => vpick(['町の財政がやばいってニュースで見た', '役場、お金ないらしい']));
  add(S.approval > 68 ? 3 : 0, '+', () => vpick(['この町住みやすいな〜', '引っ越してきて正解だった', `${S.name}好きだなあ`]));
  add(S.approval < 30 ? 4 : 0, '-', () => vpick(['首長かわってほしい', 'リコールの署名、回ってきた', '次の選挙は絶対行く']));
  add(S.hist && S.hist.length > 12 && t.pop > S.hist[S.hist.length - 13].pop * 1.06 ? 3 : 0, '+', () => vpick(['最近、新しい家がどんどん建ってる', '人増えたなあ', '近所に引っ越してきた家族があいさつに来た']));
  add(S.hist && S.hist.length > 12 && t.pop < S.hist[S.hist.length - 13].pop * 0.97 ? 3 : 0, '-', () => vpick(['空き家が増えてきた気がする', '友だちがまた引っ越していった']));
  /* 話し手の住んでいる場所による話題 */
  add(2, '0', i => { const p = nearPoi(i, ['conv', 'sup', 'rest']); return p ? vpick([`${p.name}、今日も混んでた`, `${p.name}の新商品おいしい`, `${p.name}の店員さんやさしい`]) : vpick(['近くにコンビニほしい', '買い物は車がないと無理']); });
  add(1.5, '-', i => D.cov.school[i] < 0.15 ? vpick(['小学校が遠すぎ。子どもが30分歩いてる', '学校の近くに住みたかった']) : null);
  add(1, '-', i => D.cov.hospital[i] < 0.15 ? vpick(['病院が遠い。救急車も時間かかるらしい', '熱が出ても病院まで遠い…']) : null);
  add(1, '+', i => D.cov.park[i] > 0.4 ? vpick(['近所の公園で犬の散歩🐕', '公園の桜がきれい', '子どもが毎日公園に行きたがる']) : null);
  add(2.5, '+', i => { const f = nearStation(i); return f ? vpick([`${facName(f)}から電車で一本。通勤らく`, `駅近、最高`, `${facName(f)}の近くにパン屋ができてほしい`]) : null; });
  add(1.5, '-', i => T.flood[i] > 0.5 ? vpick(['大雨のたびに家の前が冠水する…', '川の水位が気になって眠れない']) : null);
  add(1, '-', i => D.pol && D.pol[i] > 0.25 ? vpick(['工場の煙で洗濯物が干せない', 'トラックの音がうるさい']) : null);
  add(D.lines && D.lines.length ? 1.5 : 0, '+', () => { const L = vpick(D.lines); return vpick([`${L.name}の列車、今日も撮りに来た📷`, `${L.name}、夕方は混むね`, `${L.name}に乗って${L.to ? L.to.name : '終点'}まで行ってきた`]); }, '鉄道ファン');
  add(S.facs.some(f => f.t === 'port') ? 2.5 : 0, '+', () => vpick(['朝の漁港、活気があってすき🐟', '港で揚がったアジ、刺身で食べた', '港の夕焼けが毎日きれい', '漁船が帰ってくる時間に港を散歩', '魚市場の食堂、朝から行列', 'フェリーの汽笛が聞こえる']));
  add(S.bus && S.bus.length ? 1 : 0, '+', () => vpick(['バスが来てくれて助かる（祖母談）', 'バス、もう少し本数ほしい']));
  /* 季節 */
  const SEASON = { 1: ['あけおめ。初詣行ってきた', '寒すぎて布団から出られない'], 3: ['卒業式だった🌸'], 4: ['桜きれい🌸', '新学期はじまった'], 5: ['GWどこも混んでる'], 7: ['夏休みだ〜'], 8: ['暑すぎ。溶ける', '花火大会やってほしい🎆'], 10: ['秋祭りたのしかった'], 12: ['今年もあっという間だった', 'イルミネーション見たい'] };
  add(SEASON[mo] ? 1 : 0, '0', () => vpick(SEASON[mo]));
  return out;
}

function pushVoice(v) {
  S.voices = S.voices || []; S.voices.unshift({ m: S.month, ...v, likes: 1 + Math.floor(Math.random() * (v.mood === '0' ? 20 : 80)) });
  if (S.voices.length > 80) S.voices.length = 80; S.voiceNew = (S.voiceNew || 0) + 1;
  if (HOOK.voice) HOOK.voice(S.voices[0]);
}
function voicesTick() {
  if (!S || S.gen || S.tut >= 0 || D.tot.pop < 30) { S.voiceChron = (S.chron || []).length; return; }
  /* 年表の出来事への反応 */
  const ch = S.chron || [], from = Math.min(S.voiceChron ?? ch.length, ch.length);
  for (const c of ch.slice(from)) {
    const t = chronText(c); let s = null;
    if (/開業|開設|開通/.test(t)) s = vpick([`${t.replace(/が(開業|開設|開通)$/, '')}、さっそく行ってみた！`, `${t}だって。たのしみ`, `${t}。便利になるね`]);
    else if (/突破/.test(t)) s = `${t}！ この町も大きくなったなあ`;
    else if (/誘致/.test(t)) s = vpick([`${t}って本当？ 働き口が増えるかも`, `${t}。地元が盛り上がるといいな`]);
    if (s) { const i = voiceTile(); pushVoice({ who: voiceWho(i), t: s, i, mood: '+' }); }
  }
  S.voiceChron = ch.length;
  /* ふだんの声：だいたい月に1つ */
  if (Math.random() > 0.55) return;
  const tp = voiceTopics(); let tot = tp.reduce((a, b) => a + b.w, 0);
  for (let tries = 0; tries < 5 && tot > 0; tries++) {
    let r = Math.random() * tot, k = 0; while (r > tp[k].w) { r -= tp[k].w; k++; }
    const o = tp[k], i = voiceTile(), txt = o.f(i);
    if (txt && !(S.voices || []).slice(0, 40).some(v => v.t === txt)) { pushVoice({ who: voiceWho(i, o.who), t: txt, i, mood: o.mood }); return; }
  }
}
