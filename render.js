// 손톱을 휜 곡면으로 세우고 빛을 계산해 화면에 얹는다.
// 순서: 디자인 타일 → 빛(곡면 음영·광택) → 원통 곡면으로 휘기 → 두께·그림자 → 화면
const mkc = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const litC = mkc(TW, 400), lit = litC.getContext('2d'), rimC = mkc(TW, 400), rim = rimC.getContext('2d'), layC = mkc(64, 64), lay = layC.getContext('2d'), outC = mkc(64, 64), out = outC.getContext('2d');
const BEND = .98, STRIPS = 12, ROWS = 3; // BEND: 손톱이 좌우로 휜 각도(라디안)
const LIGHT = { L: [-.42, -.62, -.66], col: [1, 1, 1], lo: [0, 0, 0], exp: 1, sx: 0, sy: 0, grain: 0 };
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
  const O = N.at ? [0, 1].map(j => N.at[j] + N.l[j] * xs + N.f[j] * o.y) : [N.tip[0] + N.l[0] * xs + N.f[0] * o.y + N.d[0] * o.lift, N.tip[1] + N.l[1] * xs + N.f[1] * o.y + N.d[1] * o.lift], R = Math.ceil(h * W / TW + W), soft = Math.min(E.sx, E.sy), q = softScale(soft);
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
  // 흐림 → 노출과 조명 색 → 노이즈. 실제 카메라에서 일어나는 순서와 같게 한다
  const D = Math.ceil(S / q); if (outC.width < D) outC.width = outC.height = D; else { out.globalCompositeOperation = 'source-over'; out.clearRect(0, 0, outC.width, outC.height); }
  smear(S, D, Math.sqrt(Math.max(0, E.sx ** 2 - soft ** 2)), Math.sqrt(Math.max(0, E.sy ** 2 - soft ** 2)));
  finish(out, D, E, mix(spec.a, '#1a0508', .35), N.i);
  c.save(); c.globalAlpha = o.alpha; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(outC, 0, 0, D, D, bx, by, D, D); c.restore();
}
function nailShadow(c, N, W, O, E, al) {
  const x = O[0] + N.f[0] * W * .5 - E.L[0] * W * .07, y = O[1] + N.f[1] * W * .5 - E.L[1] * W * .07; c.transform(N.l[0] * W, N.l[1] * W, N.f[0] * W, N.f[1] * W, x, y);
  const g = c.createRadialGradient(0, 0, .3, 0, 0, .68); g.addColorStop(0, `rgba(60,18,14,${.34 * al})`); g.addColorStop(.62, `rgba(60,18,14,${.24 * al})`); g.addColorStop(1, 'rgba(60,18,14,0)'); c.fillStyle = g; c.fillRect(-.7, -.7, 1.4, 1.2);
}
// 4) 카메라가 본 것처럼
// 작게 그렸다가 키우면 흐려진다. 원하는 번짐(표준편차, 픽셀)에 맞는 축소 비율
const softScale = s => s < .45 ? 1 : Math.max(.12, Math.min(1, .52 / s));
// 한쪽으로만 더 번진 만큼(손이 움직일 때) 조금씩 옮겨 겹친다
function smear(S, D, ex, ey) {
  const along = ex > ey, s = Math.max(ex, ey), n = s < .5 ? 1 : Math.min(9, 2 * Math.ceil(s * 1.1) + 1), step = n > 1 ? s * Math.sqrt(12 / (n * n - 1)) : 0;
  out.globalCompositeOperation = 'source-over'; out.imageSmoothingEnabled = true; out.imageSmoothingQuality = 'high';
  if (n < 2) { out.globalAlpha = 1; out.drawImage(layC, 0, 0, S, S, 0, 0, D, D); return; }
  // 투명한 가장자리까지 고르게 섞이도록 같은 비중으로 더한다
  out.globalCompositeOperation = 'lighter'; out.globalAlpha = 1 / n; for (let i = 0; i < n; i++) { const t = (i - (n - 1) / 2) * step; out.drawImage(layC, 0, 0, S, S, along ? t : 0, along ? 0 : t, D, D); } out.globalAlpha = 1;
}
const mskC = mkc(64, 64), msk = mskC.getContext('2d');
function finish(c, S, E, under, id) {
  if (E === LIGHT) return;
  const gain = E.col.map(v => v * E.exp), hex = a => `rgb(${a.map(v => Math.round(255 * c01(v))).join()})`, fill = (op, a) => { if (a.some(v => v > .003) && !(op === 'multiply' && a.every(v => v > .997))) { c.globalCompositeOperation = op; c.fillStyle = hex(a); c.fillRect(0, 0, S, S); } };
  if (mskC.width < S) mskC.width = mskC.height = S; else msk.clearRect(0, 0, mskC.width, mskC.height);
  msk.drawImage(outC, 0, 0); // 아래 계산은 모양 바깥도 칠하므로 원래 모양을 떠 두었다가 다시 자른다
  c.globalCompositeOperation = 'destination-over'; c.fillStyle = under; c.fillRect(0, 0, S, S); // 가장자리에 밝은 테가 생기지 않게 받쳐 둔다
  fill('multiply', gain.map(v => Math.min(1, v))); fill('color-dodge', gain.map(v => v > 1 ? 1 - 1 / v : 0)); // 1보다 밝으면 닷지로 끌어올리고, 넘치면 카메라처럼 하얗게 날아간다
  fill('screen', E.lo);
  if (E.grain > .35 && noiseOn) { const gx = -(E.hold ? id * 37 % NT : Math.random() * NT | 0), gy = -(E.hold ? id * 61 % NT : Math.random() * NT | 0); for (const [op, t] of [['lighter', plusC], ['difference', minusC]]) { c.globalCompositeOperation = op; for (let y = gy; y < S; y += NT) for (let x = gx; x < S; x += NT) c.drawImage(t, x, y); } }
  c.globalCompositeOperation = 'destination-in'; c.drawImage(mskC, 0, 0); c.globalCompositeOperation = 'source-over';
}

// 화면에서 조명 읽기: 밝은 곳의 색으로 조명 색을, 밝은 곳의 위치로 빛 방향을, 손 밝기로 노출을 잰다
function readScene(E, pr, skin, sure) {
  const { data, W, H } = pr, hist = new Uint32Array(256), byY = new Float64Array(768), sum = [0, 0, 0]; let n = 0, blown = 0, sw = 0, lx = 0, ly = 0, lw = 0;
  for (let y = 4; y < H; y += 9) for (let x = 4; x < W; x += 9) {
    const o = (y * W + x) * 4, r = data[o], g = data[o + 1], b = data[o + 2], Y = .3 * r + .59 * g + .11 * b, M = Math.max(r, g, b), s = M ? (M - Math.min(r, g, b)) / M : 0;
    hist[Y | 0]++; n++; if (M > 249) blown++; byY[(Y | 0) * 3] += r; byY[(Y | 0) * 3 + 1] += g; byY[(Y | 0) * 3 + 2] += b; const p = (Y / 255) ** 5; lx += p * (x / W - .5); ly += p * (y / H - .5); lw += p;
    if (s < .72 && (M < 253 || s < .1)) { const q = (Y / 255) ** 6 * (s < .25 ? 2 : 1); sum[0] += r * q; sum[1] += g * q; sum[2] += b * q; sw += q; }
  }
  const pct = p => { let c = 0; for (let i = 0; i < 256; i++) if ((c += hist[i]) >= n * p) return i; return 255; };
  const dark = pct(.005), floor = [0, 1, 2].map(j => { let v = 0, c = 0; for (let i = 0; i <= dark; i++) { v += byY[i * 3 + j]; c += hist[i]; } return v / (c || 1) / 255; }), top = Math.max(...sum) || 1;
  // 어두운 곳이 손의 그늘처럼 색을 띠면 뿌연 빛이 아니다
  const pure = floor.map((v, j) => v / Math.max(1, sum[j]) * top), haze = Math.min(...pure) > .72 * Math.max(...pure) ? .24 : .08, few = skin ? lumOf(skin) / 255 * .4 : 1, low = sum.map(v => Math.min(haze, few, .9 * Math.min(...floor) * (sw ? Math.min(1, v / top * 1.1) : 1))),
    clear = (v, j) => Math.max(1, (v - 255 * low[j]) / (1 - low[j])), bright = clear(pct(.92), 1), lum = v => .3 * v[0] + .59 * v[1] + .11 * v[2], unit = v => { const y = lum(v) || 1; return v.map(q => q / y); };
  // 화면에서 가장 어두운 곳의 밝기(low)는 화면 전체에 깔린 뿌연 빛이다. 어두운 물건 자체의 색은 빼고 조명 색만 입힌다. 이것을 먼저 걷어 내고 밝기와 색을 잰다
  // 조명 색은 화면의 밝은 곳에서 읽는다. 분홍 벽처럼 물건의 색을 조명으로 착각하지 않게, 그 조명에서 피부가 사람 피부색 범위에 들도록 묶는다
  const seen = sw > 1e-4 ? sum.map((v, j) => clear(v / sw, j)) : [1, 1, 1], sk = skin && skin.map(clear), clip = sk && Math.max(...skin) > 246;
  // 주변보다 어두운 피부일수록 원래 색이 진하므로 노란 조명으로 착각하지 않게 범위를 넓힌다
  const deep = sk ? c01((.62 - lum(sk) / bright) / .2) : 0, tint = (j, lo, hi) => { const v = .95 * Math.log((seen[j] || 1) / (seen[1] || 1)); if (!sk || clip) return v; const t = Math.log(Math.max(4, sk[j]) / Math.max(4, sk[1])); return Math.max(Math.min(v, t - hi), Math.min(Math.max(v, t - hi), t - lo)); };
  const col = unit([Math.exp(tint(0, .1, .45 + .1 * deep)), 1, Math.exp(tint(2, -.34 - .5 * deep, -.06))]);
  // 화면이 실제로 하얗게 날아갔을 때만 원래 색보다 밝게 한다. 밝은 피부를 과노출로 착각하지 않기 위해서다
  const Yh = sk ? lum(sk) : 150, most = 1.03 + .35 * c01((blown / n - .06) / .14), exp = Math.max(.16, Math.min(most, Math.max(Yh / 165, Math.min(bright / 235, Yh / 75))));
  const L = V.norm([-.12 + 2.1 * lx / (lw || 1), -.3 + 2.1 * ly / (lw || 1), -.72]), k = sure ? 1 : .08, mixv = (a, b) => a.map((v, i) => v + k * (b[i] - v));
  E.L = V.norm(mixv(E.L, L)); E.col = mixv(E.col, col); E.exp += k * (exp - E.exp);
  E.lo = mixv(E.lo, low);
}

// 손가락마다 다른 밝기와 좌우 그늘을 피부에서 읽어 손톱에 옮긴다
function readShade(hand, pr, sure) {
  const Yat = (x, y) => { let s = 0, c = 0; for (const [i, j] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) { const o = pixel(pr, x + i / pr.k, y + j / pr.k); if (o >= 0) { s += .3 * pr.data[o] + .59 * pr.data[o + 1] + .11 * pr.data[o + 2]; c++; } } return c ? s / c : 0; };
  const v = hand.nails.map(N => { const W = N.w, x = N.tip[0] - N.f[0] * W * 1.15, y = N.tip[1] - N.f[1] * W * 1.15, r = .34 * W; return [Yat(x, y), Yat(x + N.l[0] * r, y + N.l[1] * r), Yat(x - N.l[0] * r, y - N.l[1] * r)]; });
  const mid = [...v.map(q => q[0])].sort((a, b) => a - b)[2] || 1, mem = hand.mem;
  hand.nails.forEach((N, i) => { const m = mem[i], k = sure || !m.near ? 1 : .15, near = Math.max(.7, Math.min(1.15, .35 + .65 * v[i][0] / mid)), sh = Math.max(-.22, Math.min(.22, (v[i][1] - v[i][2]) / (v[i][1] + v[i][2] + 1) * 1.2)); m.near = (m.near ?? near) + k * (near - (m.near ?? near)); m.shade = (m.shade ?? sh) + k * (sh - (m.shade ?? sh)); N.near = m.near; N.shade = m.shade; });
}

// 화질 읽기: 손 주변의 또렷한 윤곽이 가로세로로 몇 픽셀에 걸쳐 번지는지(흐림)와 매끈한 피부에 남은 잔무늬(노이즈, 압축 흔적)
const NT = 96, plusC = mkc(NT, NT), minusC = mkc(NT, NT), plus = plusC.getContext('2d'), minus = minusC.getContext('2d'); let noiseOn = false;
function readQuality(E, ctx, hand, sure) {
  const N = hand.nails.find(n => n.i === 2) || hand.nails[0], W = ctx.canvas.width, H = ctx.canvas.height, k = sure ? 1 : .25; if (sure) E.sx = E.sy = E.grain = 0;
  const box = (cx, cy, r) => { const x = Math.max(0, Math.round(cx - r)), y = Math.max(0, Math.round(cy - r)), w = Math.min(W, Math.round(cx + r)) - x, h = Math.min(H, Math.round(cy + r)) - y; return w < 16 || h < 16 ? null : { d: ctx.getImageData(x, y, w, h).data, w, h }; };
  const skin = box(N.tip[0] - N.f[0] * N.w * 1.5, N.tip[1] - N.f[1] * N.w * 1.5, Math.max(12, Math.min(40, N.w * .42))); if (skin) { const g = readNoise(skin); if (g !== null) E.grain += k * (g - E.grain); }
  const near = box(N.tip[0] - N.f[0] * N.w * .6, N.tip[1] - N.f[1] * N.w * .6, Math.max(24, Math.min(110, N.w * 1.9))); if (!near) return;
  const e = edgeBlur(near, E.grain, lumOf(hand.skin)); if (e) { const kb = sure ? 1 : .5; E.sx += kb * (e[0] - E.sx); E.sy += kb * (e[1] - E.sy); }
}
const lumOf = c => c ? .3 * c[0] + .59 * c[1] + .11 * c[2] : 120;
// 윤곽마다 그 윤곽을 직각으로 가로질러 (밝기 차이 ÷ 가장 가파른 기울기)를 잰다. 가로세로로만 훑으면 비스듬한 손가락의 또렷한 윤곽도 흐리다고 잘못 읽는다
function edgeBlur({ d, w, h }, noise, Yskin) {
  const R = noise > 1.5 ? 2 : 1, n = 2 * R + 1, I = new Float32Array((w + 1) * (h + 1)), Y = new Float32Array(w * h), found = [];
  for (let y = 0; y < h; y++) for (let x = 0, s = 0; x < w; x++) { const o = (y * w + x) * 4; s += .3 * d[o] + .59 * d[o + 1] + .11 * d[o + 2]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; }
  for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) { const a = (y - R) * (w + 1) + x - R, b = a + n * (w + 1); Y[y * w + x] = (I[b + n] - I[b] - I[a + n] + I[a]) / n / n; } // 노이즈를 먼저 고르게 하고, 그만큼 번진 양은 나중에 뺀다
  const m = R + 1, at = (x, y) => { const i = Math.floor(x), j = Math.floor(y); if (i < m || j < m || i >= w - m - 1 || j >= h - m - 1) return NaN; const a = x - i, b = y - j, o = j * w + i; return (Y[o] * (1 - a) + Y[o + 1] * a) * (1 - b) + (Y[o + w] * (1 - a) + Y[o + w + 1] * a) * b; };
  const need = Math.max(10, Yskin * .22, noise * 5), steep = need / 14;
  for (let y = m + 1; y < h - m - 1; y += 2) for (let x = m + 1; x < w - m - 1; x++) {
    const o = y * w + x, gx = (Y[o + 1] - Y[o - 1]) / 2, gy = (Y[o + w] - Y[o - w]) / 2, g = Math.hypot(gx, gy); if (g < steep) continue;
    const ux = gx / g, uy = gy / g, slope = t => at(x + ux * (t + .5), y + uy * (t + .5)) - at(x + ux * (t - .5), y + uy * (t - .5)); if (!(slope(1) <= g * 1.001 && slope(-1) < g * 1.001)) continue; // 가장 가파른 자리만
    let c = slope(0), top = c, ok = true; for (const s of [-1, 1]) for (let t = 1; t < 15; t++) { const v = slope(s * t); if (Number.isNaN(v)) { ok = false; break; } if (v < top * .1) break; c += v; }
    if (ok && c > need) found.push([Math.sqrt(Math.max(0, (c / top / 2.507) ** 2 - (n * n - 1) / 12 - .12)), Math.abs(ux)]);
  }
  // 그늘처럼 원래 부드러운 경계도 섞여 있으니 가장 또렷한 쪽의 값을 쓴다. 가로세로가 뚜렷이 다를 때(손이 움직일 때)만 따로 맞춘다
  const pick = (f, least) => { const a = found.filter(f).map(q => q[0]).sort((p, q) => p - q); return a.length < least ? null : a[a.length * .15 | 0]; }, x = pick(q => q[1] > .85, 24), y = pick(q => q[1] < .53, 24), all = pick(() => true, 8);
  if (all === null) return null; const fit = v => Math.max(0, Math.min(5, 1.08 * v - .3)), split = x !== null && y !== null && Math.max(x, y) > 1.5 * Math.min(x, y) + .5; return split ? [fit(x), fit(y)] : [fit(all), fit(all)];
}
// 피부에서 완만한 명암을 빼고 남은 잔무늬를 그대로 떠서 무늬판을 만든다. 자리가 넓으면 큰 얼룩까지 뜬다. 색 얼룩과 알갱이 크기까지 이 화면의 것과 같아진다.
// 주름 같은 진짜 피부결이 묻지 않게 세기가 중간인 조각만 골라 섞는다
function readNoise({ d, w, h }) {
  const wide = Math.min(w, h) >= 40, B = wide ? 12 : 8, R = wide ? 4 : 2, D = 2 * R + 1, bw = w - 2 * R, bh = h - 2 * R, res = [0, 1, 2].map(() => new Float32Array(bw * bh)); if (bw < B * 2 || bh < B * 2) return null;
  for (let c = 0; c < 3; c++) { const I = new Float32Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) for (let x = 0, s = 0; x < w; x++) { s += d[(y * w + x) * 4 + c]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; }
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const a = y * (w + 1) + x, b = (y + D) * (w + 1) + x; res[c][y * bw + x] = d[((y + R) * w + x + R) * 4 + c] - (I[b + D] - I[b] - I[a + D] + I[a]) / D / D; } }
  const cells = []; for (let y = 0; y + B <= bh; y += 4) for (let x = 0; x + B <= bw; x += 4) { let e = 0; for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { const o = (y + j) * bw + x + i; e += Math.abs(.3 * res[0][o] + .59 * res[1][o] + .11 * res[2][o]); } cells.push([e / B / B, x, y]); }
  cells.sort((a, b) => a[0] - b[0]); const use = cells.slice(cells.length * .15 | 0, Math.max(2, cells.length * .6 | 0)), lev = cells[cells.length * .4 | 0][0], P = plus.createImageData(NT, NT), M = minus.createImageData(NT, NT);
  // 노이즈는 방향이 없고 피부 결은 한쪽으로 흐른다. 결이 뚜렷할수록 약하게 하고, 조각마다 돌리고 뒤집어 네일에 나뭇결 같은 줄이 생기지 않게 한다
  let xx = 0, yy = 0, xy = 0; for (const [, u, v] of use) for (let j = 1; j < B - 1; j++) for (let i = 1; i < B - 1; i++) { const q = (v + j) * bw + u + i, gx = res[1][q + 1] - res[1][q - 1], gy = res[1][q + bw] - res[1][q - bw]; xx += gx * gx; yy += gy * gy; xy += gx * gy; }
  const flow = Math.hypot(xx - yy, 2 * xy) / (xx + yy || 1), amp = 1 - .85 * c01((flow - .2) / .25);
  for (let y = 0; y < NT; y += B) for (let x = 0; x < NT; x += B) { const [, u, v] = use[Math.random() * use.length | 0], turn = Math.random() * 8 | 0; for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { const o = ((y + j) * NT + x + i) * 4, a = turn & 1 ? B - 1 - i : i, b = turn & 2 ? B - 1 - j : j, q = turn & 4 ? (v + a) * bw + u + b : (v + b) * bw + u + a; for (let c = 0; c < 3; c++) { const t = Math.max(-60, Math.min(60, res[c][q] * amp)); P.data[o + c] = t; M.data[o + c] = -t; } P.data[o + 3] = M.data[o + 3] = 255; } }
  plus.putImageData(P, 0, 0); minus.putImageData(M, 0, 0); noiseOn = true; return lev * amp;
}
