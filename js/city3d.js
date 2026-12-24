/* ---------- 3D の街（WebGL / three.js）：鳥瞰で回して傾けて見る ----------
   1マス＝100m＝1単位。標高は少しだけ強調する。three.js は開くときに読み込む（起動を重くしない）。 */
const C3 = { on: false, ready: false, loading: false, sig: '', tsig: '', yaw: -0.6, pitch: 0.72, dist: 34, tx: 0, tz: 0, auto: false, last: 0, mode: 'orbit', hold: {}, look: 0 };
const q3 = s => document.querySelector(s);
const C3VE = 0.013; // 標高（m）→ 高さ（単位）
const c3h = v => Math.max(v, -2) * C3VE;

function load3D(cb) {
  if (window.THREE) return cb();
  if (C3.loading) return; C3.loading = true;
  const s = document.createElement('script'); s.src = 'js/vendor/three.min.js';
  s.onload = () => { C3.loading = false; cb(); };
  s.onerror = () => { C3.loading = false; HOOK.toast('3D表示を読み込めませんでした', '通信の状態を確かめて、もう一度お試しください。'); close3D(); };
  document.head.appendChild(s);
}

function open3D() {
  if (C3.on || !S) return; C3.on = true; document.body.classList.add('in3d');
  const wrap = q3('#c3wrap'); wrap.hidden = false; q3('#c3msg').hidden = false;
  // いま地図で見ている場所を中心に
  const cx = (R.cam.x + R.vw / R.cam.z / 2) / TS, cy = (R.cam.y + R.vh / R.cam.z / 2) / TS;
  C3.tx = clamp(cx, 0, W) - W / 2; C3.tz = clamp(cy, 0, H) - H / 2; C3.dist = clamp(70 / Math.max(0.6, R.cam.z), 12, 90);
  load3D(() => { if (!C3.on) return; try { init3D(); q3('#c3msg').hidden = true; } catch (e) { console.error(e); HOOK.toast('この端末では3D表示を使えません', 'WebGL が使えないようです。'); close3D(); } });
}
function close3D() {
  if (!C3.on) return; if (C3.ready && C3.mode !== 'orbit') setMode3('orbit'); C3.on = false; document.body.classList.remove('in3d'); q3('#c3wrap').hidden = true;
  if (C3.raf) cancelAnimationFrame(C3.raf); C3.raf = 0; R.dirty = true;
}

/* ---------- 初期化 ---------- */
function init3D() {
  const cv = q3('#c3');
  if (!C3.ready) {
    const T3 = THREE, phone = matchMedia('(max-width: 900px)').matches;
    C3.phone = phone;
    C3.rd = new T3.WebGLRenderer({ canvas: cv, antialias: !phone, preserveDrawingBuffer: false, logarithmicDepthBuffer: true }); /* 地上の視点でも奥行きが崩れない */
    C3.rd.setPixelRatio(Math.min(phone ? 1.5 : 2, devicePixelRatio || 1));
    if (T3.ColorManagement) T3.ColorManagement.legacyMode = false; /* 色を物理的に正しく扱う */
    C3.rd.outputEncoding = T3.sRGBEncoding; C3.rd.toneMapping = T3.ACESFilmicToneMapping; C3.rd.toneMappingExposure = 1.0; /* 映画のような階調（白飛びしにくい） */
    C3.pmrem = new T3.PMREMGenerator(C3.rd);
    C3.rd.shadowMap.enabled = !phone; C3.rd.shadowMap.type = T3.PCFSoftShadowMap;
    C3.scene = new T3.Scene();
    C3.cam = new T3.PerspectiveCamera(42, 1, 0.05, 600);
    C3.hemi = new T3.HemisphereLight(0xdfeeff, 0xb8b4a6, 0.95); /* 下からの照り返しを明るく（高架下・ひさしの裏が真っ黒にならない） */ C3.scene.add(C3.hemi);
    C3.sun = new T3.DirectionalLight(0xfff3dd, 1.1); C3.sun.position.set(-50, 80, -30);
    C3.sun.castShadow = !phone; const sc = C3.sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 55; sc.bottom = -55; sc.near = 1; sc.far = 260;
    C3.sun.shadow.mapSize.set(4096, 4096); C3.sun.shadow.bias = -0.0006; C3.sun.shadow.normalBias = 0.02;
    C3.scene.add(C3.sun); C3.scene.add(C3.sun.target);
    C3.scene.fog = new T3.Fog(0xcfe0ee, 80, 260);
    C3.sky = skyDome(); C3.scene.add(C3.sky); C3.wnorm = waterNormal();
    C3.g = new T3.Group(); C3.scene.add(C3.g);
    C3.tex = winTextures();
    C3.fogOn = m => { C3.scene.fog.near = m === 'orbit' ? 80 : 4; C3.scene.fog.far = m === 'orbit' ? 260 : 34; };
    bind3D(cv);
    C3.ready = true;
  }
  size3D(); C3.sig = ''; buildCity3D(true); setMode3('orbit'); q3('#c3ride').hidden = !C3.trains; loop3D();
}
function size3D() {
  if (!C3.ready) return; const r = q3('#c3wrap').getBoundingClientRect();
  C3.rd.setSize(r.width, r.height, false); C3.cam.aspect = r.width / Math.max(1, r.height); C3.cam.updateProjectionMatrix();
  const lc = q3('#c3lbl'), dp = Math.min(2, devicePixelRatio || 1); lc.width = r.width * dp; lc.height = r.height * dp; C3.ldp = dp;
}

/* 窓のテクスチャ（昼：壁と窓ガラス / 夜：ところどころ明かり） */
function winTextures() {
  const T3 = THREE, mk = (f) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); f(g); const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = 4; return t; };
  const rnd = prng(77);
  const day = mk(g => { g.fillStyle = '#f2efe8'; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 8; y++) { g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(0, y * 16 + 14, 128, 2); /* 各階の床の線 */
      for (let x = 0; x < 8; x++) { const gr = g.createLinearGradient(0, y * 16 + 4, 0, y * 16 + 12); const k = (x * 7 + y * 3) % 5; /* 空が映ったガラス：上は明るく下は暗く */
        gr.addColorStop(0, ['#a9c2d6', '#9cb6cc', '#b4c8d8', '#8fa8bd', '#a2bbd0'][k]); gr.addColorStop(1, ['#53687c', '#4a6075', '#5d7184', '#455a6e', '#506579'][k]);
        g.fillStyle = '#7d7a74'; g.fillRect(x * 16 + 2.5, y * 16 + 3.5, 11, 9); g.fillStyle = gr; g.fillRect(x * 16 + 3, y * 16 + 4, 10, 8); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x * 16 + 3, y * 16 + 4, 4, 8);
        if ((x + y * 5) % 9 === 0) { g.fillStyle = 'rgba(240,236,224,.85)'; g.fillRect(x * 16 + 3, y * 16 + 4, 10, 5); } /* ブラインド */ } } });
  const rough = mk(g => { g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = '#262626'; g.fillRect(x * 16 + 3, y * 16 + 4, 10, 8); } }); /* ガラスだけつやつや */
  const lit = mk(g => { g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { if (rnd() < 0.55) { g.fillStyle = rnd() < 0.8 ? '#ffd88a' : '#cfe4ff'; g.fillRect(x * 16 + 3, y * 16 + 4, 10, 8); } } });
  day.encoding = lit.encoding = THREE.sRGBEncoding;
  return { day, lit, rough };
}

