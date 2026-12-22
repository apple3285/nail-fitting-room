// 손 인식(MediaPipe Hands, 기기 안에서만 실행) → 손톱 10개의 위치·기울기 계산
const LIB = '';
// 큰 파일은 .part0, .part1 로 나눠 두고 여기서 합친다
const PARTS = { 'hands.binarypb': [''] }, partsOf = f => PARTS[f] || ['.part0', '.part1'];
const FILES = ['hands_solution_simd_wasm_bin.wasm', 'hand_landmark_full.tflite', 'hands_solution_packed_assets.data', 'hands.binarypb'];
const SIZES = { 'hands_solution_simd_wasm_bin.wasm.part0': 3500000, 'hands_solution_simd_wasm_bin.wasm.part1': 2526259, 'hand_landmark_full.tflite.part0': 3500000, 'hand_landmark_full.tflite.part1': 1978688, 'hands_solution_packed_assets.data.part0': 3500000, 'hands_solution_packed_assets.data.part1': 826731, 'hands.binarypb': 550 };
let engine = null, enginePromise = null, onHands = null, collect = null;

// 받은 인식 파일을 브라우저에 저장해 두고 다음 방문부터 그대로 쓴다. 파일을 바꾸면 STORE 의 숫자를 올린다
const STORE = 'nail-engine-v1';
const openStore = async () => { try { return await caches.open(STORE); } catch { return null; } }; // 시크릿 창 등 저장이 막힌 곳에서는 매번 받는다
async function savedPart(st, name) { try { const b = await (await st?.match(LIB + name))?.blob(); return b?.size === SIZES[name] ? b : null; } catch { return null; } }
async function engineSaved() { const st = await openStore(); return !!st && (await Promise.all(Object.keys(SIZES).map(async f => !!await st.match(LIB + f).catch(() => null)))).every(Boolean); }
async function getPart(st, name, add) {
  const old = await savedPart(st, name); if (old) { add(old.size); return old; }
  const r = await realFetch(LIB + name, { cache: 'no-cache' }); if (!r.ok) throw new Error(name + ' ' + r.status);
  const rd = r.body.getReader(), out = []; for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); add(value.length); }
  const b = new Blob(out); if (b.size !== SIZES[name]) throw new Error(name + ' 크기가 다름: ' + b.size);
  st?.put(LIB + name, new Response(b)).catch(() => {}); return b; // 저장 공간이 모자라도 이번 사용에는 지장이 없다
}

function loadEngine(progress) {
  return enginePromise ||= (async () => {
    // 큰 파일을 먼저 받아 실제 진행률을 보여 준다
    const total = Object.values(SIZES).reduce((a, b) => a + b), store = {}, st = await openStore(); let got = 0;
    const add = n => { got += n; progress(Math.min(1, got / total)); };
    if (st) caches.keys().then(ks => ks.forEach(k => k.startsWith('nail-engine-') && k !== STORE && caches.delete(k))).catch(() => {});
    await Promise.all(FILES.map(async f => {
      const parts = await Promise.all(partsOf(f).map(x => getPart(st, f + x, add)));
      store[f] = new Blob(parts, { type: f.endsWith('wasm') ? 'application/wasm' : 'application/octet-stream' });
    }));
    window.fetch = (u, o) => { const k = String(u?.url || u).split('/').pop().split('?')[0]; return store[k] ? Promise.resolve(new Response(store[k], { headers: { 'Content-Type': store[k].type } })) : realFetch(u, o); };
    const open = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (m, u, ...a) { const k = String(u).split('/').pop(); return open.call(this, m, store[k] ? URL.createObjectURL(store[k]) : u, ...a); };
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB + 'hands.js'; s.onload = ok; s.onerror = () => no(new Error('hands.js')); document.head.append(s); });
    const e = new Hands({ locateFile: f => new URL(LIB + f, document.baseURI).href });
    e.setOptions({ maxNumHands: 2, modelComplexity: 1, minDetectionConfidence: DETECT, minTrackingConfidence: .55 });
    e.onResults(r => (collect || onHands)?.(r));
    await e.initialize(); return engine = e;
  })().catch(e => { enginePromise = null; throw e; });
}
const realFetch = window.fetch.bind(window);

