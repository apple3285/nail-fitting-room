// 손이 멈춰 있을 때 네일도 멈추게 한다.
// 손 인식은 멈춘 손에서도 매 화면 조금씩 다른 자리를 내놓는다. 그래서 손끝 둘레의 픽셀이 실제로 움직였는지 보고,
// 멈춰 있으면 네일을 고정하고, 손이 살짝 떨리면 픽셀이 움직인 만큼만 옮긴다. 크게 움직이면 바로 풀고 손 인식을 따라간다
const HOLD = { calm: 3, still: .6, crisp: .15, lost: .5, far: .5, near: .03, off: .2 };
const PR = 11, PN = PR * 2 + 1;

// (x, y) 둘레 반지름 r 픽셀을 23×23 회색 조각으로 뜬다. m 은 평균 밝기, e 는 명암의 크기
function patchAt(pr, x, y, r) {
  const g = new Float32Array(PN * PN), s = r / PR * pr.k, row = pr.W * 4, d = pr.data, L = o => .3 * d[o] + .59 * d[o + 1] + .11 * d[o + 2]; let m = 0, e = 0; x *= pr.k; y *= pr.k;
  if (!(x - PR * s >= 0 && y - PR * s >= 0 && x + PR * s < pr.W - 1 && y + PR * s < pr.H - 1)) return null;
  for (let j = 0; j < PN; j++) for (let i = 0; i < PN; i++) { const X = x + (i - PR) * s, Y = y + (j - PR) * s, a = Math.floor(X), b = Math.floor(Y), u = X - a, v = Y - b, o = b * row + a * 4; m += g[j * PN + i] = (L(o) * (1 - u) + L(o + 4) * u) * (1 - v) + (L(o + row) * (1 - u) + L(o + row + 4) * u) * v; }
  m /= PN * PN; for (const v of g) e += (v - m) ** 2; g.m = m; g.e = Math.sqrt(e / PN / PN); return g;
}
// 조각 T 가 원래 자리(x, y)에서 얼마나 옮겨 갔는지 찾는다(Lucas-Kanade). 밝기와 대비는 맞춘 뒤 비교해서 조명이 깜빡여도 움직임으로 보지 않는다
function shiftOf(T, pr, x, y, r, from) {
  const st = r / PR; let [dx, dy] = from, xx = 0, yy = 0, xy = 0;
  for (let j = 1; j < PN - 1; j++) for (let i = 1; i < PN - 1; i++) { const o = j * PN + i, gx = (T[o + 1] - T[o - 1]) / 2, gy = (T[o + PN] - T[o - PN]) / 2; xx += gx * gx; yy += gy * gy; xy += gx * gy; }
  const D = xx * yy - xy * xy; if (T.e < 2 || D < 1e-3 * (xx + yy) ** 2) return null; // 무늬가 없거나 한 방향 줄무늬뿐이면 움직임을 알 수 없다
  for (let t = 0; t < 6; t++) {
    const G = patchAt(pr, x + dx, y + dy, r); if (!G) return null; const a = T.e / (G.e || 1); let bx = 0, by = 0, e = 0;
    for (let j = 1; j < PN - 1; j++) for (let i = 1; i < PN - 1; i++) { const o = j * PN + i, q = T[o] - T.m - (G[o] - G.m) * a; bx += (T[o + 1] - T[o - 1]) / 2 * q; by += (T[o + PN] - T[o - PN]) / 2 * q; e += q * q; }
    const ux = (yy * bx - xy * by) / D * st, uy = (xx * by - xy * bx) / D * st; dx += ux; dy += uy; if (Math.hypot(ux, uy) < .02 || t === 5) return Math.sqrt(e) / PN / T.e < HOLD.lost ? [dx, dy] : null;
  }
}

// 네일 하나를 그리는 데 쓰는 값 전부. caps 는 다른 네일을 가리는 이 손가락의 기둥이다
const POSE = ['at', 'tip', 'f', 'l', 'd', 'w', 'wide', 'real', 'base', 'face', 'near', 'shade'];
const poseOf = (N, caps) => ({ ...Object.fromEntries(POSE.map(k => [k, Array.isArray(N[k]) ? [...N[k]] : N[k]])), caps: caps.flatMap(c => [...c.a, ...c.b, c.r]) });
const mapPose = (a, b, fn) => { const o = {}; for (const k in b) o[k] = a[k] === undefined || b[k] === undefined ? b[k] : Array.isArray(b[k]) ? b[k].map((v, i) => fn(a[k][i], v)) : fn(a[k], b[k]); return o; };
const toward = (a, b, k) => mapPose(a, b, (x, y) => x + k * (y - x));
const slide = (p, d) => ({ ...p, at: p.at && [p.at[0] + d[0], p.at[1] + d[1]], tip: [p.tip[0] + d[0], p.tip[1] + d[1], p.tip[2]], caps: p.caps.map((v, i) => v + (i % 7 === 0 || i % 7 === 3 ? d[0] : i % 7 === 1 || i % 7 === 4 ? d[1] : 0)) });
// 두 자세가 얼마나 다른지. 자리는 손톱 너비에 대한 비율, 크기와 밝기는 서로에 대한 비율이다
const poseGap = (a, b) => { const far = k => a[k] && b[k] ? Math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1]) : 0, off = k => a[k] && b[k] ? Math.abs(a[k] / b[k] - 1) : 0; return !a.at !== !b.at ? 9 : Math.max(far('tip') / b.w, far('at') / b.w, 1.5 * far('f'), off('wide'), off('real'), off('near')); };
function applyPose(N, caps, p) { for (const k of POSE) N[k] = p[k]; caps.forEach((c, i) => { const v = p.caps.slice(i * 7, i * 7 + 7); c.a = v.slice(0, 3); c.b = v.slice(3, 6); c.r = v[6]; }); }

// 화면마다 한 번 부른다. 모든 네일이 고정되어 있으면 true
function steadyNails(hands, pr) {
  const t = performance.now(); let all = hands.length > 0;
  // 느린 휴대폰은 한 화면에 0.4초가 넘기도 한다. 손을 놓친 것과 헷갈려 풀지 않도록 넉넉히 기다린다
  for (const h of hands) for (const N of h.nails) {
    const m = h.mem[N.i], caps = h.caps.filter(c => c.i === N.i), now = poseOf(N, caps); let s = m.steady; if (!s || t - s.t > 1500) s = m.steady = { calm: 0 }; s.t = t;
    if (s.hold && !holdOn(s, now, pr)) { s.hold = null; s.calm = 0; }
    if (!s.hold) {
      if (s.lag) s.lag = s.k > .1 ? (s.k *= .6, s.lag) : null;
      s.show = s.lag ? mapPose(s.lag, now, (a, b) => b + s.k * a) : now;
      const d = s.near && shiftOf(s.near, pr, s.x, s.y, s.r, [0, 0]); s.calm = d && Math.hypot(...d) < Math.max(HOLD.still, .02 * N.w) ? s.calm + 1 : 0;
      [s.x, s.y] = now.tip; s.r = Math.max(8, N.w * 1.1); s.near = patchAt(pr, s.x, s.y, s.r);
      if (s.calm >= HOLD.calm && s.near) Object.assign(s, { hold: s.show, off: [0, 0], n: 0, fix: false, lag: null });
    }
    s.now = now; applyPose(N, caps, s.show); N.held = !!s.hold; all &&= N.held;
  }
  return all;
}
// 고정한 네일을 픽셀이 움직인 만큼 옮긴다. 더는 고정할 수 없으면 false
function holdOn(s, now, pr) {
  const d = shiftOf(s.near, pr, s.x, s.y, s.r, s.off);
  // 풀리는 순간 튀지 않게, 보이던 자리와 인식한 자리의 차이를 기억했다가 몇 화면에 걸쳐 없앤다
  if (!d || Math.hypot(...d) > HOLD.far * now.w) { s.lag = mapPose(s.now, s.show, (a, b) => b - a); s.k = 1; return false; }
  const g = Math.hypot(d[0] - s.off[0], d[1] - s.off[1]), slack = HOLD.crisp / pr.k; if (g > slack) s.off = s.off.map((v, j) => v + (d[j] - v) * (1 - slack / g)); // 픽셀 노이즈만큼은 무시한다
  // 손이 한 화면 만에 손가락 하나만큼 옮겨 가면 옆 손가락을 제자리로 착각한다. 보이는 자리가 인식한 자리에서 너무 멀면 그냥 푼다
  if (Math.hypot(s.hold.tip[0] + s.off[0] - now.tip[0], s.hold.tip[1] + s.off[1] - now.tip[1]) > HOLD.far * now.w) return false;
  // 왼손과 오른손을 잘못 읽은 채 고정했으면 손톱이 반대쪽을 향해 안 보인다
  s.flip = now.face * s.hold.face < 0 ? (s.flip || 0) + 1 : 0; if (s.flip > 2) return s.flip = 0, false;
  // 멈춘 직후에는 인식이 아직 제자리를 찾는 중이라, 0.5초쯤 모은 평균으로 한 번만 부드럽게 바로잡는다. 그 뒤에는 평균과 많이 벗어났을 때만 고친다
  const want = slide(now, [-s.off[0], -s.off[1]]); s.n++; s.sum = s.n < 4 ? want : toward(s.sum, want, 1 / Math.min(30, s.n - 2));
  const gap = poseGap(s.sum, s.hold); if (s.n === 12 && gap > HOLD.near || s.n > 12 && gap > HOLD.off) s.fix = true;
  if (s.fix) { s.hold = toward(s.hold, s.sum, .25); if (poseGap(s.sum, s.hold) < .02) s.fix = false; }
  s.show = slide(s.hold, s.off); return true;
}

// 네일이 멈춰 있는 동안에는 조명과 흐림의 작은 오르내림도 무시한다. 네일 가장자리와 광택이 떨려 보이지 않게 하기 위해서다.
// 값은 한 화면에 조금씩만 바뀌므로(조명은 차이의 8%, 흐림은 절반) 한 번에 바뀐 양이 이만큼 되어야 진짜 변화로 보고, 한번 바뀌기 시작하면 거의 다 따라간 뒤에 멈춘다
const CALM = { L: .012, col: .004, lo: .002, exp: .004, sx: .25, sy: .25 }, changing = {};
function calmScene(E, was) {
  for (const k in CALM) {
    const a = [E[k]].flat(), b = [was[k]].flat(), least = CALM[k] * (k === 'exp' ? was.exp : 1) * (changing[k] ? .2 : 1);
    if (!(changing[k] = a.some((v, i) => Math.abs(v - b[i]) >= least))) E[k] = was[k];
  }
}
