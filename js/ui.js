'use strict';
{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SPEEDS = [0, 1400, 600, 220];
const SPEEDS_FREE = [0, 6000, 1400, 300]; /* 自由につくる：▶ はのんびり（1か月6秒） */
const U = { undo: [], userOv: 'none', straight: false, guideOff: false, tool: 'inspect', speed: 1, last: 0, tab: 'ov', drag: null, ptrs: new Map(), pinch: null, modalOpen: false, evq: [], tipq: [], lastTip: 0, inspect: -1, prevPop: 0, ver: -1, panelVer: -1, saveKey: 'zero-city-save-v1' };
const fmtN = v => Math.round(v).toLocaleString('ja-JP');
const pct = v => (v * 100).toFixed(0) + '%';

/* ---------- フック ---------- */
HOOK.tip = id => { if (!id || !TIPS[id] || S.tips[id] !== undefined) return; S.tips[id] = S.month; if (U.tipsOn) { U.tipq.push(id); U.tabsDirty = true; } }; // 解説はメニューでオンにしたときだけ出す
HOOK.toast = (t, b) => toast(t, b);
HOOK.year = (y, dp, df) => (y % 5) || (S && S.mode === 'free') ? 0 : toast(`${y}年（5年ごとのまとめ）`, `人口 ${dp >= 0 ? '+' : ''}${fmtN(dp)}人・資金 ${df >= 0 ? '+' : ''}${fmtMoney(df).replace('−', '-')}`);
HOOK.event = e => { if (S && e.choices && e.choices.length > 1 && !e.urgent) { U.inbox.push({ e, m: S.month }); renderInbox(); return; } U.evq.push(e); }; /* 引き継ぎモードでは、外からの打診は「📨」にためて、作業を止めない */
U.inbox = [];
function renderInbox() { const c = $('#inboxChip'); if (!c) return; U.inbox = U.inbox.filter(x => S.month - x.m <= 24); /* 2年たった打診は立ち消え */ const n = U.inbox.length; c.hidden = !n || !!(S && S.tut >= 0); if (n) c.textContent = `📨 打診 ${n}件`; }
function openInbox() { const x = U.inbox.shift(); renderInbox(); if (x) { U.evq.unshift(x.e); runEvents(); } }
HOOK.voice = v => { U.tabsDirty = true; if (U.tab === 'vo') { S.voiceNew = 0; U.panelVer = -1; } if (U.bubbles && v.i >= 0 && performance.now() - (R.bubbleAt || 0) > 20000) { R.bubble = { ...v, at: performance.now() }; R.bubbleAt = R.bubble.at; R.dirty = true; } };
HOOK.lineOpen = L => { const st = L.stations; chron(`${L.name}が開業`); U.evq.push({ title: `🚃 ${L.name} 開業！`, body: `${facName(st[0])}${st.length > 1 ? ' 〜 ' + facName(st[st.length - 1]) : ''}に列車が走り始めました。${L.from || L.to ? '隣町とも直通しています。' : ''}地図の上を列車が往復します。駅の近くは地価が上がり、車で通う人が減ります。`, choices: [{ t: '路線図を見る', fx: () => setTimeout(() => lineMap(L.id), 50) }, { t: '閉じる' }] }); };
HOOK.gameover = (t, b) => { U.evq.push({ title: t, body: b, choices: [{ t: '続ける' }, { t: '新しい街をつくる', fx: () => setTimeout(newGameDialog, 50) }] }); };

function toast(title, body, cls = '', btn) {
  const el = document.createElement('div'); el.className = 'toast ' + cls;
  el.innerHTML = `<b>${esc(title)}</b><div>${esc(body || '')}</div>`;
  if (btn) { const b = document.createElement('button'); b.textContent = btn.t; b.onclick = () => { btn.fn(); el.remove(); }; el.appendChild(b); }
  el.onclick = e => { if (e.target.tagName !== 'BUTTON') el.remove(); }; // タップで消せる
  $('#toasts').prepend(el); while ($('#toasts').children.length > 1) $('#toasts').lastChild.remove();
  setTimeout(() => el.remove(), cls === 'ev' ? 7000 : btn ? 6000 : 3800);
}
function showTip(id) { const t = TIPS[id]; if (S) { (S.tipsRead = S.tipsRead || {})[id] = 1; renderTabs(); } modal(`<p class="cat">Tips ／ ${esc(t.cat)}</p><h2>${esc(t.t)}</h2><p>${esc(t.b)}</p><div class="choices"><button class="primary" data-close>閉じる</button></div>`); }

/* ---------- モーダル ---------- */
function modal(html, onReady) {
  U.modalOpen = true; $('#mBody').innerHTML = html; $('#modal').hidden = false;
  $('#mBody').querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
  onReady && onReady($('#mBody'));
  const f = $('#mBody').querySelector('button,input,select'); f && f.focus();
}
function closeModal() { $('#modal').hidden = true; U.modalOpen = false; R.dirty = true; renderPanel(true); renderTop(); if (S) renderGuide(); }
function runEvents() {
  if (U.modalOpen || !U.evq.length) return;
  /* 選ぶことがない知らせ（政策の告知・災害の報告など）は、遊びを止めずに画面端のお知らせで出す */
  const e0 = U.evq[0], info = !e0.choices || e0.choices.length <= 1;
  if (info) { const now = performance.now(); if (now - (U.evToastAt || 0) < 4500) return; U.evq.shift(); U.evToastAt = now; const c = e0.choices && e0.choices[0]; if (c && c.fx) c.fx(); toast(e0.title, e0.body, 'ev'); if (e0.tip) HOOK.tip(e0.tip); D.dirtyNet = true; R.dirty = true; return; }
  if (R.follow) return; /* 車窓モード中は、選ぶ知らせは降りるまで待つ */
  const e = U.evq.shift();
  modal(`<p class="cat">${S.month ? yearOf(S.month - 1) + '年' + ((S.month - 1) % 12 + 1) + '月' : ''}</p><h2>${esc(e.title)}</h2><p>${esc(e.body)}</p>${e.tip && U.tipsOn ? `<p><button class="ghost" id="evTip">Tips：${esc(TIPS[e.tip].t)}</button></p>` : ''}${e.choices.some(c => c.cost) ? `<p class="mute">いまの資金：${fmtMoney(S.funds)}</p>` : ''}<div class="choices">${e.choices.map((c, k) => { const no = c.cost && S.funds < c.cost; return `<button data-k="${k}" class="${k || no ? '' : 'primary'}"${no ? ' disabled' : ''}>${esc(c.t)}${no ? '（資金不足）' : ''}</button>`; }).join('')}</div>`, el => {
    el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const c = e.choices[+b.dataset.k]; closeModal(); c.fx && c.fx(); D.dirtyNet = true; R.dirty = true; renderTop(); renderPanel(true); });
    const tb = el.querySelector('#evTip'); if (tb) tb.onclick = () => { HOOK.tip(e.tip); const t = TIPS[e.tip]; alertTip(t); };
  });
  if (e.tip) HOOK.tip(e.tip);
}
function alertTip(t) { const box = document.createElement('div'); box.className = 'insp'; box.innerHTML = `<h4>${esc(t.t)}</h4><p style="margin:0;font-size:14px">${esc(t.b)}</p>`; const ev = $('#evTip'); if (ev) ev.replaceWith(box); }
function flushTips(now) {
  // Tipsは画面をふさがないよう、小さな札で1分に1つまで。あとは「Tips」タブに静かにたまる（未読の数を表示）
  if (!U.tipq.length || (U.lastTip && now - U.lastTip < 60000)) return;
  const id = U.tipq.shift(), t = TIPS[id]; U.lastTip = now; U.tipq.length = 0;
  const c = $('#tipChip'); c.innerHTML = `💡 <b>Tips</b> ${esc(t.t)}`; c.hidden = false; c.onclick = () => { c.hidden = true; showTip(id); };
  clearTimeout(U.tipT); U.tipT = setTimeout(() => { c.hidden = true; }, 6000); renderTabs();
}

/* ---------- 道具 ---------- */
function buildTools() {
  let g = '', h = '';
  for (const t of TOOLS) {
    if (t.g !== g) { g = t.g; h += `<div class="tg">${esc(g)}</div>`; }
    let icon;
    if (t.swatch) icon = `<span class="sw" style="background:${t.swatch}"></span>`;
    else if (t.fac) icon = `<canvas class="gl" width="52" height="52" data-sym="${FDEF[t.fac].sym}" style="border:0;background:none"></canvas>`;
    else icon = `<span class="gl">${esc(t.glyph)}</span>`;
    h += `<button class="tool${t.id === U.tool ? ' on' : ''}" data-tool="${t.id}" title="${esc(t.name + '：' + t.desc)}">${icon}<span>${esc(t.name)}</span></button>`;
  }
  $('#tools').innerHTML = h;
  $('#tools').querySelectorAll('canvas[data-sym]').forEach(c => { const g2 = c.getContext('2d'); g2.scale(2, 2); drawSymbol(g2, c.dataset.sym, 13, 13, 11); });
  $('#tools').onclick = e => { const b = e.target.closest('.tool'); if (!b) return; setTool(b.dataset.tool); };
}
const TOOL_OV = { cityhall: 'site', well: 'gw', levee: 'flood', waterworks: 'gw', z6: 'fert', z4: 'lv', z3: 'lv', school: 'school', hospital: 'hospital', police: 'police', fire: 'fire', park: 'park', bigpark: 'park', station: 'station', z5: 'pol' };
function setOverlay(k, user) { R.ov = k; if (user) U.userOv = k; $('#ovSel').value = k; const o = OVS[k];
  $('#legend').innerHTML = o.leg ? o.leg.map(([c, t]) => `<span class="lg"><i style="background:${c}"></i>${esc(t)}</span>`).join('') : o.ramp ? `<span>${o.lo()}</span><i style="background:linear-gradient(90deg,${o.ramp.map(c => c.length > 7 ? 'transparent' : c).join(',')})"></i><span>${o.hi()}</span>` : ''; R.dirty = true; }
function setTool(id) {
  if (C3.on && id !== 'inspect') close3D(); /* 道具を選んだら地図に戻る */
  if (R.follow) stopRide(); if (R.walk && id !== 'walk') stopWalk();
  if (U.pending) clearPending(true);
  U.tool = id; setOverlay(TOOL_OV[id] || U.userOv || 'none');
  $('#routeBtn').hidden = !['road', 'avenue', 'rail'].includes(id); $('#elevBtn').hidden = id !== 'rail'; document.querySelectorAll('.tool').forEach(b => b.classList.toggle('on', b.dataset.tool === id)); R.preview = null; R.dirty = true; if ($('#tut')) { $('#tut').dataset.k = ''; }
  const t = TOOLS.find(x => x.id === id), cost = t.fac && S.mode !== 'free' ? `建設費 ${fmtMoney(FDEF[t.fac].cost)}・維持費 月${fmtN(FDEF[t.fac].up)}万円` : '';
  if (isPhone()) { closeSide(); setStatus(`<b>${esc(t.name)}</b>${cost ? '　' + cost : ''}`); const my = U.stId = (U.stId || 0) + 1; setTimeout(() => { if (U.stId === my) setStatus(''); }, 2200); }
  else { setStatus(`<b>${esc(t.name)}</b><br>${esc(S.mode === 'free' ? freeDesc(t.desc) : t.desc)}${cost ? '<br>' + cost : ''}`); if (id === 'inspect') setTimeout(() => { if (U.tool === 'inspect') setStatus(''); }, 2500); }
}
/* 自由につくる：説明文からお金・税・支持率の話を除く */
const freeDesc = d => d.split('。').filter(x => x && !/税|支持率|億円|万円|費|財政|収支|交付金|補助/.test(x)).join('。') + '。';
const LAND = '(orientation:landscape) and (max-height:500px)';
const isPhone = () => matchMedia('(max-width:600px), ' + LAND).matches;
const isPortraitPhone = () => matchMedia('(max-width:600px) and (orientation:portrait)').matches;
function setStatus(h) { $('#status').innerHTML = h; clearTimeout(U.stT); if (h && !U.pending) U.stT = setTimeout(() => { if (!U.pending && $('#status').innerHTML === h) $('#status').innerHTML = ''; }, 6000); } /* 案内は6秒で消える（決定前の内容は残す） */

/* ---------- 入力 ---------- */
function bindInput() {
  const cv = R.cv;
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    if (matchMedia('(max-width:900px)').matches && $('#side').classList.contains('open')) { closeSide(); U.drag = null; U.skipUp = true; return; }
    U.shift = e.shiftKey; cv.setPointerCapture(e.pointerId); U.ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (U.ptrs.size === 2) { const [a, b] = [...U.ptrs.values()]; U.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; U.drag = null; R.preview = null; return; }
    const [tx, ty] = screenToTile(e.offsetX, e.offsetY);
    const pan = e.button === 1 || e.button === 2 || U.space;
    U.drag = { sx: e.offsetX, sy: e.offsetY, lx: e.offsetX, ly: e.offsetY, tx, ty, pan, moved: false, cam: { ...R.cam } };
    const tk = TOOLS.find(x => x.id === U.tool).kind; if (U.pending && !pan && (tk === 'path' || tk === 'rect' || tk === 'bus')) clearPending();
  });
  cv.addEventListener('pointermove', e => {
    if (U.ptrs.has(e.pointerId)) U.ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (U.pinch && U.ptrs.size === 2) { const [a, b] = [...U.ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      R.cam.x -= (mx - U.pinch.mx) / R.cam.z; R.cam.y -= (my - U.pinch.my) / R.cam.z; zoomAt(mx, my, d / U.pinch.d); U.pinch = { d, mx, my }; return; }
    const [tx, ty] = screenToTile(e.offsetX, e.offsetY); const inMap = tx >= 0 && ty >= 0 && tx < W && ty < H;
    const hv = inMap ? ty * W + tx : -1; if (hv !== R.hover) { R.hover = hv; R.dirty = true; if (!U.drag && U.tool === 'inspect' && hv >= 0 && e.pointerType === 'mouse') hoverInfo(hv); }
    const dr = U.drag; const t = TOOLS.find(x => x.id === U.tool);
    if (dr) {
      if (Math.hypot(e.offsetX - dr.sx, e.offsetY - dr.sy) > 6) dr.moved = true;
      if (dr.pan || ((t.kind === 'inspect' || t.kind === 'place' || t.kind === 'pin' || t.kind === 'walk') && dr.moved)) { if (R.follow) stopRide(); dr.pan = true; R.cam.x -= (e.offsetX - dr.lx) / R.cam.z; R.cam.y -= (e.offsetY - dr.ly) / R.cam.z; clampCam(); dr.lx = e.offsetX; dr.ly = e.offsetY; R.dirty = true; return; }
      dr.lx = e.offsetX; dr.ly = e.offsetY;
      if (inMap || true) updatePreview(dr.tx, dr.ty, clamp(tx, 0, W - 1), clamp(ty, 0, H - 1));
    } else if (t.kind === 'place' && inMap && !U.pending) updatePreview(tx, ty, tx, ty);
  });
  const up = e => {
    U.ptrs.delete(e.pointerId); if (U.skipUp) { U.skipUp = false; return; } if (U.pinch) { if (U.ptrs.size < 2) U.pinch = null; U.drag = null; return; }
    const dr = U.drag; U.drag = null; if (!dr) return;
    const t = TOOLS.find(x => x.id === U.tool);
    if (dr.pan && dr.moved) return;
    const [tx, ty] = screenToTile(e.offsetX, e.offsetY); const ex = clamp(tx, 0, W - 1), ey = clamp(ty, 0, H - 1);
    if (t.kind === 'walk') { if (R.walk) R.walk.goal = [R.cam.x + e.offsetX / R.cam.z, R.cam.y + e.offsetY / R.cam.z]; else startWalk(ex, ey); return; }
    if (t.kind === 'inspect' && !tutOn()) { const hit = trainHit(R.cam.x + e.offsetX / R.cam.z, R.cam.y + e.offsetY / R.cam.z); if (hit) { startRide(hit); return; } }
    if (t.kind === 'inspect') { if (tx >= 0 && ty >= 0 && tx < W && ty < H) { U.inspect = ty * W + tx; R.sel = U.inspect; if (tutOn() && isPhone() && TUT[S.tut].tool && TUT[S.tut].tool !== 'inspect') { hoverInfo(U.inspect); const my = U.stId = (U.stId || 0) + 1; setTimeout(() => { if (U.stId === my) setStatus(''); }, 2500); R.dirty = true; return; } openSide(); U.tab = 'ov'; renderTabs(); renderPanel(true); R.dirty = true; } return; }
    if (dr.pan) return;
    if (t.kind === 'pin') { if (tx >= 0 && ty >= 0 && tx < W && ty < H) pinDialog(ty * W + tx); return; }
    if (t.kind === 'prop') { if (tx >= 0 && ty >= 0 && tx < W && ty < H) placeProp(t.prop, ty * W + tx); return; }
    if (t.kind === 'rect' && !t.zone && !dr.moved && tx >= 0 && ty >= 0 && tx < W && ty < H) { const pl = planTapRemove(tx, ty); if (pl) { if (U.quick) commit(t, tx, ty, tx, ty, pl); else setPending(t, tx, ty, tx, ty, pl); return; } }
    if (U.quick) { commit(t, dr.tx, dr.ty, ex, ey); return; }
    setPending(t, dr.tx, dr.ty, ex, ey);
  };
  cv.addEventListener('pointerup', e => { U.lastPY = e.clientY - cv.getBoundingClientRect().top; up(e); }); cv.addEventListener('pointercancel', e => { U.ptrs.delete(e.pointerId); U.drag = null; U.pinch = null; R.preview = null; R.dirty = true; });
  cv.addEventListener('pointerleave', () => { if (!U.drag) { R.hover = -1; if (TOOLS.find(x => x.id === U.tool).kind === 'place' && !U.pending) R.preview = null; R.dirty = true; } });
  cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  addEventListener('keydown', e => {
    if (e.target.matches('input,select,textarea')) return;
    if (R.walk && !U.modalOpen) { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'w', 'a', 's', 'd'].includes(k)) { e.preventDefault(); U.wkeys.add(k); return; } }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); return; }
    if (e.key === 'Enter' && U.pending && !U.modalOpen) { e.preventDefault(); confirmPending(); return; }
    if (e.key === 'Escape') { if (U.modalOpen) closeModal(); else if (U.pending) clearPending(); else setTool('inspect'); }
    if (e.key === ' ') { e.preventDefault(); U.space = true; if (!e.repeat) setSpeed(U.speed ? 0 : (U.prevSpeed || 1)); }
    if (e.key === '+' || e.key === ';') zoomAt(R.vw / 2, R.vh / 2, 1.25); if (e.key === '-') zoomAt(R.vw / 2, R.vh / 2, 0.8);
  });
  addEventListener('keyup', e => { if (e.key === ' ') U.space = false; if (U.wkeys) U.wkeys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); });
  addEventListener('blur', () => { if (U.wkeys) U.wkeys.clear(); U.padDir = null; });
  try { U.quick = !!localStorage.getItem('zk-quick'); U.tipsOn = localStorage.getItem('zk-tips') === '1'; U.bubbles = localStorage.getItem('zk-bubble') !== '0'; } catch (e) { U.bubbles = true; }
  document.body.classList.toggle('notips', !U.tipsOn);
  $('#cfmOk').onclick = confirmPending; $('#cfmNo').onclick = () => clearPending();
  $('#zIn').onclick = () => zoomAt(R.vw / 2, R.vh / 2, 1.3); $('#zOut').onclick = () => zoomAt(R.vw / 2, R.vh / 2, 1 / 1.3);
}
function updatePreview(x0, y0, x1, y1) {
  const t = TOOLS.find(x => x.id === U.tool); let pv = null, txt = '';
  const key = [U.tool, x0, y0, x1, y1, U.straight, U.shift].join(); if (key === U.pvKey && R.preview) return; U.pvKey = key;
  if (t.kind === 'path') { [x1, y1] = snapEdge(t.id, x1, y1); pv = planPath(t.id, x0, y0, x1, y1, U.shift ? true : U.straight); txt = `${t.name} ${pv.cells.length}マス：${costTxt(pv.cost)}${pv.routed ? '（自動ルート）' : ''}${pv.ok ? '' : `<br><span class="warn">通れないマス（赤）があります${U.straight === false ? '' : '。「引き方：自動ルート」にすると避けて通ります'}</span>`}`;
    const br = pv.cells.filter(([x, y]) => T.water[y * W + x]).length; if (br && t.id !== 'levee') txt += `<br>うち橋 ${br}マス`;
    { let nb = 0, np = 0; for (const [x, y, ok] of pv.cells) { const i = y * W + x; if (ok && S.zone[i] && S.lvl[i] && !S.road[i]) { nb++; np += ZDEF[S.zone[i]].pop[S.lvl[i]] + ZDEF[S.zone[i]].jobs[S.lvl[i]]; } }
      if (nb) txt += `<br><span class="warn">⚠ 建物 ${nb}棟を取り壊します（約${fmtN(np)}人が出ていきます）</span>`; } /* 道路・線路でも取り壊しを知らせる */
    if (t.id === 'rail') { const ends = [pv.cells[0], pv.cells[pv.cells.length - 1]].filter(Boolean), nbs = ends.map(([x, y]) => { const e = x === W - 1 ? 'E' : x === 0 ? 'W' : y === 0 ? 'N' : ''; return e && S.neighbors.find(n => (n.edge === 'NE' ? 'N' : n.edge) === e); }).filter(Boolean);
      if (nbs.length) txt += `<br><b style="color:#1e8e3e">✓ ${esc(nbs.map(n => n.name).join('・'))}と直通します</b>`; if (pv.cells.some(([x, y, ok]) => !ok && S.rail[y * W + x])) txt += `<br><span class="warn">⚠ ${RAIL_ELEV ? '地上' : '高架'}の線路とは交差できません（乗換駅にするなら同じ高さで交差させてください）</span>`;  const cr = pv.cells.filter(([x, y]) => S.road[y * W + x]).length; if (RAIL_ELEV) txt += `<br><b>高架</b>（道路と立体交差・踏切なし）`; else if (cr) txt += `<br><span class="warn">踏切 ${cr}マス（踏切の上には駅を置けません）</span>`; }
    if (t.id === 'road' || t.id === 'avenue') { const cs = pv.cells.map(([x, y]) => y * W + x), hall = S.facs.find(f => f.t === 'cityhall');
      const touch = cs.some(i => S.road[i] || [1, -1, W, -W].some(o => i + o >= 0 && i + o < N && S.road[i + o])) || S.neighbors.some(nb => nb.stub && nb.stub.some(i => cs.includes(i) || [1, -1, W, -W].some(o => cs.includes(i + o)))) || (hall && cs.some(i => Math.abs(i % W - hall.x - 0.5) <= 3.5 && Math.abs(((i / W) | 0) - hall.y - 0.5) <= 3.5));
      if (!touch && pv.cells.length) txt += '<br><span class="warn">⚠ どの道路にもつながっていません（このままでは使われません）</span>'; }
    if (t.id !== 'levee' && t.id !== 'rail') { const cs = new Set(pv.cells.map(([x, y]) => y * W + x)), hit = S.neighbors.find(nb => !nb.conn && nb.stub && nb.stub.some(i => cs.has(i) || [1, -1, W, -W].some(o => cs.has(i + o)))); if (hit) txt += `<br><b style="color:#1e8e3e">✓ ${esc(hit.name)}の道路に届きます</b>`; } }
  else if (t.kind === 'rect' && t.zone) { pv = planZone(t.zone, x0, y0, x1, y1); txt = `${t.name} ${pv.n}マス：${costTxt(pv.cost)}`; if (pv.cells.some(([x, y, ok]) => !ok && T.slopeP[y * W + x] > 15)) txt += '<br><span class="warn">傾斜15%超のマスは指定できません</span>';
    { let nb = 0, np = 0; for (const [x, y, ok] of pv.cells) { const i = y * W + x; if (ok && S.zone[i] && S.zone[i] !== t.zone && S.lvl[i]) { nb++; np += ZDEF[S.zone[i]].pop[S.lvl[i]] + ZDEF[S.zone[i]].jobs[S.lvl[i]]; } }
      if (nb) txt += `<br><span class="warn">⚠ 今ある建物 ${nb}棟を取り壊します（住む人・働く人 約${fmtN(np)}人が出ていきます）</span>`; }
    const fl = pv.cells.filter(([x, y, ok]) => ok && floodEff(y * W + x) > 0.4).length; if (fl) txt += `<br><span class="warn">⚠ 浸水しやすい ${fl}マス</span>`;
    const far = pv.cells.filter(([x, y, ok]) => ok && !nearRoad(x, y, t.zone === 6 ? 5 : 3)).length; if (far) txt += `${fl ? '・' : '<br>'}<span class="warn">${fl ? '' : '⚠ '}道路から遠い ${far}マスは建たない</span>`; }
  else if (t.kind === 'deco') { pv = planDeco(t.deco, x0, y0, x1, y1, U.straight); txt = `${t.name} ${pv.n}マス：${pv.cost ? costTxt(pv.cost) : '無料'}`; if (!pv.n) txt += `<br><span class="warn">${DECO[t.deco].on === 'road' ? '範囲に道路がありません' : '建物・道路・水面の上には置けません'}</span>`; }
  else if (t.kind === 'bus') { pv = planBus(x0, y0, x1, y1); txt = pv.ok ? `バス路線 ${pv.path.length}マス・停留所 ${pv.stops.length}か所：開設 ${costTxt(pv.cost)}` : `<span class="warn">${esc(pv.why)}</span>`; }
  else if (t.kind === 'rect') { pv = planBulldoze(x0, y0, x1, y1); txt = `撤去 ${pv.n}マス：${costTxt(pv.cost)}`; }
  else if (t.kind === 'place') { const c = checkFac(t.fac, x1, y1); pv = { cells: [], fac: t.fac, x: x1, y: y1, ok: c.ok, cost: c.ok ? c.cost : 0 }; txt = `<b>${esc(FDEF[t.fac].name)}</b>　${c.ok ? costTxt(c.cost) + (FDEF[t.fac].up > 0 ? `・維持費 年${fmtMoney(FDEF[t.fac].up * 12)}` : '') : `<span class="warn">${esc(c.why)}</span>`}`;
    if (c.ok) { const cm = compNear({ t: t.fac, x: x1, y: y1 }); if (cm < 0 || cm !== D.mainComp) txt += `<br><span class="warn">⚠ ${cm < 0 ? 'まわり2マスに道路がありません' : '役場の道路網とつながっていません'}。このままでは${t.fac === 'station' ? '駅が開業しません' : '使われません'}</span>`;
      else if (t.fac === 'station') { const st = S.facs.filter(f => f.t === 'station'); if (!st.length && !S.rail.some((v, k) => v && (k % W === 0 || k % W === W - 1 || k < W))) txt += '<br><span class="warn">開業には、線路でつながった駅がもう1つ（または隣町までの線路）が必要です</span>'; } } /* 置く前に、動かない理由を知らせる */
    const d = FDEF[t.fac]; if (c.ok && t.fac !== 'station' && !nearRoadRect(x1, y1, d.w, d.h)) txt += t.fac === 'cityhall' ? '<br>次に、役場の横から道路を引きます' : '<br><span class="warn">⚠ 道路から2マス以内でないと動きません</span>'; }
  if (pv && pv.cost > S.funds) txt += `<br><span class="warn">資金が足りません（あと ${fmtMoney(pv.cost - Math.max(0, S.funds))}）。「財政」タブの地方債で借りられます</span>`;
  if (S.mode === 'free') txt = txt.replace(/・維持費 年[^<]*?円/g, '').replace(/[0-9][0-9,.]*(兆|億|万)?[0-9,.]*(億|万)?円/g, '無料').replace(/<br><span class="warn">資金が足りません[^<]*<\/span>/, '');
  R.preview = pv; R.dirty = true; setStatus(txt);
}
/* 線路：地図の端から2マス以内で離したら、端まで延ばす（隣町と直通しやすく） */
function snapEdge(id, x, y) { if (id !== 'rail') return [x, y]; if (x <= 2) x = 0; else if (x >= W - 3) x = W - 1; if (y <= 2) y = 0; return [x, y]; }
/* 小物を置く・片づける */
function placeProp(k, i) {
  if (!S.props) S.props = []; const cur = S.props.find(p => p.i === i), before = snap(); const keep = () => { before.fundsAfter = S.funds; U.undo.push(before); if (U.undo.length > 20) U.undo.shift(); updUndo(); };
  if (cur && cur.t === k) { keep(); S.props = S.props.filter(p => p !== cur); setStatus(`${PROPS[k].name}を片づけました`); R.dirty = true; D.ver++; return; }
  const fk = D.facAt[i], why = T.water[i] && !S.road[i] ? '水の上には置けません' : fk >= 0 && !['park', 'bigpark', 'station', 'cityhall', 'michinoeki'].includes(S.facs[fk].t) ? '施設の上には置けません' : S.zone[i] && S.lvl[i] && S.zone[i] !== 6 ? '建物の上には置けません（道路や広場・公園・空き地に）' : S.rail[i] && !S.road[i] ? '線路の上には置けません' : null;
  if (why) { setStatus(`<span class="warn">${why}</span>`); return; }
  keep(); if (cur) cur.t = k; else S.props.push({ i, t: k }); R.dirty = true; D.ver++;
  setStatus(`<b>${PROPS[k].glyph} ${PROPS[k].name}</b>を置きました（もう一度タップで片づける）`); if (k === 'statue' && !cur) setTimeout(() => renameDialog('pr' + i, (S.names && S.names['pr' + i]) || addressOf(i).replace(/^.*?\s/, '').replace(/[一二三四五六七八九十]+丁目$/, '') + 'の像'), 200);
}
/* 住民と話す */
function defTownName() { const used = new Set(allSlots().map(o => o.info && o.info.name).filter(Boolean)); return ['あさひ町', 'みどり町', 'さくら町', 'ひかり町', 'かえで町', 'すずらん町', 'つばさ町', 'わかば町'].find(n => !used.has(n)) || 'あさひ町'; } /* 枠どうしで名前がかぶらないように */
function suggestSpot() { /* 道路のそばの空き地で、駅・役場に近く、平らで浸水しにくい場所 */
  const hall = S.facs.find(f => f.t === 'cityhall'), sts = S.facs.filter(f => f.t === 'station' && f.active); if (!hall) return null; let best = null, bs = -1e9;
  for (let i = 0; i < N; i++) { if (S.zone[i] || S.road[i] || S.rail[i] || T.water[i] || D.facAt[i] >= 0 || T.slopeP[i] > 10 || T.flood[i] > 0.4 || !(D.accDist[i] <= 2)) continue;
    const x = i % W, y = (i / W) | 0; let n = 0; for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) { const j = yy * W + xx; if (xx >= 0 && yy >= 0 && xx < W && yy < H && !S.zone[j] && !S.road[j] && !T.water[j] && D.facAt[j] < 0) n++; } if (n < 6) continue;
    const dh = Math.hypot(x - hall.x, y - hall.y), ds = sts.length ? Math.min(...sts.map(f => Math.hypot(x - f.x, y - f.y))) : 99, sc = -dh * 0.6 - Math.min(ds, 20) * 0.8 + n;
    if (sc > bs) { bs = sc; best = { i, why: ds < 6 ? '駅が近く、道路もあって平らな空き地です' : dh < 12 ? '役場に近く、道路もあって平らな空き地です' : '道路があって平らな空き地です' }; } }
  return best; }
function costTxt(v) { return S.mode === 'free' ? '無料' : fmtMoney(v); } /* 自由モードではお金を見せない */
function folkDialog(f) {
  const tr = FOLK_TRAIT[f.trait], first = !f.met, wv = folkWish(f), hello = folkHello(f, first); f.met = true; if (f.stage == null) f.stage = f.hearts || 0; if (first && !f.wish && wv && !wv.ok(f.home, wv.r)) f.wish = { m: S.month };
  const tool = wv && TOOLS.find(t => t.id === wv.tool), hearts = '♥'.repeat(f.hearts) + '♡'.repeat(5 - f.hearts);
  const body = f.wish && wv ? `<p class="fwish">💬 「${esc(wv.wish)}」</p><p class="mute">${wv.r >= 99 ? '町のどこかにあれば、お願いがかないます。' : `${esc(f.name.split(' ')[0])}さんの家のまわり（${wv.r}マス以内）にあると、お願いがかないます。`}${f.stage ? `（お願い ${f.stage + 1}/5）` : ''}</p>`
    : f.hearts >= 5 ? `<p class="fwish">💖 「${esc(S.name)}に住んでよかった！ ずっとここで暮らしたいな」</p>`
    : f.thanks && S.month - f.thanks < 24 ? `<p class="fwish">😊 「${esc(vThanks(f))}」</p>` : `<p class="fwish">「${esc(S.name)}、いい町になってきましたね」</p>`;
  modal(`<div class="folkhead"><span class="fface" aria-hidden="true">${f.face}</span><div><h2>${esc(f.name)}さん</h2><p class="mute">${esc(tr.n)}・${esc(addressOf(f.home))}<br>なかよし度 <b class="hearts" aria-label="なかよし度 ${f.hearts}/5">${hearts}</b></p></div></div>
    <p class="fsay">「${esc(hello)}」</p>${body}
    <div class="choices">${f.wish && tool ? `<button class="primary" id="fGo">${esc(tool.name)}を選ぶ</button>` : ''}<button ${f.wish ? '' : 'class="primary"'} data-close>またね</button></div>`, el => {
    const g = el.querySelector('#fGo'); if (g) g.onclick = () => { closeModal(); if (R.walk) stopWalk(); setTool(tool.id); centerOn(f.home % W + 0.5, ((f.home / W) | 0) + 0.5, Math.max(R.cam.z, 2.4)); if (wv.r < 99) R.folkMark = f.home; R.dirty = true; };
  });
  renderPanel(true);
}
function nearRoad(x, y, r) { for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) { if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; if (Math.abs(xx - x) + Math.abs(yy - y) <= r && S.road[yy * W + xx]) return true; } return false; }
function nearRoadRect(x, y, w, h) { for (let yy = y - 2; yy < y + h + 2; yy++) for (let xx = x - 2; xx < x + w + 2; xx++) if (xx >= 0 && yy >= 0 && xx < W && yy < H && S.road[yy * W + xx]) return true; return false; }
/* ---------- 取り消し ---------- */
const UNDO_ARR = ['road', 'rail', 'zone', 'lvl', 'levee', 'cleared', 'deco'];
function snap() { const o = { funds: S.funds, month: S.month, props: (S.props || []).map(p => ({ ...p })), facs: S.facs.map(f => ({ ...f })), fid: S.fid, bus: S.bus.map(r => ({ ...r })) }; for (const k of UNDO_ARR) o[k] = S[k].slice(); return o; }
function undo() {
  if (U.pending) { clearPending(true); setStatus('決定前の操作をやめました。'); return; } /* 決定前なら、それをやめるだけ */
  while (U.undo.length && S.month - (U.undo[U.undo.length - 1].month ?? S.month) > 6) U.undo.pop(); /* 半年より前の操作は戻さない（育った街が消えないように） */
  const o = U.undo.pop(); if (!o) { setStatus('戻せる操作がありません（戻せるのは半年以内の操作です）。'); updUndo(); return; }
  const spent = o.funds - o.fundsAfter;
  for (let i = 0; i < N; i++) { if (S.zone[i] !== o.zone[i] || o.road[i] !== S.road[i] || o.rail[i] !== S.rail[i] || o.levee[i] !== S.levee[i]) { S.zone[i] = o.zone[i]; S.lvl[i] = o.lvl[i]; } }
  for (const k of ['road', 'rail', 'levee', 'deco']) S[k].set(o[k]);
  S.facs = o.facs; S.fid = o.fid; S.bus = o.bus; S.props = o.props || S.props; S.funds += spent; rebuildFacAt(); D.dirtyNet = true; D.dirtyCov = true; D.ver++;
  rebuildNetwork(); rebuildCoverage(); recomputeTotals(); computeFields(); R.dirty = true; renderTop(); renderPanel(true); renderGuide();
  setStatus(S.mode === 'free' ? '戻しました。' : `取り消しました（${fmtMoney(spent)} 返金）`); updUndo();
}
function updUndo() { $('#undoBtn').disabled = !U.pending && !U.undo.some(u => u.month == null || S.month - u.month <= 6); } /* 半年より古い操作しかないときは押せない見た目に */
/* ---------- 決定・やめる：ドラッグやタップのあと、すぐには作らず確認する ---------- */
function setPending(t, x0, y0, x1, y1, plan) {
  document.body.classList.toggle('cfmtop', (U.lastPY || 0) > innerHeight * 0.55); /* 引いた場所が下のほうなら、決定バーは上に出す */
  U.pending = { t, x0, y0, x1, y1, plan }; U.pvKey = ''; updUndo(); document.body.classList.add('pending');
  if (plan) { R.preview = plan; R.dirty = true; setStatus(`撤去 ${plan.n}マス：${costTxt(plan.cost)}${plan.what ? '（' + esc(plan.what) + '）' : ''}`); } else updatePreview(x0, y0, x1, y1);
  const pv = R.preview, txt = $('#status').innerHTML, ok = pv && (pv.ok !== false) && (pv.n === undefined || pv.n > 0) && !(pv.cost > S.funds) && !(t.zone && pv.cells && !pv.cells.some(c => c[2]));
  $('#cfmTxt').innerHTML = txt || esc(t.name); $('#cfmOk').disabled = !ok; $('#cfm').hidden = false; setStatus('');
}
function clearPending(quiet) { U.pending = null; document.body.classList.remove('pending'); setTimeout(updUndo, 0); $('#cfm').hidden = true; R.preview = null; U.pvKey = ''; R.dirty = true; if (!quiet) setStatus('やめました。'); }
function confirmPending() { const p = U.pending; if (!p) return; U.pending = null; document.body.classList.remove('pending'); $('#cfm').hidden = true; commit(p.t, p.x0, p.y0, p.x1, p.y1, p.plan); }
function commit(t, x0, y0, x1, y1, plan) {
  let err = null; const before = snap();
  if (plan) err = applyBulldoze(plan);
  else if (t.kind === 'path') { [x1, y1] = snapEdge(t.id, x1, y1); err = applyPath(t.id, planPath(t.id, x0, y0, x1, y1, U.shift ? true : U.straight)); }
  else if (t.kind === 'rect' && t.zone) err = applyZone(t.zone, planZone(t.zone, x0, y0, x1, y1));
  else if (t.kind === 'bus') err = applyBus(planBus(x0, y0, x1, y1));
  else if (t.kind === 'deco') err = applyDeco(t.deco, planDeco(t.deco, x0, y0, x1, y1, U.straight));
  else if (t.kind === 'rect') err = applyBulldoze(planBulldoze(x0, y0, x1, y1));
  else if (t.kind === 'place') { err = placeFac(t.fac, x1, y1); if (!err && FDEF[t.fac].unique) setTool('inspect'); }
  R.preview = null; R.dirty = true;
  if (err) { setStatus(`<span class="warn">${esc(err)}</span>`); return; }
  before.fundsAfter = S.funds; U.undo.push(before); if (U.undo.length > 20) U.undo.shift(); updUndo(); U.pvKey = '';
  if (D.dirtyNet) rebuildNetwork(); if (D.dirtyCov) rebuildCoverage(); recomputeTotals(); computeFields();
  const nf = t.kind === 'place' && S.facs[S.facs.length - 1];
  if (nf && nf.t === t.fac && !nf.conn && nf.t !== 'cityhall') { setStatus(`<span class="warn">${esc(FDEF[nf.t].name)}を建てましたが、道路につながっていないのでまだ動きません。役場からの道路を2マス以内まで引いてください（地図に赤い「!」が出ています）。</span>`); toast('道路につながっていない施設', `${FDEF[nf.t].name}は、役場からの道路網が2マス以内に来るまで働きません。`); }
  else setStatus('');
  renderTop(); renderPanel(true); renderGuide();
}
function hoverInfo(i) {
  const x = i % W, y = (i / W) | 0; const parts = [`<b>${x}, ${y}</b>　標高 ${elevM(T, i)}m・傾斜 ${T.slopeP[i].toFixed(0)}%`];
  if (T.water[i]) parts.push(T.water[i] === 2 ? '海' : '川'); else parts.push(`地価 ${fmtN(D.price[i] / 1000) }千円/㎡・浸水 ${riskWord(floodEff(i))}`);
  setStatus(parts.join('<br>'));
}
const riskWord = v => v > 0.6 ? '高い' : v > 0.3 ? 'あり' : v > 0.05 ? '低い' : 'ほぼなし';

/* ---------- チュートリアル ---------- */
/* ---------- チュートリアル：役場の職員「ミナト」と会話しながら進める（RPGのはじまり風） ----------
   say：ミナトのせりふ（順に表示。最後のせりふで操作のボタンが出る）。ok：できたときのひとこと（次のステップの最初に言う） */
const GUIDE_NAME = 'ミナト';
const hamFar = () => { const h = S.facs.find(f => f.t === 'cityhall'); return !h || S.hamlet == null || Math.hypot(h.x - S.hamlet % W, h.y - ((S.hamlet / W) | 0)) > 22; };
const hamName = () => { const i = S.hamlet; return i != null && D.townOf && D.townOf[i] >= 0 ? townName(S.towns[D.townOf[i]]) : 'この集落'; };
let TUT = [
  { t: 'はじまり', scene: true, next: true, say: () => [
    '……あっ！ 来てくださったんですね、新しい首長さん！',
    `わたしは${GUIDE_NAME}。この「${S.name}」の、ただひとりの役場職員です。……役場は、まだないんですけどね。`,
    `いまあるのは、川の近くの「${hamName()}」という小さな集落だけ。家が十数軒と、畑が少し。`,
    'でも、土地は広いし、川も、遠くには隣の町もあります。',
    'いつか、この場所を「地図に載るような街」にしたいんです。いっしょに、はじめてくれますか？'] },
  { t: '① 役場を建てる', tool: 'cityhall', done: () => hasHall(), ok: 'やった……！ わたしたちの役場です！',
    say: ['まずは、街の顔になる「役場」を建てましょう。', '「役場」を選ぶと、建てやすい平らな場所が緑色になります。集落のそばの、濃い緑のところがおすすめです。', '場所をタップして、下に出る「✅ 決定」を押してください。'] },
  { t: '② 役場と集落を道でつなぐ', tool: 'road', lookHam: true, done: () => D.mainComp >= 0 && (S.hamlet == null || D.accDist[S.hamlet] === 0 || hamFar()), ok: 'これで集落のみなさんも、役場に来られますね。',
    say: () => [`次は道です。役場のすぐ横から、${hamName()}の道までドラッグしてつなぎましょう。`, '集落の道の端は、オレンジの丸で光っています。見失ったら「集落を見る」を押してください。', '「道路」を選んで、引きたいところをなぞって「✅ 決定」。まちがえたら「❌ やめる」で大丈夫です。'] },
  { t: '③ 隣町までつなぐ', tool: 'road', look: true, done: () => S.neighbors.some(n => n.conn), ok: () => `${(S.neighbors.find(n => n.conn) || {}).name || '隣町'}とつながった！ これで外から人も物もやってきます。`,
    say: () => ['この街だけでは、働く場所も買い物する場所も足りません。隣の町とつながりましょう。', linkHint(), 'いちばん近い町ひとつで大丈夫。オレンジの丸まで届くと「✓ 届きます」と出ます。'] },
  { t: '④ 住宅地を広げる', tool: 'z1', done: () => S.zone.some((z, i) => z === 1 && !S.lvl[i]), ok: '区画ができました！ 次は、人が来るのを待ちましょう。',
    say: ['道ができたので、住む人を呼びましょう。', '「住宅(低)」を選んで、道路沿いをドラッグで囲みます。道路から3マス以内でないと家は建ちません。'] },
  { t: '⑤ 時間を進める', target: '.speed', done: () => D.tot.pop >= (S.hamletPop || 0) + 60, ok: '見てください、家が建ちはじめました！',
    say: () => ['準備ができたら、上の ▶ で時間を進めます。', `人口が${fmtN((S.hamletPop || 0) + 60)}人になるまで、のんびり見ていてください。地図に家が増えていきます。`] },
  { t: '⑥ 地図に名前が生まれる', next: true, say: ['人が住むと「町」が生まれて、町名と丁目が地図に描かれていきます。', '川沿いは「〜瀬」、高台は「〜台」、あとから開いた郊外は「〜が丘」……地形と時代で名前が変わるんですよ。'] },
  { t: '⑦ 名前を変えてみる', tool: 'inspect', skip: true, done: () => Object.keys(S.names).some(k => !/^f\d/.test(k)), ok: 'すてきな名前！ 住民のみなさんも気に入ると思います。',
    say: ['名前は、首長さんが自由に変えられます。', '「調べる」で家のあるマスをタップして、右側の「名前を変える」から。気に入らなければ、あとでやっても大丈夫です。'] },
  { t: '⑧ 水を確保する', tool: 'well', done: () => S.facs.some(f => (f.t === 'well' || f.t === 'waterworks') && f.conn) || S.agree.water, ok: 'これで蛇口から水が出ます。ひと安心……！',
    say: ['足りない水は近くの町から自動で買えますが、割高です。', '「井戸」を、地下水の多い（濃い青の）場所に置きましょう。道路から2マス以内でないと動かないので注意です。'] },
  { t: '⑨ 働く場所をつくる', tool: 'z5', done: () => S.zone.some(z => z === 3 || z === 5), ok: 'これで「仕事がない」と言われずにすみそうです。',
    say: ['住む人ばかりで仕事がないと、みんな困ってしまいます。', '「工業」を、隣町へ出る道路の近くに指定しましょう。お店がほしければ「商業」を住宅のそばに。'] },
  { t: 'あとは自由に！', target: '#menuBtn', next: true, say: () => [
    'ここまでくれば、もう立派な「街のはじまり」です！',
    '困ったことがあると、上のガイドや「⚠️」で知らせます。「まちの声」タブでは、住民のつぶやきも聞けますよ。',
    '鉄道を引いたり、夜景にしたり、地図を画像にして友達に見せたり……あとは首長さんの自由です。',
    `これからよろしくお願いしますね。${S.name}の未来は、あなたしだいです！`] },
];
function guideFace(mood) {
  /* ミナトの顔（シンプルなSVG）。mood：'smile' でうれしい顔 */
  const m = mood === 'smile' ? '<path d="M25 41 q7 7 14 0" stroke="#5a2e1a" stroke-width="2.4" fill="#fff" stroke-linecap="round"/>' : '<path d="M26 42 q6 3 12 0" stroke="#5a2e1a" stroke-width="2.4" fill="none" stroke-linecap="round"/>';
  return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><circle cx="32" cy="32" r="31" fill="#dceefc"/><path d="M10 64 q22 -22 44 0z" fill="#2f6db5"/><path d="M27 50 h10 v6 h-10z" fill="#ffe0c7"/>
    <circle cx="32" cy="32" r="16" fill="#ffe0c7"/><path d="M15 31 q0 -18 17 -18 q17 0 17 18 q-4 -10 -12 -11 q-6 6 -20 5 z" fill="#4a2c1d"/><circle cx="26" cy="33" r="2.3" fill="#2b1a10"/><circle cx="38" cy="33" r="2.3" fill="#2b1a10"/>
    <circle cx="22" cy="38" r="2.6" fill="#ffb3a7" opacity=".7"/><circle cx="42" cy="38" r="2.6" fill="#ffb3a7" opacity=".7"/>${m}<rect x="40" y="52" width="13" height="7" rx="2" fill="#fff"/><text x="46.5" y="57.6" font-size="5" text-anchor="middle" fill="#2f6db5" font-weight="700">役場</text></svg>`;
}
function tutLines() { const st = TUT[S.tut], L = typeof st.say === 'function' ? st.say() : st.say.slice(); const pv = TUT[S.tut - 1]; if (pv && pv.ok && U.tutDone === S.tut - 1) L.unshift(typeof pv.ok === 'function' ? pv.ok() : pv.ok); return L; }
/* せりふを1文字ずつ表示（「視差効果を減らす」ならすぐ全部） */
function typeLine(p, txt) { finishType(); if (!p) return; if (matchMedia('(prefers-reduced-motion: reduce)').matches) { p.textContent = txt; return; }
  let k = 0; U.typing = { p, txt, id: setInterval(() => { k += 2; p.textContent = txt.slice(0, k); if (k >= txt.length) finishType(); }, 28) }; }
function finishType() { const t = U.typing; if (!t) return; clearInterval(t.id); t.p.textContent = t.txt; U.typing = null; }
const TUT_ZERO = TUT;
const reqT = () => { const r = typeof reqNow === 'function' && reqNow(); return r ? r.R : null; };
const TUT_LEG = [
  { t: 'はじまり', scene: true, next: true, say: () => { const L = LEGACY_TYPES.find(x => x.k === S.legacy) || {}; return [
    'あっ、首長さん！ お待ちしていました。わたしはこの役場の職員、ミナトです。',
    `前の首長さんが急にやめてしまって……今日から、あなたが「${S.name}」の首長です。`,
    `この街は${L.n ? '「' + L.n + '」' : 'いろいろ困りごとを抱えている街'}。${L.d || ''}`,
    `住民のみなさんや県から、依頼が${S.req.list.length}件届いています。ひとつずつ、期限までに片づけていきましょう！`]; } },
  { t: '① 街を見て回る', tool: 'inspect', done: () => U.inspect >= 0, ok: 'そう、そうやって調べると、そのマスのことが分かります。',
    say: ['まずは街を見て回りましょう。地図はドラッグで動かせて、ピンチやホイールで拡大できます。', '「調べる」を選んで、気になる建物をタップしてみてください。'] },
  { t: '② 最初の依頼', tool: () => (reqT() || {}).tool || 'road', done: () => U.undo.length > 0, ok: '動きましたね！ 依頼の進み具合は、上のガイドにいつも出ています。',
    say: () => { const r = reqT(); return r ? [`最初の依頼は、${r.from}からの「${r.t}」です。`, `「${r.b}」`, `期限は${r.m / 12}年。まずは道具を選んで、何かひとつ置いてみましょう。お金が足りなければ、「財政」タブの地方債で借りられます。`] : ['依頼はもう片づいているみたいです。好きなところを整備してみましょう。']; } },
  { t: '③ 時間を進める', target: '.speed', done: () => S.month >= 3, ok: '時間が動きだしました。街の変化は「まちの声」タブでも分かりますよ。',
    say: ['準備ができたら、上の ▶ で時間を進めます。', '建てたものは、道路とつながっていないと動きません。動かないときは「⚠️」で知らせます。'] },
  { t: '④ 打診の箱', next: true, say: ['あと、ひとつだけ。となりの町や会社から「協定を結びませんか」「工場を建てたい」といった打診が来ることがあります。',
    'この街では、作業のじゃまをしないよう、打診は画面の「📨 打診」にためておきます。手があいたときに押して、読んでください。', '2年ほうっておくと、打診は立ち消えになるので気をつけて。'] },
  { t: 'あとは首長さんしだい！', next: true, say: () => [`依頼をすべて片づけたら、あとは自由に街を育ててください。${S.limit ? `${S.limit / 12}年たつと結果発表です。` : ''}`, `${S.name}の再出発、いっしょにがんばりましょう！`] },
];
const TUT_FREE = [
  { t: 'はじまり', scene: true, next: true, say: () => [
    'こんにちは！ わたしは役場の職員、ミナトです。',
    `ここは「${S.name}」。人口${fmtN(D.tot.pop)}人の小さな街です。`,
    'お金も選挙も、気にしなくて大丈夫。道路を延ばしたり、駅をつくったり、並木を植えたり……あなたの思うように、街を描いていってください。',
    'まずは使い方だけ、いっしょに見ていきましょう！'] },
  { t: '① 街を見て回る', tool: 'inspect', done: () => U.inspect >= 0, ok: 'そうそう！ 調べると、住所やそのマスのことが分かります。（情報パネルは「閉じる」で閉じられます）',
    say: ['地図はドラッグで動かせて、ピンチやホイールで拡大できます。大きく拡大すると、建物の形やお店の名前まで見えますよ。', '「調べる」を選んで、気になる建物をタップしてみてください。'] },
  { t: '② 何か足してみる', tool: 'z1', done: () => U.undo.length > 0, ok: 'できました！ 間違えたら「戻す」で取り消せます（スマホの縦画面では「メニュー」の中）。',
    say: ['道路・住宅地・お店・駅……道具の列から好きなものを選んで、地図の上でドラッグ（施設はタップ）します。', '「✅ 決定」を押すと、できあがります。まずは何かひとつ、置いてみましょう。'] },
  { t: '③ 景観で飾る', tool: 'deco2', go: () => { /* 道路の多い場所（役場のまわり）へ地図を動かす */ const h = S.facs.find(f => f.t === 'cityhall'); if (h) centerOn(h.x + 1, h.y + 1, Math.max(1.6, fitZoom() * 2.2)); }, done: () => S.deco.some(v => v), ok: 'できました！ 桜並木は春に咲きます。景観は見た目だけなので、好きなだけ飾ってください。',
    say: ['道具の「景観」には、並木・桜並木・アーケード・遊歩道・広場・花壇があります。', '道路のある範囲をドラッグすると、その中の道路に桜並木が植わりますよ。'] },
  { t: '④ 時間を進める', target: '.speed', done: () => S.month >= 3, ok: '時間が動きだしました！ 区画には、だんだん建物が育っていきます。',
    say: ['上の ▶ で時間が進みます（▶ はのんびり、▶▶・▶▶▶ で速く）。季節がめぐって、桜が咲いたり、雪が積もったりします。', '引っ越しやお店の開店、お祭りのお知らせは「まちの声」タブに流れてきます。'] },
  { t: 'あとは自由に！', next: true, say: () => ['「歩く」を選んで地図をタップすると、街を歩けます。「👁 目線で見る」で、人の目線の景色にもなりますよ。', '電車ができたら、情報パネルの「🚃 乗る」で車窓も楽しめます。', `それでは、${S.name}の街づくり、楽しんでください！`] },
];
function setTutSet() { TUT = S && S.mode === 'legacy' ? TUT_LEG : S && S.mode === 'free' ? TUT_FREE : TUT_ZERO; }
const tutKey = () => S.mode === 'legacy' ? 'zk-tutL' : S.mode === 'free' ? 'zk-tutF' : 'zk-tut';
function tutOn() { return S && S.tut >= 0 && S.tut < TUT.length; }
function syncWarnChip() { const c = $('#warnChip'); if (c && tutOn()) c.hidden = true; }
function renderTut() {
  syncWarnChip();
  const el = $('#tut'); document.querySelectorAll('.tut-hl').forEach(e => e.classList.remove('tut-hl'));
  document.body.classList.toggle('tutoring', tutOn());
  if (!tutOn()) { el.hidden = true; return; }
  const st = TUT[S.tut]; el.hidden = false; $('#guide').hidden = true; if (U.tutLineFor !== S.tut) { U.tutLineFor = S.tut; U.tutLine = 0; }
  const stTool = typeof st.tool === 'function' ? st.tool() : st.tool, tool = stTool && TOOLS.find(x => x.id === stTool), mini = !U.tutOpen && ((stTool && U.tool === stTool) || (isPhone() && U.tutSeen === S.tut && !st.next) || (matchMedia('(max-width:900px)').matches && $('#side').classList.contains('open'))), key = S.tut + (mini ? 'm' : 'l' + (U.tutLine || 0));
  el.classList.toggle('mini', mini);
  if (el.dataset.k !== key) {
    el.dataset.k = key;
    el.onclick = null; if (mini) { el.innerHTML = `<span class="tp">${S.tut ? `${S.tut}/${TUT.length - 1}` : ""}</span><b>${esc(st.t)}</b>${st.look ? '<button class="ghost" id="tLook2">つなぐ先</button>' : ''}${st.lookHam ? '<button class="ghost" id="tHam2">集落</button>' : ''}<button class="ghost" id="tOpen" aria-label="説明を開く">説明</button>`; if (st.look) el.querySelector('#tLook2').onclick = lookLink; if (st.lookHam) el.querySelector('#tHam2').onclick = lookHam; el.querySelector('#tOpen').onclick = () => { U.tutOpen = true; el.dataset.k = ''; renderTut(); }; }
    else { el.onclick = null; const lines = tutLines(), li = Math.min(U.tutLine || 0, lines.length - 1), last = li === lines.length - 1, happy = /！|やった|すてき|安心/.test(lines[li]);
      el.innerHTML = `<div class="vn" id="vnBox" role="button" tabindex="0" aria-label="${last ? '' : 'つづきを読む'}"><div class="face">${guideFace(happy ? 'smile' : '')}</div><div class="vtxt"><span class="vname">${GUIDE_NAME}<small>${S.tut ? `${S.tut} / ${TUT.length - 1}　${esc(st.t)}` : ''}</small></span><p id="vLine"></p>${last ? '' : '<span class="vmore" aria-hidden="true">▼</span>'}</div></div>
      ${last ? `<div class="tb">${st.look ? '<button id="tLook">つなぐ先を見る</button>' : ''}${st.lookHam ? '<button id="tHam">集落を見る</button>' : ''}${(stTool && U.tool === stTool) || U.tutOpen ? '<button id="tMin">たたむ</button>' : ''}
      ${tool && U.tool !== stTool ? `<button class="primary" id="tGo">${esc(tool.name)}を選ぶ</button>` : ''}${st.next ? `<button class="primary" id="tNext">${S.tut === TUT.length - 1 ? 'はじめる！' : S.tut === 0 ? 'まかせて！' : 'なるほど'}</button>` : ''}${st.skip ? '<button id="tSkip">あとでやる</button>' : ''}
      <button class="ghost" id="tEnd">チュートリアルを終える</button></div>` : `<div class="tb"><button class="ghost" id="tEnd">チュートリアルを飛ばす</button></div>`}`;
      typeLine(el.querySelector('#vLine'), lines[li]);
      const adv = () => { if (U.typing) { finishType(); return; } if (!last) { U.tutLine = li + 1; el.dataset.k = ''; renderTut(); } };
      el.querySelector('#vnBox').onclick = adv; el.onclick = e => { if (!e.target.closest('button') && !e.target.closest('#vnBox')) adv(); }; /* 吹き出しのどこを押しても進む */ el.querySelector('#vnBox').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); adv(); } }; }
    el.classList.toggle('scene', !!st.scene && !mini); document.body.classList.toggle('tutScene', !!st.scene && !mini);
    const b = (id, fn) => { const e = el.querySelector(id); if (e) e.onclick = fn; };
    b('#tLook', lookLink); b('#tHam', lookHam);
    b('#tGo', () => { U.tutOpen = false; setTool(stTool); el.dataset.k = ''; if (st.go) st.go(); renderTut(); }); b('#tNext', tutNext); b('#tSkip', () => { U.skipOk = true; tutNext(); });
    b('#tMin', () => { U.tutOpen = false; U.tutSeen = S.tut; el.dataset.k = ''; renderTut(); });
    b('#tEnd', () => { S.tut = -1; document.body.classList.remove('tutScene'); try { localStorage.setItem(tutKey(), '1'); } catch (e) { } renderTut(); renderGuide(); });
  }
  const tgt = stTool ? document.querySelector(`.tool[data-tool="${stTool}"]`) : st.target ? document.querySelector(st.target) : null;
  if (tgt && !(stTool && U.tool === stTool)) { tgt.classList.add('tut-hl'); if (!U.tutScrolled) { U.tutScrolled = 1; tgt.scrollIntoView({ block: 'nearest', inline: 'center' }); } }
}
// 隣町へのつなぎ方：いちばん近い町と、オレンジの丸（短い道路の先）を案内する
// 失業の対策：今の需要に合わせて、効く手を案内する（需要がない用途を勧めない）
function jobAdvice() { const d = D.dem, a = [];
  if (d.i > 0.15) a.push('工業地を増やす（需要あり）'); if (d.c > 0.15) a.push('商業地を増やす（需要あり）'); if (d.o > 0.15) a.push('業務地をつくる（需要あり・地価の高い中心部に）');
  if (!a.length) { const un = S.neighbors.filter(n => !n.conn).length; if (un) a.push(`まだつながっていない隣町（${un}か所）へ道路を延ばす（通勤先と工業の市場が増える）`); if (!D.railLinks.size) a.push('鉄道で隣町とつなぐ'); if (!S.facs.some(f => f.t === 'port')) a.push('港があれば工業の市場が大きく広がる'); if (S.rates.corp > 6) a.push('法人税率を下げる'); }
  return a.length ? '対策：' + a.join('／') + '。' : ''; }
function linkHint() { const n = nearestNeighbor(); if (!n) return '地図の端から出ている短い道路の先（オレンジの丸）まで、役場からの道路をドラッグして「✅ 決定」。';
  const dir = { E: '右（東）', W: '左（西）', N: '上（北）', NE: '右上（北東）' }[n.nb.edge] || '';
  return `地図の${dir}の端、「${n.nb.name}」の札のそばに短い道路があり、その先がオレンジの丸で点滅しています。役場からの道路を、その丸までドラッグして「✅ 決定」（いちばん近いのは${n.nb.name}・約${n.d}マス）。`; }
function lookHam() { const h = S.facs.find(f => f.t === 'cityhall'); if (S.hamlet == null) return; const x = S.hamlet % W, y = (S.hamlet / W) | 0; if (!h) { centerOn(x, y, fitZoom() * 2.6); return; }
  const w = Math.abs(x - h.x) + 14, hh = Math.abs(y - h.y) + 10, z = clamp(Math.min(R.vw / (w * TS), R.vh / (hh * TS)) * 0.6, 0.3, 2.2); centerOn((x + h.x) / 2, (y + h.y) / 2 + 30 / (z * TS), z); U.tutOpen = false; $('#tut').dataset.k = ''; renderTut(); }
function lookLink() { const n = nearestNeighbor(), h = S.facs.find(f => f.t === 'cityhall'); if (!n || !h) return;
  const w = Math.abs(n.x - h.x) + 8, hh = Math.abs(n.y - h.y) + 8, z = clamp(Math.min(R.vw / (w * TS), R.vh / (hh * TS)) * 0.56, 0.25, 1.6); centerOn((n.x + h.x) / 2, (n.y + h.y) / 2 - 24 / (z * TS), z); /* 上のガイドとボタンに隠れないよう少し下げる */ U.tutOpen = false; $('#tut').dataset.k = ''; renderTut(); }
function tutNext() { if (matchMedia('(max-width: 900px)').matches) closeSide(); /* スマホ：情報パネルがミナトの吹き出しを隠さないように */ U.tutDone = U.skipOk ? -1 : S.tut; U.skipOk = false; S.tut++; U.tutScrolled = 0; U.tutOpen = false; if (S.tut >= TUT.length) { S.tut = -1; try { localStorage.setItem(tutKey(), '1'); } catch (e) { } } $('#tut').dataset.k = ''; renderTut(); renderGuide();
  if (tutOn() && TUT[S.tut].look) setTimeout(lookLink, 400); if (tutOn() && TUT[S.tut].lookHam) setTimeout(lookHam, 400); } // ③に入ったら、役場とつなぐ先が1画面に入るよう自動で地図を動かす
function tutCheck() { if (!tutOn()) return; const st = TUT[S.tut]; if (st.done && st.done()) { setStatus(`<b>できました！</b>　${esc(st.t.replace(/^[①-⑨]\s*/, ''))}`); tutNext(); } }

/* ---------- 次にやること ---------- */
function nextStep() {
  const t = D.tot, u = D.util;
  if (S.mode === 'free') { if (!hasHall()) return ['役場を建てよう', '街の中心になります。ここから道路をつなぐと、区画に建物が育ちます。', 'cityhall']; if (D.mainComp < 0) return ['役場に道路をつなごう', '役場の2マス以内から道路を引き始めます。', 'road']; if (!S.zone.some(z => z)) return ['区画を指定しよう', '道路の近くをドラッグで囲むと、時間とともに建物が育ちます。', 'z1']; if (!S.deco.some(v => v)) return ['景観で飾ろう', '道具の「景観」から、並木・アーケード・広場などを置けます。', 'deco1'];
    { let room = 0, grow = 0; for (let i = 0; i < N; i++) { const z = S.zone[i]; if (!z || z === 6 || D.accDist[i] > 3) continue; const tg = targetLevel(z, i); if (S.lvl[i] < tg) grow++; if (!S.lvl[i]) room++; }
      if (!grow && S.month > 12) { const sp = suggestSpot(); if (sp) return ['街が育ちきりました：次はここに住宅地を', `${addressOf(sp.i).replace(S.name + ' ', '')}のあたりは${sp.why}。住宅地を塗ると、また人が増えます。`, 'spot:' + sp.i]; }
      if (!grow && S.month > 24) return ['空いている区画がなくなりました', room ? '残りの区画は、これ以上大きくなれません。新しい住宅地を塗るか、住宅(低)を住宅(高)に塗り替えると、また人が増えます。' : '新しい道路を延ばして住宅地や商業地を塗ると、また家が建ちます。住宅(低)を住宅(高)に塗り替えても人が増えます。', 'z1']; }
    return null; }
  if (!hasHall()) return ['役場を建てよう', `最初の集落のそばの、平らで浸水しにくい場所（濃い緑）がおすすめです。2×2マスです。`, 'cityhall'];
  if (D.mainComp < 0) return ['役場に道路をつなごう', '役場の2マス以内から道路を引き始めます。', 'road'];
  if (S.hamlet != null && D.accDist[S.hamlet] !== 0 && !hamFar() && S.month < 120) return ['役場と集落を道でつなごう', '役場からの道路を、最初の集落の道までつなぐと、集落の人も街の一員になります。', 'road'];
  if (!S.neighbors.some(n => n.conn)) return ['隣町まで道路をつなごう', linkHint(), 'road'];
  if (!S.zone.some(z => z === 1 || z === 2)) return ['住宅地を指定しよう', '道路から3マス以内をドラッグで囲むと、人が住み始めます。', 'z1'];
  if (S.funds < 0) return ['お金が足りません', `毎月の収支は${D.fin && D.fin.net < 0 ? '赤字' : '黒字'}です。「財政」タブで税率を少し上げるか、地方債を発行しましょう。使っていない道路や施設を撤去すると維持費も減ります。`, 'tab:fin'];
  /* 困りごとは依頼・目標より先に出す（赤信号が埋もれないように） */
  if (u.waterShort) { const dw = S.facs.find(f => (f.t === 'well' || f.t === 'waterworks') && !f.conn); return dw ? [`${FDEF[dw.t].name}が道路につながっていません`, '水が足りないのは、この水源が動いていないせいかもしれません。道路を2マス以内まで引きましょう。', 'look:' + dw.id] : ['水が足りません', `需要 ${fmtN(u.waterDem)}人分に対して供給 ${fmtN(u.water)}人分。井戸は地下水の多い（濃い青の）場所に、人口が多いなら浄水場（4万人分）を。`, t.pop > 6000 ? 'waterworks' : 'well']; }
  if (u.wasteShort) return ['ごみが処理しきれません', '住民が怒っています。近隣タブで潮見市と「広域ごみ処理」の協定を結ぶか、清掃工場を建てましょう。', 'tab:nb'];
  { const df = S.facs.find(f => f.t !== 'well' && f.t !== 'waterworks' && (!f.conn || (f.t === 'station' && !f.active)));
    if (df) return [`${facName(df)}が動いていません`, df.t === 'station' ? '駅は、線路でほかの駅か隣町につながり、主要な道路網から2マス以内に道路があると開業します。' : '主要な道路網から2マス以内に道路が必要です。「見る」で場所へ移動します。', 'look:' + df.id]; }
  if (S.approval < 35 && D.apParts) { const neg = D.apParts.filter(x => x[1] < -0.5).sort((a, b) => a[1] - b[1])[0]; if (neg) return ['支持率が下がっています', `いちばんの原因は「${neg[0]}」です。くわしくは概要タブで。`, 'tab:ov']; }
  if (t.pop > 200 && S.funds < 20000 && !S.events.bondHint) return ['お金が少なくなってきました', `毎月の収支は ${fmtMoney(D.fin ? D.fin.net : 0)}。大きな施設や鉄道は、地方債（10年で返す借金）で建てるのが普通です。`, 'bond'];
  const rq = typeof reqNow === 'function' && reqNow();
  if (rq) { const ec = reqCost(rq.R); return [`依頼 ${rq.n}/${rq.of}：${rq.R.t}`, `あと${leftText(rq.left)}・いま：${rq.R.p()}${ec ? `・費用の目安 約${fmtMoney(ec)}${ec > S.funds ? '（足りなければ地方債で）' : ''}` : ''}　${rq.R.from}から「${rq.R.b}」`, rq.R.tool]; }
  if (u.buyWater > 4000) return ['自前の水源をつくると節約できます', `いま水 ${fmtN(u.buyWater)}人分を近くの町から買っています（割高）。急ぎではありません。`+'井戸は地下水の多い（濃い青の）場所に。道路から2マス以内に置きます。', 'well'];
  if (t.pop > 300 && !S.zone.some(z => z === 3)) return ['商業地をつくろう', '住宅の近くに商業地を。地元で買い物できると地元購買率が上がります。', 'z3'];
  if (t.pop > 400 && !S.zone.some(z => z === 5 || z === 6)) return ['働く場所をつくろう', '工業地は隣町への道路の近くが有利。農地は川沿いの肥沃な土地に。', 'z5'];
  if (t.pop > 1000 && !S.facs.some(f => f.t === 'school')) return ['学校を建てよう', '支持率と地価が上がり、業務地の需要も生まれます。', 'school'];
  if (u.wasteShort) return ['ごみを処理しよう', '近隣タブで潮見市と「広域ごみ処理」の協定を結ぶのが手軽です。', 'tab:nb'];
  if (t.pop > 1500 && !S.facs.some(f => f.t === 'fire')) return ['消防署を建てよう', '火災を防ぎます。範囲は点線の円です。', 'fire'];
  if (D.dem.r > 0.3 && t.empty < 10) return ['住宅地を広げよう', '住宅の需要が高いのに空き区画がありません。', 'z1'];
  if (D.dem.c > 0.3 && !S.zone.some((z, i) => z === 3 && !S.lvl[i])) return ['商業地を広げよう', '商業の需要が高まっています。', 'z3'];
  if (D.dem.i > 0.3 && !S.zone.some((z, i) => z === 5 && !S.lvl[i])) return ['工業地を広げよう', '工業の需要が高まっています。出口に近い場所へ。', 'z5'];
  if (D.dem.o > 0.3 && !S.zone.some((z, i) => z === 4 && !S.lvl[i])) return ['業務地をつくろう', '会社の需要があります。役場や駅の近く、地価の高い中心部に「業務」を指定すると、オフィスが建って雇用が増えます。', 'z4'];
  const m = myMissions().find(m => !S.missions[m.id]); return m ? ['つぎの目標', m.t, 'tab:ms'] : null;
}
function reqCost(R) {
  if (FDEF[R.tool]) return FDEF[R.tool].cost; const tl = TOOLS.find(x => x.id === R.tool);
  if (R.tool === 'rail') return 30 * tl.cost + 2 * FDEF.station.cost; if (R.tool === 'avenue') return 25 * tl.cost; if (R.tool === 'levee') return 12 * tl.cost; if (R.tool === 'bus') return 30000; return 0;
}
function renderGuide() {
  const g = $('#guide'); const s = tutOn() ? null : nextStep();
  if (!s || s[2] === U.tool || U.guideHide === s[0]) { g.hidden = true; g.dataset.k = ''; return; } g.hidden = false;
  const [title, body, act] = s; const key = title + body; if (g.dataset.k === key) return; g.dataset.k = key;
  const lab = act.startsWith('spot:') ? '場所を見る' : act.startsWith('tab:') ? 'タブを開く' : act.startsWith('look:') ? '場所を見る' : act === 'bond' ? '20億円借りる' : (TOOLS.find(x => x.id === act) || {}).name + 'を選ぶ';
  g.innerHTML = `<div title="${esc(body)}"><b>${esc(title)}</b><span>${esc(body)}</span></div><button class="primary" id="gAct">${esc(lab)}</button><button class="ghost" id="gX" aria-label="ガイドを閉じる">×</button>`;
  $('#gAct').onclick = () => {
    if (act.startsWith('tab:')) { U.tab = act.slice(4); renderTabs(); renderPanel(true); openSide(); }
    else if (act.startsWith('look:')) { const f = S.facs.find(f => f.id === +act.slice(5)); if (f) { centerOn(f.x + 1, f.y + 1, Math.max(R.cam.z, 1.8)); R.sel = f.y * W + f.x; setTool(f.t === 'station' ? 'rail' : 'road'); g.dataset.k = ''; renderGuide(); } }
    else if (act.startsWith('spot:')) { const i = +act.slice(5); centerOn(i % W + 0.5, ((i / W) | 0) + 0.5, Math.max(R.cam.z, 2)); R.sel = i; R.spot = i; setTool('z1'); R.dirty = true; }
    else if (act === 'bond') bondDialog();
    else setTool(act); };
  $('#gX').onclick = () => { U.guideHide = title; g.hidden = true; };
}

/* ---------- 上部バー ---------- */
function renderTop() {
  if (!S || !D) return;
  { const WP = ['役場', '水が足りません', '資金不足', '支持率', 'ごみ', '外とつながって', '失業', '水がぎりぎり', '機能していない'], pri = t => { const k = WP.findIndex(x => t.includes(x)); return k < 0 ? 99 : k; };
    const ws = warnings().sort((a, b) => pri(a[0]) - pri(b[0])), n = ws.length, b = $('#wBadge'); if (b) { b.hidden = !n; b.textContent = n; }
    // 警告があるときは地図の上に⚠️を出す（情報パネルを開いているとき・チュートリアル中は出さない）
    const c = $('#warnChip'), open = document.body.classList.contains('dock') || $('#side').classList.contains('open');
    if (c) { const show = n && !open && !tutOn() && $('#guide').hidden; /* ガイドが出ているときは、そちらで困りごとを伝える */ c.hidden = !show; if (show) { const tx = `⚠️ ${ws[0][0]}${n > 1 ? `<small>ほか${n - 1}件</small>` : ''}`; if (c.dataset.t !== tx) { c.dataset.t = tx; c.innerHTML = tx; c.setAttribute('aria-label', `警告：${ws.map(x => x[0]).join('、')}`); } } } }
  $('#cityName').textContent = S.name; $('#date').dataset.wx = WEATHER[weatherOf()].ic; $('#date').textContent = `${yearOf(S.month)}年${S.month % 12 + 1}月${S.limit && !S.final ? `・あと${Math.ceil(limitLeft() / 12)}年` : ''}`; $('#date').title = `${{ spring: '春', summer: '夏', autumn: '秋', winter: '冬' }[seasonOf()]}・${WEATHER[weatherOf()].n}`;
  $('#kFunds').textContent = fmtMoney(S.funds); $('#kFunds').className = 'num' + (S.funds < 0 ? ' down' : '');
  const n = D.fin ? D.fin.net : 0; $('#kNet').textContent = D.fin ? (n >= 0 ? '+' : '') + fmtMoney(n).replace('−', '-') + '/月' : ''; $('#kNet').className = 'num ' + (n >= 0 ? 'up' : 'down');
  $('#kPop').textContent = fmtN(D.tot.pop) + '人'; document.querySelector('.brand').dataset.pop = fmtN(D.tot.pop) + '人';
  const h = S.hist, d = h.length > 12 ? D.tot.pop - h[h.length - 13].pop : 0; $('#kPopD').textContent = h.length > 12 ? (d >= 0 ? '+' : '') + fmtN(d) + '/年' : ''; $('#kPopD').className = 'num ' + (d >= 0 ? 'up' : 'down');
  $('#kAp').textContent = Math.round(S.approval) + '%'; $('#kAp').className = 'num' + (S.approval < 30 ? ' down' : '');
}
/* ---------- 車窓モード：列車をタップすると、カメラがその列車を追いかける ---------- */
function startRide(hit) {
  const L = D.lines && D.lines.find(l => l.id === hit.id); if (!L) return; R.follow = hit; /* 乗っても時間は進めない（列車だけ動く） */
  if (R.cam.z < 1.6) { const s = trainState(L, hit.k); centerOn(s.x / TS, s.y / TS, 2); }
  $('#ride').hidden = false; document.body.classList.add('riding'); U.rideTxt = ''; R.dirty = true; closeSide && isPhone() && closeSide();
}
/* ---------- 街を歩く ---------- */
function startWalk(tx, ty) {
  const p = walkSpawn(tx, ty); if (!p) { setStatus('<span class="warn">ここには降りられません</span>'); return; }
  R.walk = { x: (p[0] + 0.5) * TS, y: (p[1] + 0.5) * TS, a: -Math.PI / 2, dist: 0, goal: null }; R.npcs = [];
  centerOn(p[0] + 0.5, p[1] + 0.5, Math.max(R.cam.z, isPhone() ? 4 : 4.6)); $('#walkHud').hidden = false; $('#walkPad').hidden = false; document.body.classList.add('walking');
  if (isPhone()) closeSide(); U.walkTxt = ''; U.wkeys = new Set(); U.padDir = null; R.dirty = true; walkHud(true);
  setStatus('行きたい場所をタップすると歩きます。矢印キー・WASD・十字ボタンでも歩けます。');
}
function setFp(on) { const w = R.walk; if (!w) return; w.fp = on; const c = $('#v3'); c.hidden = !on; document.body.classList.toggle('fp', on); $('#walkFp').textContent = on ? '🗺 地図' : '👁 目線で見る'; $('#walkOff').textContent = on ? '✕ 終わる' : '歩くのをやめる'; $('#walkNight').hidden = !on;
  const pad = document.querySelectorAll('#walkPad [data-wd]'); const lb = on ? ['前へ', '左を向く', '後ろへ', '右を向く'] : ['上へ', '左へ', '下へ', '右へ']; pad.forEach((b, k) => b.setAttribute('aria-label', lb[k]));
  if (on) { w.goal = null; sizeV3(); centerOn(w.x / TS, w.y / TS, Math.max(R.cam.z, 4)); setStatus('▲▼で前後に歩き、◀▶ か画面を左右にドラッグで向きを変えます。'); } R.dirty = true; U.v3At = 0; }
function sizeV3() { const c = $('#v3'), r = $('#mapwrap').getBoundingClientRect(), d = R.dpr || 1; c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); }
function stopWalk() { if (R.walk && R.walk.fp) setFp(false); R.walk = null; R.npcs = []; $('#walkHud').hidden = true; $('#walkPad').hidden = true; document.body.classList.remove('walking'); R.dirty = true; if (U.tool === 'walk') setTool('inspect'); }
function walkDir() { const k = U.wkeys || new Set(); let dx = 0, dy = 0;
  if (k.has('ArrowLeft') || k.has('a')) dx--; if (k.has('ArrowRight') || k.has('d')) dx++; if (k.has('ArrowUp') || k.has('w')) dy--; if (k.has('ArrowDown') || k.has('s')) dy++;
  if (U.padDir) { dx += U.padDir[0]; dy += U.padDir[1]; } return [Math.sign(dx), Math.sign(dy)]; }
function walkFrame(now) {
  const dt = Math.min(100, now - (U.walkAt || now)); U.walkAt = now; const w = R.walk;
  if (w.fp) { const d = walkDir(), mv = walk3Step(dt, [d[0], -d[1]]); if (mv) walkNpcs(w); else walkNpcs(w); const cx = R.cam.x + R.vw / R.cam.z / 2, cy = R.cam.y + R.vh / R.cam.z / 2; R.cam.x += (w.x - cx) * 0.3; R.cam.y += (w.y - cy) * 0.3; clampCam(); R.dirty = true;
    if (now - (U.v3At || 0) > 33) { U.v3At = now; render3D($('#v3'), { x: w.x / TS * V3.sub, y: w.y / TS * V3.sub, a: w.a }); drawMini(); } if (now - (U.walkHudAt || 0) > 250) { U.walkHudAt = now; walkHud(); } return; }
  const moved = walkStep(dt, walkDir());
  if (moved || U.walkFollow) { const cx = R.cam.x + R.vw / R.cam.z / 2, cy = R.cam.y + R.vh / R.cam.z / 2, k = moved ? 0.2 : 0.12; R.cam.x += (w.x - cx) * k; R.cam.y += (w.y - cy) * k; clampCam(); U.walkFollow = moved || Math.hypot(w.x - cx, w.y - cy) > 2; }
  R.dirty = true; if (now - (U.walkHudAt || 0) > 250) { U.walkHudAt = now; walkHud(); }
}
function trainFrame(c, view, col) { /* 車内の窓わく */ const g = c.getContext('2d'), W2 = c.width, H2 = c.height, d = R.dpr || 1;
  g.fillStyle = '#2b3036'; if (view) { const m = Math.min(W2, H2) * 0.07, r = 28 * d; g.beginPath(); g.rect(0, 0, W2, H2); g.roundRect(m, m * 1.2, W2 - m * 2, H2 - m * 3.2, r); g.fill('evenodd'); g.fillStyle = '#4a5058'; g.fillRect(0, H2 - m * 2, W2, m * 2); g.fillStyle = col; g.fillRect(0, H2 - m * 2, W2, 4 * d); g.fillStyle = '#3a4048'; g.fillRect(W2 / 2 - 3 * d, m * 1.2, 6 * d, H2 - m * 3.2); }
  else { const hb = H2 * 0.16; g.beginPath(); g.moveTo(0, H2); g.lineTo(0, H2 - hb); g.quadraticCurveTo(W2 / 2, H2 - hb * 1.35, W2, H2 - hb); g.lineTo(W2, H2); g.fill(); g.fillStyle = col; g.fillRect(0, H2 - hb * 0.55, W2, 5 * d); g.fillStyle = '#1e2226'; g.fillRect(0, 0, W2, 10 * d); g.fillRect(0, 0, 10 * d, H2); g.fillRect(W2 - 10 * d, 0, 10 * d, H2); } }
function drawMini() { /* 目線モードの左下に、まわりの地図を丸く */ const c = $('#v3'), g = c.getContext('2d'), d = R.dpr || 1, r = (isPhone() ? 54 : 70) * d, cx = 14 * d + r, cy = c.height - 14 * d - r, src = R.cv, s = 300 * d;
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip(); g.drawImage(src, src.width / 2 - s / 2, src.height / 2 - s / 2, s, s, cx - r, cy - r, r * 2, r * 2); g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 3 * d; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
function walkHud(force) {
  const w = R.walk; if (!w) return; const o = walkInfo(), km = w.dist / TS * 0.05; S.walkKm = (S.walkKm || 0) + Math.max(0, km - (w.kmSeen || 0)); w.kmSeen = km;
  const near = o.near ? `<br><span class="wnear">${{ conv: '🏪', sup: '🛒', bank: '🏦', gas: '⛽', rest: '🍴', post: '📮', temple: '🛕', shrine: '⛩️' }[o.near.type] || '📍'} ${esc(o.near.name)} の前</span>` : '';
  const txt = `<b>📍 ${esc(o.addr)}</b><br><span>${esc(o.what)}</span>${near}${o.st ? `<br><span class="wnear">🚉 ${esc(facName(o.st))}</span>` : ''}<small>歩いた距離 ${km < 1 ? Math.round(km * 1000) + 'm' : km.toFixed(1) + 'km'}</small>`;
  if (txt !== U.walkTxt || force) { U.walkTxt = txt; $('#walkTxt').innerHTML = txt; const sb = $('#walkSt'); sb.hidden = !o.st; U.walkStF = o.st; }
  { const f = S.mode === 'free' && typeof folkNear === 'function' ? folkNear(w.x / TS, w.y / TS) : null, b = $('#walkFolk'); if (f !== U.walkFolkF) { U.walkFolkF = f; b.hidden = !f; if (f) b.textContent = `👋 ${f.name.split(' ')[0]}さんと話す`; } }
}
function rideFp(on) { if (!R.follow) return; R.follow.fp = on; $('#v3').hidden = !on; document.body.classList.toggle('fp', on); $('#rideFp').textContent = on ? '🗺 地図' : '👁 車窓'; $('#rideView').hidden = !on; if (on) { R.follow.view = R.follow.view || 0; $('#rideView').textContent = ['前を見る', '左の窓', '右の窓'][R.follow.view]; sizeV3(); if (R.cam.z < 3) centerOn(R.cam.x / TS + R.vw / R.cam.z / TS / 2, R.cam.y / TS + R.vh / R.cam.z / TS / 2, 3); } U.v3At = 0; R.dirty = true; }
function stopRide() { if (R.follow && R.follow.fp) rideFp(false); R.follow = null; $('#ride').hidden = true; document.body.classList.remove('riding'); R.dirty = true; }
function rideFrame(now) {
  const L = D.lines && D.lines.find(l => l.id === R.follow.id); if (!L || R.follow.k >= trainCount(L)) { stopRide(); return; }
  const s = trainState(L, R.follow.k), cx = R.cam.x + R.vw / R.cam.z / 2, cy = R.cam.y + R.vh / R.cam.z / 2;
  R.cam.x += (s.x - cx) * 0.18; R.cam.y += (s.y - cy) * 0.18; clampCam(); R.dirty = true;
  if (R.follow.fp && now - (U.v3At || 0) > 33) { U.v3At = now; /* 車窓：線路の進む向きを先読みして、なめらかに向きを変える */
    const [ax, ay] = pathXY(L.path, s.p + 0.6 * (s.dir || 1)), [bx, by] = pathXY(L.path, s.p - 0.6 * (s.dir || 1)); let ta = Math.atan2(ay - by, ax - bx); if (!isFinite(ta) || (ax === bx && ay === by)) ta = R.follow.ha || 0;
    let ha = R.follow.ha == null ? ta : R.follow.ha, dd = ta - ha; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); ha += dd * 0.15; R.follow.ha = ha;
    const va = ha + [0, -Math.PI / 2, Math.PI / 2][R.follow.view || 0], side = (R.follow.view || 0) ? 1 : 0, ox = side ? Math.cos(va) * 0.35 : Math.cos(ha) * 1.2, oy = side ? Math.sin(va) * 0.35 : Math.sin(ha) * 1.2;
    const c = $('#v3'); render3D(c, { x: s.x / TS * V3.sub + ox, y: s.y / TS * V3.sub + oy, a: va, eye: 3.2, skip: R.follow }); trainFrame(c, R.follow.view || 0, L.color); drawMini(); }
  if (now - (U.rideAt || 0) > 250) { U.rideAt = now;
    const txt = `<b style="color:${L.color}">🚃 ${esc(L.name)}</b> ${s.dest ? esc(s.dest) + ' 行き' : ''}<br>${s.at ? `ただいま <b>${esc(facName(s.at))}</b>` : s.next ? `次は <b>${esc(facName(s.next))}</b>` : 'まもなく終点'}${s.at || s.next ? `<small>（1日 約${fmtN((s.at || s.next).riders || 0)}人）</small>` : ''}`;
    if (txt !== U.rideTxt) { U.rideTxt = txt; $('#rideTxt').innerHTML = txt; } }
}
/* ---------- ◯年チャレンジ：期限で締めて結果発表 ---------- */
function setLimit(y) { S.limit = y ? y * 12 : 0; S.limitFrom = S.month; S.final = null; }
function limitLeft() { return S.limit ? S.limit - (S.month - (S.limitFrom || 0)) : null; }
function limitLine() { if (!S.limit) return ''; if (S.final) return `<small><b>${S.limit / 12}年チャレンジ終了</b>：結果は ${fmtN(S.final.sc.total)}点${S.baseScore != null ? `（引き継いでから ${fmtN(S.final.sc.total - S.baseScore)}点）` : ''}</small>`; const l = limitLeft(); return `<small><b>${S.limit / 12}年チャレンジ</b>：あと${Math.floor(l / 12) ? Math.floor(l / 12) + '年' : ''}${l % 12 ? (l % 12) + 'か月' : ''}</small>`; }
function checkLimit() {
  if (!S.limit || S.final || limitLeft() > 0) return; computeNames(); S.final = { sc: score(), m: S.month }; setSpeed(0); const sc = S.final.sc;
  modal(`<p class="cat">${S.limit / 12}年チャレンジ</p><h2>🏁 結果発表</h2><div class="stat" style="margin:6px 0 10px"><span>総合点</span><b class="num" style="font-size:34px">${fmtN(sc.total)}点</b>${S.baseScore != null ? `<small>引き継いでから ${sc.total - S.baseScore >= 0 ? '+' : ''}${fmtN(sc.total - S.baseScore)}点</small>` : ''}</div>
    <pre style="white-space:pre-wrap;font-size:13px;border:1px solid var(--line);border-radius:10px;padding:8px">${esc(resultText())}</pre>
    <p class="mute">同じ地図番号・難易度・期限なら、起きる出来事も友達と同じです。結果と地図の画像を送って比べましょう。</p>
    <div class="choices"><button class="primary" id="fCopy">結果をコピー</button><button id="fImg">地図を画像にする</button><button data-close>このまま遊び続ける</button></div>`, el => {
    el.querySelector('#fCopy').onclick = async () => { try { await navigator.clipboard.writeText(resultText()); el.querySelector('#fCopy').textContent = 'コピーしました'; } catch (e) { el.querySelector('#fCopy').textContent = 'コピーできませんでした'; } };
    el.querySelector('#fImg').onclick = () => { closeModal(); mapImage(); };
  });
}
function bondDialog() {
  const pay = Math.round(200000 * (0.008 + Math.max(0, (D.debtRatio || 0) - 10) * 0.0005 + 0.1) / 12);
  modal(`<h2>地方債で20億円借りますか？</h2><p>すぐに資金が20億円増えます。10年かけて、毎月およそ${fmtMoney(pay)}ずつ返します（利子を含む）。</p><p class="mute">借金が多すぎると（実質公債費比率25%超）それ以上は借りられません。いまの残高：${fmtMoney(debtTotal())}</p>
    <div class="choices"><button class="primary" id="bOk">借りる</button><button data-close>やめる</button></div>`, el => {
    el.querySelector('#bOk').onclick = () => { const r = issueBond(200000); closeModal(); S.events.bondHint = 1; setStatus(r ? `<span class="warn">${esc(r)}</span>` : '地方債で20億円を借りました。'); renderTop(); renderPanel(true); $('#guide').dataset.k = ''; renderGuide(); }; });
}
function setSpeed(s) { if (s && !U.speed) U.last = performance.now(); if (!s && U.speed) U.prevSpeed = U.speed; U.speed = s; document.querySelectorAll('.speed button').forEach(b => b.classList.toggle('on', +b.dataset.sp === s)); }

/* ---------- 右パネル ---------- */
function renderTabs() {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === U.tab));
  if (U.tab === 'tips' && S) { S.tipsRead = S.tipsRead || {}; for (const k in S.tips) S.tipsRead[k] = 1; }
  const vb = document.querySelector('.tabs button[data-tab="vo"]'); if (vb && S) { if (U.tab === 'vo') S.voiceNew = 0; const n = S.voiceNew || 0; vb.innerHTML = `まちの声${n ? `<span class="tnew">${n > 9 ? '9+' : n}</span>` : ''}`; }
  const tb = document.querySelector('.tabs button[data-tab="tips"]'); if (tb && S) { const n = Object.keys(S.tips || {}).filter(k => !(S.tipsRead || {})[k]).length; tb.innerHTML = `Tips${n ? `<span class="tnew">${n}</span>` : ''}`; }
}
function renderPanel(force) {
  if (!S || !D) return;
  { const pe = $('#panel'); if (!pe.dataset.hold) { pe.dataset.hold = 1; const t = () => { U.panelTouch = performance.now(); }; pe.addEventListener('pointerdown', t); pe.addEventListener('pointermove', t); pe.addEventListener('wheel', t, { passive: true }); pe.addEventListener('scroll', t, { passive: true }); pe.addEventListener('pointerenter', () => { U.panelHover = true; }); pe.addEventListener('pointerleave', () => { U.panelHover = false; }); } }
  if (!force && (performance.now() - (U.panelTouch || 0) < 2000 || (U.panelHover && matchMedia('(hover: hover)').matches && performance.now() - (U.panelTouch || 0) < 6000))) return; /* さわっている間は作り直さない（ボタンの押し損じを防ぐ） */
  if (!force && U.panelVer === D.ver) return; U.panelVer = D.ver;
  if (S.mode === 'free' && (U.tab === 'fin' || U.tab === 'nb')) U.tab = 'ov';
  const el = $('#panel'), st = el.scrollTop; const f = { ov: panelOverview, fin: panelFinance, nb: panelNeighbors, ms: panelMissions, tips: panelTips, vo: panelVoices }[U.tab];
  if (U.tab === 'fin' && el.contains(document.activeElement) && document.activeElement.type === 'range') { updateFinNumbers(); return; }
  el.innerHTML = f(); el.scrollTop = st; bindPanel(el);
}
function warnings() {
  if (S && S.mode === 'free') return [];
  const w = [], u = D.util, t = D.tot;
  if (!hasHall()) w.push(['役場がありません', '左の「公共施設 → 役場」を、平らで浸水しにくい場所に建てましょう。']);
  else if (D.mainComp < 0) w.push(['役場が道路に接していません', '役場の2マス以内に道路を通しましょう。']);
  if (hasHall() && !S.neighbors.some(n => n.conn)) w.push(['外とつながっていません', '地図の端にある隣町の道路（ラベル付き）まで道路を伸ばしましょう。通勤先・市場ができます。']);
  const deadW = S.facs.filter(f => (f.t === 'well' || f.t === 'waterworks') && !f.conn).length, deadTxt = deadW ? `　※道路につながっていない水源が${deadW}か所あります（地図の赤い「!」）。道路を引けばすぐ使えます。` : '';
  if (u.waterShort) w.push(['水が足りません', `需要 ${fmtN(u.waterDem)}人分 ／ 供給 ${fmtN(u.water)}人分。井戸・浄水場・広域水道を。水不足の間は住宅・商業・工業が育たず、少しずつ減ります。${deadTxt}`]);
  else if (u.waterTight) w.push(['水がぎりぎりです', `需要 ${fmtN(u.waterDem)}人分 ／ 供給 ${fmtN(u.water)}人分。今は成長が遅くなるだけですが、5%以上足りなくなると街が育たなくなります。${deadTxt}`]);
  if (u.wasteShort) w.push(['ごみが処理しきれません', '清掃工場を建てるか、潮見市と広域ごみ処理の協定を。地価と支持率が下がります。']);
  const un = S.facs.filter(f => !f.conn || (f.t === 'station' && !f.active)); if (un.length) w.push([`機能していない施設が ${un.length} か所`, '地図で点線の枠の施設です。主要な道路網から2マス以内に道路が必要です（駅は線路で他の駅か隣町に通じていること）。']);
  if (D.flow.unempRate > 0.08 && t.pop > 200) { const f = D.flow, room = Math.max(0, f.outCap - f.outCommute);
    w.push([`失業率 ${pct(f.unempRate)}`, `働く人 ${fmtN(f.workers)}人のうち、市内で ${fmtN(f.localFilled)}人・隣町へ通勤 ${fmtN(f.outCommute)}人・仕事なし ${fmtN(f.unemployed)}人。${room < 1 ? '隣町の受け入れはいっぱいです。' : ''}${jobAdvice()}`]); }
  if (S.approval < 35 && D.apParts) { const neg = D.apParts.filter(x => x[1] < -0.5).sort((a, b) => a[1] - b[1]).slice(0, 3); if (neg.length) w.push(['支持率が下がっています', `主な原因：${neg.map(([k, v]) => `${k}（${Math.round(v)}）`).join('、')}。支持率20%未満が1年続くとリコールです。`]); }
  if (S.funds < 0) w.push(['資金不足', '一時借入金に月0.2%の利子がかかっています。起債・増税・支出の見直しを。']);
  { const c = {}; for (let i = 0; i < N; i++) { const z = S.zone[i]; if (!z || S.lvl[i] || D.dem[zKey(z)] < 0.3) continue; const r = whyNot(i); if (r && r !== '需要がない' && r !== '役場がない') { const k = ZDEF[z].short + '：' + r; c[k] = (c[k] || 0) + 1; } }
    const top = Object.entries(c).filter(e => e[1] >= 4).sort((a, b) => b[1] - a[1]).slice(0, 2);
    for (const [k, n] of top) w.push([`需要はあるのに建たない区画 ${n}マス`, k + '。「調べる」で区画をタップすると理由が出ます。' + (/渋滞/.test(k) ? '隣町への道を幹線道路にするか、別ルートを作りましょう。' : '')]); }
  if (D.avgCong > 0.9) w.push(['渋滞がひどい', '「交通量」表示で赤い道路を探し、幹線道路への格上げや迂回路、駅の整備を。']);
  return w;
}
function meter(lbl, v) { const p = Math.abs(v) * 50; const c = v >= 0 ? 'var(--good)' : 'var(--bad)'; return `<div class="meter"><span>${lbl}</span><div class="bar"><i style="${v >= 0 ? 'left:50%' : `left:${50 - p}%`};width:${p}%;background:${c}"></i></div><span class="v num">${v >= 0 ? '+' : ''}${(v * 100).toFixed(0)}</span></div>`; }
function inspectHtml(i) {
  const x = i % W, y = (i / W) | 0, z = S.zone[i], l = S.lvl[i], fk = D.facAt[i];
  let title = T.water[i] ? (T.water[i] === 2 ? '海' : '川') : '未利用地';
  if (T.forest[i] && !S.cleared[i]) title = '森林';
  if (z) title = ZDEF[z].name + (l ? `（レベル${l}）` : '（空き区画）');
  if (S.road[i]) title = (S.road[i] === 2 ? '幹線道路' : '道路') + (T.water[i] ? '（橋）' : '') + (S.rail[i] ? (S.rail[i] === 2 ? '・高架橋' : '・踏切') : '');
  else if (S.rail[i]) title = '鉄道';
  if (S.levee[i]) title = '堤防';
  if (fk >= 0) { const f = S.facs[fk]; title = FDEF[f.t].name + (f.conn && (f.t !== 'station' || f.active) ? '' : !f.conn ? '（道路とつながっていません）' : '（機能していません）'); }
  const rn = (k, v) => `${esc(v)}<button class="rn" data-rn="${k}" data-cur="${esc(v)}">名前を変える</button>`;
  const rows = [];
  if (!T.water[i] && D.townOf && D.townOf[i] >= 0) { const t = S.towns[D.townOf[i]]; rows.push(['住所', esc(addressOf(i))], ['町名', rn('t' + t.id, townName(t))]); }
  if (fk >= 0) rows.push(['施設名', rn('f' + S.facs[fk].id, facName(S.facs[fk]))]);
  const po = D.poi && D.poi.find(q => q.i === i); if (po) rows.push(['お店など', rn(po.key, po.name)]);
  if (D.stopName && D.stopName.has(i)) rows.push(['バス停', rn('s' + i, D.stopName.get(i))]);
  if (fk >= 0 && S.facs[fk].t === 'station') rows.push(['1日の乗車', S.facs[fk].active ? `約${fmtN(S.facs[fk].riders || 0)}人` : '0人（' + (!S.facs[fk].conn ? '道路とつながっていません。駅のとなりまで道路を引いてください' : ({ island: 'この駅の道路が、役場のある道路網とつながっていません。役場の方へ道路を引いてください', hall: '役場がありません', rail: '駅が線路の上にありません', one: '線路でつながった駅がもう1つ、または隣町までの線路が必要です' }[S.facs[fk].why] || '線路でつながった駅が2つ以上、または隣町への線路が必要')) + '）']);
  if (fk >= 0 && S.facs[fk].t === 'station') rows.push(['駅名標', `<button class="rn" data-sign="${S.facs[fk].id}">駅名標を見る</button>`]);
  const pn = (S.pins || []).find(q => q.i === i); if (pn) rows.push(['書き込み', `${esc(pn.text || '（名前なし）')}<button class="rn" data-pin="${i}">直す</button>`]);
  rows.push(['位置', `${x}, ${y}`], ['標高・傾斜', `${elevM(T, i)}m・${T.slopeP[i].toFixed(1)}%`]);
  if (!T.water[i] && S.mode === 'free') { rows.push(['浸水しやすさ', riskWord(floodEff(i))], ['道路まで', D.accDist[i] <= 5 ? D.accDist[i] + 'マス' : 'なし（建物が建たない）']); }
  else if (!T.water[i]) {
    rows.push(['地価', `${fmtN(D.price[i])}円/㎡`], ['浸水リスク', riskWord(floodEff(i)) + (D.levProt[i] > 0 ? '（堤防で軽減）' : '')], ['肥沃度・地下水', `${pct(T.fert[i])}・${pct(T.gw[i])}`], ['汚染', D.pol[i] > 0.05 ? pct(D.pol[i]) : 'なし'],
      ['道路まで', D.accDist[i] <= 5 ? D.accDist[i] + 'マス' : 'なし（建物が建たない）']);
    const sv = [['school', '学校'], ['hospital', '病院'], ['police', '警察'], ['fire', '消防'], ['park', '公園'], ['station', '駅']].filter(([k]) => D.cov[k][i] > 0).map(a => a[1]);
    rows.push(['サービス', sv.length ? sv.join('・') : 'なし']);
  }
  if (z && l) { const p = ZDEF[z].pop[l], j = ZDEF[z].jobs[l]; rows.push(['人口・雇用', `${p}人・${j}人`]); }
  if (z && z !== 6 && S.mode !== 'free') rows.push(['目標レベル', `${targetLevel(z, i)}（地価・需要で変化）`]);
  if (z) { const why = whyNot(i); if (why) rows.push([l ? '大きくならない理由' : '建たない理由', esc(why)]); }
  if (z === 6) rows.push(['作物', ['園芸（野菜）', '稲作', '牧草・酪農'][D.crop[i]] + `（市場まで道路${D.distMkt[i] < 1e8 ? Math.round(D.distMkt[i] * 50) + 'm' : '不通'}）`]);
  if (z === 5) rows.push(['出口まで', D.distOut[i] < 1e8 ? Math.round(D.distOut0[i] * 0.05 * 10) / 10 + 'km' + (D.distOut[i] - D.distOut0[i] > 20 ? '（渋滞で実際は ' + Math.round(D.distOut[i] * 0.05 * 10) / 10 + 'km相当）' : '') + '' : '不通']);
  if (S.road[i] && S.mode !== 'free') rows.push(['交通量', `${fmtN(D.traffic[i])}台/朝・混雑度 ${pct(D.cong[i])}`]);
  return `<div class="insp"><h4>${esc(title)}</h4><dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></div>`;
}
function spark(key, color, label) {
  const h = S.hist.slice(-120); if (h.length < 2) return '';
  const vs = h.map(x => x[key]), mn = Math.min(0, ...vs), mx = Math.max(1, ...vs), Wd = 300, Hd = 90;
  const pts = vs.map((v, k) => `${(k / (vs.length - 1) * Wd).toFixed(1)},${(Hd - 6 - (v - mn) / (mx - mn) * (Hd - 14)).toFixed(1)}`).join(' ');
  const zero = Hd - 6 - (0 - mn) / (mx - mn) * (Hd - 14);
  return `<div class="chartcap"><span>${label}</span><span class="num">${fmtN(vs[vs.length - 1])}</span></div><svg class="spark" viewBox="0 0 ${Wd} ${Hd}" preserveAspectRatio="none"><line x1="0" x2="${Wd}" y1="${zero}" y2="${zero}" stroke="currentColor" stroke-opacity=".25"/><polygon points="0,${zero} ${pts} ${Wd},${zero}" fill="${color}" fill-opacity=".15"/><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}