// 사진에서 손 찾기. 못 찾으면 기준을 낮춰 전체를, 그다음 가운데를 확대해 다시 본다.
// 기준을 낮춰도 손 모양 확인(.55)은 그대로라서 손이 아닌 것은 걸러진다
const DETECT = .55, DETECT_LOW = .15;
let photoJob = Promise.resolve();
function detectPhoto(c, alive = () => true) {
  const job = photoJob.then(async () => {
    const S = Math.min(c.width, c.height), mid = { x: (c.width - S) / 2, y: (c.height - S) / 2 }; let res = null;
    try {
      for (const [conf, box] of [[DETECT, null], [DETECT_LOW, null], [DETECT_LOW, mid]]) {
        if (!alive()) return null;
        let src = c; if (box) { if (c.width === c.height) break; src = document.createElement('canvas'); src.width = src.height = S; src.getContext('2d').drawImage(c, -box.x, -box.y); }
        if (conf !== DETECT) engine.setOptions({ minDetectionConfidence: conf });
        res = null; collect = r => { res = { multiHandLandmarks: (r.multiHandLandmarks || []).map(lm => lm.map(p => box ? { x: (p.x * S + box.x) / c.width, y: (p.y * S + box.y) / c.height, z: p.z * S / c.width } : { ...p })), multiHandedness: [...(r.multiHandedness || [])], image: c }; };
        engine.reset(); for (let i = 0; i < 3 && alive(); i++) await engine.send({ image: src });
        if (res?.multiHandLandmarks.length) break;
      }
    } finally { collect = null; engine.setOptions({ minDetectionConfidence: DETECT }); }
    return alive() ? res : null;
  });
  photoJob = job.catch(() => {}); return job;
}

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
const newTrack = () => ({ s: new Smooth(), vote: 0, fit: FING.map(() => ({ s0: 0, s1: 0, w: 1, e: .42 })), seen: 0 });

const handSize = p => Math.max(V.len(V.sub(p[0], p[9])), 1.45 * V.len(V.sub(p[5], p[17])));

// label: MediaPipe 는 거울상 기준이라 실제 화면에서는 반대 손
function solveHands(list, W, H, probe, still, auto = true) {
  const now = performance.now() / 1000, out = [], used = new Set(), seen = [];
  for (const { lm, right } of list) {
    const p0 = lm.map(p => [p.x * W, p.y * H, p.z * W * .8]), wr = p0[9];
    // MediaPipe 가 한 손을 두 번 내놓을 때가 있다. 그대로 두면 네일이 겹쳐 그려지고 기억이 뒤바뀌어 크기가 튄다
    if (seen.some(o => o.reduce((a, q, i) => a + Math.hypot(q[0] - p0[i][0], q[1] - p0[i][1]), 0) / 21 < .2 * handSize(p0))) continue; seen.push(p0);
    let tr = tracks.filter(t => !used.has(t) && now - t.seen < .5).sort((a, b) => V.len(V.sub(a.c, wr)) - V.len(V.sub(b.c, wr)))[0];
    const size = handSize(p0);
    // 손을 잠깐 놓쳤다가 다시 찾거나 손이 화면 밖에 나갔다 오면 새로 재지 않고 같은 쪽 손의 기억을 이어 쓴다. 새로 재면 그때마다 손톱 크기가 튄다
    if (tr && V.len(V.sub(tr.c, wr)) > size * 1.5) tr = null;
    if (!tr && !still) { 
      const same = t => t.vote > 0 === right; tr = tracks.filter(t => !used.has(t) && t.seen < now && (now - t.seen >= .5 || list.length < 2) && (same(t) || V.len(V.sub(t.c, wr)) < size)).sort((a, b) => same(b) - same(a) || b.seen - a.seen)[0];
      if (tr) { tr.s = new Smooth(); tr.size = 0; tr.vote = right ? 1 : -1; for (const m of tr.fit) { m.nn = m.miss = 0; m.ws?.splice(0, m.ws.length - 3); m.ls?.splice(0, m.ls.length - 3); } } // 다른 사람 손이면 새로 잰 값이 곧 이기도록 조금만 남긴다
    }
    if (!tr || still) { tr = newTrack(); tr.vote = right ? 1 : -1; tracks.push(tr); }
    used.add(tr); tr.seen = now; tr.c = wr; tr.vote = Math.max(-1, Math.min(1, tr.vote + (right ? .2 : -.2)));
    out.push(solveHand(tr.s.push(p0, now, size), tr.vote > 0 ? -1 : 1, size, tr, probe, still, auto));
  }
  tracks = tracks.filter(t => now - t.seen < 60).sort((a, b) => b.seen - a.seen).slice(0, 4);
  return out;
}

function solveHand(p, s, size, tr, probe, still, auto) {
  // 손 크기는 이미 떨림을 거른 관절로 다시 잰다. 많이 달라졌을 때만 빨리 따라가서, 다가오거나 멀어질 때 늦지 않게 한다
  if (!still) size = handSize(p); const gap = tr.size ? Math.abs(size / tr.size - 1) : 1; tr.size = still || !tr.size ? size : tr.size + Math.min(.8, .1 + 14 * gap) * (size - tr.size); size = tr.size;
  const lat = V.sub(p[17], p[5]), palmN = V.norm(V.mul(V.cross(V.sub(p[9], p[0]), lat), s)), nails = [], skins = [];
  FING.forEach(([a, b, ratio], i) => {
    let A = p[a], B = p[b]; const fit = tr.fit[i], L3 = V.len(V.sub(B, A)), w = .6 * ratio * size + .2 * L3;
    if (probe) {
      // 손가락 양옆 윤곽선에 관절선을 맞춘다. 확신이 없으면 천천히 원래 자리로 돌아간다
      const n2 = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, side = [-(B[1] - A[1]) / n2, (B[0] - A[0]) / n2], q = still ? 1 : .15;
      const r = auto && n2 > w * .7 ? fitEdges(probe, A, B, side, w, i ? .68 : .73) : null, to = r || { s0: 0, s1: 0, w: 1 }, k = r ? q : .04;
      for (const x of ['s0', 's1', 'w']) fit[x] += k * (to[x] - fit[x]);
      A = [A[0] + side[0] * fit.s0 * w, A[1] + side[1] * fit.s0 * w, A[2]]; B = [B[0] + side[0] * fit.s1 * w, B[1] + side[1] * fit.s1 * w, B[2]];
      const end = auto ? fitEnd(probe, A, B, side, w) : null; fit.e += (end ? q : .04) * ((end ?? .42) - fit.e);
      const c = skinAt(probe, A, B); if (c) skins.push(c);
    }
    const dir = V.sub(B, A); if (!i) dir[2] *= .5; // 엄지는 깊이 값이 과장되는 편
    const f = V.norm(dir); let l, d;
    if (i) { l = V.perp(lat, f); d = V.mul(V.cross(f, l), s); }
    else ({ l, d } = thumbAxes(p, f, palmN, s));
    nails.push({ i, tip: B, f, l, d, base: fit.e - 1.22, w: w * fit.w, unit: ratio * size, face: -d[2], light: 1 });
  });
  const skin = skins.length ? skins.reduce((a, c) => a.map((v, j) => v + c[j] / skins.length), [0, 0, 0]) : null;
  if (skin) tr.skin = tr.skin ? tr.skin.map((v, j) => v + .1 * (skin[j] - v)) : skin;
  // 다른 손가락이 앞을 가리는지 볼 때 쓰는 손가락 기둥
  const caps = [[2, 3], [3, 4], [5, 6], [6, 7], [7, 8], [9, 10], [10, 11], [11, 12], [13, 14], [14, 15], [15, 16], [17, 18], [18, 19], [19, 20]].map(([a, b], j) => { const i = j < 2 ? 0 : 1 + Math.floor((j - 2) / 3); return { i, a: p[a], b: p[b], r: nails[i].w * (j < 2 ? .68 : [.82, .74, .66][(j - 2) % 3]) }; });
  return { nails, skin: tr.skin, lm: p, caps, mem: tr.fit };
}

// 엄지는 손등 기준으로 돌아가 있다. 펴면 손톱이 옆을, 손바닥 앞으로 오므리면 정면을 향한다.
// 끝마디가 꺾인 바깥쪽이 손톱 쪽이므로 꺾임이 뚜렷할수록 그 방향을 믿는다
function thumbAxes(p, f, palmN, s) {
  const step = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const g = V.norm(V.sub(p[3], p[2])), d0 = V.perp(palmN, f), l0 = V.mul(V.cross(d0, f), s), out = V.sub(g, f), bend = V.len(V.cross(g, f));
  let t = Math.atan2(-V.dot(out, l0), V.dot(out, d0)); if (t < -Math.PI / 2) t += 2 * Math.PI;
  const palm = step(-.1, .5, palmN[2]), rest = 1.08 + .5 * palm, max = 1.35 + 1.7 * palm;
  t = Math.max(.7, Math.min(max, rest + step(.2, .5, bend) * (t - rest)));
  return { d: V.add(V.mul(d0, Math.cos(t)), l0, -Math.sin(t)), l: V.add(V.mul(l0, Math.cos(t)), d0, Math.sin(t)) };
}

const pixel = (pr, x, y) => { x = Math.round(x * pr.k); y = Math.round(y * pr.k); if (x < 0 || y < 0 || x >= pr.W || y >= pr.H) return -1; return (y * pr.W + x) * 4; };
function skinAt(pr, a, b) {
  const c = [0, 0, 0]; let n = 0;
  for (const t of [-.1, .1, .25, .4]) { const o = pixel(pr, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); if (o >= 0) { for (let j = 0; j < 3; j++) c[j] += pr.data[o + j]; n++; } }
  return n > 2 ? c.map(v => v / n) : null;
}

// 색이 아니라 "양옆에 나란한 두 윤곽선"을 찾는다. 뒤에 얼굴이나 나무처럼 피부색과 비슷한 것이 있어도 버틴다
const SCAN = [0, .16, .32, .48, .64], SN = 45, SR = 1.15, prof = SCAN.map(() => new Float32Array(SN)), line = new Float32Array(SN * 3);
function fitEdges(pr, a, b, side, w, half) {
  if (w * pr.k < 7) return null;
  for (let q = 0; q < SCAN.length; q++) {
    const t = SCAN[q], x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, P = prof[q]; let mx = 0;
    for (let j = 0; j < SN; j++) { const o = (j / (SN - 1) * 2 - 1) * SR * w, i = pixel(pr, x + side[0] * o, y + side[1] * o); if (i < 0) return null; for (let c = 0; c < 3; c++) line[j * 3 + c] = pr.data[i + c]; }
    for (let j = 0; j < SN; j++) { let g = 0; if (j > 1 && j < SN - 2) for (let c = 0; c < 3; c++) g += Math.abs(line[(j + 1) * 3 + c] + line[(j + 2) * 3 + c] - line[(j - 1) * 3 + c] - line[(j - 2) * 3 + c]); P[j] = g; mx = Math.max(mx, g); }
    const n = Math.max(60, mx * .7); for (let j = 0; j < SN; j++) P[j] = Math.min(1, P[j] / n);
  }
  const at = (q, o) => { const j = Math.round((o / SR + 1) / 2 * (SN - 1)); return j < 0 || j >= SN ? 0 : prof[q][j]; };
  let best = -9, out = null, sum = 0, cnt = 0;
  for (let s0 = -.35; s0 < .36; s0 += .05) for (let s1 = Math.max(-.35, s0 - .2); s1 < Math.min(.36, s0 + .21); s1 += .05) for (let h = half - .12; h < half + .13; h += .04) {
    let v = 0; for (let q = 0; q < SCAN.length; q++) { const s = s0 + (s1 - s0) * SCAN[q], e = h * (1 - .1 * SCAN[q]); v += Math.sqrt(at(q, s + e) * at(q, s - e)); }
    v = v / SCAN.length; sum += v; cnt++; v -= .5 * (s0 * s0 + s1 * s1) + .8 * (s1 - s0) ** 2 + 2 * (h - half) ** 2;
    if (v > best) { best = v; out = { s0, s1, w: 1 + .7 * (h / half - 1) }; }
  }
  return best > .32 && best - sum / cnt > .16 ? out : null;
}

// 손끝이 끝나는 자리. 여기서 손톱 길이만큼 거슬러 올라가면 큐티클이다
function fitEnd(pr, a, b, side, w) {
  const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / n, (b[1] - a[1]) / n], N = 26, g = new Float32Array(N), at = (q, o) => pixel(pr, b[0] + u[0] * o + side[0] * q * w, b[1] + u[1] * o + side[1] * q * w);
  if (w * pr.k < 7) return null;
  for (const q of [-.24, -.12, 0, .12, .24]) for (let j = 0; j < N; j++) {
    const o = (.1 + j * .036) * w, i = at(q, o + .06 * w), k = at(q, o - .06 * w); if (i < 0 || k < 0) return null;
    let v = 0; for (let c = 0; c < 3; c++) v += Math.abs(pr.data[i + c] - pr.data[k + c]); g[j] += Math.min(1, v / 110) / 5;
  }
  let best = 0, e = 0, sum = 0; for (let j = 1; j < N - 1; j++) { const x = .1 + j * .036, raw = (g[j - 1] + g[j] + g[j + 1]) / 3, v = raw - 1.2 * (x - .45) ** 2; sum += raw; if (v > best) { best = v; e = x; } }
  return best > .4 && best > sum / N * 1.6 ? Math.max(.2, Math.min(.72, e)) : null;
}
