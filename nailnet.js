// 손톱 자체를 찾는 작은 신경망(기기 안에서만 실행). 손끝 주변 64×64 조각을 받아 32×32 손톱 지도를 낸다.
// 학습 자료: vpapenko/nails-segmentation-dataset (CC0). 학습 방법과 정확도는 tools/nailnet 참고
const NET_FILE = 'nailnet.bin?v=2', NP = 64, NM = 32, NSPAN = 3; // 조각 한 변 = 손톱 너비의 3배
let nailNet = null, netJob = null;
const loadNailNet = () => netJob ||= fetchNailNet().catch(e => { netJob = null; throw e; }); // 여러 번 불러도 한 번만 받는다
async function fetchNailNet() {
  const r = await realFetch(LIB + NET_FILE); if (!r.ok) throw new Error('nailnet ' + r.status);
  const buf = await r.arrayBuffer(); let o = 0;
  const take = n => { const s = new Float32Array(buf, o, 1)[0], q = new Int16Array(buf, o + 4, n), f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = q[i] * s; o += 4 + n * 2 + (n % 2 ? 2 : 0); return f; };
  const conv = (a, b, k, g = 1) => ({ w: take(a / g * b * k * k), b: take(b) }), ds = (a, b, s = 1) => ({ a, b2: b, s, d: conv(a, a, 3, a), p: conv(a, b, 1) });
  const N = { i: conv(3, 16, 3), a: ds(16, 24), b: [ds(24, 48, 2), ds(48, 48)], c: [ds(48, 96, 2), ds(96, 96), ds(96, 96)], e: [ds(96, 128, 2), ds(128, 128), ds(128, 96)], u1: ds(96, 48), u2: ds(48, 24), u3: ds(24, 24) };
  N.l1 = conv(48, 48, 1); N.o = conv(24, 1, 1); if (o !== buf.byteLength) throw new Error('nailnet 크기가 다름');
  return nailNet = N;
}
// x: 채널별로 이어 붙인 S×S 배열
function conv1(x, c, S, A, B) { const n = S * S, y = new Float32Array(B * n); for (let b = 0; b < B; b++) { const o = b * n; for (let i = 0; i < n; i++) y[o + i] = c.b[b]; for (let a = 0; a < A; a++) { const w = c.w[b * A + a], p = a * n; for (let i = 0; i < n; i++) y[o + i] += w * x[p + i]; } } return y; }
function pad1(x, S, a) { const T = S + 2, p = new Float32Array(T * T); for (let i = 0; i < S; i++) p.set(x.subarray(a * S * S + i * S, a * S * S + i * S + S), (i + 1) * T + 1); return p; }
function conv3(x, c, S, A, s, B) { // B 가 없으면 채널별(depthwise)
  const T = S + 2, O = S / s, n = O * O, out = B || A, y = new Float32Array(out * n);
  for (let b = 0; b < out; b++) for (let i = 0; i < n; i++) y[b * n + i] = c.b[b];
  for (let a = 0; a < A; a++) { const p = pad1(x, S, a);
    for (let b = B ? 0 : a; b < (B || a + 1); b++) { const w = c.w, k = B ? (b * A + a) * 9 : a * 9, w0 = w[k], w1 = w[k + 1], w2 = w[k + 2], w3 = w[k + 3], w4 = w[k + 4], w5 = w[k + 5], w6 = w[k + 6], w7 = w[k + 7], w8 = w[k + 8];
      for (let r = 0; r < O; r++) for (let q = 0; q < O; q++) { const j = r * s * T + q * s; y[b * n + r * O + q] += w0 * p[j] + w1 * p[j + 1] + w2 * p[j + 2] + w3 * p[j + T] + w4 * p[j + T + 1] + w5 * p[j + T + 2] + w6 * p[j + 2 * T] + w7 * p[j + 2 * T + 1] + w8 * p[j + 2 * T + 2]; } } }
  return y;
}
const relu = x => { for (let i = 0; i < x.length; i++) if (x[i] < 0) x[i] = 0; return x; };
const runDS = (x, m, S) => relu(conv1(relu(conv3(x, m.d, S, m.a, m.s)), m.p, S / m.s, m.a, m.b2));
const upAdd = (x, y, S, C) => { const T = S * 2, o = new Float32Array(y.length); for (let c = 0; c < C; c++) for (let r = 0; r < T; r++) for (let q = 0; q < T; q++) { const j = c * T * T + r * T + q; o[j] = y[j] + x[c * S * S + (r >> 1) * S + (q >> 1)]; } return o; };
function runNet(N, x) {
  const a = runDS(relu(conv3(x, N.i, 64, 3, 2, 16)), N.a, 32), b = runDS(runDS(a, N.b[0], 32), N.b[1], 16), c = runDS(runDS(runDS(b, N.c[0], 16), N.c[1], 8), N.c[2], 8), e = runDS(runDS(runDS(c, N.e[0], 8), N.e[1], 4), N.e[2], 4);
  const f = runDS(upAdd(e, c, 4, 96), N.u1, 8), g = runDS(upAdd(f, conv1(b, N.l1, 16, 48, 48), 8, 48), N.u2, 16), h = runDS(upAdd(g, a, 16, 24), N.u3, 32), y = conv1(h, N.o, 32, 24, 1);
  for (let i = 0; i < y.length; i++) y[i] = 1 / (1 + Math.exp(-y[i])); return y;
}

// 화면에서 손톱 하나를 재는 부분. c 중심, u 손끝 방향, W 손톱 너비(모두 화면 픽셀)
const npC = document.createElement('canvas'); npC.width = npC.height = NP; const npx = npC.getContext('2d', { willReadFrequently: true }), nin = new Float32Array(3 * NP * NP);
function nailPatch(src, c, u, span) {
  const s = NP / span, v = [-u[1], u[0]]; npx.setTransform(1, 0, 0, 1, 0, 0); npx.fillStyle = '#777'; npx.fillRect(0, 0, NP, NP); npx.imageSmoothingQuality = 'high';
  npx.setTransform(v[0] * s, -u[0] * s, v[1] * s, -u[1] * s, NP / 2 - (c[0] * v[0] + c[1] * v[1]) * s, NP / 2 + (c[0] * u[0] + c[1] * u[1]) * s); npx.drawImage(src, 0, 0);
  const d = npx.getImageData(0, 0, NP, NP).data, n = NP * NP; for (let i = 0; i < n; i++) { nin[i] = d[i * 4] / 255; nin[n + i] = d[i * 4 + 1] / 255; nin[2 * n + i] = d[i * 4 + 2] / 255; } return d;
}
// 가운데에서 가장 가까운 덩어리만 남긴다
function centerBlob(p) {
  const id = new Int16Array(NM * NM), st = []; let best = null, k = 0;
  for (let s = 0; s < id.length; s++) { if (id[s] || p[s] <= .5) continue; k++; st.push(s); id[s] = k; let n = 0, sx = 0, sy = 0, sp = 0;
    while (st.length) { const o = st.pop(), x = o % NM, y = o / NM | 0; n++; sx += x; sy += y; sp += p[o]; for (const [q, ok] of [[o - 1, x > 0], [o + 1, x < NM - 1], [o - NM, y > 0], [o + NM, y < NM - 1]]) if (ok && !id[q] && p[q] > .5) { id[q] = k; st.push(q); } }
    const d = Math.hypot(sx / n - 15.5, sy / n - 15.5) - .15 * Math.sqrt(n); if (n >= 15 && (!best || d < best.d)) best = { d, k, n, x: (sx / n + .5) / NM - .5, y: (sy / n + .5) / NM - .5, conf: sp / n }; }
  if (best) best.on = i => id[i] === best.k; return best;
}
function measureNail(net, src, c, u, W, passes) {
  let out = null;
  for (let t = 0; t < passes; t++) {
    const span = W * NSPAN, v = [-u[1], u[0]], px = nailPatch(src, c, u, span), p = runNet(net, nin), b = centerBlob(p); if (!b || b.conf < .72 || b.n < 40 || b.n > 460) return null;
    let xx = 0, yy = 0, xy = 0; const xs = [], ys = []; for (let i = 0; i < p.length; i++) if (b.on(i)) { const x = (i % NM + .5) / NM - .5 - b.x, y = ((i / NM | 0) + .5) / NM - .5 - b.y; xx += x * x; yy += y * y; xy += x * y; xs.push(x); ys.push(y); }
    // 손가락 방향으로 길쭉할 때만 기운 정도를 믿는다. 짧고 넓은 손톱은 긴 축이 가로라서 그대로 쓰면 옆으로 돌아간다
    const th = .5 * Math.atan2(-2 * xy, yy - xx), el = Math.sqrt(yy / Math.max(1e-9, xx)), a = Math.max(-.45, Math.min(.45, th)) * Math.max(0, Math.min(1, (el - 1.1) / .3)), ca = Math.cos(a), sa = Math.sin(a);
    const q = (arr, f) => { arr.sort((m, n) => m - n); return arr[Math.round((arr.length - 1) * f)]; }, X = xs.map((x, i) => x * ca + ys[i] * sa), Y = xs.map((x, i) => x * sa - ys[i] * ca), x0 = q(X, .02), x1 = q(X, .98), y0 = q(Y, .01), y1 = q(Y, .99);
    const u2 = [u[0] * ca + v[0] * sa, u[1] * ca + v[1] * sa], v2 = [-u2[1], u2[0]], C = [c[0] + (v[0] * b.x - u[0] * b.y) * span, c[1] + (v[1] * b.x - u[1] * b.y) * span], w = (x1 - x0 + 1 / NM) * span, mx = (x0 + x1) / 2 * span, lo = (y0 - .5 / NM) * span, hi = (y1 + .5 / NM) * span;
    out = { root: [C[0] + v2[0] * mx + u2[0] * lo, C[1] + v2[1] * mx + u2[1] * lo], u: u2, w, len: hi - lo, conf: b.conf, px, map: p, on: b.on, span, c, u0: u };
    if (t < passes - 1) { c = C; u = u2; W = Math.max(W * .5, Math.min(W * 1.8, w)); }
  }
  return out;
}

// 관절로 짐작한 자리(N)와 실제 손톱의 차이를 손가락마다 기억해 두고, 매 화면에서는 한 손가락씩만 다시 잰다
// 손가락마다 여섯 번쯤 재어 자리를 잡은 뒤에는 세 화면에 한 번만 재서 휴대폰의 부담과 떨림을 줄인다
// 한 번 재는 데 40ms 넘게 걸리는 기기에서는 자리를 잡는 동안에도 세 화면에 한 번만 잰다
let nnTurn = 0, nnTick = 0, nnCost = 0;
function guess(N) { const L = Math.hypot(N.f[0], N.f[1]) || 1; return { u: [N.f[0] / L, N.f[1] / L], L, o: [0, 1].map(j => N.tip[j] + N.f[j] * N.base * N.w + N.d[j] * .46 * N.w) }; }
function refineNails(net, src, hands, still) {
  const all = hands.flatMap(h => h.nails.map(N => ({ N, m: h.mem[N.i], g: guess(N) }))), can = all.filter(e => e.g.L > .45 && e.N.face > .1 && e.N.w > 7);
  can.sort((a, b) => (a.m.netAt || 0) - (b.m.netAt || 0));
  const calm = can.every(e => e.m.nn >= 6 || e.m.miss > 4), go = still || (!calm && nnCost < 40) || ++nnTick % 3 === 0;
  for (const e of still ? can : go ? can.slice(0, 1) : []) {
    const { N, m, g } = e, v = [-g.u[1], g.u[0]], old = m.net, W = N.w; m.netAt = ++nnTurn;
    const at = old ? [0, 1].map(j => g.o[j] + g.u[j] * old.r * W + v[j] * old.s * W) : g.o, u = old ? turn(g.u, old.a) : g.u, w0 = W * (old?.k || 1), half = (old ? old.len : 1.2) * W / 2;
    const passes = still || (!old && !m.miss) ? 2 : 1, t0 = performance.now(), r = measureNail(net, src, [at[0] + u[0] * half, at[1] + u[1] * half], u, w0, passes), d = r && [r.root[0] - g.o[0], r.root[1] - g.o[1]]; nnCost += .3 * ((performance.now() - t0) / passes - nnCost);
    const x = r && { r: (d[0] * g.u[0] + d[1] * g.u[1]) / W, s: (d[0] * v[0] + d[1] * v[1]) / W, k: r.w / W, a: Math.atan2(g.u[0] * r.u[1] - g.u[1] * r.u[0], g.u[0] * r.u[0] + g.u[1] * r.u[1]), len: r.len / W };
    if (!x || Math.abs(x.r) > 1 || Math.abs(x.s) > .75 || Math.abs(x.a) > .5 || x.k < .4 || x.k > 1.7 || x.len < .45 || x.len > 3.4) { m.miss = (m.miss || 0) + 1; if (m.miss > 4) m.nn = 0; continue; }
    m.miss = 0; m.nn = (m.nn || 0) + 1; if (!old) m.net = x; else for (const q in x) old[q] += (m.nn < 6 ? .4 : .2) * (x[q] - old[q]);
    keep(m.ws ||= [], r.w / N.unit); keep(m.ls ||= [], r.len / r.w / Math.max(.55, g.L));
    if (!m.steady?.hold || !(m.look?.n > 9)) m.look = readNailLight(r, m.look); // 네일이 멈춰 있으면 비친 빛도 그대로 둔다
  }
  for (const { N, m, g } of all) { if (!m.net) continue; N.raw = { ...N }; const q = m.net; if (m.miss > 4) for (const j of ['r', 's', 'a']) q[j] *= .9; // 거듭 놓치면 관절로 짐작한 자리로 천천히 돌아간다
    // 손톱 너비는 손 크기에 대한 비율이 거의 일정하다. 비율만 천천히 고쳐서 한 번의 잘못 잰 값이나 관절의 떨림으로 크기가 바뀌지 않게 한다
    m.k = settle(m, 'k', mid(m.ws), still); m.ratio = settle(m, 'ratio', mid(m.ls, .7), still, .12); m.z = still || m.z === undefined ? N.f[2] : m.z + .08 * (N.f[2] - m.z);
    const lean = Math.sqrt(1 - m.z ** 2), wide = m.k * N.unit, v = [-g.u[1], g.u[0]], R = a => { const t = turn(a, q.a); return [t[0], t[1], a[2]]; };
    // 깊이 값이 떨리면 손톱이 길어졌다 짧아졌다 하므로 앞뒤 기울기도 천천히 바꾼다
    N.f = [g.u[0] * lean, g.u[1] * lean, m.z];
    N.at = [0, 1].map(j => g.o[j] + g.u[j] * q.r * N.w + v[j] * q.s * N.w); N.f = R(N.f); N.l = R(N.l); N.d = R(N.d);
    // 보이는 폭을 직접 쟀으니 손톱은 거의 정면으로 세운다. 관절로 짐작한 옆 돌림을 그대로 쓰면 엄지가 반쪽만 그려진다
    const sg = -g.u[1] * N.l[0] + g.u[0] * N.l[1] < 0 ? -1 : 1, z = Math.max(-.32, Math.min(.32, N.l[2])), e = turn([v[0] * sg, v[1] * sg], q.a), c = Math.sqrt(1 - z * z), D = V.cross(N.f, [e[0] * c, e[1] * c, z]); N.l = [e[0] * c, e[1] * c, z]; N.d = V.mul(V.norm(D), D[2] > 0 ? -1 : 1); const lw = c; N.real = m.ratio * wide; N.wide = wide / lw; N.look = m.look; }
}
const keep = (a, v) => { a.push(v); if (a.length > 15) a.shift(); }, mid = (a, q = .5) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * q + .5)];
// 목표와 많이(너비 5%, 길이 12%) 벌어졌을 때만 움직이기 시작해 1% 안으로 들어오면 멈춘다
function settle(m, key, to, now, far = .05) { const v = m[key]; if (!v || now) return to; const gap = Math.abs(to / v - 1), on = key + 'On'; m[on] = gap > (m[on] ? .01 : far); return m[on] ? v + .12 * (to - v) : v; }
const turn = (a, t) => [a[0] * Math.cos(t) - a[1] * Math.sin(t), a[0] * Math.sin(t) + a[1] * Math.cos(t)];

// 실제 손톱에 비친 빛을 읽는다. 픽셀을 그대로 옮기면 손톱 끝의 흰 선이나 이미 바른 네일 무늬까지 얼룩으로 묻어나서,
// 완만한 곡면(이차식)으로 맞춘 큰 명암만 쓴다. 곡면에 잘 맞지 않을수록(무늬가 많을수록) 약하게 쓴다
function readNailLight(r, old) {
  const d = [r.root[0] - r.c[0], r.root[1] - r.c[1]], w = r.w / r.span, rx = (d[1] * r.u0[0] - d[0] * r.u0[1]) / r.span + .5, ry = .5 - (d[0] * r.u0[0] + d[1] * r.u0[1]) / r.span, len = r.len / r.w;
  const base = (x, y) => [1, x, y, x * x, x * y, y * y], A = Array.from({ length: 6 }, (_, i) => { const q = new Float64Array(7); q[i] = .5; return q; }), pts = []; let sum = 0;
  for (let y = 0; y < NM; y++) for (let x = 0; x < NM; x++) { const k = y * NM + x; if (!r.on(k)) continue; let L = 0; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const o = ((y * 2 + j) * NP + x * 2 + i) * 4; L += (.3 * r.px[o] + .59 * r.px[o + 1] + .11 * r.px[o + 2]) / 4; } pts.push([base(((x + .5) / NM - rx) / w, (ry - (y + .5) / NM) / w - len / 2), L]); sum += L; }
  const mean = sum / pts.length || 1; A[0][6] = .5; for (const [b, L] of pts) for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) A[i][j] += b[i] * b[j]; A[i][6] += b[i] * L / mean; }
  for (let i = 0; i < 6; i++) { for (let j = i + 1; j < 6; j++) { const f = A[j][i] / A[i][i]; for (let k = i; k < 7; k++) A[j][k] -= f * A[i][k]; } } const q = new Array(6); for (let i = 5; i >= 0; i--) { let v = A[i][6]; for (let j = i + 1; j < 6; j++) v -= A[i][j] * q[j]; q[i] = v / A[i][i]; }
  const at = (x, y) => { const b = base(x, y); let v = 0; for (let i = 0; i < 6; i++) v += b[i] * q[i]; return v; }; let e = 0; for (const [b, L] of pts) { let v = 0; for (let i = 0; i < 6; i++) v += b[i] * q[i]; e += (v - L / mean) ** 2; }
  const trust = Math.max(0, Math.min(1, 1.5 - Math.sqrt(e / pts.length) / .08)), o = old || { mul: new Float32Array(LW * LH).fill(1), n: 0 }, k = o.n++ ? .3 : 1; o.len = len;
  for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) { const m = 1 + trust * (Math.max(.72, Math.min(1.16, at(((i + .5) / LW - .5) * .9, ((j + .5) / LH - .5) * len * .9))) - 1), z = j * LW + i; o.mul[z] += k * (m - o.mul[z]); }
  return o;
}
const LW = 8, LH = 12;