function panelOverview() {
  const t = D.tot, f = D.flow, w = warnings();
  let h = U.inspect >= 0 ? inspectHtml(U.inspect) : '';
  if (w.length) h += `<ul class="warns">${w.map(([a, b]) => `<li><b>${esc(a)}</b><br>${esc(b)}</li>`).join('')}</ul>`;
  const pols = Object.entries(S.policy || {}).filter(([k, until]) => until > S.month && POLICIES[k].m > 1);
  if (pols.length) h += `<h3>国の政策（期間中）</h3><ul class="pols">${pols.map(([k, until]) => { const p = POLICIES[k]; return `<li><span class="ptag ${p.kind === '補助' ? 'ok' : 'ng'}">${p.kind}</span><b>${esc(p.n)}</b><br><small>${esc(p.d)}（${yearOf(until - 1)}年${(until - 1) % 12 + 1}月まで）</small></li>`; }).join('')}</ul>`;
  if (D.lines && D.lines.length) h += `<h3>鉄道</h3><ul class="buslist">${D.lines.map(L => `<li><span class="bno" style="background:${L.color}">${L.code}</span><span><b>${esc(L.name)}</b><small>1日 約${fmtN(L.riders)}人・駅 ${L.stations.length}・${esc(L.stations.map(f => facName(f).replace(/駅$/, '')).join('・'))}</small></span><button data-line="${L.id}">路線図</button><button data-ridel="${L.id}">🚃 乗る</button></li>`).join('')}</ul>`;
  if (S.bus.length) h += `<h3>バス路線</h3><ul class="buslist">${S.bus.map(r => `<li><span class="bno" style="background:${BUSC[(r.no - 1) % BUSC.length]}">${r.no}</span><span><b>${esc(r.label || '')}</b><small>停留所 ${r.stops.length}・1日 約${fmtN(r.riders || 0)}人・収支 ${fmtN(Math.round((r.fare || 0) - (r.cost || 0)))}万円/月</small></span><button data-route="${r.no}">路線図</button></li>`).join('')}</ul>`;
  if (S.mode === 'free') { /* 自由につくる：数字は最小限（人口・雇用・駅・お店の数だけ） */
    h += `<h3>まちの姿</h3><div class="stats">
    <div class="stat"><span>人口</span><b class="num">${fmtN(t.pop)}人</b><small>町 ${(S.towns || []).length}か所</small></div>
    <div class="stat"><span>働く場所</span><b class="num">${fmtN(t.jobs)}人</b><small>お店・会社・工場</small></div>
    <div class="stat"><span>駅</span><b class="num">${S.facs.filter(q => q.t === 'station').length}</b><small>鉄道 ${(D.lines || []).length}路線</small></div>
    <div class="stat"><span>お店など</span><b class="num">${(D.poi || []).length}</b><small>景観 ${S.deco ? S.deco.reduce((a, v) => a + (v ? 1 : 0), 0) : 0}マス</small></div></div>`;
    { const fs = (S.folks || []).filter(f => f.met); const unmet = (S.folks || []).length - fs.length;
      h += `<h3>知り合いの住民</h3>` + (fs.length ? `<ul class="folks">${fs.map(f => `<li><span class="fface" aria-hidden="true">${f.face}</span><span><b>${esc(f.name)}さん</b> <small class="hearts">${'♥'.repeat(f.hearts)}${'♡'.repeat(5 - f.hearts)}</small><br><small>${f.wish && folkWish(f) ? '💬 ' + esc(folkWish(f).wish) : esc(FOLK_TRAIT[f.trait].n)}</small></span><button data-folk="${f.id}">会いに行く</button></li>`).join('')}</ul>` : '')
        + (unmet > 0 ? `<p class="locked">「歩く」で住宅地を歩くと、住民に出会えます（あと${unmet}人）。${fs.length ? '' : '住民の家のそばで「👋 話す」ボタンが出ます。'}</p>` : ''); }
    if (typeof STAMPS !== 'undefined') { S.stamps = S.stamps || {}; const nGot = STAMPS.filter(s => S.stamps[s.k]).length, nx = stampNext();
      h += `<h3>まちのスタンプ帳 <small class="mute">${nGot}/${STAMPS.length}</small></h3><div class="stamps">${STAMPS.map(s => S.stamps[s.k] ? `<button class="stamp got" data-stamp="${s.k}" aria-label="${esc(s.n)}（もらった）"><span aria-hidden="true">${s.ic}</span><small>${esc(s.n)}</small></button>` : `<button class="stamp" data-stamp="${s.k}" aria-label="${esc(s.n)}（まだ）：${esc(s.h)}"><span aria-hidden="true">？</span><small>${esc(s.n)}</small></button>`).join('')}</div>`
        + (nx ? `<p class="mute">つぎのおすすめ：<b>${nx.ic} ${esc(nx.n)}</b> — ${esc(nx.h)}</p>` : '<p>🎉 スタンプを全部集めました！</p>'); }
    h += `<h3>推移</h3>${spark('pop', '#3a9d4a', '人口（最近10年）')}`; if (!S.hist.length) h += '<p class="locked">時間が進むとグラフが出ます。</p>';
    return h + `<p class="locked">マスをタップ（クリック）すると、ここに詳しい情報が出ます。</p>`; }
  h += `<h3>需要</h3>${DEMAND_KEYS.map(([k, n]) => meter(n, D.dem[k])).join('')}`;
  h += `<h3>まちの姿</h3><div class="stats">
    <div class="stat"><span>人口</span><b class="num">${fmtN(t.pop)}人</b><small>就業者 ${fmtN(f.workers)}人</small></div>
    <div class="stat"><span>市内の雇用</span><b class="num">${fmtN(t.jobs)}人</b><small>商${fmtN(t.jc)}・業${fmtN(t.jo)}・工${fmtN(t.ji)}・農${fmtN(t.ja)}・公${fmtN(t.jp)}</small></div>
    <div class="stat"><span>失業率</span><b class="num">${pct(f.unempRate)}</b><small>市外へ通勤 ${fmtN(f.outCommute)}人</small></div>
    <div class="stat"><span>昼夜間人口比率</span><b class="num">${t.pop ? (f.dayNight * 100).toFixed(0) : '—'}</b><small>市外から通勤 ${fmtN(f.inCommute)}人</small></div>
    <div class="stat"><span>地元購買率</span><b class="num">${t.pop ? pct(D.localShare) : '—'}</b><small>地元で買い物する人の割合</small></div>
    <div class="stat"><span>平均通勤時間</span><b class="num">${D.avgCommute ? D.avgCommute.toFixed(0) + '分' : '—'}</b><small>混雑度 ${pct(D.avgCong || 0)}</small></div>
    <div class="stat"><span>水道</span><b class="num">${pct(Math.min(9.99, D.util.water / Math.max(1, D.util.waterDem)))}</b><small>供給 ${fmtN(D.util.water)}人分</small></div>
    <div class="stat"><span>景気</span><b class="num">${(S.econ.index * 100).toFixed(0)}</b><small>100が平常</small></div></div>`;
  h += `<h3>推移</h3>${spark('pop', '#3a9d4a', '人口（最近10年）')}${spark('net', '#d6127e', '月の収支（万円）')}`;
  if (!S.hist.length) h += '<p class="locked">時間が進むとグラフが出ます。</p>';
  h += `<p class="locked">マスをタップ（クリック）すると、ここに詳しい情報が出ます。</p>`;
  return h;
}
function panelFinance() {
  const F = D.fin; let h = '';
  const row = (n, v) => `<tr><td>${n}</td><td class="n">${fmtN(v)}</td></tr>`;
  if (F) {
    const r = F.rev, x = F.exp;
    h += `<h3>先月の収支（万円）</h3><table><tbody>
      ${row('個人住民税', r.res)}${row('固定資産税', r.prop)}${row('法人課税', r.corp)}${row('水道料金', r.fee)}${r.power ? row('電源立地交付金ほか', r.power) : ''}${r.other ? row('ごみ受託収入', r.other) : ''}${r.fare ? row('バス運賃収入', r.fare) : ''}${row('地方交付税', r.grant)}
      <tr class="tot"><td>歳入</td><td class="n">${fmtN(F.R)}</td></tr>
      ${row('施設の維持管理', x.fac)}${row('道路・橋の維持', x.road)}${row('民生費・人件費', x.welfare)}${row('公債費', x.bond)}${row('広域連携の負担金', x.agr)}${x.bus ? row('バスの運行費', x.bus) : ''}${x.buy ? row('水・ごみの購入（足りない分を近くの町から）', x.buy) : ''}${x.interest ? row('一時借入金の利子', x.interest) : ''}
      <tr class="tot"><td>歳出</td><td class="n">${fmtN(F.X)}</td></tr>
      <tr class="tot"><td>差し引き</td><td class="n ${F.net >= 0 ? 'up' : 'down'}">${F.net >= 0 ? '+' : ''}${fmtN(F.net)}</td></tr></tbody></table>`;
    const roadShare = F.X > 0 ? x.road / F.X : 0; if (roadShare > 0.25) h += `<p class="locked">歳出の ${pct(roadShare)} が道路の維持費です。市街地が広がりすぎていませんか（コンパクトシティ）。</p>`;
  } else h += '<p class="locked">1か月たつと収支が出ます。</p>';
  h += `<h3>財政指標</h3><div class="stats">
    <div class="stat"><span>財政力指数</span><b class="num" id="fiIdx">${(D.fiscalIdx || 0).toFixed(2)}</b><small>1以上で交付税なし</small></div>
    <div class="stat"><span>実質公債費比率</span><b class="num ${D.debtRatio >= 18 ? 'down' : ''}">${(D.debtRatio || 0).toFixed(1)}%</b><small>18%で許可制、25%で起債不可</small></div>
    <div class="stat"><span>地方交付税（年）</span><b class="num">${fmtMoney(S.grant)}</b><small>毎年1月に算定</small></div>
    <div class="stat"><span>地方債残高</span><b class="num">${fmtMoney(S.bonds.reduce((a, b) => a + b.principal, 0))}</b><small>${S.bonds.length}本・10年償還</small></div></div>`;
  h += `<h3>税率</h3>
    <div class="rate"><label for="rRes">個人住民税（所得割・市町村分）</label><output id="oRes">${S.rates.res.toFixed(1)}%</output><input type="range" id="rRes" min="4" max="9" step="0.5" value="${S.rates.res}"><small>標準 6%。上げると住宅需要と支持率が下がる。</small></div>
    <div class="rate"><label for="rProp">固定資産税</label><output id="oProp">${S.rates.prop.toFixed(1)}%</output><input type="range" id="rProp" min="1.0" max="2.1" step="0.1" value="${S.rates.prop}"><small>標準 1.4%。すべての用途に効く。</small></div>
    <div class="rate"><label for="rCorp">法人住民税（法人税割）</label><output id="oCorp">${S.rates.corp.toFixed(1)}%</output><input type="range" id="rCorp" min="4" max="8.4" step="0.2" value="${S.rates.corp}"><small>標準 6%・制限税率 8.4%。上げると商業・業務・工業の需要が下がる。</small></div>`;
  h += `<h3>地方債</h3><p class="locked">道路や施設の財源として借り入れます（年利 約${(0.8 + Math.max(0, (D.debtRatio || 0) - 10) * 0.05).toFixed(1)}%、10年の元利均等償還）。</p>
    <div class="row"><button id="bond5">5億円 起債</button><button id="bond20">20億円 起債</button><button id="repay">繰上償還</button></div>`;
  return h;
}
function updateFinNumbers() { const o = { oRes: S.rates.res, oProp: S.rates.prop, oCorp: S.rates.corp }; for (const k in o) { const e = document.getElementById(k); if (e) e.textContent = o[k].toFixed(1) + '%'; } }
function panelNeighbors() {
  let h = `<p class="locked">隣町とは道路でつながると、通勤・買い物・物流が行き来します。関係がよいほど協定を結びやすくなります。</p>`;
  for (const nb of S.neighbors) {
    const rail = D.railLinks.has(nb.id);
    h += `<div class="nb"><header><b>${esc(nb.name)}</b><span class="tag ${nb.conn ? 'ok' : ''}">${nb.conn ? '道路で接続' : '未接続'}${rail ? '・鉄道' : ''}</span></header>
      <p>${esc(nb.kind)}・人口 ${fmtN(nb.pop)}人・雇用 ${fmtN(nb.jobs)}人・中心まで ${nb.dist}km</p><p>${esc(nb.desc)}</p>
      <div class="relbar" aria-label="関係 ${Math.round(nb.rel)}"><i style="width:${nb.rel}%;background:${nb.rel < 30 ? 'var(--bad)' : nb.rel < 55 ? '#c9a227' : 'var(--good)'}"></i></div>
      <p>関係 ${Math.round(nb.rel)} ／ 100</p>
      ${AGREEMENTS.filter(a => a.partner === nb.id).map(a => { const on = !!S.agree[a.id]; return `<div class="agr"><b>${esc(a.name)}</b>${on ? ' <span class="tag ok">締結中</span>' : ''}<p>${esc(a.effect)}（関係${a.minRel}以上${a.minPop ? `・人口${fmtN(a.minPop)}人以上` : ''}）</p><button data-agree="${a.id}">${on ? '協定を解消する' : '協定を申し入れる'}</button></div>`; }).join('')}
      ${nb.stub ? `<button data-goto="${nb.id}" class="ghost">地図で接続点を見る</button>` : ''}</div>`;
  }
  return h;
}
function resultText() { const sc = S.final ? S.final.sc : score(), t = D.tot;
  return `ゼロからの街【${S.name}】${S.mode === 'legacy' ? '引き継ぎ・' : ''}地図番号 ${S.seed}・${DF().name}${S.limit ? `・${S.limit / 12}年チャレンジ` : ''}\n${S.final ? '結果（' + S.limit / 12 + '年）' : yearOf(S.month) + '年' + (S.month % 12 + 1) + '月時点'}\n人口 ${fmtN(t.pop)}人／雇用 ${fmtN(t.jobs)}人／資金 ${fmtMoney(S.funds)}（地方債 ${fmtMoney(debtTotal())}）／支持率 ${Math.round(S.approval)}%\n目標達成 ${sc.ms}/${myMissions().length}\n総合点 ${fmtN(sc.total)}点${S.baseScore != null ? `（引き継いでから ${sc.total - S.baseScore >= 0 ? '+' : ''}${fmtN(sc.total - S.baseScore)}点）` : ''}`; }
function panelMissions() {
  if (S.mode === 'free') return `<h3>まちの年表</h3>${(S.chron || []).length ? `<ol class="chron">${S.chron.slice().reverse().map(c => `<li><span class="num">${yearOf(c.m)}年${c.m % 12 + 1}月</span>${esc(chronText(c))}</li>`).join('')}</ol>` : '<p class="locked">まだ出来事がありません。</p>'}`;
  const done = myMissions().filter(m => S.missions[m.id]).length; const sc = score();
  return `<h3>総合点</h3><div class="stat" style="margin-bottom:8px"><b class="num" style="font-size:28px">${fmtN(sc.total)}点</b>${limitLine()}<small>人口×住みやすさ ${fmtN(sc.parts.pop)}（支持率・失業で0.6〜1.3倍）＋雇用 ${fmtN(sc.parts.jobs)}＋鉄道の乗車 ${fmtN(sc.parts.rail)}＋目標×1,000 ${fmtN(sc.parts.ms)}${sc.parts.req ? `＋依頼×2,000 ${fmtN(sc.parts.req)}` : ''}＋（資金−地方債）÷200 ${fmtN(sc.parts.money)}${sc.parts.recall ? `　リコール ${fmtN(sc.parts.recall)}` : ''}</small>${S.baseScore != null ? `<small>引き継いでから <b>${sc.total - S.baseScore >= 0 ? '+' : ''}${fmtN(sc.total - S.baseScore)}点</b>（引き継ぎの街どうしは、こちらで比べます）</small>` : ''}<small>地形番号 ${S.seed}・${esc(DF().name)}（同じ番号・難易度で友達と勝負できます）</small></div>
  <div class="row"><button id="copyRes" class="primary">結果をコピー</button></div><pre id="resTxt" hidden style="white-space:pre-wrap;font-size:13px;border:1px solid var(--line);border-radius:10px;padding:8px;margin-top:8px"></pre>
  ${S.req ? panelReqs() : ''}<h3>目標 ${done} ／ ${myMissions().length}</h3><ul class="ms">${myMissions().map(m => { const d = S.missions[m.id]; return `<li class="${d ? 'done' : ''}"><span class="ck">${d ? '✓' : ''}</span><span>${esc(m.t)}</span><small>${d ? `${yearOf(d - 1)}年` : m.r ? '補助 ' + fmtMoney(m.r) : ''}</small></li>`; }).join('')}</ul>
  <h3>まちの年表</h3>${(S.chron || []).length ? `<ol class="chron">${S.chron.slice().reverse().map(c => `<li><span class="num">${yearOf(c.m)}年${c.m % 12 + 1}月</span>${esc(chronText(c))}</li>`).join('')}</ol>` : '<p class="locked">まだ出来事がありません。</p>'}
  <h3>遊び方のヒント</h3><ol class="help"><li>標高・浸水リスク表示で、平らで水につかりにくい場所を探して役場を建てる。</li><li>役場から地図の端の隣町まで道路をつなぐ。東郷市は大きな通勤先。</li><li>道路沿い（3マス以内）に住宅地を指定。水が足りなければ井戸を。</li><li>人が増えたら商業・工業・学校。需要メーターを見ながら。</li><li>財政タブと近隣タブで、税・借金・広域連携を調整。</li></ol>`;
}
function panelReqs() { const q = S.req;
  return `<h3>依頼 ${q.done.length} 達成 ／ ${q.list.length}件</h3><ul class="ms">${q.list.map((k, i) => { const R0 = REQS[k], d = q.done.includes(k), f = q.failed.includes(k), now = i === q.i;
    return `<li class="${d ? 'done' : ''}"><span class="ck">${d ? '✓' : f ? '×' : now ? '▶' : ''}</span><span>${esc(R0.t)}</span><small>${d ? '達成' : f ? '期限切れ' : now ? `あと${leftText(R0.m - (S.month - q.start))}・${esc(R0.p())}` : `${esc(R0.from)}・期限${R0.m / 12}年`}</small></li>`; }).join('')}</ul>`; }
function panelVoices() {
  const vs = S.voices || [];
  if (!vs.length) return `<h3>まちの声</h3><p class="mute">住民が増えると、暮らしの感想がここに流れてきます。不満の声は、街の困りごとのヒントです。</p>`;
  const bad = vs.slice(0, 12).filter(v => v.mood === '-').length;
  return `<h3>まちの声</h3><p class="mute">${bad >= 6 ? '😟 最近は不満の声が多めです。' : bad <= 2 ? '😊 最近はおおむね好評です。' : '最近の声はいろいろです。'}名前をタップすると、その人の住む場所へ移動します。</p>
    <ul class="voices">${vs.slice(0, 40).map(v => `<li class="v${v.mood === '-' ? 'n' : v.mood === '+' ? 'p' : ''}"><div class="vh"><button class="vwho" ${v.i >= 0 ? `data-vi="${v.i}"` : 'disabled'}>${esc(v.who)}</button><span class="mute">${yearOf(v.m)}年${v.m % 12 + 1}月</span></div><p>${esc(v.t)}</p><small class="mute">♡ ${v.likes}</small></li>`).join('')}</ul>`;
}
function panelTips() {
  const ids = Object.keys(TIPS), got = ids.filter(k => S.tips[k] !== undefined);
  const cats = [...new Set(ids.map(k => TIPS[k].cat))];
  let h = `<h3>Tips ${got.length} ／ ${ids.length}</h3><p class="locked">プレイ中の出来事に応じて解放されます。ゲームの計算もこの考え方で動いています。</p>`;
  for (const c of cats) { const ks = got.filter(k => TIPS[k].cat === c); if (!ks.length) continue; h += `<h3>${esc(c)}</h3>` + ks.map(k => `<details class="tip"><summary><span class="cat">${esc(c)}</span>${esc(TIPS[k].t)}</summary><p>${esc(TIPS[k].b)}</p></details>`).join(''); }
  const left = ids.length - got.length; if (left) h += `<p class="locked">まだ ${left} 件が未解放です。</p>`;
  return h;
}
function bindPanel(el) {
  el.querySelectorAll('[data-vi]').forEach(b => b.onclick = () => { const i = +b.dataset.vi; centerOn(i % W, (i / W) | 0, Math.max(R.cam.z, 1.6)); R.sel = i; R.dirty = true; if (isPhone()) closeSide && closeSide(); });
  const rs = [['rRes', 'res'], ['rProp', 'prop'], ['rCorp', 'corp']];
  for (const [id, k] of rs) { const e = el.querySelector('#' + id); if (!e) continue; e.oninput = () => { S.rates[k] = +e.value; updateFinNumbers(); if (k === 'res') HOOK.tip(S.rates.res > 6 ? 'tiebout' : 'restax'); if (k === 'prop') HOOK.tip('proptax'); if (k === 'corp') HOOK.tip('tax_corp'); }; }
  const b = (id, fn) => { const e = el.querySelector(id); if (e) e.onclick = fn; };
  b('#copyRes', () => { const txt = resultText(); const show = () => { const p = el.querySelector('#resTxt'); p.hidden = false; p.textContent = txt; };
    try { navigator.clipboard.writeText(txt).then(() => setStatus('結果をコピーしました。LINEなどに貼り付けて友達と比べよう'), show); } catch (e) { show(); } });
  b('#bond5', () => { const r = issueBond(50000); if (r) setStatus(`<span class="warn">${esc(r)}</span>`); renderTop(); renderPanel(true); });
  b('#bond20', () => { const r = issueBond(200000); if (r) setStatus(`<span class="warn">${esc(r)}</span>`); renderTop(); renderPanel(true); });
  b('#repay', () => { const r = repayBond(); if (r) setStatus(`<span class="warn">${esc(r)}</span>`); renderTop(); renderPanel(true); });
  el.querySelectorAll('[data-agree]').forEach(x => x.onclick = () => { const r = toggleAgreement(x.dataset.agree); if (r) setStatus(`<span class="warn">${esc(r)}</span>`); recomputeTotals(); renderPanel(true); });
  el.querySelectorAll('[data-sign]').forEach(x => x.onclick = () => stationSign(+x.dataset.sign));
  el.querySelectorAll('[data-pin]').forEach(x => x.onclick = () => pinDialog(+x.dataset.pin));
  el.querySelectorAll('[data-line]').forEach(x => x.onclick = () => lineMap(+x.dataset.line));
  el.querySelectorAll('[data-stamp]').forEach(x => x.onclick = () => { const s = STAMPS.find(q => q.k === x.dataset.stamp); if (!s) return; const got = (S.stamps || {})[s.k]; toast(`${got ? s.ic : '？'} ${s.n}`, got ? `${yearOf(got)}年にもらいました` : `ヒント：${s.h}`); });
  el.querySelectorAll('[data-folk]').forEach(x => x.onclick = () => { const f = S.folks.find(q => q.id === +x.dataset.folk); if (!f) return; if (isPhone()) closeSide(); setTool('walk'); startWalk(f.home % W, (f.home / W) | 0); });
  el.querySelectorAll('[data-ridel]').forEach(x => x.onclick = () => { if (R.walk) stopWalk(); if (isPhone()) closeSide(); startRide({ id: +x.dataset.ridel, k: 0 }); rideFp(true); });
  el.querySelectorAll('[data-route]').forEach(x => x.onclick = () => routeMap(+x.dataset.route));
  el.querySelectorAll('[data-rn]').forEach(x => x.onclick = () => renameDialog(x.dataset.rn, x.dataset.cur));
  el.querySelectorAll('[data-goto]').forEach(x => x.onclick = () => { const nb = S.neighbors.find(n => n.id === x.dataset.goto); centerOn(nb.ex, nb.ey, Math.max(R.cam.z, 1.2)); closeSide(); });
}
function openSide() { $('#side').classList.add('open'); if (!document.body.classList.contains('dock')) setDock(true, true); }
function setDock(on, temp) { document.body.classList.toggle('dock', on); setTimeout(renderTop, 0); $('#sideBtn').setAttribute('aria-label', on ? '情報パネルを閉じる' : '情報パネルを開く'); if (!temp) try { localStorage.setItem('zk-dock', on ? '1' : '0'); } catch (e) { } if (on) renderPanel(true); }
function closeSide() { $('#side').classList.remove('open'); }

