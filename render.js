// 손톱을 휜 곡면으로 세우고 빛을 계산해 화면에 얹는다.
// 순서: 디자인 타일 → 빛(곡면 음영·광택) → 원통 곡면으로 휘기 → 두께·그림자 → 화면
const mkc = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const litC = mkc(TW, 400), lit = litC.getContext('2d'), rimC = mkc(TW, 400), rim = rimC.getContext('2d'), layC = mkc(64, 64), lay = layC.getContext('2d'), outC = mkc(64, 64), out = outC.getContext('2d');
const BEND = .98, STRIPS = 12, ROWS = 3; // BEND: 손톱이 좌우로 휜 각도(라디안)
const LIGHT = { L: [-.42, -.62, -.66], col: [1, 1, 1], lo: [0, 0, 0], fog: 0, exp: 1, q: 1, grain: 0 };
const c01 = x => Math.max(0, Math.min(1, x));

// 1) 디자인 위에 빛을 입힌다. 타일은 밑의 손톱 색까지 칠해 불투명하게 만든다
function lightTile(N, spec, shape, len, matte, plate, E) {
  const t = nailTile(spec, shape, len, matte, N.tilt ?? N.l[2] * 1.1 + N.f[2] * .35, N.i, true), w = TW, h = t.height;
  if (litC.height !== h) litC.height = rimC.height = h; else { lit.clearRect(0, 0, w, h); rim.clearRect(0, 0, w, h); }
  lit.globalCompositeOperation = 'source-over'; lit.fillStyle = `rgb(${plate.join()})`; nailPath(lit, w, h, shape); lit.fill();
  lit.globalCompositeOperation = 'source-atop'; lit.drawImage(t, 0, 0);
  // 곡면 음영: 각 위치의 법선과 빛 방향으로 계산
  const g = lit.createLinearGradient(0, 0, w, 0), hot = lit.createLinearGradient(0, 0, w, 0), sh = N.shade || 0;
  for (let i = 0; i <= 10; i++) {
    const u = i / 5 - 1, a = Math.asin(u * Math.sin(BEND)), n = V.add(V.mul(N.d, Math.cos(a)), N.l, Math.sin(a)), df = (.68 + .42 * Math.max(0, V.dot(n, E.L))) * (1 + sh * u) * (N.near || 1) * (1 - .3 * Math.pow(Math.abs(u), 6));
    const m = x => Math.round(255 * c01(1 - (1 - df) * x)); g.addColorStop(i / 10, `rgb(${m(.74)},${m(1)},${m(.98)})`); // 그늘은 회색이 아니라 살빛이 비친 색
    hot.addColorStop(i / 10, `rgba(255,255,255,${c01((df - 1) * .8)})`);
  }
  lit.globalCompositeOperation = 'destination-over'; lit.fillStyle = mix(spec.a, '#1a0508', .2); lit.fillRect(0, 0, w, h);
  lit.globalCompositeOperation = 'multiply'; lit.fillStyle = g; lit.fillRect(0, 0, w, h);
  // multiply 는 모양 바깥도 칠하므로 다시 모양대로 자른다
  lit.globalCompositeOperation = 'destination-in'; lit.fillStyle = '#000'; nailPath(lit, w, h, shape); lit.fill();
  lit.globalCompositeOperation = 'source-atop'; lit.fillStyle = hot; lit.fillRect(0, 0, w, h);
  const real = E.real && N.look; if (real) realLight(real, N, w, h);
  // 피부와 맞닿는 뿌리와 옆선의 그늘
  let G = lit.createLinearGradient(0, 0, 0, w * .32); G.addColorStop(0, 'rgba(80,24,20,.17)'); G.addColorStop(1, 'rgba(50,12,14,0)'); lit.fillStyle = G; lit.fillRect(0, 0, w, w * .32);
  // 광택: 빛이 눈으로 튀어 오는 자리에만 생긴다
  const H = V.norm(V.add(E.L, [0, 0, -1])), hu = Math.atan2(V.dot(H, N.l), V.dot(H, N.d)), x = w * (.5 + Math.sin(hu) / Math.sin(BEND) / 2), y = Math.min(h * .72, w * (.62 + V.dot(H, N.f) * .7)), on = c01(1.6 - Math.abs(hu) / BEND) * c01(V.dot(H, N.d) * 1.5);
  if (on > 0) {
    const blob = (rx, ry, al, core) => { lit.save(); lit.translate(x, y); lit.scale(rx, ry); const q = lit.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(255,255,255,${al * on})`); q.addColorStop(core, `rgba(255,255,255,${al * on * .75})`); q.addColorStop(1, 'rgba(255,255,255,0)'); lit.fillStyle = q; lit.fillRect(-1, -1, 2, 2); lit.restore(); };
    if (matte) blob(w * .55, w * .9, .13, .3); else { const k = real ? .8 : 1; blob(w * .34, w * .85, .2 * k, .2); blob(w * .085, w * .4, .8 * k, .45); }
  }
  // 두께면과 그림자에 쓰는 어두운 실루엣
  rim.globalCompositeOperation = 'source-over'; rim.drawImage(litC, 0, 0); rim.globalCompositeOperation = 'source-atop'; rim.fillStyle = 'rgba(22,6,10,.42)'; rim.fillRect(0, 0, w, h);
  return h;
}

// 실제 손톱에서 읽은 큰 명암을 디자인 위에 옮긴다. 손톱보다 길게 뻗은 부분은 끝의 밝기를 이어 간다
const relC = mkc(8, 12), rel = relC.getContext('2d'), relD = rel.createImageData(8, 12);
function realLight(q, N, w, h) {
  for (let i = 0; i < 96; i++) { const m = q.mul[i], o = i * 4; relD.data[o] = relD.data[o + 1] = relD.data[o + 2] = m < 1 ? 28 : 255; relD.data[o + 3] = m < 1 ? 255 * (1 - m) * .9 : 255 * (m - 1) * 1.1; } rel.putImageData(relD, 0, 0);
  const flip = -N.f[1] * N.l[0] + N.f[0] * N.l[1] < 0 ? -1 : 1, H = Math.min(h, q.len * w); lit.save(); lit.globalCompositeOperation = 'source-atop'; lit.imageSmoothingEnabled = true; lit.imageSmoothingQuality = 'high'; lit.translate(w / 2, 0); lit.scale(flip, 1);
  lit.drawImage(relC, .5, .5, 7, 11, -w / 2, 0, w, H); if (h > H) lit.drawImage(relC, .5, 11.4, 7, .1, -w / 2, H, w, h - H); lit.restore();
}

// 2) 타일을 원통 곡면 위의 작은 조각들로 나눠 그린다
function wrap(c, src, h, N, W, O, off, front, q) {
  const R = W / 2 / Math.sin(BEND), k = W / TW, lap = 1.8 / (k * q), long = h * k, sag = Math.max(0, long / W - 1.1) * .07;
  const at = (a, y) => { const s = Math.sin(a) * R, d = (Math.cos(a) - 1) * R - off - sag * W * (y / long) ** 2; return [O[0] + N.f[0] * y + N.l[0] * s + N.d[0] * d, O[1] + N.f[1] * y + N.l[1] * s + N.d[1] * d]; };
  for (let i = 0; i < STRIPS; i++) {
    const u0 = i / STRIPS * 2 - 1, u1 = (i + 1) / STRIPS * 2 - 1, a0 = Math.asin(u0 * Math.sin(BEND)), a1 = Math.asin(u1 * Math.sin(BEND)), am = (a0 + a1) / 2;
    if (front && N.d[2] * Math.cos(am) + N.l[2] * Math.sin(am) > .02) continue;
    for (let j = 0; j < ROWS; j++) {
      const sx = (u0 + 1) / 2 * TW, sw = TW / STRIPS, sy = h * j / ROWS, sh = h / ROWS, A = at(a0, sy * k), B = at(a1, sy * k), C = at(a0, (sy + sh) * k);
      const ew = i < STRIPS - 1 ? Math.min(lap, TW - sx - sw) : 0, eh = j < ROWS - 1 ? lap : 0; // 겹쳐 그려 이음새를 없앤다
      c.save(); c.transform((B[0] - A[0]) / sw, (B[1] - A[1]) / sw, (C[0] - A[0]) / sh, (C[1] - A[1]) / sh, A[0], A[1]);
      c.drawImage(src, sx, sy, sw + ew, Math.min(sh + eh, h - sy), 0, 0, sw + ew, Math.min(sh + eh, h - sy)); c.restore();
    }
  }
}

// 3) 한 손톱 완성. o = {W 너비, x 새끼 쪽 이동, y 큐티클 위치, lift 손가락 두께, alpha}
function drawNail3D(c, N, spec, shape, len, matte, plate, E, o) {
  const h = lightTile(N, spec, shape, len, matte, plate, E), W = o.W, ln = Math.hypot(N.l[0], N.l[1]) || 1, xs = o.x ? o.x / Math.max(.4, ln) : 0;
  const O = N.at ? [0, 1].map(j => N.at[j] + N.l[j] * xs + N.f[j] * o.y) : [N.tip[0] + N.l[0] * xs + N.f[0] * o.y + N.d[0] * o.lift, N.tip[1] + N.l[1] * xs + N.f[1] * o.y + N.d[1] * o.lift], R = Math.ceil(h * W / TW + W), q = E.q;
  const bx = Math.floor(O[0] + N.f[0] * h * W / TW / 2 - R / 2 - W * .3), by = Math.floor(O[1] + N.f[1] * h * W / TW / 2 - R / 2 - W * .3), S = Math.ceil((R + W * .6) * q);
  if (layC.width < S || layC.height < S) layC.width = layC.height = S; else { lay.globalCompositeOperation = 'source-over'; lay.clearRect(0, 0, layC.width, layC.height); }
  // 손가락에 떨어지는 그림자: 뿌리 쪽 짧은 부분만, 빛 반대쪽으로 번지게
  if (!o.noShadow) {
    c.save(); nailShadow(c, N, W, O, E, o.alpha); c.restore();
  }
  lay.save(); lay.globalCompositeOperation = 'source-over'; lay.scale(q, q); lay.translate(-bx, -by); lay.imageSmoothingQuality = 'high';
  const side = Math.hypot(N.d[0], N.d[1]);
  if (side > .06 || Math.abs(N.f[2]) > .1) wrap(lay, rimC, h, N, W, O, W * .055, false, q);
  wrap(lay, litC, h, N, W, O, 0, true, q); lay.restore();
  finish(lay, S, E, mix(spec.a, '#1a0508', .35));
  const D = Math.ceil(S / q); let src = layC, sw = S;
  if (E.grain > 1.2) { // 노이즈는 흐림과 상관없이 원래 픽셀 크기로 얹는다
    if (outC.width < D) outC.width = outC.height = D; else { out.globalCompositeOperation = 'source-over'; out.clearRect(0, 0, outC.width, outC.height); }
    out.globalCompositeOperation = 'source-over'; out.globalAlpha = 1; out.imageSmoothingQuality = 'high'; out.drawImage(layC, 0, 0, S, S, 0, 0, D, D);
    out.globalCompositeOperation = 'source-atop'; out.globalAlpha = Math.min(.3, E.grain / 42); const gx = Math.random() * 200 | 0, gy = Math.random() * 200 | 0;
    for (let y = -gy; y < D; y += 256) for (let x = -gx; x < D; x += 256) out.drawImage(grainC, x, y); out.globalAlpha = 1; src = outC; sw = D;
  }
  c.save(); c.globalAlpha = o.alpha; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(src, 0, 0, sw, sw, bx, by, D, D); c.restore();
}
function nailShadow(c, N, W, O, E, al) {
  const x = O[0] + N.f[0] * W * .5 - E.L[0] * W * .07, y = O[1] + N.f[1] * W * .5 - E.L[1] * W * .07; c.transform(N.l[0] * W, N.l[1] * W, N.f[0] * W, N.f[1] * W, x, y);
  const g = c.createRadialGradient(0, 0, .3, 0, 0, .68); g.addColorStop(0, `rgba(60,18,14,${.34 * al})`); g.addColorStop(.62, `rgba(60,18,14,${.24 * al})`); g.addColorStop(1, 'rgba(60,18,14,0)'); c.fillStyle = g; c.fillRect(-.7, -.7, 1.4, 1.2);
}
// 4) 카메라가 본 것처럼: 조명 색과 노출을 곱하고, 화면의 가장 어두운 색만큼 검정을 띄운다
const mskC = mkc(64, 64), msk = mskC.getContext('2d');
function finish(c, S, E, under) {
  if (E.exp > .995 && !E.fog) return;
  if (mskC.width !== layC.width) mskC.width = mskC.height = layC.width; else msk.clearRect(0, 0, mskC.width, mskC.height);
  msk.drawImage(layC, 0, 0); // 곱하기는 모양 바깥도 칠하므로 원래 모양을 떠 두었다가 다시 자른다
  c.globalCompositeOperation = 'destination-over'; c.fillStyle = under; c.fillRect(0, 0, S, S); // 가장자리에 밝은 테가 생기지 않게 받쳐 둔다
  c.globalCompositeOperation = 'multiply'; c.fillStyle = `rgb(${E.col.map(v => Math.round(255 * c01(v * E.exp))).join()})`; c.fillRect(0, 0, S, S);
  c.globalCompositeOperation = 'screen'; c.fillStyle = `rgb(${E.lo.map(v => Math.round(255 * c01(v * E.fog))).join()})`; c.fillRect(0, 0, S, S);
  c.globalCompositeOperation = 'destination-in'; c.drawImage(mskC, 0, 0); c.globalCompositeOperation = 'source-over';
}

// 화면에서 조명 읽기: 밝은 곳의 색으로 조명 색을, 밝은 곳의 위치로 빛 방향을, 손 밝기로 노출을 잰다
function readScene(E, pr, skin, sure) {
  const { data, W, H } = pr, hist = new Uint32Array(256), sum = [0, 0, 0]; let n = 0, sw = 0, lx = 0, ly = 0, lw = 0;
  for (let y = 4; y < H; y += 9) for (let x = 4; x < W; x += 9) {
    const o = (y * W + x) * 4, r = data[o], g = data[o + 1], b = data[o + 2], Y = .3 * r + .59 * g + .11 * b, M = Math.max(r, g, b), s = M ? (M - Math.min(r, g, b)) / M : 0;
    hist[Y | 0]++; n++; const p = (Y / 255) ** 5; lx += p * (x / W - .5); ly += p * (y / H - .5); lw += p;
    if (s < .72 && M < 253) { const q = (Y / 255) ** 6 * (s < .25 ? 2 : 1); sum[0] += r * q; sum[1] += g * q; sum[2] += b * q; sw += q; }
  }
  const pct = p => { let c = 0; for (let i = 0; i < 256; i++) if ((c += hist[i]) >= n * p) return i; return 255; };
  const dark = pct(.03), bright = pct(.92), col = sw > 1e-4 ? sum.map(v => v / sw) : [1, 1, 1], cm = Math.max(...col);
  const Yh = skin ? .3 * skin[0] + .59 * skin[1] + .11 * skin[2] : 150, exp = Math.max(.3, Math.min(1, .12 + .9 * Math.max(Yh / 150, Math.min(bright / 235, Yh / 95))));
  const L = V.norm([-.12 + 2.1 * lx / (lw || 1), -.3 + 2.1 * ly / (lw || 1), -.72]), k = sure ? 1 : .08, mixv = (a, b) => a.map((v, i) => v + k * (b[i] - v));
  E.L = V.norm(mixv(E.L, L)); E.col = mixv(E.col, col.map(v => 1 + .8 * (v / cm - 1))); E.exp += k * (exp - E.exp);
  E.lo = mixv(E.lo, col.map(v => v / cm * Math.min(.6, dark / 255 + .15))); E.fog = (E.fog || 0) + k * (Math.min(.22, .04 + dark / 255 * .7) - (E.fog || 0));
}

// 손가락마다 다른 밝기와 좌우 그늘을 피부에서 읽어 손톱에 옮긴다
function readShade(hand, pr, sure) {
  const Yat = (x, y) => { let s = 0, c = 0; for (const [i, j] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) { const o = pixel(pr, x + i / pr.k, y + j / pr.k); if (o >= 0) { s += .3 * pr.data[o] + .59 * pr.data[o + 1] + .11 * pr.data[o + 2]; c++; } } return c ? s / c : 0; };
  const v = hand.nails.map(N => { const W = N.w, x = N.tip[0] - N.f[0] * W * 1.15, y = N.tip[1] - N.f[1] * W * 1.15, r = .34 * W; return [Yat(x, y), Yat(x + N.l[0] * r, y + N.l[1] * r), Yat(x - N.l[0] * r, y - N.l[1] * r)]; });
  const mid = [...v.map(q => q[0])].sort((a, b) => a - b)[2] || 1, mem = hand.mem;
  hand.nails.forEach((N, i) => { const m = mem[i], k = sure || !m.near ? 1 : .15, near = Math.max(.7, Math.min(1.15, .35 + .65 * v[i][0] / mid)), sh = Math.max(-.22, Math.min(.22, (v[i][1] - v[i][2]) / (v[i][1] + v[i][2] + 1) * 1.2)); m.near = (m.near ?? near) + k * (near - (m.near ?? near)); m.shade = (m.shade ?? sh) + k * (sh - (m.shade ?? sh)); N.near = m.near; N.shade = m.shade; });
}

// 화질 읽기: 손가락 윤곽이 몇 픽셀에 걸쳐 번지는지(흐림)와 매끈한 피부의 자글거림(노이즈)
function readQuality(E, ctx, hand, sure) {
  const N = hand.nails.find(n => n.i === 2) || hand.nails[0], R = Math.max(16, Math.min(64, Math.round(N.w * 1.1))), W = ctx.canvas.width, H = ctx.canvas.height;
  const x = Math.round(N.tip[0] - N.f[0] * N.w * 1.5 - R), y = Math.round(N.tip[1] - N.f[1] * N.w * 1.5 - R), S = R * 2; if (x < 0 || y < 0 || x + S > W || y + S > H) return;
  const d = ctx.getImageData(x, y, S, S).data, Y = new Float32Array(S * S); for (let i = 0; i < Y.length; i++) Y[i] = .3 * d[i * 4] + .59 * d[i * 4 + 1] + .11 * d[i * 4 + 2];
  const ns = []; for (let j = 1; j < S - 1; j += 2) for (let i = 1; i < S - 1; i += 2) { const o = j * S + i; if (Math.hypot(i - R, j - R) < N.w * .4) ns.push(Math.abs(Y[o] - (Y[o - 1] + Y[o + 1] + Y[o - S] + Y[o + S]) / 4)); }
  ns.sort((a, b) => a - b); const noise = ns.length ? ns[ns.length >> 1] * 1.3 : 0;
  // 윤곽을 가로지르는 선마다: 밝기 차이 ÷ 가장 가파른 기울기 = 번진 폭
  const n2 = Math.hypot(N.f[0], N.f[1]) || 1, vx = -N.f[1] / n2, vy = N.f[0] / n2, ux = N.f[0] / n2, uy = N.f[1] / n2, wd = [], at = (px, py) => { const i = Math.floor(px), j = Math.floor(py); if (i < 0 || j < 0 || i >= S - 1 || j >= S - 1) return -1; const a = px - i, b = py - j, o = j * S + i; return (Y[o] * (1 - a) + Y[o + 1] * a) * (1 - b) + (Y[o + S] * (1 - a) + Y[o + S + 1] * a) * b; };
  for (const sd of [-1, 1]) for (let k = -4; k <= 4; k++) {
    let mx = 0, at0 = 0; const v = []; for (let t = N.w * .4; t < N.w * 1.05; t += .5) v.push(at(R + sd * vx * t + ux * k * N.w * .06, R + sd * vy * t + uy * k * N.w * .06));
    if (v.includes(-1) || v.length < 12) continue; for (let i = 2; i < v.length; i++) { const g = Math.abs(v[i] - v[i - 2]); if (g > mx) { mx = g; at0 = i; } }
    const lo = v.slice(Math.max(0, at0 - 10), at0 + 10), c = Math.max(...lo) - Math.min(...lo); if (c > 28 + noise * 4) wd.push(c / mx);
  }
  const k = sure ? 1 : .25; E.grain += k * (Math.min(16, noise) - E.grain);
  if (wd.length > 3) { wd.sort((a, b) => a - b); const w = wd[wd.length >> 1]; E.q += k * (Math.max(.3, Math.min(1, 2 / w)) - E.q); }
}
const grainC = mkc(256, 256); { const g = grainC.getContext('2d'), d = g.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = (Math.random() + Math.random() + Math.random()) / 3 * 255; d.data[i] = v; d.data[i + 1] = v * .5 + Math.random() * 127; d.data[i + 2] = v * .5 + Math.random() * 127; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }
