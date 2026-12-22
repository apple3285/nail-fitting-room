// 손 인식(MediaPipe Hands, 기기 안에서만 실행) → 손톱 10개의 위치·기울기 계산
const LIB = '';
// 큰 파일은 .part0, .part1 로 나눠 두고 여기서 합친다
const PARTS = { 'hands.binarypb': [''] }, partsOf = f => PARTS[f] || ['.part0', '.part1'];
const FILES = ['hands_solution_simd_wasm_bin.wasm', 'hand_landmark_full.tflite', 'hands_solution_packed_assets.data', 'hands.binarypb'];
let engine = null, enginePromise = null, onHands = null;

function loadEngine(progress) {
  return enginePromise ||= (async () => {
    // 큰 파일을 먼저 받아 실제 진행률을 보여 준다
    const sizes = [6026259, 5478688, 4326731, 550], total = sizes.reduce((a, b) => a + b), store = {}; let got = 0;
    await Promise.all(FILES.map(async f => {
      const parts = (await Promise.all(partsOf(f).map(async x => {
        const r = await realFetch(LIB + f + x); if (!r.ok) throw new Error(f + x + ' ' + r.status);
        const rd = r.body.getReader(), out = []; for (;;) { const { done, value } = await rd.read(); if (done) return out; out.push(value); got += value.length; progress(Math.min(1, got / total)); }
      }))).flat();
      store[f] = new Blob(parts, { type: f.endsWith('wasm') ? 'application/wasm' : 'application/octet-stream' });
    }));
    window.fetch = (u, o) => { const k = String(u?.url || u).split('/').pop().split('?')[0]; return store[k] ? Promise.resolve(new Response(store[k], { headers: { 'Content-Type': store[k].type } })) : realFetch(u, o); };
    const open = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (m, u, ...a) { const k = String(u).split('/').pop(); return open.call(this, m, store[k] ? URL.createObjectURL(store[k]) : u, ...a); };
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB + 'hands.js'; s.onload = ok; s.onerror = () => no(new Error('hands.js')); document.head.append(s); });
    const e = new Hands({ locateFile: f => new URL(LIB + f, document.baseURI).href });
    e.setOptions({ maxNumHands: 2, modelComplexity: 1, minDetectionConfidence: .55, minTrackingConfidence: .55 });
    e.onResults(r => onHands?.(r));
    await e.initialize(); return engine = e;
  })().catch(e => { enginePromise = null; throw e; });
}
const realFetch = window.fetch.bind(window);

const V = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => Math.hypot(...a), mul: (a, s) => a.map(v => v * s), cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] };
V.norm = a => V.mul(a, 1 / (V.len(a) || 1)); V.perp = (a, f) => V.norm(V.add(a, f, -V.dot(a, f)));

// One Euro 필터: 가만히 있으면 떨림을 잡고, 빨리 움직이면 바로 따라간다
class Smooth {
  constructor() { this.x = null; }
  push(pts, t, scale) {
    if (!this.x || t - this.t > .5) { this.x = pts.map(p => [...p]); this.d = pts.map(() => [0, 0, 0]); this.t = t; return this.x; }
    const dt = Math.max(.005, t - this.t), al = c => 1 / (1 + 1 / (2 * Math.PI * c * dt)); this.t = t;
    pts.forEach((p, i) => p.forEach((v, j) => { const dv = (v - this.x[i][j]) / dt / scale; this.d[i][j] += al(1.5) * (dv - this.d[i][j]); this.x[i][j] += al((j === 2 ? .7 : 1.6) + 7 * Math.abs(this.d[i][j])) * (v - this.x[i][j]); }));
    return this.x;
  }
}

let tracks = [];
const FING = [[3, 4, .165], [7, 8, .128], [11, 12, .134], [15, 16, .128], [19, 20, .104]];
const newTrack = () => ({ s: new Smooth(), vote: 0, fit: FING.map(() => ({ dx: 0, w: 1, e: .5 })), seen: 0 });

// label: MediaPipe 는 거울상 기준이라 실제 화면에서는 반대 손
function solveHands(list, W, H, probe, still) {
  const now = performance.now() / 1000, out = [], used = new Set();
  for (const { lm, right } of list) {
    const p0 = lm.map(p => [p.x * W, p.y * H, p.z * W * .8]), wr = p0[9];
    let tr = tracks.filter(t => !used.has(t) && now - t.seen < .5).sort((a, b) => V.len(V.sub(a.c, wr)) - V.len(V.sub(b.c, wr)))[0];
    const size = Math.max(V.len(V.sub(p0[0], p0[9])), 1.45 * V.len(V.sub(p0[5], p0[17])));
    if (!tr || V.len(V.sub(tr.c, wr)) > size * 1.5 || still) { tr = newTrack(); tr.vote = right ? 1 : -1; tracks.push(tr); }
    used.add(tr); tr.seen = now; tr.c = wr; tr.vote = Math.max(-1, Math.min(1, tr.vote + (right ? .2 : -.2)));
    out.push(solveHand(tr.s.push(p0, now, size), tr.vote > 0 ? -1 : 1, size, tr, probe, still));
  }
  tracks = tracks.filter(t => now - t.seen < .6);
  return out;
}

function solveHand(p, s, size, tr, probe, still) {
  tr.size = still || !tr.size ? size : tr.size + .2 * (size - tr.size); size = tr.size;
  const lat = V.sub(p[17], p[5]), palmN = V.norm(V.mul(V.cross(V.sub(p[9], p[0]), lat), s)), nails = [], skins = [];
  FING.forEach(([a, b, ratio], i) => {
    const seg = V.sub(p[b], p[a]), f = V.norm(seg); let l, d;
    if (i) { l = V.perp(lat, f); d = V.mul(V.cross(f, l), s); }
    else { const d0 = V.perp(palmN, f), l0 = V.mul(V.cross(d0, f), s), t = .6; d = V.add(V.mul(d0, Math.cos(t)), l0, -Math.sin(t)); l = V.add(V.mul(l0, Math.cos(t)), d0, Math.sin(t)); }
    let w = .6 * ratio * size + .4 * (i ? .5 : .5) * V.len(seg);
    const fit = tr.fit[i], face = -d[2];
    if (probe && face > .3) { const r = probeFinger(probe, p[a], p[b], f, l, w); if (r) { skins.push(r.skin); const q = still ? 1 : .12; if (r.w) { fit.dx += q * (r.dx - fit.dx); fit.w += q * (r.w - fit.w); } if (r.e) fit.e += q * (r.e - fit.e); } }
    nails.push({ i, tip: p[b], f, l, d, w, fit, face, light: 1 });
  });
  const skin = skins.length ? skins.reduce((a, c) => a.map((v, j) => v + c[j] / skins.length), [0, 0, 0]) : null;
  if (skin) tr.skin = tr.skin ? tr.skin.map((v, j) => v + .1 * (skin[j] - v)) : skin;
  return { nails, skin: tr.skin, lm: p };
}

// 손가락 가장자리를 픽셀에서 찾아 손톱 너비·중심·끝을 실제 손에 맞춘다
function probeFinger(pr, dip, tip, f, l, w) {
  const { data, W, H, k } = pr, at = (x, y) => { x = Math.round(x * k); y = Math.round(y * k); if (x < 0 || y < 0 || x >= W || y >= H) return null; const o = (y * W + x) * 4; return [data[o], data[o + 1], data[o + 2]]; };
  const n2 = Math.hypot(f[0], f[1]); if (n2 < .45) return null;
  const u = [f[0] / n2, f[1] / n2]; let v = [-u[1], u[0]]; if (v[0] * l[0] + v[1] * l[1] < 0) v = [u[1], -u[0]];
  const ref = [0, 0, 0]; let c = 0;
  for (const t of [.15, .35, .55]) for (const o of [-.12, 0, .12]) { const q = at(dip[0] + (tip[0] - dip[0]) * t + v[0] * w * o, dip[1] + (tip[1] - dip[1]) * t + v[1] * w * o); if (q) { ref[0] += q[0]; ref[1] += q[1]; ref[2] += q[2]; c++; } }
  if (c < 6) return null; ref.forEach((x, i) => ref[i] = x / c);
  const Y = q => .3 * q[0] + .59 * q[1] + .11 * q[2], y0 = Y(ref), cr = (ref[0] - ref[1]) / (y0 + 25), cb = (ref[1] - ref[2]) / (y0 + 25);
  const skinny = q => { if (!q) return false; const y = Y(q); return Math.abs((q[0] - q[1]) / (y + 25) - cr) * 170 + Math.abs((q[1] - q[2]) / (y + 25) - cb) * 120 + Math.abs(y - y0) * .55 < 62; };
  const step = Math.max(1 / k, w * .04), march = (ox, oy, dx, dy, max) => { let miss = 0; for (let t = 0; t < max; t += step) { if (skinny(at(ox + dx * t, oy + dy * t))) miss = 0; else if (++miss > 2) return t - 2 * step; } return 0; };
  const ws = [], ds = [];
  for (const b of [-.55, -.35, -.15]) { const ox = tip[0] + u[0] * w * b, oy = tip[1] + u[1] * w * b, R = march(ox, oy, v[0], v[1], w * 1.4), L = march(ox, oy, -v[0], -v[1], w * 1.4); if (R && L && R + L > w * .8 && R + L < w * 2) { ws.push((R + L) / w); ds.push((R - L) / 2 / w); } }
  const out = { skin: ref };
  if (ws.length > 1) { const m = a => a.reduce((x, y) => x + y) / a.length; out.w = Math.max(.8, Math.min(1.3, m(ws) * .76)); out.dx = Math.max(-.3, Math.min(.3, m(ds))); }
  const e = march(tip[0] - u[0] * w * .2, tip[1] - u[1] * w * .2, u[0], u[1], w * 1.5); if (e > w * .35) out.e = Math.max(.25, Math.min(.85, (e / w - .2) / n2));
  return out;
}