/* ---------- 新しいゲーム・メニュー ---------- */
function drawPreview(cv, seed) {
  const st0 = R.style; R.style = 'topo'; try { drawPreview0(cv, seed); } finally { R.style = st0; } // 起伏がわかるよう地形図の色で
}
function drawPreview0(cv, seed) {
  const t = genTerrain(seed), g = cv.getContext('2d'), img = g.createImageData(W, H), saveT = T; T = t;
  for (let i = 0; i < N; i++) { let c; if (t.water[i] === 2) c = hex2rgb(P().sea); else if (t.water[i] === 1) c = hex2rgb(P().river); else { c = landColor(t.elev[i]); if (t.forest[i]) c = lerpC(c, hex2rgb(P().tree), 0.35); if (t.flood[i] > 0.4) c = lerpC(c, [80, 150, 210], 0.25); }
    img.data.set([...c, 255], i * 4); }
  T = saveT; const s = document.createElement('canvas'); s.width = W; s.height = H; s.getContext('2d').putImageData(img, 0, 0);
  cv.width = W * 4; cv.height = H * 4; g.imageSmoothingEnabled = true; g.drawImage(s, 0, 0, cv.width, cv.height);
}
// 新しい街：①どんな土地？ ②どんな街にしたい？ のアンケートのあと、名前・難易度を決める
function newGameDialog(pre) {
  const st = Object.assign({ mode: 'free', type: null, theme: null }, pre || {}), n0 = (Math.random() * 1e6) | 0; /* 遊び方は「自由につくる」だけ（ゼロから・引き継ぎのコードは残してある） */
  const back = S ? '<button data-close>キャンセル</button>' : '<button id="ngBack">タイトルにもどる</button>';
  const bindBack = el => { const bk = el.querySelector('#ngBack'); if (bk) bk.onclick = () => { closeModal(); titleScreen(); }; };
  if (st.mode === null) { // ⓪ 遊び方
    modal(`<h2>どう遊ぶ？</h2><div class="qlist">
      <button class="qcard qrow" data-md="zero"><b>ゼロからつくる</b><small>何もない土地に役場を建て、道路を引くところから。地形とテーマを選べます。</small></button>
      <button class="qcard qrow" data-md="free"><b>自由につくる</b><small>お金・支持率・災害・出来事なし。好きな場所に好きなだけ置いて、景観も飾れます。地図づくりに集中したい人向け。</small></button>
      <button class="qcard qrow" data-md="legacy"><b>街を引き継ぐ</b><small>課題を抱えた街の首長になって、住民や県からの依頼を期限内にこなします。街は毎回ちがいます。</small></button></div>
      <div class="choices">${back}</div>`, el => {
      el.querySelectorAll('[data-md]').forEach(bn => bn.onclick = () => { closeModal(); newGameDialog({ mode: bn.dataset.md }); }); bindBack(el); }); return;
  }
  if (st.mode === 'legacy') return legacyDialog(n0, back, bindBack);
  if (st.mode === 'free' && st.theme === null) st.theme = 'free';
  if (st.type === null) { // ① 土地
    modal(`<p class="cat">${st.mode === 'free' ? '新しい街' : '質問 1 ／ 2'}</p><h2>どんな土地の街にする？</h2><p>地形によって、得意なことと苦手なことが変わります。</p>
      <div class="qgrid">${TTYPES.map((t, k) => `<button class="qcard" data-ty="${k}"><canvas data-pv="${k}"></canvas><b>${esc(t.n)}</b><small>${esc(t.d)}</small></button>`).join('')}
      <button class="qcard qany" data-ty="-1"><span class="qbig">？</span><b>おまかせ</b><small>どれかをランダムに選びます。</small></button></div>
      <div class="choices"><button id="qPrev0">ひとつ前へ</button>${back}</div>`, el => {
      el.querySelector('#qPrev0').onclick = () => { closeModal(); if (S) return; titleScreen(); };
      el.querySelectorAll('canvas[data-pv]').forEach(cv => drawPreview(cv, +cv.dataset.pv * 1e6 + n0));
      el.querySelectorAll('[data-ty]').forEach(bn => bn.onclick = () => { let k = +bn.dataset.ty; if (k < 0) k = (Math.random() * TTYPES.length) | 0; closeModal(); newGameDialog({ mode: st.mode, type: k, n: n0 }); });
      bindBack(el);
    }); return;
  }
  if (st.theme === null) { // ② テーマ
    modal(`<p class="cat">質問 2 ／ 2</p><h2>どんな街にしたい？</h2><p>選んだテーマに合わせた目標が1つ加わり、少しだけ有利になります。あとから方針を変えてもかまいません。</p>
      <div class="qlist">${THEMES.map(t => `<button class="qcard qrow" data-th="${t.k}"><b>${esc(t.n)}</b><small>${esc(t.d)}</small></button>`).join('')}</div>
      <div class="choices"><button id="qPrev">ひとつ前へ</button>${back}</div>`, el => {
      el.querySelectorAll('[data-th]').forEach(bn => bn.onclick = () => { closeModal(); newGameDialog({ ...st, theme: bn.dataset.th }); });
      el.querySelector('#qPrev').onclick = () => { closeModal(); newGameDialog({ mode: 'zero' }); }; bindBack(el);
    }); return;
  }
  const TT = TTYPES[st.type], TH = st.mode === 'free' ? { n: 'すでにある街から' } : THEMES.find(t => t.k === st.theme) || { n: '自由につくる' }, seed0 = st.type * 1e6 + (st.n ?? n0), FR = st.mode === 'free';
  modal(`<h2>街の設定</h2><p class="qsum"><span>${esc(TT.n)}</span><span>${esc(TH.n)}</span></p>
    <canvas id="preview"></canvas>
    <div class="row" style="margin-top:8px;align-items:end"><button id="reroll">別の地形にする</button><div class="field" style="margin:0;flex:1"><label for="seedIn">地形番号（友達と同じ番号なら同じ地図）</label><input id="seedIn" inputmode="numeric" value="${seed0}"></div></div>
    <div class="field"><label for="nm">まちの名前</label><input id="nm" value="${esc(defTownName())}" maxlength="16"></div>
    ${FR ? `<div class="field"><label>街の雰囲気</label><div class="seg vibe">${VIBES.map((v, k) => { const no = v.k === 'port' && TT.k === 'basin'; return `<label${no ? ' class="off"' : ''}><input type="radio" name="vibe" value="${v.k}"${k === 0 ? ' checked' : ''}${no ? ' disabled' : ''}>${v.n}<br><small>${no ? '盆地には海がないため選べません' : v.d}</small></label>`; }).join('')}</div></div><div class="field"><label>街の大きさ</label><div class="seg">${[['s', '小さめ', '人口2千人ほど・余白が多い'], ['m', 'ふつう', '人口5千人ほど'], ['l', '大きめ', '人口1万人ほど']].map(([k, n, d]) => `<label><input type="radio" name="tsz" value="${k}"${k === 'm' ? ' checked' : ''}>${n}<br><small>${d}</small></label>`).join('')}</div></div>` : ''}
    ${FR ? '<p class="locked">はじめから街があります。お金は無限、支持率・災害・点数はありません。道路・建物・鉄道・景観を自由に足して、街を描いてください。</p><div hidden>' : ''}<div class="field"><label>難易度</label><div class="seg">
      <label><input type="radio" name="df" value="easy" checked>かんたん<br><small>資金100億円・災害少なめ・水に余裕・ゲームオーバーなし</small></label>
      <label><input type="radio" name="df" value="normal">ふつう<br><small>資金60億円</small></label>
      <label><input type="radio" name="df" value="hard">むずかしい<br><small>資金30億円・災害多め</small></label></div></div>
    <div class="field"><label>期限（友達と点数で勝負するなら）</label><div class="seg">
      <label><input type="radio" name="lim" value="0" checked>なし<br><small>好きなだけ遊ぶ</small></label>
      <label><input type="radio" name="lim" value="20">20年チャレンジ<br><small>20年たつと結果発表</small></label>
      <label><input type="radio" name="lim" value="30">30年チャレンジ<br><small>30年たつと結果発表</small></label></div></div>
    ${FR ? '</div>' : ''}<label class="chk"><input type="checkbox" id="tutChk" ${(() => { try { return localStorage.getItem(FR ? 'zk-tutF' : 'zk-tut') ? '' : 'checked'; } catch (e) { return 'checked'; } })()}> チュートリアルを表示する</label>
    <div class="choices"><button class="primary" id="go">この土地ではじめる</button><button id="qPrev">質問にもどる</button>${back}</div>`, el => {
    let seed = seed0; const pv = el.querySelector('#preview'); drawPreview(pv, seed);
    const si = el.querySelector('#seedIn'), sum = el.querySelector('.qsum span');
    el.querySelector('#reroll').onclick = () => { seed = Math.floor(seed / 1e6) * 1e6 + ((Math.random() * 1e6) | 0); si.value = seed; drawPreview(pv, seed); };
    si.oninput = () => { const v = parseInt(si.value.replace(/[^0-9]/g, ''), 10); if (v >= 0 && v < 1e9) { seed = v; drawPreview(pv, seed); sum.textContent = ttypeOf(seed).n; } };
    el.querySelector('#qPrev').onclick = () => { closeModal(); newGameDialog(FR ? { mode: 'free' } : { mode: 'zero', type: st.type, n: st.n }); }; bindBack(el); if (FR) el.querySelector('#go').textContent = 'この街ではじめる';
    el.querySelector('#go').onclick = () => { $('#title').hidden = true; const nm = el.querySelector('#nm').value.trim() || 'あさひ町'; const df = el.querySelector('input[name=df]:checked').value, tu = el.querySelector('#tutChk').checked; const lim = FR ? 0 : +el.querySelector('input[name=lim]:checked').value; closeModal(); if (FR) { startFree(seed, nm, tu, (el.querySelector('input[name=vibe]:checked') || {}).value || '', (el.querySelector('input[name=tsz]:checked') || {}).value || 'm'); return; } startNew(seed, nm, df, tu, st.theme); setLimit(lim); };
  });
}
// 「街を引き継ぐ」の設定：地図番号と難易度だけ。街の型は番号から決まる
function legacyDialog(n0, back, bindBack) {
  const seed0 = ((Math.random() * TTYPES.length) | 0) * 1e6 + n0;
  modal(`<h2>街を引き継ぐ</h2><p>あなたは、課題を抱えた街の新しい首長です。住民・商工会・県から届く依頼を、期限までにこなしてください。どんな街かは、引き継いでからのお楽しみです。</p>
    <canvas id="preview"></canvas>
    <div class="row" style="margin-top:8px;align-items:end"><button id="reroll">別の街にする</button><div class="field" style="margin:0;flex:1"><label for="seedIn">地図番号（友達と同じ番号なら同じ街）</label><input id="seedIn" inputmode="numeric" value="${seed0}"></div></div>
    <div class="field"><label for="nm">まちの名前</label><input id="nm" value="${esc(defTownName())}" maxlength="16"></div>
    <div class="field"><label>難易度</label><div class="seg">
      <label><input type="radio" name="df" value="easy" checked>かんたん<br><small>資金40億円・災害少なめ・ゲームオーバーなし</small></label>
      <label><input type="radio" name="df" value="normal">ふつう<br><small>資金20億円</small></label>
      <label><input type="radio" name="df" value="hard">むずかしい<br><small>資金8億円・災害多め</small></label></div></div>
    <div class="field"><label>期限（友達と点数で勝負するなら）</label><div class="seg">
      <label><input type="radio" name="lim" value="0" checked>なし<br><small>好きなだけ遊ぶ</small></label>
      <label><input type="radio" name="lim" value="10">10年チャレンジ<br><small>10年たつと結果発表</small></label>
      <label><input type="radio" name="lim" value="20">20年チャレンジ<br><small>20年たつと結果発表</small></label></div></div>
    <label class="chk"><input type="checkbox" id="tutChkL" ${(() => { try { return localStorage.getItem('zk-tutL') ? '' : 'checked'; } catch (e) { return 'checked'; } })()}> 役場職員ミナトの案内を受ける（はじめての人向け）</label>
    <div class="choices"><button class="primary" id="go">この街を引き継ぐ</button><button id="qPrev">ひとつ前へ</button>${back}</div>`, el => {
    let seed = seed0; const pv = el.querySelector('#preview'); drawPreview(pv, seed); const si = el.querySelector('#seedIn');
    el.querySelector('#reroll').onclick = () => { seed = ((Math.random() * TTYPES.length) | 0) * 1e6 + ((Math.random() * 1e6) | 0); si.value = seed; drawPreview(pv, seed); };
    si.oninput = () => { const v = parseInt(si.value.replace(/[^0-9]/g, ''), 10); if (v >= 0 && v < 1e9) { seed = v; drawPreview(pv, seed); } };
    el.querySelector('#qPrev').onclick = () => { closeModal(); newGameDialog(); }; bindBack(el);
    el.querySelector('#go').onclick = () => { const nm = el.querySelector('#nm').value.trim() || 'あさひ町', df = el.querySelector('input[name=df]:checked').value, lim = +el.querySelector('input[name=lim]:checked').value; closeModal(); startLegacy(seed, nm, df, lim, el.querySelector('#tutChkL').checked); };
  });
}
function startLegacy(seed, name, diff, lim, tut) {
  modal('<h2>街を用意しています…</h2><p>道路と家を並べています。</p>', () => { });
  setTimeout(() => { const L = genLegacy(seed, name, diff); closeModal(); $('#title').hidden = true;
    U.undo = []; updUndo(); U.guideHide = null; afterLoad(); S.baseScore = score().total; setLimit(lim || 0); centerOnHall(); setSpeed(0); U.inspect = -1; R.sel = -1; if ($('#tut')) $('#tut').dataset.k = ''; setTool('inspect');
    const q = S.req, R0 = REQS[q.list[0]];
    if (tut) { S.tut = 0; setTutSet(); $('#tut').dataset.k = ''; renderTut(); renderGuide(); landHint(); return; }
    modal(`<p class="cat">${esc(L.n)}</p><h2>${esc(S.name)}の首長になりました</h2><p>${esc(L.d)}</p>
      <div class="stats" style="margin:8px 0"><div class="stat"><span>人口</span><b class="num">${fmtN(D.tot.pop)}人</b></div><div class="stat"><span>資金</span><b class="num">${fmtMoney(S.funds)}</b></div><div class="stat"><span>失業率</span><b class="num">${pct(D.flow.unempRate)}</b></div></div>
      <h3>届いている依頼（${q.list.length}件・順番に届きます）</h3><ul class="ms">${q.list.map((k, i) => `<li><span class="ck">${i ? i + 1 : '▶'}</span><span>${esc(REQS[k].t)}</span><small>${esc(REQS[k].from)}・期限${REQS[k].m / 12}年</small></li>`).join('')}</ul>
      <p><b>最初の依頼：${esc(R0.t)}</b><br>${esc(R0.from)}から「${esc(R0.b)}」</p><p class="locked">達成すると補助金と支持率がもらえます。期限が切れると支持率が下がり、次の依頼に移ります。▶ で時間が進みます。</p>
      <div class="choices"><button class="primary" data-close>はじめる</button></div>`, el => { el.querySelector('[data-close]').addEventListener('click', () => { setSpeed(1); landHint(); }); });
  }, 60);
}
/* 自由につくる：人口数千人の街を用意してから、お金・政治なしで自由に */
const VIBES = [
  { k: '', n: 'おまかせ', d: '地図番号で決まる' },
  { k: 'oldtown', n: '宿場町', d: '旧街道沿いの古い町並み' },
  { k: 'sprawl', n: '郊外の住宅地', d: '大都市へ通う人の家が広がる' },
  { k: 'port', n: '港町', d: '海辺に家と工場が並ぶ' },
  { k: 'river', n: '川沿いの町', d: '川の両岸に広がる町' },
];
function startFree(seed, name, tut, vibe, size) { if (U.pendSlot) { useSlot(U.pendSlot); U.pendSlot = null; } /* 新しい街は、選んだ枠に保存 */
  modal('<h2>街を用意しています…</h2><p>道路と家を並べています。</p>', () => { });
  setTimeout(() => { const L = genLegacy(seed, name, 'easy', vibe, size); S.mode = 'free'; S.tsize = size; S.funds = 1e9; S.approval = 80; S.req = null; S.bonds = []; settleFree(); S.chron = []; chron(`「${S.name}」の街づくりがはじまる（人口 ${D.tot.pop.toLocaleString()}人）`);
    closeModal(); $('#title').hidden = true; U.undo = []; updUndo(); U.guideHide = null; afterLoad(); centerOnHall(); U.inspect = -1; R.sel = -1; if ($('#tut')) $('#tut').dataset.k = ''; setTool('inspect');
    if (tut) { S.tut = 0; setTutSet(); setSpeed(0); renderTut(); renderGuide(); } else { S.tut = -1; setSpeed(1); } landHint(); if (vibe && L.k !== vibe) toast('この地形では選んだ雰囲気の街がつくれませんでした', `川や海の形が合わなかったため、「${(VIBES.find(v => v.k === L.k) || {}).n || L.n}」になりました。別の地形番号なら選べるかもしれません。`); }, 60);
}
function landHint() { if (!isPortraitPhone()) return; try { if (sessionStorage.getItem('zk-land')) return; sessionStorage.setItem('zk-land', 1); } catch (e) { } toast('横画面がおすすめです', 'スマホを横にすると、地図を広く見ながら遊べます。'); }
function startNew(seed, name, diff, tut, theme) {
  const free = theme === 'free'; newState(seed, name, undefined, diff, free ? undefined : theme); if (free) { S.mode = 'free'; S.funds = 1e9; document.body.classList.add('free'); } else document.body.classList.remove('free'); seedHamlet(); rebuildNetwork(); recomputeTotals(); U.undo = []; updUndo(); U.guideHide = null; afterLoad(); const r = S.hamlet != null ? S.hamlet : T.riverPath[Math.floor(T.riverPath.length * 0.55)]; centerOn(r % W + 2, (r / W) | 0, fitZoom() * (S.hamlet != null ? 2.6 : 1.6));
  S.tut = tut ? 0 : -1; setTutSet(); setSpeed(tut ? 0 : 1); if (!tut) HOOK.tip('start'); U.inspect = -1; R.sel = -1; if ($('#tut')) $('#tut').dataset.k = '';
  setTool('inspect'); landHint();
}
// タイトル画面：保存した街（なければ見本の街）の地図を背景にゆっくり動かす
/* ---------- 保存：3つの枠。上書きの前に確認。ファイルへの書き出し・読み込み ---------- */
const SLOTS = ['zero-city-save-v1', 'zero-city-save-s2', 'zero-city-save-s3'];
function slotInfo(k) { try { const s = localStorage.getItem(k); if (!s) return null; const o = JSON.parse(s); return { k, o, name: o.name, year: yearOf(Math.max(0, (o.month || 1) - 1)), pop: o.popNow || (o.hist && o.hist.length ? o.hist[o.hist.length - 1].pop : 0), at: o.savedAt || 0 }; } catch (e) { return null; } }
function allSlots() { return SLOTS.map(k => ({ k, info: slotInfo(k) })); }
function latestSlot() { const f = allSlots().filter(x => x.info).sort((a, b) => b.info.at - a.info.at); return f.length ? f[0].k : null; }
function readSave() { try { try { const l = localStorage.getItem('zk-slot'); if (l && SLOTS.includes(l) && localStorage.getItem(l)) U.saveKey = l; else { const k = latestSlot(); if (k) U.saveKey = k; } } catch (e) { } const s = localStorage.getItem(U.saveKey); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function useSlot(k) { U.saveKey = k; try { localStorage.setItem('zk-slot', k); } catch (e) { } }
/* 枠を選ぶ：mode = 'new'（新しい街をどこに）/ 'load'（どれを開く）/ 'import'（ファイルをどこに） */
function slotPicker(mode, done) {
  const sl = allSlots(), title = { new: '新しい街をどこに保存する？', load: '保存した街を開く', import: '読み込んだ街をどこに入れる？' }[mode];
  const cur = S && S.name ? U.saveKey : null;
  modal(`<h2>${title}</h2><p class="mute">${mode === 'load' ? '今の街は保存してから切り替えます。' : '空いている枠がおすすめです。使っている枠を選ぶと、その街は消えます。'}</p><div class="slots">${sl.map((x, n) => `<button class="slot${x.info ? '' : ' empty'}" data-k="${x.k}" ${mode === 'load' && !x.info ? 'disabled' : ''}>
    <b>枠${n + 1}${cur === x.k ? '（遊んでいる街）' : ''}</b>${x.info ? `<span>${esc(x.info.name)}・${x.info.year}年・人口 ${fmtN(x.info.pop)}人</span>` : '<span class="mute">空き</span>'}</button>`).join('')}</div>
    <div class="choices"><button data-close>やめる</button></div>`, el => {
    el.querySelectorAll('.slot').forEach(b => b.onclick = () => { const k = b.dataset.k, info = slotInfo(k);
      if (mode !== 'load' && info) { modal(`<h2>上書きしますか？</h2><p>枠${SLOTS.indexOf(k) + 1}の「<b>${esc(info.name)}</b>」（${info.year}年・人口 ${fmtN(info.pop)}人）は消えて、元に戻せません。</p><div class="choices"><button class="danger" id="ovOk">消して上書きする</button><button data-close>やめる</button></div>`, e2 => { e2.querySelector('#ovOk').onclick = () => { closeModal(); done(k); }; }); return; }
      closeModal(); done(k); }); });
}
function exportSave() { try { const o = serialize(); o.savedAt = Date.now(); const blob = new Blob([JSON.stringify(o)], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${S.name}_${yearOf(S.month)}年.zeromachi.json`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); toast('ファイルに書き出しました', '友達に送ったり、別の端末で読み込んだりできます。'); } catch (e) { toast('書き出せませんでした', ''); } }
function importSave() { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = () => { const f = inp.files[0]; if (!f) return; f.text().then(t => { let o; try { o = JSON.parse(t); if (!o || !o.seed || !o.name) throw 0; } catch (e) { toast('読み込めませんでした', '「ゼロからの街」で書き出したファイルを選んでください。'); return; }
    slotPicker('import', k => { try { if (S && S.name) save(true); localStorage.setItem(k, JSON.stringify(o)); useSlot(k); if (loadSaved()) { $('#title').hidden = true; setSpeed(0); toast(`「${o.name}」を読み込みました`, `枠${SLOTS.indexOf(k) + 1}に入れました。`); } } catch (e) { toast('保存する場所が足りません', '使っていない枠を空けてください。'); } }); }); };
  inp.click(); }
function titleScreen() { U.pendSlot = null; /* 枠を選んで設定でやめた場合の残りを消す */
  setSpeed(0); const sv = readSave(), el = $('#title'), img = $('#titleImg');
  try { const small = !sv || !sv.hist || !sv.hist.length || sv.hist[sv.hist.length - 1].pop < 1500; deserialize(small ? DEMO_SAVE : sv); // 自分の街がまだ小さいうちは見本の街を背景にする
     computeNames(); buildTerrain(); const c = exportMap(1.2, false, true); img.src = c.toDataURL('image/jpeg', 0.85); } catch (e) { img.removeAttribute('src'); }
  S = null; R.dirty = true;
  const main = $('#ttMain'), nw = $('#ttNew');
  if (sv) { const pop = sv.hist && sv.hist.length ? sv.hist[sv.hist.length - 1].pop : 0;
    main.innerHTML = `つづきから<small>${esc(sv.name)}・${yearOf(Math.max(0, (sv.month || 1) - 1))}年・人口 ${fmtN(pop)}人</small>`; nw.hidden = false; }
  else { main.textContent = 'はじめる'; nw.hidden = true; }
  { const n = allSlots().filter(x => x.info).length, ob = $('#ttSlots'); if (ob) { ob.hidden = n < 2; ob.textContent = `ほかの街を開く（${n}）`; ob.onclick = () => slotPicker('load', k => { useSlot(k); if (loadSaved()) { el.hidden = true; setSpeed(0); landHint(); } }); } }
  main.onclick = () => { if (sv && loadSaved()) { el.hidden = true; setSpeed(0); toast('前回の続きから', '一時停止中です。▶ で再開します。'); landHint(); } else newGameDialog(); };
  nw.onclick = () => slotPicker('new', k => { U.pendSlot = k; newGameDialog(); });
  $('#ttImport') && ($('#ttImport').onclick = importSave);
  $('#ttHow').onclick = help;
  el.hidden = false;
}
function fitZoom() { return Math.min(R.vw / (W * TS), R.vh / (H * TS)); }
function afterLoad() { document.body.classList.toggle('free', S.mode === 'free'); if (S.mode === 'free' && typeof ensureFolks === 'function') { rebuildNetwork(); ensureFolks(); stampsTick(true); } setTutSet(); U.inbox = []; renderInbox(); D.linesSeen = null; computeNames(); buildTerrain(); R.dirty = true; U.prevPop = D.tot.pop; renderTop(); renderPanel(true); const g = $('#guide'); g.dataset.k = ''; renderGuide(); }
function save(silent) { try { const o = serialize(); o.savedAt = Date.now(); o.popNow = D.tot ? D.tot.pop : 0; localStorage.setItem(U.saveKey, JSON.stringify(o)); localStorage.setItem('zk-slot', U.saveKey); if (!silent) toast('保存しました', 'このブラウザに保存されます。'); } catch (e) { if (!silent) toast('保存できませんでした', 'このブラウザでは保存が使えないようです。'); } }
function loadSaved() { try { const s = localStorage.getItem(U.saveKey); if (!s) return false; deserialize(JSON.parse(s)); U.undo = []; updUndo(); afterLoad(); centerOnHall(); return true; } catch (e) { return false; } }
function centerOnHall() { const h = S.facs.find(f => f.t === 'cityhall'); if (h) centerOn(h.x + 1, h.y + 1, Math.max(1, fitZoom() * 1.6)); else centerOn(W / 2, H / 2, fitZoom() * 1.4); }
function menu() {
  const prev = U.speed; setSpeed(0);
  modal(`<h2>メニュー</h2><div class="choices">
    ${U.undo && U.undo.length && isPortraitPhone() ? '<button id="mUndo">直前の操作を戻す</button>' : ''}<button id="mSave" class="primary">保存する</button><button id="mLoad">ほかの街を開く</button><button id="mNew">新しい街をつくる</button><button id="mExp">ファイルに書き出す</button><button id="mImp">ファイルから読み込む</button><button id="mImg">地図を画像にする</button><button id="mTut">チュートリアル</button><button id="mHelp">遊び方</button><button id="mTitle">タイトルにもどる（保存します）</button>
    <button data-close>閉じる</button></div>
    <label class="chk"><input type="checkbox" id="mQuick" ${U.quick ? 'checked' : ''}> 確認なしですぐ建てる（「✅ 決定」を出さない）</label>
    <label class="chk"><input type="checkbox" id="mBub" ${U.bubbles ? 'checked' : ''}> 地図に住民の声（吹き出し）を出す</label>
    <label class="chk"><input type="checkbox" id="mTips" ${U.tipsOn ? 'checked' : ''}> 地理・経済の解説（Tips）を表示する</label>`, el => {
    el.querySelector('#mBub').onchange = e => { U.bubbles = e.target.checked; R.bubble = null; R.dirty = true; try { localStorage.setItem('zk-bubble', U.bubbles ? '1' : '0'); } catch (x) { } };
    el.querySelector('#mTips').onchange = e => { U.tipsOn = e.target.checked; document.body.classList.toggle('notips', !U.tipsOn); if (!U.tipsOn && U.tab === 'tips') { U.tab = 'ov'; renderTabs(); renderPanel(true); } try { localStorage.setItem('zk-tips', U.tipsOn ? '1' : ''); } catch (er) { } };
    el.querySelector('#mQuick').onchange = e => { U.quick = e.target.checked; try { localStorage.setItem('zk-quick', U.quick ? '1' : ''); } catch (er) { } };
    if (el.querySelector('#mUndo')) el.querySelector('#mUndo').onclick = () => { closeModal(); undo(); setSpeed(prev); };
    el.querySelector('#mSave').onclick = () => { save(); closeModal(); setSpeed(prev); };
    el.querySelector('#mLoad').onclick = () => { closeModal(); save(true); slotPicker('load', k => { useSlot(k); if (loadSaved()) toast(`「${S.name}」を開きました`, '一時停止中です。▶ で再開します。'); }); };
    el.querySelector('#mNew').onclick = () => { closeModal(); save(true); slotPicker('new', k => { U.pendSlot = k; newGameDialog(); }); };
    el.querySelector('#mExp').onclick = () => { closeModal(); exportSave(); setSpeed(prev); };
    el.querySelector('#mImp').onclick = () => { closeModal(); save(true); importSave(); };
    el.querySelector('#mHelp').onclick = help;
    el.querySelector('#mTitle').onclick = () => { save(true); closeModal(); titleScreen(); };
    el.querySelector('#mImg').onclick = mapImage;
    el.querySelector('#mTut').onclick = () => { S.tut = 0; $('#tut').dataset.k = ''; closeModal(); renderTut(); renderGuide(); };
  });
}
function mapImage() {
  computeNames(); const c = exportMap(1.5);
  c.toBlob(b => {
    const url = URL.createObjectURL(b), fn = `${S.name}_${yearOf(S.month)}年.png`;
    modal(`<h2>${esc(S.name)}の地図</h2><p class="mute">パソコンは「ダウンロード」、スマホは画像を長押しで保存できます。</p><img class="mapimg" src="${url}" alt="${esc(S.name)}の地図">
      <div class="choices"><a class="primary btn" href="${url}" download="${esc(fn)}">ダウンロード</a><button data-close>閉じる</button></div>`);
  }, 'image/png');
}
function pinDialog(i) {
  if (!S.pins) S.pins = []; const cur = S.pins.find(q => q.i === i); let type = cur ? cur.type : 'spot';
  modal(`<h2>${cur ? '書き込みを直す' : '地図に書き込む'}</h2><p class="mute">好きな名前で、お気に入りの場所や架空のお店を地図に残せます。ゲームの計算には影響しません。</p>
    <div class="pintypes" role="radiogroup" aria-label="種類">${PIN_T.map(t => `<button role="radio" data-pt="${t.id}" aria-checked="${t.id === type}"><span class="pinic" style="background:${t.c}">${t.g}</span>${t.n}</button>`).join('')}</div>
    <input class="renameIn" id="pinIn" maxlength="20" placeholder="例：ひみつの展望台" value="${esc(cur ? cur.text : '')}" aria-label="名前">
    <div class="choices"><button class="primary" id="pinOk">${cur ? '決定' : '書き込む'}</button>${cur ? '<button id="pinDel">消す</button>' : ''}<button data-close>やめる</button></div>`, el => {
    const sel = () => el.querySelectorAll('[data-pt]').forEach(b => b.setAttribute('aria-checked', b.dataset.pt === type));
    el.querySelectorAll('[data-pt]').forEach(b => b.onclick = () => { type = b.dataset.pt; sel(); });
    const ok = () => { const text = el.querySelector('#pinIn').value.trim(); if (cur) Object.assign(cur, { type, text }); else S.pins.push({ i, type, text }); computeNames(); closeModal(); };
    el.querySelector('#pinOk').onclick = ok; el.querySelector('#pinIn').onkeydown = e => { if (e.key === 'Enter') ok(); };
    const d = el.querySelector('#pinDel'); if (d) d.onclick = () => { S.pins = S.pins.filter(q => q !== cur); computeNames(); closeModal(); };
    setTimeout(() => el.querySelector('#pinIn').focus(), 0);
  });
}
/* この駅で乗り換えられる、ほかの路線 */
function xferOf(f) { const ls = (D.stLines && D.stLines[f.id]) || [], s = D.stLine && D.stLine[f.id]; return ls.filter(L => !s || L !== s.line); }
function signSvg(f) {
  const d = stationSignData(f), c = d.color, fs = Math.min(52, 440 / Math.max(2, d.nm.length));
  return `<svg class="sign" viewBox="0 0 600 260" role="img" aria-label="${esc(d.nm)}駅の駅名標" font-family="'BIZ UDPGothic','Hiragino Sans',sans-serif">
    <rect x="1" y="1" width="598" height="258" rx="10" fill="#fff" stroke="#c9c9c9" stroke-width="2"/>
    ${d.no ? `<rect x="26" y="26" width="72" height="72" rx="14" fill="#fff" stroke="${c}" stroke-width="6"/><text x="62" y="56" text-anchor="middle" font-size="18" font-weight="700" fill="#222">${d.no.split('/')[0].slice(0, 1)}</text><text x="62" y="86" text-anchor="middle" font-size="28" font-weight="700" fill="#222">${d.no.split('/')[0].slice(1)}</text>${d.no.split('/').slice(1, 3).map((o, j) => `<rect x="${86 + j * 4}" y="${74 + j * 4}" width="38" height="38" rx="8" fill="#fff" stroke="${((D.lines || []).find(L => L.code === o[0]) || { color: '#666' }).color}" stroke-width="4"/><text x="${105 + j * 4}" y="${91 + j * 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#222">${o.slice(0, 1)}</text><text x="${105 + j * 4}" y="${105 + j * 4}" text-anchor="middle" font-size="14" font-weight="700" fill="#222">${o.slice(1)}</text>`).join('')}` : ''} <!-- 乗換駅は2つめの番号を小さな枠で -->
    ${d.y ? `<text x="320" y="56" text-anchor="middle" font-size="22" fill="#333">${esc(d.y)}</text>` : ''}
    <text x="320" y="${d.y ? 116 : 104}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#111">${esc(d.nm)}</text>
    ${d.ro ? `<text x="320" y="148" text-anchor="middle" font-size="19" fill="#444" font-family="Overpass,'Helvetica Neue',sans-serif">${esc(d.ro)}</text>` : ''}
    <rect x="0" y="166" width="600" height="46" fill="${c}"/><path d="M300 166 l14 23 l-14 23 z" fill="#fff" opacity=".9"/>
    <text x="24" y="196" font-size="20" font-weight="700" fill="#fff">${d.prev ? '◀ ' + esc(d.prev) : ''}</text>
    <text x="576" y="196" text-anchor="end" font-size="20" font-weight="700" fill="#fff">${d.next ? esc(d.next) + ' ▶' : ''}</text>
    <text x="300" y="242" text-anchor="middle" font-size="15" fill="#555">${esc(d.line || '（線路がまだ他の駅につながっていません）')}${xferOf(f).length ? `　<tspan font-weight="700" fill="#222">乗換：</tspan>${xferOf(f).map(L => `<tspan fill="${L.color}" font-weight="700">● ${esc(L.name)}</tspan>`).join(' ')}` : ''}</text></svg>`;
}
function stationSign(fid) {
  computeNames(); const f = S.facs.find(g => g.id === fid); if (!f) return; const d = stationSignData(f);
  modal(`<h2>${esc(d.nm)}駅</h2><div class="signwrap">${signSvg(f)}</div>
    <p class="mute">読みがなは地名の部品から自動で付けています。変えたい場合は「読みを変える」から（ひらがなで入力）。</p>
    <div class="choices"><button class="primary" data-close>閉じる</button><button id="sgImg">画像で保存</button><button id="sgName">駅名を変える</button><button id="sgYomi">読みを変える</button></div>`, el => {
    el.querySelector('#sgName').onclick = () => renameDialog('f' + f.id, facName(f));
    el.querySelector('#sgYomi').onclick = () => renameDialog('y' + f.id, d.y);
    el.querySelector('#sgImg').onclick = () => svgToPng(el.querySelector('svg.sign'), 1200, 520, d.nm + '駅.png');
  });
}
function svgToPng(svg, w, h, fn) {
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)), im = new Image();
  im.onload = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h);
    c.toBlob(b => { const url = URL.createObjectURL(b); modal(`<h2>画像で保存</h2><p class="mute">パソコンは「ダウンロード」、スマホは画像を長押しで保存できます。</p><img class="mapimg" src="${url}" alt="${esc(fn)}"><div class="choices"><a class="primary btn" href="${url}" download="${esc(fn)}">ダウンロード</a><button data-close>閉じる</button></div>`); }, 'image/png'); };
  im.src = src;
}
const LCOLS = ['#00933f', '#e4007f', '#0a6fd1', '#e07b00', '#7b3fb5', '#00a0a0', '#c8102e', '#f2b600', '#7a5a3a', '#5c6670', '#00b5e2', '#8fc31f'];
function lineMap(id) {
  computeNames(); const L = D.lines.find(l => l.id === id); if (!L) return; const st = L.stations, n = st.length + (L.from ? 1 : 0) + (L.to ? 1 : 0), gap = 70, w = Math.max(340, (n - 1) * gap + 90);
  const items = [...(L.from ? [{ t: L.from.name + '方面', ext: 1 }] : []), ...st.map((f, k) => ({ t: facName(f).replace(/駅$/, ''), no: stationSignData(f).no.split('/').sort((a, b) => (a[0] === L.code ? -1 : b[0] === L.code ? 1 : 0)).join('/'), f })), ...(L.to ? [{ t: L.to.name + '方面', ext: 1 }] : [])];
  const X = k => 45 + k * gap;
  const svg = `<svg viewBox="0 0 ${w} 266" width="${w}" height="266" role="img" aria-label="${esc(L.name)}の路線図" style="max-width:none" font-family="'BIZ UDPGothic',sans-serif">
    <line x1="${X(0)}" x2="${X(n - 1)}" y1="210" y2="210" stroke="${L.color}" stroke-width="10" stroke-linecap="round"/>
    ${items.map((it, k) => it.ext ? `<line x1="${X(k)}" x2="${X(k)}" y1="210" y2="210" stroke="#fff" stroke-width="10" stroke-dasharray="4 4"/><text x="${X(k)}" y="188" font-size="13" fill="currentColor" writing-mode="vertical-rl" text-anchor="end" opacity=".7">${esc(it.t)}</text>`
      : `<rect x="${X(k) - 11}" y="199" width="22" height="22" rx="6" fill="#fff" stroke="#222" stroke-width="2.5"/><text x="${X(k)}" y="236" text-anchor="middle" font-size="11" fill="currentColor">${it.no.split('/').map((o, j) => `<tspan x="${X(k)}" dy="${j ? 11 : 0}">${o}</tspan>`).join('')}</text>${(D.stLines && D.stLines[it.f.id] || []).filter(o => o !== L).map((o, j) => `<circle cx="${X(k) + 15 + j * 9}" cy="200" r="4.5" fill="${o.color}"><title>${esc(o.name)}に乗換</title></circle>`).join('')}<text x="${X(k)}" y="259" text-anchor="middle" font-size="10" fill="currentColor" opacity=".65">${fmtN(it.f.riders || 0)}人</text>
      <text x="${X(k)}" y="186" font-size="15" font-weight="700" fill="currentColor" writing-mode="vertical-rl" text-anchor="end">${esc(it.t)}</text>`).join('')}</svg>`;
  modal(`<h2><span class="bno" style="background:${L.color}">${L.code}</span> ${esc(L.name)}</h2><p class="mute">1日の乗車 約${fmtN(L.riders)}人・駅 ${st.length}・全長 約${(L.tiles.length * 0.05).toFixed(1)}km${L.from || L.to ? '・隣町と直通' : ''}。駅を選ぶと駅名標が見られます。</p>
    <div class="routewrap">${svg}</div><div class="stbtns">${st.map(f => `<button data-st="${f.id}">${esc(facName(f))}</button>`).join('')}</div>
    <div class="lncol" role="group" aria-label="路線の色"><span>路線の色</span>${LCOLS.map(c => `<button data-lc="${c}" aria-label="${c}" aria-pressed="${c === L.color}" style="background:${c}"></button>`).join('')}</div>
    <div class="choices"><button class="primary" data-close>閉じる</button><button id="lnName">路線名を変える</button></div>`, el => {
    el.querySelectorAll('[data-st]').forEach(b => b.onclick = () => stationSign(+b.dataset.st));
    el.querySelectorAll('[data-lc]').forEach(b => b.onclick = () => { (S.lcol = S.lcol || {})[L.id] = b.dataset.lc; D.linesSeen = null; computeNames(); D.ver++; R.dirty = true; /* 線路の色もすぐ塗り直す */ if (typeof C3 !== 'undefined') C3.sig = ''; closeModal(); lineMap(L.id); });
    el.querySelector('#lnName').onclick = () => renameDialog('L' + L.id, L.name);
  });
}
function routeMap(no) {
  computeNames(); const r = S.bus.find(b => b.no === no); if (!r) return; const col = BUSC[(no - 1) % BUSC.length], n = r.stops.length, gap = 64, w = Math.max(320, (n - 1) * gap + 80);
  const names = r.stops.map(st => D.stopName.get(st) || '');
  const svg = `<svg viewBox="0 0 ${w} 230" width="${w}" height="230" role="img" aria-label="バス${no}系統の路線図" style="max-width:none">
    <line x1="40" x2="${40 + (n - 1) * gap}" y1="190" y2="190" stroke="${col}" stroke-width="8" stroke-linecap="round"/>
    ${names.map((nm, k) => { const x = 40 + k * gap, end = k === 0 || k === n - 1; return `<circle cx="${x}" cy="190" r="${end ? 9 : 7}" fill="#fff" stroke="${col}" stroke-width="${end ? 4 : 3}"/>
      <text x="${x}" y="172" font-size="14" font-weight="${end ? 700 : 400}" fill="currentColor" writing-mode="vertical-rl" text-anchor="end" style="font-family:'BIZ UDPGothic',sans-serif">${esc(nm)}</text>`; }).join('')}</svg>`;
  modal(`<h2><span class="bno" style="background:${col}">${no}</span> ${esc(r.label)}</h2><p class="mute">停留所 ${n}か所・全長 約${(r.path.length * 0.05).toFixed(1)}km・1日の利用 約${fmtN(r.riders || 0)}人。停留所名は「調べる」で変えられます。</p>
    <div class="routewrap">${svg}</div><div class="choices"><button data-close class="primary">閉じる</button><button id="rmDel">この路線を廃止する</button></div>`, el => {
    el.querySelector('#rmDel').onclick = () => { S.bus = S.bus.filter(b => b.no !== no); chron(`バス${no}系統が廃止`); D.dirtyCov = true; D.ver++; rebuildCoverage(); computeFields(); closeModal(); };
  });
}
function renameDialog(key, cur) {
  modal(`<h2>名前を変える</h2><p class="mute">地図に表示される名前です。空にすると元に戻ります。</p><input class="renameIn" id="rnIn" maxlength="16" value="${esc(cur)}" aria-label="新しい名前">
    <div class="choices"><button class="primary" id="rnOk">決定</button><button data-close>やめる</button></div>`, el => {
    const ok = () => { const v = el.querySelector('#rnIn').value.trim(); if (v) S.names[key] = v; else delete S.names[key]; computeNames(); closeModal(); };
    el.querySelector('#rnOk').onclick = ok; el.querySelector('#rnIn').onkeydown = e => { if (e.key === 'Enter') ok(); };
  });
}
function help() {
  modal(`<h2>遊び方</h2><ul class="help">
    <li><b>地図の操作</b>：ドラッグで移動（道具が「調べる」のとき、または右ドラッグ・スペース＋ドラッグ）、ホイールやピンチで拡大縮小。</li>
    <li><b>道路・鉄道・堤防</b>：始点から終点へドラッグ。L字に引かれます。橋は高価。</li>
    <li><b>用途地域・撤去</b>：ドラッグで長方形に指定。区画は道路から3マス以内（農地は5マス）でないと建物が建ちません。</li>
    <li><b>施設</b>：タップで設置。点線の円が効果の範囲です。</li>
    <li><b>建物が育つ</b>：区画を指定して時間を進めると、だんだん建物が育ちます。お金・支持率・災害はありません。</li>
    <li><b>景観</b>：並木・桜並木・アーケード・遊歩道・広場・花壇で街を飾れます（見た目だけ）。</li>
    <li><b>季節とできごと</b>：桜・紅葉・雪、雨や雪の天気、引っ越し・開店・お祭りが「まちの声」に流れます。</li>
    <li><b>歩く・乗る</b>：「歩く」で街に降りて「👁 目線で見る」。電車は情報パネルの「🚃 乗る」で車窓から。</li>
    <li><b>保存</b>：このブラウザに自動で保存されます。「メニュー」から地図を画像にできます。</li></ul><div class="choices"><button class="primary" data-close>閉じる</button></div>`);
}

/* ---------- ループ ---------- */
function resize() { if ((R.walk && R.walk.fp) || (R.follow && R.follow.fp)) setTimeout(sizeV3, 0); if (C3.on) setTimeout(size3D, 0); const r = $('#mapwrap').getBoundingClientRect(); R.dpr = Math.min(2, devicePixelRatio || 1); R.vw = r.width; R.vh = r.height; R.cv.width = Math.round(r.width * R.dpr); R.cv.height = Math.round(r.height * R.dpr); clampCam(); R.dirty = true; }
function frame(now) {
  if (S && U.speed && !U.modalOpen && $('#title').hidden && now - U.last > (S.mode === 'free' ? SPEEDS_FREE : SPEEDS)[U.speed]) {
    U.last = now; tick(); R.dirty = true; renderTop(); checkLimit(); renderInbox(); updUndo();
    if (S.month % 3 === 0) save(true); /* 3か月ごとに自動保存 */
  }
  if (S) { const dtc = Math.min(100, now - (U.lastFrame || now)); U.lastFrame = now; if ((U.speed || R.follow || C3.on) && !U.modalOpen) R.tclock = (R.tclock || 0) + dtc; /* 停止中でも、乗車中・3Dでは列車が走る */
    if (R.trains && U.speed && !U.modalOpen && now - (R.lastTrain || 0) > (R.follow ? 33 : 60)) { R.lastTrain = now; R.dirty = true; }
    if (R.follow) rideFrame(now); if (R.walk) walkFrame(now);
    runEvents(); flushTips(now); if (U.tabsDirty) { U.tabsDirty = false; renderTabs(); } if (D.namesVer !== D.ver && now - (U.lastNames || 0) > 700) { U.lastNames = now; computeNames(); R.dirty = true; } if ((R.dirty || R.anim) && !C3.on) draw(); /* 3D の間は 2D の地図を描かない */ if (U.ver !== D.ver && now - (U.lastPanel || 0) > 500) { U.ver = D.ver; U.lastPanel = now; renderPanel(); renderGuide(); }
    if (now - (U.lastTut || 0) > 400) { U.lastTut = now; tutCheck(); renderTut(); } }
  requestAnimationFrame(frame);
}
function boot(data) {
  R.cv = $('#map'); R.ctx = R.cv.getContext('2d');
  const th = () => { const a = document.documentElement.dataset.theme; R.dark = a ? a === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
  th(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { th(); if (S) buildTerrain(); });
  new MutationObserver(() => { const d0 = R.dark; th(); if (S && d0 !== R.dark) { buildTerrain(); buildTools(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  buildTools(); bindInput();
  try { setDock(localStorage.getItem('zk-dock') === '1', true); } catch (e) { setDock(false, true); }
  const ro = new ResizeObserver(resize); ro.observe($('#mapwrap')); resize();
  $('#ovSel').innerHTML = Object.entries(OVS).map(([k, o]) => `<option value="${k}">${o.n}</option>`).join('');
  $('#ovSel').onchange = e => { setOverlay(e.target.value, true);
    if (R.ov === 'flood') HOOK.tip('hazard'); if (R.ov === 'lv') HOOK.tip('landprice'); if (R.ov === 'fert') HOOK.tip('thunen'); if (R.ov === 'traffic') HOOK.tip('bpr'); if (R.ov === 'pol') HOOK.tip('wind'); if (R.ov === 'elev' || R.ov === 'slope') HOOK.tip('slope'); };
  document.querySelectorAll('.speed button').forEach(b => b.onclick = () => setSpeed(+b.dataset.sp));
  /* ページを閉じる・隠すときも保存（つづきからで巻き戻らないように） */
  addEventListener('pagehide', () => { if (S && $('#title').hidden) save(true); }); document.addEventListener('visibilitychange', () => { if (document.hidden && S && $('#title').hidden) save(true); });
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { U.tab = b.dataset.tab; renderTabs(); renderPanel(true); $('#panel').scrollTop = 0; });
  $('#undoBtn').onclick = undo; updUndo();
  $('#elevBtn').onclick = () => { RAIL_ELEV = !RAIL_ELEV; $('#elevBtn').textContent = RAIL_ELEV ? '高架：あり' : '高架：なし'; $('#elevBtn').setAttribute('aria-pressed', RAIL_ELEV); R.preview = null; R.dirty = true; };
  const RTXT = { true: '引き方：まっすぐ', diag: '引き方：斜め', false: '引き方：自動ルート' };
  try { const v = localStorage.getItem('zk-route'); U.straight = v === 'auto' ? false : v === 'diag' ? 'diag' : true; } catch (e) { U.straight = true; } $('#routeBtn').textContent = RTXT[U.straight]; /* 最初は引いた線どおり（まっすぐ・L字） */
  $('#routeBtn').onclick = () => { U.straight = U.straight === true ? 'diag' : U.straight === 'diag' ? false : true; $('#routeBtn').textContent = RTXT[U.straight]; try { localStorage.setItem('zk-route', U.straight === true ? 'line' : U.straight === 'diag' ? 'diag' : 'auto'); } catch (e) { } U.pvKey = ''; };
  const STN = { web: 'ナビ地図', atlas: '道路地図', topo: '地形図' };
  const applyStyle = () => { $('#styleBtn').textContent = '表示：' + STN[R.style] + ' ▸'; if (S) buildTerrain(); R.forestVer = null; R.dirty = true; };
  try { R.style = localStorage.getItem('zk-style') || 'web'; if (!STN[R.style]) R.style = 'web'; } catch (e) { }
  const applyNight = () => { const b = $('#nightBtn'); b.setAttribute('aria-pressed', R.night ? 'true' : 'false'); b.textContent = R.night ? '☀️ 昼' : '🌙 夜'; b.classList.toggle('on', !!R.night); R.dirty = true; };
  try { R.night = localStorage.getItem('zk-night') === '1'; } catch (e) { } applyNight();
  $('#nightBtn').onclick = () => { R.night = !R.night; try { localStorage.setItem('zk-night', R.night ? '1' : '0'); } catch (e) { } applyNight(); };
  /* 3D の街 */
  const night3 = () => { const b = $('#c3night'); b.textContent = R.night ? '☀️ 昼' : '🌙 夜'; b.setAttribute('aria-pressed', R.night ? 'true' : 'false'); };
  $('#btn3d').onclick = () => { if (R.walk) stopWalk(); if (R.follow) stopRide(); night3(); open3D(); };
  $('#c3close').onclick = close3D; $('#c3rotL').onclick = () => { C3.yaw += Math.PI / 4; }; $('#c3rotR').onclick = () => { C3.yaw -= Math.PI / 4; };
  $('#c3tilt').onclick = () => { C3.pitch = C3.pitch > 1.1 ? 0.55 : C3.pitch > 0.4 ? 1.35 : 0.72; };
  $('#c3auto').onclick = () => { C3.auto = !C3.auto; updAuto(); };
  $('#c3walk').onclick = () => setMode3(C3.mode === 'walk' ? 'orbit' : 'walk');
  $('#c3ride').onclick = () => { if (C3.mode === 'ride') { C3.ride.k++; if (C3.ride.k >= C3.trains.lines.reduce((a, L) => a + trainCount(L), 0)) setMode3('orbit'); else { let k = C3.ride.k; for (const L of C3.trains.lines) { if (k < trainCount(L)) { C3.ride.L = L; C3.ride.k = k; C3.ride.ha = null; break; } k -= trainCount(L); } } } else setMode3('ride'); };
  for (const b of document.querySelectorAll('#c3pad button')) { const k = b.dataset.h, on = e => { e.preventDefault(); C3.hold[k] = true; }, off = () => { C3.hold[k] = false; };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off); }
  $('#c3night').onclick = () => { R.night = !R.night; try { localStorage.setItem('zk-night', R.night ? '1' : '0'); } catch (e) { } applyNight(); night3(); };
  $('#rideOff').onclick = () => stopRide(); $('#rideFp').onclick = () => rideFp(!(R.follow && R.follow.fp)); $('#rideView').onclick = () => { if (!R.follow) return; R.follow.view = ((R.follow.view || 0) + 1) % 3; $('#rideView').textContent = ['前を見る', '左の窓', '右の窓'][R.follow.view]; U.v3At = 0; };
  $('#walkOff').onclick = () => stopWalk(); $('#walkFp').onclick = () => setFp(!(R.walk && R.walk.fp)); $('#walkNight').onclick = () => { R.night = !R.night; applyNight(); $('#walkNight').textContent = R.night ? '☀️ 昼' : '🌙 夜'; };
  { const v = $('#v3'); let lx = null; v.addEventListener('pointerdown', e => { lx = e.clientX; v.setPointerCapture(e.pointerId); }); v.addEventListener('pointermove', e => { if (lx == null || !R.walk) return; R.walk.a += (e.clientX - lx) * 0.006; lx = e.clientX; }); const up = () => { lx = null; }; v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up); } $('#walkFolk').onclick = () => { if (U.walkFolkF) folkDialog(U.walkFolkF); }; $('#walkSt').onclick = () => { if (U.walkStF) stationSign(U.walkStF.id); };
  document.querySelectorAll('#walkPad [data-wd]').forEach(b => { const d = b.dataset.wd.split(',').map(Number);
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); U.padDir = d; });
    const end = () => { if (U.padDir === d) U.padDir = null; }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); b.addEventListener('lostpointercapture', end); });
  $('#styleBtn').onclick = () => { R.style = { web: 'atlas', atlas: 'topo', topo: 'web' }[R.style]; try { localStorage.setItem('zk-style', R.style); } catch (e) { } applyStyle(); }; applyStyle();
  $('#menuBtn').onclick = menu; $('#sideBtn').onclick = () => { if (matchMedia('(min-width:901px) and (min-height:501px)').matches) setDock(!document.body.classList.contains('dock')); else $('#side').classList.toggle('open'); }; $('#sideClose').onclick = () => { closeSide(); renderTop(); };
  $('#inboxChip').onclick = openInbox;
  $('#warnChip').onclick = () => { U.tab = 'ov'; renderTabs(); openSide(); renderPanel(true); renderTop(); };
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !U.evq.length && !$('#mBody').querySelector('[data-k]') && $('#mBody').querySelector('[data-close]')) closeModal(); });
  window.claude?.hot?.snapshot?.(() => S ? { save: serialize(), cam: R.cam, tool: U.tool, tab: U.tab, speed: U.speed } : {});
  if (data && data.save) { try { deserialize(data.save); afterLoad(); Object.assign(R.cam, data.cam || {}); clampCam(); U.tab = data.tab || 'ov'; renderTabs(); setSpeed(data.speed ?? 1); } catch (e) { data = null; } }
  if (!S) titleScreen();
  requestAnimationFrame(frame);
}
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
}