/* 箱（インスタンス）の側面だけに、建物の大きさに合わせて窓を並べる */
function winMaterial(dens = 3.6) {
  const m = new THREE.MeshStandardMaterial({ map: C3.tex.day, emissiveMap: C3.tex.lit, roughnessMap: C3.tex.rough, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0, roughness: 1, metalness: 0.05, envMapIntensity: 0.9 });
  m.customProgramCacheKey = () => 'win' + dens; /* 窓の密度ごとに別のシェーダ */
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_INSTANCING
        vec3 sc3 = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vRoof = abs(normal.y) > 0.5 ? 1.0 : 0.0;
        if (abs(normal.y) > 0.5) vUv = vec2(0.02, 0.02); else vUv = vec2(uv.x * (abs(normal.x) > 0.5 ? sc3.z : sc3.x), uv.y * sc3.y) * ${dens.toFixed(2)};
      #endif`);
    sh.vertexShader = 'varying float vRoof;\n' + sh.vertexShader;
    sh.fragmentShader = 'varying float vRoof;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.6, 0.61, 0.63), vRoof); /* 屋上はコンクリートの灰色 */`);
  };
  return m;
}
/* 電車：窓の帯・ドア・すそ */
function trainMaterial(night) {
  const T3 = THREE; if (!C3.trTex) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#d6d9dc'; g.fillRect(0, 52, 256, 12);
    for (let k = 0; k < 4; k++) { const x0 = k * 64; g.fillStyle = '#26303a'; g.fillRect(x0 + 6, 14, 18, 20); g.fillRect(x0 + 40, 14, 18, 20); g.fillStyle = '#4a5560'; g.fillRect(x0 + 27, 10, 10, 42); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x0 + 6, 14, 6, 20); g.fillRect(x0 + 40, 14, 6, 20); }
    const lc = document.createElement('canvas'); lc.width = 256; lc.height = 64; const l = lc.getContext('2d'); l.fillStyle = '#000'; l.fillRect(0, 0, 256, 64); l.fillStyle = '#fff3c4'; for (let k = 0; k < 4; k++) { l.fillRect(k * 64 + 6, 14, 18, 20); l.fillRect(k * 64 + 40, 14, 18, 20); }
    C3.trTex = new T3.CanvasTexture(c); C3.trTex.encoding = T3.sRGBEncoding; C3.trLit = new T3.CanvasTexture(lc); C3.trLit.encoding = T3.sRGBEncoding; }
  return new T3.MeshStandardMaterial({ map: C3.trTex, emissiveMap: C3.trLit, emissive: new T3.Color(0xffffff), emissiveIntensity: night ? 1.2 : 0, roughness: 0.35, metalness: 0.3 });
}
/* 空：上は濃い青、地平線は白っぽく、太陽のまわりは明るく。雲がゆっくり流れる */
function skyDome() {
  const T3 = THREE, u = { top: { value: new T3.Color(0x3d7cc9) }, hor: { value: new T3.Color(0xd8e6ef) }, bot: { value: new T3.Color(0xc9d3c8) }, sunDir: { value: new T3.Vector3(-0.5, 0.75, -0.3).normalize() }, sunCol: { value: new T3.Color(0xfff1d8) }, cloud: { value: 0.45 }, cloudCol: { value: new T3.Color(0xffffff) }, t: { value: 0 }, stars: { value: 0 } };
  const m = new T3.ShaderMaterial({ uniforms: u, defines: { OCT: matchMedia('(max-width: 900px)').matches ? 3 : 5 }, side: T3.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.99999; }`,
    fragmentShader: `uniform vec3 top, hor, bot, sunCol, cloudCol; uniform vec3 sunDir; uniform float cloud, t, stars; varying vec3 vD;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int k = 0; k < OCT; k++) { v += a * n2(p); p *= 2.03; a *= 0.5; } return v; }
      void main(){ vec3 d = normalize(vD); float y = d.y;
        vec3 c = y > 0.0 ? mix(hor, top, pow(clamp(y, 0.0, 1.0), 0.55)) : mix(hor, bot, clamp(-y * 6.0, 0.0, 1.0));
        float sd = max(dot(d, normalize(sunDir)), 0.0); c += sunCol * (pow(sd, 900.0) * 6.0 + pow(sd, 12.0) * 0.28) * step(0.0, y + 0.02);
        if (y > 0.0) { vec2 uv = d.xz / (y + 0.12) * 1.6 + vec2(t * 0.012, t * 0.004); float f = fbm(uv) * 0.75 + fbm(uv * 3.1 + 7.0) * 0.25;
          float cv = smoothstep(1.0 - cloud * 0.9, 1.05 - cloud * 0.55, f) * smoothstep(0.0, 0.18, y);
          vec3 cc = cloudCol * (0.82 + 0.25 * fbm(uv * 2.0 + 3.0)) + sunCol * pow(sd, 6.0) * 0.25; c = mix(c, cc, cv * 0.92);
          if (stars > 0.0) { vec2 sp = floor(d.xz / (y + 0.3) * 260.0); float s = step(0.9965, h2(sp)) * stars * (1.0 - cv); c += vec3(s); } }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }` });
  const sky = new T3.Mesh(new T3.SphereGeometry(450, 32, 16), m); sky.frustumCulled = false; sky.renderOrder = -1; sky.userData.u = u; return sky;
}
/* 水面のさざ波（法線マップ） */
function waterNormal() {
  const T3 = THREE, n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), img = g.createImageData(n, n), h = new Float32Array(n * n);
  const rnd = prng(31); const waves = []; for (let k = 0; k < 14; k++) waves.push([Math.floor(rnd() * 6) + 1, Math.floor(rnd() * 6) - 3, rnd() * 6.28, 0.3 + rnd()]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (const [a, b, ph, amp] of waves) v += Math.sin((a * x + b * y) / n * 6.2832 * 2 + ph) * amp; h[y * n + x] = v; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x], o = (y * n + x) * 4;
    const l = Math.hypot(dx * 0.35, dy * 0.35, 1); img.data[o] = (-dx * 0.35 / l * 0.5 + 0.5) * 255; img.data[o + 1] = (-dy * 0.35 / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255; }
  g.putImageData(img, 0, 0); const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.RepeatWrapping; return t;
}
/* 地面のざらつき（草・土のむら） */
function groundDetail() {
  if (C3.gdet) return C3.gdet; const T3 = THREE, n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), img = g.createImageData(n, n), rnd = prng(57);
  const lat = (sz) => { const m = n / sz, a = new Float32Array((m + 1) * (m + 1)); for (let k = 0; k < a.length; k++) a[k] = rnd(); for (let yy = 0; yy <= m; yy++) a[yy * (m + 1) + m] = a[yy * (m + 1)]; for (let xx = 0; xx <= m; xx++) a[m * (m + 1) + xx] = a[xx]; return (x, y) => { const fx = x / sz, fy = y / sz, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, s = t => t * t * (3 - 2 * t), q = (i, j) => a[j * (m + 1) + i];
    return (q(ix, iy) * (1 - s(tx)) + q(ix + 1, iy) * s(tx)) * (1 - s(ty)) + (q(ix, iy + 1) * (1 - s(tx)) + q(ix + 1, iy + 1) * s(tx)) * s(ty); }; }, L1 = lat(64), L2 = lat(16), L3 = lat(4); /* つなぎ目の出ないなめらかなむら */
  for (let k = 0; k < n * n; k++) { const x = k % n, y = (k / n) | 0, v = 226 + 26 * (L1(x, y) * 0.45 + L2(x, y) * 0.35 + L3(x, y) * 0.2) - 13 + (rnd() - 0.5) * 6; img.data[k * 4] = v; img.data[k * 4 + 1] = v; img.data[k * 4 + 2] = v; img.data[k * 4 + 3] = 255; }
  g.putImageData(img, 0, 0); const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.RepeatWrapping; t.encoding = T3.sRGBEncoding; t.anisotropy = 8; C3.gdet = t; return t;
}

/* ---------- 地形の高さ（格子点） ---------- */
function vertH() {
  const vh = new Float32Array((W + 1) * (H + 1));
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    let s = 0, n = 0, riv = false, sea = 0;
    for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const tx = x + dx, ty = y + dy; if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue; const i = ty * W + tx; s += T.elev[i]; n++; if (T.water[i] === 1) riv = true; if (T.water[i] === 2) sea++; }
    let h = c3h(s / Math.max(1, n)); if (riv) h -= 0.16; if (sea) h = Math.min(h, -0.08 * sea);
    vh[y * (W + 1) + x] = h;
  }
  return vh;
}
function hAt(fx, fz) { // 地図座標（マス単位, 0..W）での地面の高さ
  const vh = C3.vh, x = clamp(fx, 0, W - 0.001), y = clamp(fz, 0, H - 0.001), x0 = x | 0, y0 = y | 0, u = x - x0, v = y - y0, k = y0 * (W + 1) + x0;
  return (vh[k] * (1 - u) + vh[k + 1] * u) * (1 - v) + (vh[k + W + 1] * (1 - u) + vh[k + W + 2] * u) * v;
}
const tileTop = i => hAt(i % W + 0.5, ((i / W) | 0) + 0.5);

/* ---------- 組み立て ---------- */
function buildCity3D(force) {
  const se = seasonOf(), sig = D.ver + ':' + se + (snowCover() ? 's' : '') + ':' + S.month % 12 + ':' + (R.night ? 1 : 0) + ':' + weatherOf();
  if (!force && sig === C3.sig) return; C3.sig = sig;
  const T3 = THREE, g = C3.g;
  for (const o of [...g.children]) { g.remove(o); o.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material && c.material !== C3.wm && c.material !== C3.wm2) (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => m.dispose()); }); }
  if (C3.tsig !== T.seed) { C3.vh = vertH(); C3.tsig = T.seed; }
  const night = !!R.night, snow = se === 'winter' && snowCover(), aut = se === 'autumn' && S.month % 12 + 1 >= 10, wt = weatherOf();
  const rnd = prng((S.seed || 1) * 13 + 5);

  // 空・光・霧
  const sky = night ? 0x0b1430 : wt === 'rain' ? 0x9aa4b0 : wt === 'snow' || wt === 'cloud' ? 0xc4ccd4 : 0xa9d0f0;
  { const su = C3.sky.userData.u, wet = wt === 'rain' || wt === 'snow' || wt === 'cloud';
    su.top.value.set(night ? 0x050a1c : wt === 'rain' ? 0x6f7a86 : wet ? 0x8c9aa8 : 0x2f6fc0); su.hor.value.set(night ? 0x16223e : wt === 'rain' ? 0xa4acb4 : wet ? 0xcdd3d8 : 0xd6e4ee);
    su.bot.value.set(night ? 0x0a0f1a : 0xb9c2b8); su.cloud.value = night ? 0.35 : wt === 'sun' ? 0.38 : wt === 'cloud' ? 0.85 : 1.0; su.cloudCol.value.set(night ? 0x1c2436 : wt === 'rain' ? 0x8e959c : 0xffffff);
    su.sunCol.value.set(night ? 0x000000 : wet ? 0x5a5a50 : 0xfff0d6); su.stars.value = night && wt !== 'rain' ? 1 : 0; su.sunDir.value.copy(C3.sun.position).normalize();
    C3.rd.setClearColor(sky); C3.scene.fog.color.copy(su.hor.value);
    const ek = su.top.value.getHexString() + su.cloud.value; if (C3.envKey !== ek) { C3.envKey = ek; /* 空の映り込み（ガラス・水面） */
      if (!C3.envScene) { C3.envScene = new T3.Scene(); const m = new T3.Mesh(new T3.SphereGeometry(40, 32, 16), C3.sky.material); C3.envScene.add(m); }
      if (C3.envRT) C3.envRT.dispose(); C3.envRT = C3.pmrem.fromScene(C3.envScene, 0.02); C3.scene.environment = C3.envRT.texture; } }
  C3.sun.intensity = night ? 0.12 : wt === 'sun' ? 2.5 : 0.8; C3.sun.color.set(night ? 0x8aa0ff : 0xffeed2);
  C3.hemi.intensity = night ? 0.3 : wt === "sun" ? 0.42 : 0.75; C3.hemi.color.set(night ? 0x4a5a90 : 0xdceaff); C3.hemi.groundColor.set(night ? 0x2a2a38 : snow ? 0xd8dce0 : 0x9a9484);

  // 地面
  const geo = new T3.PlaneGeometry(W, H, W, H); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const C = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255].map(v => Math.pow(v, 2.2)); /* 色の値を物理的な明るさに */
  const cGrass = snow ? C(0xeef1f4) : aut ? C(0xa9a86a) : se === 'winter' ? C(0xa8a27e) : C(0x7d9a5f), cForest = snow ? C(0xdfe5e8) : aut ? C(0x9c7a3a) : C(0x4d7f3e),
    cFarm = snow ? C(0xe8ebee) : se === 'summer' || se === 'spring' ? C(0x93ab6c) : C(0xc4b07c), cTown = snow ? C(0xe4e7ea) : C(0xb9b6ad), cSand = C(0xe2d6ae), cGarden = snow ? C(0xe8ebee) : C(0x9aa678), cBed = C(0x7d8a70), cRock = snow ? C(0xf4f6f8) : C(0x9a9a88);
  for (let k = 0; k < pos.count; k++) {
    const x = k % (W + 1), y = (k / (W + 1)) | 0; pos.setY(k, C3.vh[y * (W + 1) + x]);
    const tx = Math.min(W - 1, x), ty = Math.min(H - 1, y), i = ty * W + tx; let c;
    if (T.water[i] === 2) c = cSand; else if (T.water[i] === 1) c = cBed;
    else if (S.zone[i] === 6) c = (tx + ty) % 2 ? cFarm : cFarm.map(v => v * 0.93);
    else if (S.zone[i] === 1) c = (tx * 7 + ty * 13) % 5 < 2 ? cGarden : cTown; /* 戸建ての庭 */
    else if (S.zone[i] || D.facAt[i] >= 0) c = cTown;
    else if (T.forest[i] && !S.cleared[i]) c = cForest;
    else if (T.dSea[i] <= 1 && T.elev[i] < 6) c = cSand;
    else if (T.elev[i] > 380) c = cRock; else c = cGrass;
    const j = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 * 0.05; col[k * 3] = c[0] * (0.97 + j); col[k * 3 + 1] = c[1] * (0.97 + j); col[k * 3 + 2] = c[2] * (0.97 + j);
  }
  geo.setAttribute('color', new T3.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const ground = new T3.Mesh(geo, new T3.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, color: 0xd0d0d0, map: groundDetail(), envMapIntensity: 0.4 })); { const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * W / 3, uv.getY(k) * H / 3); } /* 地面の色を少し落ち着かせる */ ground.receiveShadow = true; g.add(ground);
  // 地図の外も少し続いて見えるように
  const skirt = new T3.Mesh(new T3.PlaneGeometry(W * 4, H * 4).rotateX(-Math.PI / 2), new T3.MeshStandardMaterial({ color: snow ? 0xdfe4e8 : 0x8aa66c, roughness: 1 })); skirt.position.y = -0.4; g.add(skirt);

  // 海と川
  const wcol = night ? 0x0c1626 : wt === 'sun' ? 0x2a6f9e : 0x456c84;
  const wmat = () => new T3.MeshStandardMaterial({ color: wcol, roughness: 0.07, metalness: 0.0, normalMap: C3.wnorm, normalScale: new T3.Vector2(0.45, 0.45), envMapIntensity: 1.25, transparent: true, opacity: 0.94 }); /* 空が映る水面 */
  const sgeo = new T3.PlaneGeometry(W * 4, H * 4).rotateX(-Math.PI / 2); { const uv = sgeo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * W * 4 / 8, uv.getY(k) * H * 4 / 8); }
  const sea = new T3.Mesh(sgeo, wmat());
  sea.position.y = -0.03; sea.receiveShadow = true; g.add(sea);
  { const q = new Quads(), W1 = W + 1, lv = new Float32Array(W1 * (H + 1)).fill(NaN); /* 川の水面：格子点ごとの高さを共有して、段差とすき間のない1枚の水面にする */
    for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) { let s = 0, n = 0; for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const tx = x + dx, ty = y + dy; if (tx < 0 || ty < 0 || tx >= W || ty >= H || T.water[ty * W + tx] !== 1) continue; s += tileTop(ty * W + tx); n++; } if (n) lv[y * W1 + x] = s / n + 0.1; }
    for (let pass = 0; pass < 3; pass++) { const nv = lv.slice(); for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) { const k = y * W1 + x; if (isNaN(lv[k])) continue; let s = lv[k] * 2, n = 2; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx > W || yy > H) continue; const v = lv[yy * W1 + xx]; if (!isNaN(v)) { s += v; n++; } } nv[k] = s / n; } lv.set(nv); }
    const P = (x, y) => [x - W / 2, lv[y * W1 + x], y - H / 2];
    { const mk = new Float32Array(W1 * (H + 1)); for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) { let r = 0, n = 0; for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const tx = x + dx, ty = y + dy; if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue; n++; if (T.water[ty * W + tx] === 1) r++; } mk[y * W1 + x] = n ? r / n : 0; }
      for (let pass = 0; pass < 4; pass++) { const fill = lv.slice(); for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) { const k = y * W1 + x; if (!isNaN(lv[k])) continue; let s = 0, n = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx > W || yy > H) continue; const v = lv[yy * W1 + xx]; if (!isNaN(v)) { s += v; n++; } } if (n) fill[k] = s / n; } lv.set(fill); } /* 岸の外側にも高さを広げる */
      const bil = (A, fx, fy) => { const x0 = Math.min(W - 1, fx | 0), y0 = Math.min(H - 1, fy | 0), u = fx - x0, v = fy - y0, k = y0 * W1 + x0; return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + W1] * (1 - u) + A[k + W1 + 1] * u) * v; };
      const RS = C3.phone ? 3 : 4, ht = (fx, fy) => { const v = bil(lv, fx, fy); return isNaN(v) ? hAt(fx, fy) + 0.05 : v; };
      for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; if (T.water[i] !== 1 && !DIRS.some(([dx, dy]) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < W && yy < H && T.water[yy * W + xx] === 1; })) continue;
        for (let sy = 0; sy < RS; sy++) for (let sx = 0; sx < RS; sx++) { const fx0 = x + sx / RS, fy0 = y + sy / RS, fx1 = fx0 + 1 / RS, fy1 = fy0 + 1 / RS; if (bil(mk, (fx0 + fx1) / 2, (fy0 + fy1) / 2) < 0.42) continue; /* なめらかな岸の線：角は丸く削れる */
          const a = [fx0 - W / 2, ht(fx0, fy0), fy0 - H / 2], b = [fx0 - W / 2, ht(fx0, fy1), fy1 - H / 2], c = [fx1 - W / 2, ht(fx1, fy1), fy1 - H / 2], d = [fx1 - W / 2, ht(fx1, fy0), fy0 - H / 2]; for (const v of [a, b, c, a, c, d]) q.p.push(...v); q.n++; } } }
    if (q.n) { const wm = wmat(); wm.side = T3.DoubleSide; wm.opacity = 1; wm.transparent = false; const m = new T3.Mesh(q.geo(), wm); m.receiveShadow = true; g.add(m); } }

  // 道路・線路（真ん中の四角＋となりへの腕）
  const arcades = [], girders = [], piers = [], tieQ = new Quads(), steelQ = new Quads(), roadQ = new Quads(), aveQ = new Quads(), lineQ = new Quads(), railQ = new Quads(), deckQ = new Quads(), decoQ = [new Quads(), new Quads(), new Quads()];
  const ELV3 = 0.14; /* 高架の高さ（14m） */
  const lift = i => T.water[i] ? Math.max(tileTop(i), 0) + 0.22 - tileTop(i) : 0.03; /* 橋は水面より上 */
  for (let i = 0; i < N; i++) {
    const x = i % W, y = (i / W) | 0;
    if (S.road[i]) { const av = S.road[i] === 2, w = av ? 0.32 : 0.21, Q = av ? aveQ : roadQ;
      Q.arm(x, y, 0, 0, w, lift(i));
      for (const [dx, dy] of DIRS) { const j = (y + dy) * W + x + dx; if (x + dx < 0 || y + dy < 0 || x + dx >= W || y + dy >= H) continue; if (S.road[j]) { Q.arm(x, y, dx, dy, w, lift(i)); if (av && S.road[j] === 2) lineQ.arm(x, y, dx, dy, 0.025, lift(i) + 0.004); } }
      if (T.water[i]) deckQ.arm(x, y, 0, 0, w + 0.06, lift(i) - 0.03);
      if (S.deco && S.deco[i] === 3) { arcades.push(i); decoQ[0].arm(x, y, 0, 0, 0.42, lift(i) + 0.12); for (const [dx, dy] of DIRS) { const j = (y + dy) * W + x + dx; if (x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < H && S.deco[j] === 3) decoQ[0].arm(x, y, dx, dy, 0.42, lift(i) + 0.12); } } } /* アーケードの屋根をとなりとつなぐ */
    /* 線路は下でまとめて（なめらかな線で）描く */
    if (S.deco && S.deco[i] === 5) decoQ[1].quad(x, y, x, y + 1, x + 1, y + 1, x + 1, y, 0.02); /* 広場はすき間なく */
    else if (S.deco && S.deco[i] === 4) decoQ[1].rect(x + 0.08, y + 0.08, x + 0.92, y + 0.92, tileTop(i) + 0.02);
    if (S.deco && S.deco[i] === 6) decoQ[2].rect(x + 0.12, y + 0.12, x + 0.88, y + 0.88, tileTop(i) + 0.025);
  }
  { /* 線路：2Dと同じ「なめらかな線」に沿って、砂利・枕木・レール・高架の桁と橋脚を置く */
    const liftR = (fx, fz) => { const i = Math.min(H - 1, Math.max(0, fz | 0)) * W + Math.min(W - 1, Math.max(0, fx | 0)); return lift(i) + (S.rail[i] === 2 && !T.water[i] ? ELV3 : 0); };
    const chs = typeof netChains === 'function' ? netChains(i => S.rail[i] > 0, () => 0) : [];
    for (const ch of chs) { const P = ch.t.length > 1 ? smoothPath(ch.t) : [[ch.t[0] % W + 0.5, ((ch.t[0] / W) | 0) + 0.5], [ch.t[0] % W + 0.6, ((ch.t[0] / W) | 0) + 0.5]]; let acc = 0, pierAcc = 0.5;
      for (let k = 0; k + 1 < P.length; k++) { const [ax, az] = P[k], [bx, bz] = P[k + 1], L = Math.hypot(bx - ax, bz - az); if (L < 1e-4) continue; const n = Math.max(1, Math.ceil(L / 0.25)), dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx;
        for (let s = 0; s < n; s++) { const t0 = s / n, t1 = (s + 1) / n, x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, rl = liftR(mx, mz), sl = L / n;
          const band = (o, w, h, Q) => Q.quad(x0 + nx * (o - w), z0 + nz * (o - w), x0 + nx * (o + w), z0 + nz * (o + w), x1 + nx * (o + w), z1 + nz * (o + w), x1 + nx * (o - w), z1 + nz * (o - w), h);
          band(0, 0.05, rl + 0.01, railQ); for (const o of [-0.018, 0.018]) band(o, 0.003, rl + 0.016, steelQ);
          for (acc += sl; acc >= 0.08; acc -= 0.08) { const back = acc - 0.08, tx = x1 - dx * back, tz = z1 - dz * back, hw = 0.032, hd = 0.006; tieQ.quad(tx - nx * hw - dx * hd, tz - nz * hw - dz * hd, tx + nx * hw - dx * hd, tz + nz * hw - dz * hd, tx + nx * hw + dx * hd, tz + nz * hw + dz * hd, tx - nx * hw + dx * hd, tz - nz * hw + dz * hd, rl + 0.013); } /* 枕木は8cm（地図上）ごと */
          const ci = Math.min(H - 1, mz | 0) * W + Math.min(W - 1, mx | 0); if (S.rail[ci] === 2 && !T.water[ci]) { girders.push([mx, mz, hAt(mx, mz) + rl - 0.045, sl + 0.01, 0.13, Math.atan2(dz, dx)]); pierAcc += sl; if (pierAcc >= 1) { pierAcc = 0; piers.push([mx, mz, hAt(mx, mz), rl]); } } } } }
  }
  const flat = (q, color, rough = 0.95, sh = true, em = 0) => { if (!q.n) return; const m = new T3.Mesh(q.geo(), new T3.MeshStandardMaterial({ color, emissive: em, roughness: rough, side: T3.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = sh; g.add(m); return m; };
  flat(roadQ, night ? 0x3a3f48 : 0x6d7178, 0.95, true, night ? 0x2a2214 : 0); flat(aveQ, night ? 0x40444c : 0x5d6168, 0.95, true, night ? 0x3a2e18 : 0); /* 夜は街灯で道がほんのり明るい */ flat(lineQ, 0xf2d56b); flat(railQ, 0x6f655c); flat(tieQ, 0x4a3a2c); if (piers.length) { const im = new T3.InstancedMesh(new T3.BoxGeometry(0.07, 1, 0.07), new T3.MeshStandardMaterial({ color: 0xbfbab0, roughness: 0.9 }), piers.length), m4 = new T3.Matrix4(), q = new T3.Quaternion(), v = new T3.Vector3(), sc = new T3.Vector3();
    piers.forEach(([x, z, b, top], k) => { const hh = Math.max(0.02, top - 0.02); m4.compose(v.set(x - W / 2, b + hh / 2, z - H / 2), q, sc.set(1, hh, 1)); im.setMatrixAt(k, m4); }); im.castShadow = true; g.add(im); } /* 高架の橋脚 */
  if (girders.length) { const im = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new T3.MeshStandardMaterial({ color: 0xc9c4ba, roughness: 0.85 }), girders.length), m4 = new T3.Matrix4(), q = new T3.Quaternion(), v = new T3.Vector3(), sc = new T3.Vector3();
    const e3 = new T3.Euler(); girders.forEach(([x, z, y, w, d, a], k) => { e3.set(0, -(a || 0), 0); q.setFromEuler(e3); m4.compose(v.set(x - W / 2, y, z - H / 2), q, sc.set(w, 0.05, d)); im.setMatrixAt(k, m4); }); im.castShadow = true; im.receiveShadow = true; g.add(im); } /* 高架の桁：線路の下に厚みのある箱 */
  flat(steelQ, 0xc8ccd0, 0.4); flat(deckQ, 0x9a9890);
  { const m = flat(decoQ[0], aut ? 0xf0c9a0 : 0xf2d2c8, 0.35); if (m) { m.material.transparent = true; m.material.opacity = 0.72; m.material.emissive = new T3.Color(night ? 0x6a4a20 : 0x000000); m.castShadow = true; } } /* アーケード：半透明の屋根 */ flat(decoQ[1], 0xbfae8c); flat(decoQ[2], se === 'winter' ? 0xd9d2c6 : 0xe07aa0);

  // 建物
  const pbox = [], pput = (x, z, w, d, h, color, base) => { const y = base ?? hAt(x, z); pbox.push([x, y, z, w, d, h, color]); return y + h; }; /* 窓のない箱（小物・コンテナ） */
  for (const i of arcades) { const x = i % W, y = (i / W) | 0; for (const [u, v] of [[0.29, 0.29], [0.71, 0.29], [0.29, 0.71], [0.71, 0.71]]) pput(x + u, y + v, 0.018, 0.018, 0.12 + lift(i), 0x8a8f96); } /* アーケードの柱 */
  const boxes = [], roofs = [], put = (x, z, w, d, h, color, rot = 0, base) => { const y = base ?? Math.min(hAt(x - w / 2, z - d / 2), hAt(x + w / 2, z - d / 2), hAt(x - w / 2, z + d / 2), hAt(x + w / 2, z + d / 2), hAt(x, z)); /* 坂でも浮かないように、いちばん低い角に合わせる */ boxes.push([x, y, z, w, d, h, color, rot]); return y + h; };
  const pal = { house: [0xf1ece2, 0xe8dcc8, 0xd9d4cc, 0xf4f0e8, 0xcfd8dc], roof: [0x8a3b32, 0x3f5568, 0x5d4a3c, 0x2f3438, 0x6b6f4a], apt: [0xeeeae2, 0xe3e6ea, 0xd8d2c6], shop: [0xf6e7d0, 0xf3d3c6, 0xe7eef3, 0xfaf3c8], off: [0xb9cde0, 0xcfd9e2, 0xa9bccc, 0xe2e4e6], ind: [0xb5b8b8, 0xc8c4b8, 0x9fa7ad] };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const roofUnits = (cx, cz, w, top) => { const n = 1 + Math.floor(rnd() * 3); for (let k = 0; k < n; k++) pput(cx + (rnd() - 0.5) * w * 0.6, cz + (rnd() - 0.5) * w * 0.6, 0.04 + rnd() * 0.04, 0.03 + rnd() * 0.03, 0.02 + rnd() * 0.015, rnd() < 0.3 ? 0x8f969c : 0xc9ccce, top); }; /* 屋上の室外機・塔屋 */
  const hall0 = S.facs.find(f => f.t === 'cityhall'), oldR = S.legacy === 'oldtown' && hall0 ? 16 : 0; /* 宿場町：役場のまわりは町家と瓦屋根 */
  const isOld = (x, y) => oldR && Math.hypot(x + 0.5 - hall0.x - 1, y + 0.5 - hall0.y - 1) < oldR + (hash2(x, y, 77) - 0.5) * 4;
  const MW = [0x4a3428, 0x5b4031, 0x6a4a36, 0xe9e2d0, 0xded4bd], KAWARA = [0x3b4146, 0x454b50, 0x34393d];
  const roadSide = (x, y) => { for (const [dx, dy] of DIRS) { const j = (y + dy) * W + x + dx; if (x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < H && S.road[j]) return [dx, dy]; } return [0, 1]; };
  for (let i = 0; i < N; i++) {
    const z = S.zone[i], lv = S.lvl[i]; if (!z || !lv || S.road[i] || S.rail[i] || D.facAt[i] >= 0) continue;
    const x = i % W, y = (i / W) | 0;
    if ((z === 1 || z === 3) && isOld(x, y)) { /* 町家：間口が狭く奥に長い。道に面して並ぶ */ const [dx] = roadSide(x, y), alongX = !dx, n = z === 3 ? 3 : 2, rot = alongX ? 0 : Math.PI / 2;
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, px = alongX ? x + t : x + 0.5, pz = alongX ? y + 0.5 : y + t, w = 0.9 / n - 0.03, d = 0.74, h = (z === 3 || lv >= 2 ? 0.13 : 0.08) + rnd() * 0.02;
        const top = put(px, pz, alongX ? w : d, alongX ? d : w, h, pick(MW)); boxes[boxes.length - 1][8] = 1; roofs.push([px, top, pz, d + 0.04, w + 0.04, 0.05, pick(KAWARA), alongX ? Math.PI / 2 : 0]); /* 棟は通りと平行（平入り） */ }
      continue; }
    if (z === 1) { const n = [0, 2, 3, 4][lv], cells = [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]];
      for (let k = 0; k < n; k++) { const [u, v] = cells[(k + i) % 4], w = 0.24 + rnd() * 0.08, d = 0.2 + rnd() * 0.06, h = 0.07 + rnd() * 0.04, px = x + u + (rnd() - 0.5) * 0.06, pz = y + v + (rnd() - 0.5) * 0.06, rot = rnd() < 0.5 ? 0 : Math.PI / 2;
        const top = put(px, pz, w, d, h, pick(pal.house), rot); boxes[boxes.length - 1][8] = 1; roofs.push([px, top, pz, w + 0.03, d + 0.03, 0.05 + rnd() * 0.02, pick(pal.roof), rot]); } }
    else if (z === 2) { if (lv === 1) { put(x + 0.5, y + 0.3, 0.7, 0.2, 0.13, pick(pal.apt)); put(x + 0.5, y + 0.72, 0.7, 0.2, 0.13, pick(pal.apt)); }
      else if (lv === 2) { put(x + 0.5, y + 0.3, 0.78, 0.22, 0.3 + rnd() * 0.12, pick(pal.apt)); put(x + 0.5, y + 0.72, 0.78, 0.22, 0.26 + rnd() * 0.12, pick(pal.apt)); }
      else { const t1 = put(x + 0.32, y + 0.4, 0.34, 0.34, 0.7 + rnd() * 0.5, pick(pal.apt)); put(x + 0.72, y + 0.66, 0.3, 0.3, 0.45 + rnd() * 0.3, pick(pal.apt)); roofUnits(x + 0.32, y + 0.4, 0.34, t1); } }
    else if (z === 3) { if (lv === 1) { for (const [u, v] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) put(x + u, y + v, 0.34, 0.32, 0.08 + rnd() * 0.05, pick(pal.shop)); }
      else { const t1 = put(x + 0.5, y + 0.5, 0.78, 0.78, lv === 2 ? 0.2 + rnd() * 0.1 : 0.42 + rnd() * 0.25, pick(pal.shop)); roofUnits(x + 0.5, y + 0.5, 0.78, t1); } }
    else if (z === 4) { const h = [0, 0.32, 0.75, 1.3][lv] + rnd() * [0, 0.1, 0.3, 0.7][lv], w = [0, 0.55, 0.6, 0.62][lv]; const top = put(x + 0.5, y + 0.5, w, w, h, pick(pal.off)); if (lv === 3) { const t2 = put(x + 0.5, y + 0.5, w * 0.6, w * 0.6, 0.08, 0x9aa3aa, 0, top); if (rnd() < 0.5) pput(x + 0.5, y + 0.5, 0.012, 0.012, 0.18, 0xd0d4d8, t2); } roofUnits(x + 0.5, y + 0.5, w, top); }
    else if (z === 5) { put(x + 0.5, y + 0.5, 0.82, 0.62, [0, 0.1, 0.15, 0.2][lv], pick(pal.ind)); if (lv >= 2 && rnd() < 0.3) put(x + 0.18, y + 0.2, 0.07, 0.07, 0.5 + rnd() * 0.3, 0xb0a8a0); }
  }
  // 施設
  const FCOL = { cityhall: 0xe9e2cf, school: 0xf1e6c8, hospital: 0xf4f4f4, police: 0xd8dde4, fire: 0xd9534f, waterworks: 0xb9d3e0, sewage: 0xb8c8b0, garbage: 0xc8c0b0, station: 0xe8e4dc, michinoeki: 0xc69a6a, stadium: 0xdfe3e6, ic: 0x9aa0a6, thermal: 0xb0b0b0, port: 0x9cb0bc, solar: 0x2b4a7a };
  const FH = { cityhall: 0.4, school: 0.2, hospital: 0.45, police: 0.16, fire: 0.16, waterworks: 0.08, sewage: 0.06, garbage: 0.18, station: 0.1, michinoeki: 0.08, stadium: 0.3, ic: 0.03, thermal: 0.3, port: 0.12, solar: 0.02, well: 0.04 };
  const trees = [];
  for (const f of S.facs) { const d = FDEF[f.t], cx = f.x + d.w / 2, cz = f.y + d.h / 2;
    if (f.t === 'park' || f.t === 'bigpark') { for (let k = 0; k < d.w * d.h * 4; k++) trees.push([f.x + 0.15 + rnd() * (d.w - 0.3), f.y + 0.15 + rnd() * (d.h - 0.3), 0.8 + rnd() * 0.5, 0]); continue; }
    if (f.t === 'stadium') { const b = hAt(cx, cz); put(cx, cz, d.w * 0.86, d.h * 0.86, 0.3, 0xdfe3e6, 0, b); put(cx, cz, d.w * 0.6, d.h * 0.6, 0.02, snow ? 0xf0f0f0 : 0x5aa64a, 0, b + 0.3); continue; }
    if (f.t === 'port') { const b = hAt(cx, cz); put(cx, cz, d.w * 0.9, d.h * 0.9, 0.03, 0xc9c4b8, 0, b); /* 港：岸壁・コンテナ・クレーン */
      const cc = [0xc8452c, 0x2f6db0, 0x3d8a4a, 0xd9a020, 0x8a8f96]; for (let k = 0; k < 14; k++) pput(f.x + 0.4 + (k % 5) * 0.5, f.y + 0.5 + ((k / 5) | 0) * 0.35, 0.4, 0.16, 0.13 * (1 + (k % 2)), cc[k % cc.length], b + 0.03);
      for (let k = 0; k < 2; k++) { const qx = f.x + 0.8 + k * 1.4, qz = f.y + d.h - 0.35; pput(qx - 0.12, qz, 0.05, 0.05, 0.9, 0xd2412e, b); pput(qx + 0.12, qz, 0.05, 0.05, 0.9, 0xd2412e, b); pput(qx, qz + 0.3, 0.06, 1.2, 0.06, 0xd2412e, b + 0.88); } continue; }
    if (f.t === 'station') { const b = hAt(cx, cz) + (S.rail[f.y * W + f.x] === 2 ? 0.14 : 0); /* 高架駅 */ put(cx, cz, 0.9, 0.9, 0.12, 0xe8e4dc, 0, b); roofs.push([cx, b + 0.12, cz, 0.95, 0.95, 0.05, 0x3a4f6a, 0]); continue; }
    const top = put(cx, cz, d.w * 0.78, d.h * 0.78, FH[f.t] || 0.12, FCOL[f.t] || 0xdedad2);
    if (f.t === 'thermal') { put(cx + 0.8, cz - 0.6, 0.18, 0.18, 1.6, 0xd8d0c8); }
    if (f.t === 'cityhall') put(cx, cz, 0.5, 0.5, 0.18, 0xd9d0b8, 0, top);
  }
  C3.wm = C3.wm || winMaterial(); C3.wm.emissiveIntensity = night ? 1.0 : 0; C3.wm2 = C3.wm2 || winMaterial(1.5); C3.wm2.emissiveIntensity = night ? 0.8 : 0; /* 戸建ては窓をまばらに */
  for (const [arr, mat] of [[boxes.filter(b => !b[8]), C3.wm], [boxes.filter(b => b[8]), C3.wm2]]) if (arr.length) { const boxes = arr; const im = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat, boxes.length), m4 = new T3.Matrix4(), q = new T3.Quaternion(), e = new T3.Euler(), c = new T3.Color();
    boxes.forEach(([x, y, z, w, d, h, color, rot], k) => { e.set(0, rot, 0); q.setFromEuler(e); m4.compose(new T3.Vector3(x - W / 2, y, z - H / 2), q, new T3.Vector3(w, h, d)); im.setMatrixAt(k, m4); im.setColorAt(k, c.set(color)); });
    im.castShadow = im.receiveShadow = true; g.add(im); }
  // 小物
  const lamps = [];
  for (const p of S.props || []) { const x = p.i % W + 0.5, z = ((p.i / W) | 0) + 0.5, b = S.road[p.i] ? tileTop(p.i) + 0.03 : hAt(x, z), sx = S.road[p.i] ? x + 0.36 : x, sz = S.road[p.i] ? z + 0.36 : z, bb = S.road[p.i] ? hAt(sx, sz) : b;
    if (p.t === 'bench') { pput(sx, sz, 0.1, 0.035, 0.018, 0x8a5a3a, bb + 0.012); pput(sx, sz + 0.016, 0.1, 0.006, 0.03, 0x8a5a3a, bb + 0.03); pput(sx - 0.04, sz, 0.008, 0.03, 0.012, 0x444, bb); pput(sx + 0.04, sz, 0.008, 0.03, 0.012, 0x444, bb); }
    else if (p.t === 'lamp') { pput(sx, sz, 0.008, 0.008, 0.09, 0x50565c, bb); lamps.push([sx, bb + 0.095, sz]); }
    else if (p.t === 'statue') { pput(x, z, 0.12, 0.12, 0.06, 0xb8b2a6, b); pput(x, z, 0.04, 0.04, 0.09, 0x6b5a3a, b + 0.06); pput(x, z, 0.03, 0.03, 0.03, 0x6b5a3a, b + 0.15); }
    else if (p.t === 'vending') pput(sx, sz, 0.035, 0.025, 0.065, [0xc8302c, 0x2a63b0, 0xf2f2f2][p.i % 3], bb);
    else if (p.t === 'clock') { pput(x, z, 0.07, 0.07, 0.34, 0xd9cdb5, b); pput(x, z, 0.08, 0.08, 0.04, 0x3a4f6a, b + 0.34); pput(x, z + 0.036, 0.045, 0.004, 0.045, 0xffffff, b + 0.26); }
    else if (p.t === 'torii') { pput(x - 0.1, z, 0.018, 0.018, 0.16, 0xd2412e, b); pput(x + 0.1, z, 0.018, 0.018, 0.16, 0xd2412e, b); pput(x, z, 0.29, 0.03, 0.022, 0x2a2a2a, b + 0.16); pput(x, z, 0.24, 0.02, 0.016, 0xd2412e, b + 0.125); }
    else if (p.t === 'post') pput(sx, sz, 0.022, 0.022, 0.05, 0xd2302a, bb);
    else if (p.t === 'bigtree') trees.push([x, z, 2.6, 0]); }
  if (pbox.length) { const im = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new T3.MeshStandardMaterial({ roughness: 0.7 }), pbox.length), m4 = new T3.Matrix4(), q = new T3.Quaternion(), c = new T3.Color(), v = new T3.Vector3(), sc = new T3.Vector3();
    pbox.forEach(([x, y, z, w, d, h, color], k) => { m4.compose(v.set(x - W / 2, y, z - H / 2), q, sc.set(w, h, d)); im.setMatrixAt(k, m4); im.setColorAt(k, c.set(color)); }); im.castShadow = true; g.add(im); }
  if (lamps.length) { const im = new T3.InstancedMesh(new T3.SphereGeometry(0.014, 8, 6), new T3.MeshStandardMaterial({ color: 0xfff2c8, emissive: night ? 0xffd27a : 0x000000, emissiveIntensity: 1.6 }), lamps.length), m4 = new T3.Matrix4(), q = new T3.Quaternion(), v = new T3.Vector3(), one = new T3.Vector3(1, 1, 1);
    lamps.forEach(([x, y, z], k) => { m4.compose(v.set(x - W / 2, y, z - H / 2), q, one); im.setMatrixAt(k, m4); }); g.add(im); }
  if (roofs.length) { const pg = prismGeo(), im = new T3.InstancedMesh(pg, new T3.MeshStandardMaterial({ roughness: 0.8 }), roofs.length), m4 = new T3.Matrix4(), q = new T3.Quaternion(), e = new T3.Euler(), c = new T3.Color();
    roofs.forEach(([x, y, z, w, d, h, color, rot], k) => { e.set(0, rot, 0); q.setFromEuler(e); m4.compose(new T3.Vector3(x - W / 2, y, z - H / 2), q, new T3.Vector3(w, h, d)); im.setMatrixAt(k, m4); im.setColorAt(k, c.set(snow ? 0xf2f4f6 : color)); });
    im.castShadow = im.receiveShadow = true; g.add(im); }

  // 景観：花壇の花・広場の噴水
  { const fl = [], ft = [], fc = se === 'winter' ? [0xd9d2c6] : [0xe8507a, 0xf2c23a, 0xffffff, 0xb46ad8, 0xff8a4a];
    for (let i = 0; i < N; i++) { if (!S.deco || S.deco[i] !== 6) continue; const x = i % W, y = (i / W) | 0; for (let k = 0; k < (C3.phone ? 10 : 22); k++) fl.push([x + 0.14 + rnd() * 0.72, y + 0.14 + rnd() * 0.72, fc[Math.floor(rnd() * fc.length)]]); }
    if (typeof decoGroups === 'function') decoGroups();
    if (R.decoG && R.decoG.fount) for (const i of R.decoG.fount) ft.push([i % W + 0.5, ((i / W) | 0) + 0.5]);
    if (fl.length) { const im = new T3.InstancedMesh(new T3.IcosahedronGeometry(0.022, 0), new T3.MeshStandardMaterial({ roughness: 0.8 }), fl.length), m4 = new T3.Matrix4(), c = new T3.Color(), v = new T3.Vector3(), q = new T3.Quaternion(), one = new T3.Vector3(1, 1, 1);
      fl.forEach(([x, z, col], k) => { m4.compose(v.set(x - W / 2, hAt(x, z) + 0.04, z - H / 2), q, one); im.setMatrixAt(k, m4); im.setColorAt(k, c.set(col)); }); g.add(im); }
    for (const [x, z] of ft) { const b = hAt(x, z) + 0.02; const basin = new T3.Mesh(new T3.CylinderGeometry(0.2, 0.22, 0.05, 20), new T3.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.8 })); basin.position.set(x - W / 2, b + 0.025, z - H / 2); g.add(basin);
      const w = new T3.Mesh(new T3.CylinderGeometry(0.17, 0.17, 0.01, 20), new T3.MeshStandardMaterial({ color: 0x6fb7e0, roughness: 0.15, metalness: 0.2 })); w.position.set(x - W / 2, b + 0.052, z - H / 2); g.add(w);
      const jet = new T3.Mesh(new T3.ConeGeometry(0.03, 0.16, 10), new T3.MeshStandardMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.8 })); jet.position.set(x - W / 2, b + 0.13, z - H / 2); g.add(jet); } }
  // 木：森・公園・並木
  for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0;
    if (T.forest[i] && !S.cleared[i] && !S.zone[i] && !S.road[i] && !S.rail[i] && !T.water[i] && D.facAt[i] < 0 && !DIRS.some(([dx, dy]) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < W && yy < H && S.rail[yy * W + xx]; })) { /* 線路のすぐ横には木を植えない（車窓が見えるように） */ const n = C3.phone ? 2 : 3; for (let k = 0; k < n; k++) trees.push([x + 0.15 + rnd() * 0.7, y + 0.15 + rnd() * 0.7, 0.9 + rnd() * 0.7, 0]); }
    if (S.road[i] && S.deco && (S.deco[i] === 1 || S.deco[i] === 2)) { const hz = !S.road[i - 1] && !S.road[i + 1] ? 0 : 1; for (const s of [-1, 1]) trees.push(hz ? [x + 0.5, y + 0.5 + s * 0.36, 0.7, S.deco[i] === 2 ? 1 : 0] : [x + 0.5 + s * 0.36, y + 0.5, 0.7, S.deco[i] === 2 ? 1 : 0]); }
    if (S.zone[i] === 1 && S.lvl[i] && rnd() < 0.35) trees.push([x + 0.5 + (rnd() - 0.5) * 0.3, y + 0.5 + (rnd() - 0.5) * 0.3, 0.45, 0]);
  }
  if (trees.length) {
    const cn = treeCols('tree', night), cs = treeCols('sakura', night);
    const crown = new T3.InstancedMesh(new T3.IcosahedronGeometry(0.11, C3.phone ? 0 : 1).translate(0, 0.17, 0), new T3.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), trees.length);
    const trunk = new T3.InstancedMesh(new T3.CylinderGeometry(0.015, 0.02, 0.1, 5).translate(0, 0.05, 0), new T3.MeshStandardMaterial({ color: 0x6a4a32, roughness: 1 }), trees.length);
    const m4 = new T3.Matrix4(), c = new T3.Color(), qq = new T3.Quaternion(), v = new T3.Vector3();
    trees.forEach(([x, z, s, sak], k) => { const y = hAt(x, z); m4.compose(v.set(x - W / 2, y, z - H / 2), qq, new T3.Vector3(s, s * (0.9 + (k % 5) * 0.06), s)); crown.setMatrixAt(k, m4); trunk.setMatrixAt(k, m4); crown.setColorAt(k, c.set((sak ? cs : cn)[k % 2])); });
    crown.castShadow = trunk.castShadow = true; crown.receiveShadow = true; g.add(crown); g.add(trunk);
  }

  // 列車（毎フレーム動かす）
  C3.trains = null; const lines = (D.lines || []).filter(L => L.path && L.path.length > 2 && L.stations.some(f => f.active));
  const ncar = lines.reduce((a, L) => a + trainCount(L) * 3, 0);
  if (ncar) { const tg = new T3.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); { const uv = tg.attributes.uv; for (let k = 8; k < 16; k++) uv.setXY(k, 0.01, 0.97); } /* 屋根・床は無地 */ const im = new T3.InstancedMesh(tg, trainMaterial(night), ncar); im.castShadow = true; g.add(im);
    const c = new T3.Color(); let k = 0; for (const L of lines) for (let t = 0; t < trainCount(L); t++) for (let j = 0; j < 3; j++) im.setColorAt(k++, c.set(L.color || '#888').lerp(new T3.Color(0xffffff), 0.25));
    C3.trains = { im, lines }; }

  // 車：道路を走る（左側通行）。数は道路の量に合わせる
  C3.cars = null; { const rt = []; for (let i = 0; i < N; i++) if (S.road[i] && !S.rail[i]) rt.push(i);
    const n = Math.min(C3.phone ? 160 : 420, Math.floor(rt.length / 3));
    if (n > 0) { const im = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new T3.MeshStandardMaterial({ roughness: 0.45, metalness: 0.3, emissive: night ? 0x554422 : 0x000000 }), n), c = new T3.Color(), cc = [0xf4f4f4, 0x222428, 0xb8bcc2, 0x2a4a8a, 0xa8282a, 0xe8e0c8, 0x4a5a3a];
      const st = []; for (let k = 0; k < n; k++) { const i = rt[Math.floor(rnd() * rt.length)], ds = DIRS.filter(([dx, dy]) => S.road[i + dy * W + dx]); const d = ds.length ? ds[Math.floor(rnd() * ds.length)] : [1, 0];
        st.push({ i, d, t: rnd(), v: 0.6 + rnd() * 0.6, big: rnd() < 0.12 }); im.setColorAt(k, c.set(st[k].big ? 0x3d7a4a : cc[Math.floor(rnd() * cc.length)])); }
      im.castShadow = true; g.add(im); C3.cars = { im, st }; } }
  // 雨・雪
  C3.fx = null; if (wt === 'rain' || wt === 'snow') { const n = C3.phone ? 1500 : 4000, p = new Float32Array(n * 3); for (let k = 0; k < n; k++) { p[k * 3] = (rnd() - 0.5) * 80; p[k * 3 + 1] = rnd() * 30; p[k * 3 + 2] = (rnd() - 0.5) * 80; }
    const pg = new T3.BufferGeometry(); pg.setAttribute('position', new T3.BufferAttribute(p, 3));
    const pts = new T3.Points(pg, new T3.PointsMaterial({ color: wt === 'snow' ? 0xffffff : 0xaec4dc, size: wt === 'snow' ? 0.14 : 0.06, transparent: true, opacity: wt === 'snow' ? 0.95 : 0.6 })); g.add(pts); C3.fx = { pts, snow: wt === 'snow' }; }

  // ラベル（町名・駅・路線・役場など）
  C3.labels = []; for (const L of D.labels || []) { if (!['area', 'line', 'pin'].includes(L.t)) continue; C3.labels.push({ x: L.x, y: L.y, text: L.text, t: L.t, col: L.col }); }
  for (const f of S.facs) { if (f.t !== 'station' && f.t !== 'cityhall' && f.t !== 'stadium' && f.t !== 'hospital' && f.t !== 'school') continue; const d = FDEF[f.t]; C3.labels.push({ x: f.x + d.w / 2, y: f.y + d.h / 2, text: facName(f), t: f.t === 'station' ? 'sta' : 'fac', h: (FH[f.t] || 0.2) + 0.25 }); }
}

/* 三角屋根（切妻）：幅1・奥行1・高さ1、底面が0 */
function prismGeo() {
  const g = new THREE.BufferGeometry(), a = -0.5, b = 0.5;
  const v = [a, 0, a, b, 0, a, 0, 1, a, /* 手前の三角 */ b, 0, b, a, 0, b, 0, 1, b, /* 奥の三角 */
    a, 0, a, 0, 1, a, 0, 1, b, a, 0, a, 0, 1, b, a, 0, b, /* 左の屋根面 */ b, 0, a, b, 0, b, 0, 1, b, b, 0, a, 0, 1, b, 0, 1, a /* 右の屋根面 */];
  for (let t = 0; t < v.length; t += 9) for (let k = 0; k < 3; k++) { const tmp = v[t + 3 + k]; v[t + 3 + k] = v[t + 6 + k]; v[t + 6 + k] = tmp; } /* 面の向きを外向きに */
  const ni = new THREE.BufferGeometry(); ni.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const ng = ni.toNonIndexed ? ni : ni; ng.computeVertexNormals(); return ng;
}

/* 平らな四角を地形に沿って並べる道具（道路・線路・川・景観） */
class Quads {
  constructor() { this.p = []; this.n = 0; }
  quad(ax, az, bx, bz, cx, cz, dx, dz, lift) { // 4点（地図座標）、地面から lift だけ浮かせる
    const P = [[ax, az], [bx, bz], [cx, cz], [dx, dz]].map(([x, z]) => [x - W / 2, hAt(x, z) + lift, z - H / 2]);
    const ux = P[1][0] - P[0][0], uz = P[1][2] - P[0][2], vx = P[2][0] - P[0][0], vz = P[2][2] - P[0][2], up = uz * vx - ux * vz > 0; /* 上向きの面になる順番で */
    for (const k of up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) this.p.push(...P[k]); this.n++;
  }
  rect(x0, z0, x1, z1, yAbs) { const y = yAbs; for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) this.p.push(x - W / 2, y, z - H / 2); this.n++; } // x0<x1, z0<z1 のときこの順で上向き
  arm(x, y, dx, dy, w, lift) { // マスの中心から、となりのマスの方向へ半マス（dx=dy=0 なら中心の四角）
    const cx = x + 0.5, cz = y + 0.5, h = w / 2;
    if (!dx && !dy) return this.quad(cx - h, cz - h, cx - h, cz + h, cx + h, cz + h, cx + h, cz - h, lift);
    const ex = cx + dx * 0.5, ez = cz + dy * 0.5;
    if (dx) this.quad(cx, cz - h, cx, cz + h, ex, ez + h, ex, ez - h, lift); else this.quad(cx - h, cz, cx - h, ez, cx + h, ez, cx + h, cz, lift);
  }
  armO(x, y, dx, dy, w, lift, o) { const cx = x + 0.5 + (dy ? o : 0), cz = y + 0.5 + (dx ? o : 0); const h = w / 2, ex = cx + dx * 0.5, ez = cz + dy * 0.5; if (dx) this.quad(cx, cz - h, cx, cz + h, ex, ez + h, ex, ez - h, lift); else this.quad(cx - h, cz, cx - h, ez, cx + h, ez, cx + h, cz, lift); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); { const uv = new Float32Array(this.p.length / 3 * 2); for (let k = 0; k < uv.length / 2; k++) { uv[k * 2] = this.p[k * 3] / 8; uv[k * 2 + 1] = this.p[k * 3 + 2] / 8; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); } g.computeVertexNormals();
    const pos = g.attributes.position; for (let k = 0; k < pos.count; k += 3) { /* 上向きにそろえる */ const n = g.attributes.normal; if (n.getY(k) < 0) { for (let j = 0; j < 3; j++) n.setXYZ(k + j, -n.getX(k + j), -n.getY(k + j), -n.getZ(k + j)); } }
    return g; }
}

/* ---------- 操作：ドラッグで移動、右ドラッグ／2本指で回転・傾き、ホイール／ピンチで拡大 ---------- */
function bind3D(cv) {
  const pts = new Map(); let mode = null, lx = 0, ly = 0, ld = 0, la = 0;
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => { if (C3.mode === 'ride') { C3.ride.view = (C3.ride.view + 1) % 3; return; } try { cv.setPointerCapture(e.pointerId); } catch (er) { } pts.set(e.pointerId, [e.clientX, e.clientY]); C3.auto = false; updAuto();
    mode = pts.size >= 2 ? 'two' : e.button === 2 || e.shiftKey || e.ctrlKey ? 'rot' : 'pan'; lx = e.clientX; ly = e.clientY;
    if (pts.size >= 2) { const [a, b] = [...pts.values()]; ld = Math.hypot(a[0] - b[0], a[1] - b[1]); la = Math.atan2(b[1] - a[1], b[0] - a[0]); lx = (a[0] + b[0]) / 2; ly = (a[1] + b[1]) / 2; } });
  cv.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (mode === 'two' && pts.size >= 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), an = Math.atan2(b[1] - a[1], b[0] - a[0]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      C3.dist = clamp(C3.dist * ld / Math.max(1, d), 4, 140); let da = an - la; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; C3.yaw -= da; C3.pitch = clamp(C3.pitch + (my - ly) * 0.005, 0.12, 1.45); ld = d; la = an; lx = mx; ly = my; return; }
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
    if (mode === 'after2' || mode === 'two') return;
    if (C3.mode === 'walk') { C3.wh -= dx * 0.005; C3.wp = clamp(C3.wp - dy * 0.004, -0.6, 0.8); return; }
    if (mode === 'rot') { C3.yaw -= dx * 0.006; C3.pitch = clamp(C3.pitch + dy * 0.005, 0.12, 1.45); }
    else if (mode === 'pan') { const s = C3.dist * 0.0022, cs = Math.cos(C3.yaw), sn = Math.sin(C3.yaw); C3.tx = clamp(C3.tx - (dx * cs + dy * sn / Math.max(0.35, Math.sin(C3.pitch))) * s, -W / 2, W / 2); C3.tz = clamp(C3.tz - (-dx * sn + dy * cs / Math.max(0.35, Math.sin(C3.pitch))) * s, -H / 2, H / 2); } });
  /* 2本指の操作のあと、残った指で急に動かないよう、全部の指を離すまで何もしない */
  const up = e => { pts.delete(e.pointerId); if (mode === 'two' || mode === 'after2') mode = pts.size ? 'after2' : null; if (!pts.size) mode = null; if (pts.size) { const r = [...pts.values()][0]; lx = r[0]; ly = r[1]; } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); if (C3.mode !== 'orbit') return; C3.dist = clamp(C3.dist * Math.exp(e.deltaY * 0.0012), 4, 140); }, { passive: false });
  addEventListener('keydown', e => { if (!C3.on || e.target.closest && e.target.closest('input,textarea,select')) return; const k = e.key;
    if (C3.mode === 'walk') { const m = { ArrowUp: 'f', w: 'f', W: 'f', ArrowDown: 'b', s: 'b', S: 'b', ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r' }[k]; if (m) { C3.hold[m] = true; e.preventDefault(); return; } }
    if (k === 'Escape') { if (C3.mode !== 'orbit') setMode3('orbit'); else close3D(); } else if (k === 'q' || k === 'Q') C3.yaw += 0.12; else if (k === 'e' || k === 'E') C3.yaw -= 0.12;
    else if (k === 'ArrowUp' || k === 'w') pan3(0, -1); else if (k === 'ArrowDown' || k === 's') pan3(0, 1); else if (k === 'ArrowLeft' || k === 'a') pan3(-1, 0); else if (k === 'ArrowRight' || k === 'd') pan3(1, 0); });
}
function U3speed() { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 0; return document.querySelector('.speed button[data-sp="0"].on, .speed button[data-sp="0"][aria-pressed=true]') ? 0.25 : 1; }
addEventListener('keyup', e => { const m = { ArrowUp: 'f', w: 'f', W: 'f', ArrowDown: 'b', s: 'b', S: 'b', ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r' }[e.key]; if (m) C3.hold[m] = false; });
function pan3(dx, dy) { const s = C3.dist * 0.05, cs = Math.cos(C3.yaw), sn = Math.sin(C3.yaw); C3.tx = clamp(C3.tx + (dx * cs + dy * sn) * s, -W / 2, W / 2); C3.tz = clamp(C3.tz + (-dx * sn + dy * cs) * s, -H / 2, H / 2); }
function updAuto() { const b = q3('#c3auto'); if (b) b.setAttribute('aria-pressed', C3.auto ? 'true' : 'false'); }

/* ---------- 毎フレーム ---------- */
/* 花火大会の夜：会場の上空に花火を打ち上げる */
function fireworks3(now) {
  const f = S.fest, on = f && f.k === 'hanabi' && f.i >= 0 && R.night && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!on) { if (C3.fw) C3.fw.visible = false; return; }
  const NB = 4, NP = 70;
  if (!C3.fw) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NB * NP * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NB * NP * 3), 3));
    C3.fw = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); C3.fw.frustumCulled = false; C3.scene.add(C3.fw); }
  C3.fw.visible = true; const pos = C3.fw.geometry.attributes.position.array, col = C3.fw.geometry.attributes.color.array, t = now / 1000;
  const fx = f.i % W + 0.5, fz = ((f.i / W) | 0) + 0.5, base = Math.max(0, hAt(fx, fz)), PAL = [[1, 0.45, 0.3], [1, 0.85, 0.3], [0.5, 0.8, 1], [0.9, 0.5, 1], [0.5, 1, 0.6]];
  for (let b = 0; b < NB; b++) { const cyc = t * 0.45 + b / NB, n = Math.floor(cyc), ph = cyc - n, r = (k => (Math.sin(k * 12.9898 + b * 78.233) * 43758.5453) % 1)(n), rr = Math.abs(r);
    const cx = fx + (rr - 0.5) * 6, cz = fz + (Math.abs((rr * 7.3) % 1) - 0.5) * 4, cy = base + 1.6 + rr * 1.2, c = PAL[Math.floor(rr * 5) % 5], rad = 0.15 + ph * 1.3, fade = ph < 0.08 ? ph / 0.08 : Math.max(0, 1 - (ph - 0.08) / 0.85);
    for (let k = 0; k < NP; k++) { const a = k * 2.39996, z = 1 - 2 * (k + 0.5) / NP, rs = Math.sqrt(1 - z * z), o = (b * NP + k) * 3;
      pos[o] = cx + Math.cos(a) * rs * rad - W / 2; pos[o + 1] = cy + z * rad - ph * ph * 0.5; pos[o + 2] = cz + Math.sin(a) * rs * rad - H / 2;
      col[o] = c[0] * fade; col[o + 1] = c[1] * fade; col[o + 2] = c[2] * fade; } }
  C3.fw.geometry.attributes.position.needsUpdate = true; C3.fw.geometry.attributes.color.needsUpdate = true;
}
function loop3D() {
  if (!C3.on) return; C3.raf = requestAnimationFrame(loop3D);
  const now = performance.now(), dt = Math.min(0.1, (now - (C3.last || now)) / 1000); C3.last = now;
  if (now - (C3.chk || 0) > 800) { C3.chk = now; buildCity3D(false); }
  if (C3.auto) C3.yaw += dt * 0.12;
  if (C3.sky) { C3.sky.position.copy(C3.cam.position); C3.sky.userData.u.t.value = now / 1000; } if (C3.wnorm) { C3.wnorm.offset.x = (now / 1000 * 0.012) % 1; C3.wnorm.offset.y = (now / 1000 * 0.007) % 1; }
  const cam = C3.cam; let th = hAt(C3.tx + W / 2, C3.tz + H / 2);
  if (C3.mode === 'walk') walkStep3(dt);
  fireworks3(now);
  if (C3.mode === 'ride' && !rideCam3()) setMode3('orbit');
  if (C3.mode === 'orbit') { // カメラ：注視点のまわりを回る（地面より下に入らない）
    const cp = Math.cos(C3.pitch), sp = Math.sin(C3.pitch);
    cam.position.set(C3.tx + Math.sin(C3.yaw) * cp * C3.dist, th + sp * C3.dist, C3.tz + Math.cos(C3.yaw) * cp * C3.dist);
    const gh = hAt(cam.position.x + W / 2, cam.position.z + H / 2) + 0.6; if (cam.position.y < gh) cam.position.y = gh;
    cam.lookAt(C3.tx, th, C3.tz); }
  else th = hAt(cam.position.x + W / 2, cam.position.z + H / 2);
  const tx0 = C3.mode === 'orbit' ? C3.tx : cam.position.x, tz0 = C3.mode === 'orbit' ? C3.tz : cam.position.z;
  // 影は見ている場所のまわりだけ（くっきり）
  const sd = C3.mode === 'orbit' ? Math.ceil(clamp(C3.dist * 1.1, 14, 70) / 4) * 4 : 6, sc = C3.sun.shadow.camera; /* 影のちらつき防止：大きさは4刻み */ if (sc.right !== sd) { sc.left = -sd; sc.right = sd; sc.top = sd; sc.bottom = -sd; sc.updateProjectionMatrix(); }
  { const tex = sd * 2 / 1024, qx = Math.round(tx0 / tex) * tex, qz = Math.round(tz0 / tex) * tex, qh = Math.round(th * 20) / 20; /* 影の格子に合わせて動かす */
    C3.sun.position.set(qx - 40, qh + 70, qz - 25); C3.sun.target.position.set(qx, qh, qz); }
  // 列車
  if (C3.trains) { const { im, lines } = C3.trains, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(0.62, 0.13, 0.17); let k = 0;
    for (const L of lines) for (let t = 0; t < trainCount(L); t++) { const st = trainState(L, t);
      for (let j = 0; j < 3; j++) { const p = st.p - st.dir * j * 0.7, [x0, y0] = pathXY(L.path, p - 0.3), [x1, y1] = pathXY(L.path, p + 0.3), fx = (x0 + x1) / 2 / TS, fz = (y0 + y1) / 2 / TS;
        const i = Math.floor(fz) * W + Math.floor(fx), base = (T.water[i] ? Math.max(hAt(fx, fz), 0) + 0.22 : hAt(fx, fz) + (S.rail[i] === 2 ? 0.14 : 0)) + 0.03;
        e.set(0, Math.atan2(-(y1 - y0), x1 - x0), 0); q.setFromEuler(e); m4.compose(v.set(fx - W / 2, base, fz - H / 2), q, s); im.setMatrixAt(k++, m4); } }
    im.instanceMatrix.needsUpdate = true; }
  // 車
  if (C3.cars) { const { im, st } = C3.cars, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), sp = U3speed();
    st.forEach((c, k) => { c.t += dt * c.v * sp;
      while (c.t >= 1) { c.t -= 1; const j = c.i + c.d[1] * W + c.d[0]; if (S.road[j]) c.i = j; const x = c.i % W, y = (c.i / W) | 0;
        let ds = DIRS.filter(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < H && S.road[c.i + dy * W + dx] && !(dx === -c.d[0] && dy === -c.d[1]));
        if (!ds.length) ds = [[-c.d[0], -c.d[1]]]; const fw = ds.find(([dx, dy]) => dx === c.d[0] && dy === c.d[1]); c.d = fw && Math.random() < 0.6 ? fw : ds[Math.floor(Math.random() * ds.length)]; }
      const x = c.i % W + 0.5 + c.d[0] * c.t, z = ((c.i / W) | 0) + 0.5 + c.d[1] * c.t, ox = c.d[1] * 0.055, oz = -c.d[0] * 0.055; /* 左側通行 */
      const i2 = Math.floor(z + oz) * W + Math.floor(x + ox), base = T.water[i2] ? Math.max(hAt(x, z), 0) + 0.25 : hAt(x + ox, z + oz) + 0.032;
      e.set(0, Math.atan2(-c.d[1], c.d[0]), 0); q.setFromEuler(e); s.set(c.big ? 0.2 : 0.09, c.big ? 0.07 : 0.045, c.big ? 0.055 : 0.05);
      m4.compose(v.set(x + ox - W / 2, base, z + oz - H / 2), q, s); im.setMatrixAt(k, m4); });
    im.instanceMatrix.needsUpdate = true; }
  // 雨・雪：カメラのまわりに降らせる
  if (C3.fx && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const p = C3.fx.pts.geometry.attributes.position, sp2 = C3.fx.snow ? 1.2 : 14;
    for (let k = 0; k < p.count; k++) { let y = p.getY(k) - sp2 * dt; if (y < 0) y += 30; p.setY(k, y); if (C3.fx.snow) p.setX(k, p.getX(k) + Math.sin(now / 900 + k) * dt * 0.3); }
    p.needsUpdate = true; C3.fx.pts.position.set(tx0, C3.mode === 'orbit' ? th : th - 2, tz0); const gm = C3.mode !== 'orbit'; C3.fx.pts.scale.setScalar(gm ? 0.12 : 1); C3.fx.pts.material.size = (C3.fx.snow ? 0.14 : 0.06) * (gm ? 0.09 : 1); }
  C3.rd.render(C3.scene, cam);
  draw3DLabels();
}

/* ---------- 地上を歩く・電車に乗る ---------- */
const EYE3 = 0.017; // 目の高さ 1.7m
function setMode3(m) {
  C3.mode = m; document.body.classList.toggle('c3walk', m === 'walk'); document.body.classList.toggle('c3ride', m === 'ride');
  const cam = C3.cam; cam.near = m === 'orbit' ? 0.05 : 0.004; cam.fov = m === 'orbit' ? 42 : 62; cam.updateProjectionMatrix(); C3.fogOn(m);
  if (m === 'walk') { // いま見ている場所のいちばん近い道に降りる
    let best = -1, bd = 1e9; const cx = C3.tx + W / 2, cz = C3.tz + H / 2;
    for (let i = 0; i < N; i++) { if (!S.road[i] || T.water[i]) continue; const x = i % W, y = (i / W) | 0, built = DIRS.some(([dx, dy]) => { const j = (y + dy) * W + x + dx; return x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < H && S.zone[j] && S.lvl[j]; }), d = Math.hypot(x + 0.5 - cx, y + 0.5 - cz) + (built ? 0 : 8); if (d < bd) { bd = d; best = i; } } /* 家の並ぶ道を優先 */
    const i = best >= 0 ? best : ((cz | 0) * W + (cx | 0)); C3.wx = i % W + 0.5; C3.wz = ((i / W) | 0) + 0.5; C3.wh = -C3.yaw + Math.PI; C3.wp = 0; }
  if (m === 'ride') { const L = (C3.trains && C3.trains.lines[0]); C3.ride = { L, k: 0, view: 0 }; }
  const b = q3('#c3walk'); if (b) b.setAttribute('aria-pressed', m === 'walk' ? 'true' : 'false'); const r = q3('#c3ride'); if (r) r.setAttribute('aria-pressed', m === 'ride' ? 'true' : 'false');
  q3('#c3info').textContent = ''; }
function walkable3(x, z) { if (x < 0.2 || z < 0.2 || x > W - 0.2 || z > H - 0.2) return false; const i = Math.floor(z) * W + Math.floor(x);
  if (T.water[i] && !S.road[i]) return false; if (S.road[i] || S.rail[i] || S.deco[i] >= 4) return true; if (D.facAt[i] >= 0) { const f = S.facs[D.facAt[i]]; return f && (f.t === 'park' || f.t === 'bigpark' || f.t === 'station'); }
  return !(S.zone[i] && S.zone[i] !== 6 && S.lvl[i]); }
function walkStep3(dt) {
  const h = C3.hold, sp = 0.32, turn = 1.6; if (h.l) C3.wh += turn * dt; if (h.r) C3.wh -= turn * dt;
  const mv = (h.f ? 1 : 0) - (h.b ? 1 : 0); if (mv) { const nx = C3.wx + Math.cos(C3.wh) * sp * mv * dt, nz = C3.wz - Math.sin(C3.wh) * sp * mv * dt;
    if (walkable3(nx, nz)) { C3.wx = nx; C3.wz = nz; } else if (walkable3(nx, C3.wz)) C3.wx = nx; else if (walkable3(C3.wx, nz)) C3.wz = nz; }
  const i = Math.floor(C3.wz) * W + Math.floor(C3.wx), base = (T.water[i] ? Math.max(hAt(C3.wx, C3.wz), 0) + 0.22 : hAt(C3.wx, C3.wz)) + 0.032; /* 道路の面（地面+3cm）より上に目を置く */
  const cam = C3.cam; cam.position.set(C3.wx - W / 2, base + EYE3, C3.wz - H / 2);
  cam.lookAt(cam.position.x + Math.cos(C3.wh), cam.position.y + Math.tan(C3.wp), cam.position.z - Math.sin(C3.wh));
  if (!C3.infoT || performance.now() - C3.infoT > 400) { C3.infoT = performance.now(); q3('#c3info').textContent = (typeof addressOf === 'function' ? '📍 ' + addressOf(i) : '') || ''; }
}
function rideCam3() {
  const r = C3.ride; if (!r || !r.L || !C3.trains) return false; const L = r.L, st = trainState(L, r.k % trainCount(L));
  const ahead = st.p + st.dir * 0.6, [x0, y0] = pathXY(L.path, st.p), [x1, y1] = pathXY(L.path, ahead), fx = x0 / TS, fz = y0 / TS;
  const i = Math.floor(fz) * W + Math.floor(fx), base = (T.water[i] ? Math.max(hAt(fx, fz), 0) + 0.22 : hAt(fx, fz) + (S.rail[i] === 2 ? 0.14 : 0)) + 0.03 + 0.05;
  let a = Math.atan2(-(y1 - y0), x1 - x0); r.ha = r.ha == null ? a : r.ha + Math.atan2(Math.sin(a - r.ha), Math.cos(a - r.ha)) * 0.08; a = r.ha + [0, Math.PI / 2, -Math.PI / 2][r.view];
  const cam = C3.cam; cam.position.set(fx - W / 2 + Math.cos(r.ha) * 0.3, base, fz - H / 2 - Math.sin(r.ha) * 0.3); cam.lookAt(cam.position.x + Math.cos(a), cam.position.y - (r.view ? 0.02 : 0.045), cam.position.z - Math.sin(a));
  if (!r.infoT || performance.now() - r.infoT > 500) { r.infoT = performance.now(); q3('#c3info').textContent = `🚃 ${L.name}　${st.at ? facName(st.at) + ' に停車中' : st.next ? '次は ' + facName(st.next) : ''}${st.dest ? '　（' + st.dest + ' 行き）' : ''}`; }
  return true;
}

/* 町名・駅名などを、3Dの上に文字で重ねる */
function draw3DLabels() {
  const lc = q3('#c3lbl'), g = lc.getContext('2d'), dp = C3.ldp || 1; g.setTransform(dp, 0, 0, dp, 0, 0); g.clearRect(0, 0, lc.width, lc.height);
  if (!C3.labels) return; const w = lc.width / dp, h = lc.height / dp, v = new THREE.Vector3(), boxes = [], cam = C3.cam;
  const pri = { pin: 0, sta: 1, area: 2, line: 3, fac: 4 }, ls = [...C3.labels].sort((a, b) => pri[a.t] - pri[b.t]);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const L of ls) {
    v.set(L.x - W / 2 + 0.5, hAt(L.x + 0.5, L.y + 0.5) + (L.h || 0.35), L.y - H / 2 + 0.5); const dist = v.distanceTo(cam.position); v.project(cam);
    if (v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) continue; if (L.t === 'fac' && dist > 30) continue; if (L.t === 'sta' && dist > 70) continue; if (L.t === 'area' && dist > 95) continue;
    const sx = (v.x + 1) / 2 * w, sy = (1 - v.y) / 2 * h, fs = L.t === 'area' ? 15 : L.t === 'sta' ? 13 : 12, tw = L.text.length * fs + 14, bh = fs + 10;
    const box = [sx - tw / 2, sy - bh / 2, sx + tw / 2, sy + bh / 2]; if (boxes.some(b => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue; boxes.push(box);
    g.font = `700 ${fs}px "BIZ UDPGothic",sans-serif`;
    if (L.t === 'sta' || L.t === 'line') { g.fillStyle = L.t === 'sta' ? '#1a73e8' : (L.col || '#555'); g.beginPath(); g.roundRect(box[0], box[1], tw, bh, 7); g.fill(); g.fillStyle = '#fff'; g.fillText((L.t === 'sta' ? '🚉 ' : '') + L.text, sx, sy + 1); }
    else if (L.t === 'pin') { g.fillStyle = '#d93025'; g.beginPath(); g.roundRect(box[0], box[1], tw, bh, 7); g.fill(); g.fillStyle = '#fff'; g.fillText('📍 ' + L.text, sx, sy + 1); }
    else { g.lineWidth = 4; g.strokeStyle = R.night ? 'rgba(10,16,40,.85)' : 'rgba(255,255,255,.92)'; g.fillStyle = R.night ? '#f2f4f8' : L.t === 'fac' ? '#5f6368' : '#202124'; g.strokeText(L.text, sx, sy); g.fillText(L.text, sx, sy); }
  }
}
