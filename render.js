// 손톱을 휜 곡면으로 세우고 빛을 계산해 화면에 얹는다.
// 순서: 디자인 타일 → 빛(곡면 음영·광택) → 원통 곡면으로 휘기 → 두께·그림자 → 화면
const mkc = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const litC = mkc(TW, 400), lit = litC.getContext('2d'), rimC = mkc(TW, 400), rim = rimC.getContext('2d'), layC = mkc(64, 64), lay = layC.getContext('2d');
const BEND = .98, STRIPS = 12, ROWS = 3; // BEND: 손톱이 좌우로 휜 각도(라디안)
const LIGHT = { L: [-.42, -.62, -.66], col: [1, 1, 1], lo: [0, 0, 0], exp: 1, q: 1, grain: 0 };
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
    const u = i / 5 - 1, a = Math.asin(u * Math.sin(BEND)), n = V.add(V.mul(N.d, Math.cos(a)), N.l, Math.sin(a)), df = (.56 + .56 * Math.max(0, V.dot(n, E.L))) * (1 + sh * u) * (N.near || 1) * (1 - .3 * Math.pow(Math.abs(u), 6));
    const m = Math.round(255 * c01(df)); g.addColorStop(i / 10, `rgb(${m},${m},${m})`); hot.addColorStop(i / 10, `rgba(255,255,255,${c01((df - 1) * .8)})`);
  }
  lit.globalCompositeOperation = 'multiply'; lit.fillStyle = g; lit.fillRect(0, 0, w, h);
  // multiply 는 모양 바깥도 칠하므로 다시 모양대로 자른다
  lit.globalCompositeOperation = 'destination-in'; lit.fillStyle = '#000'; nailPath(lit, w, h, shape); lit.fill();
  lit.globalCompositeOperation = 'source-atop'; lit.fillStyle = hot; lit.fillRect(0, 0, w, h);
  // 피부와 맞닿는 뿌리와 옆선의 그늘
  let G = lit.createLinearGradient(0, 0, 0, w * .32); G.addColorStop(0, 'rgba(50,12,14,.3)'); G.addColorStop(1, 'rgba(50,12,14,0)'); lit.fillStyle = G; lit.fillRect(0, 0, w, w * .32);
  // 광택: 빛이 눈으로 튀어 오는 자리에만 생긴다
  const H = V.norm(V.add(E.L, [0, 0, -1])), hu = Math.atan2(V.dot(H, N.l), V.dot(H, N.d)), x = w * (.5 + Math.sin(hu) / Math.sin(BEND) / 2), y = Math.min(h * .72, w * (.62 + V.dot(H, N.f) * .7)), on = c01(1.6 - Math.abs(hu) / BEND) * c01(V.dot(H, N.d) * 1.5);
  if (on > 0) {
    const blob = (rx, ry, al, core) => { lit.save(); lit.translate(x, y); lit.scale(rx, ry); const q = lit.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(255,255,255,${al * on})`); q.addColorStop(core, `rgba(255,255,255,${al * on * .75})`); q.addColorStop(1, 'rgba(255,255,255,0)'); lit.fillStyle = q; lit.fillRect(-1, -1, 2, 2); lit.restore(); };
    if (matte) blob(w * .55, w * .9, .13, .3); else { blob(w * .34, w * .85, .2, .2); blob(w * .085, w * .4, .8, .45); }
  }
  // 두께면과 그림자에 쓰는 어두운 실루엣
  rim.globalCompositeOperation = 'source-over'; rim.drawImage(litC, 0, 0); rim.globalCompositeOperation = 'source-atop'; rim.fillStyle = 'rgba(22,6,10,.42)'; rim.fillRect(0, 0, w, h);
  return h;
}

// 2) 타일을 원통 곡면 위의 작은 조각들로 나눠 그린다
function wrap(c, src, h, N, W, O, off, front) {
  const R = W / 2 / Math.sin(BEND), k = W / TW, long = h * k, sag = Math.max(0, long / W - 1.1) * .07;
  const at = (a, y) => { const s = Math.sin(a) * R, d = (Math.cos(a) - 1) * R - off - sag * W * (y / long) ** 2; return [O[0] + N.f[0] * y + N.l[0] * s + N.d[0] * d, O[1] + N.f[1] * y + N.l[1] * s + N.d[1] * d]; };
  for (let i = 0; i < STRIPS; i++) {
    const u0 = i / STRIPS * 2 - 1, u1 = (i + 1) / STRIPS * 2 - 1, a0 = Math.asin(u0 * Math.sin(BEND)), a1 = Math.asin(u1 * Math.sin(BEND)), am = (a0 + a1) / 2;
    if (front && N.d[2] * Math.cos(am) + N.l[2] * Math.sin(am) > .02) continue;
    for (let j = 0; j < ROWS; j++) {
      const sx = (u0 + 1) / 2 * TW, sw = TW / STRIPS, sy = h * j / ROWS, sh = h / ROWS, A = at(a0, sy * k), B = at(a1, sy * k), C = at(a0, (sy + sh) * k);
      const ew = i < STRIPS - 1 ? 1.2 : 0, eh = j < ROWS - 1 ? 1.2 : 0;
      c.save(); c.transform((B[0] - A[0]) / sw, (B[1] - A[1]) / sw, (C[0] - A[0]) / sh, (C[1] - A[1]) / sh, A[0], A[1]);
      c.drawImage(src, sx, sy, sw + ew, Math.min(sh + eh, h - sy), 0, 0, sw + ew, Math.min(sh + eh, h - sy)); c.restore();
    }
  }
}

// 3) 한 손톱 완성. o = {W 너비, x 새끼 쪽 이동, y 큐티클 위치, lift 손가락 두께, alpha}
function drawNail3D(c, N, spec, shape, len, matte, plate, E, o) {
  const h = lightTile(N, spec, shape, len, matte, plate, E), W = o.W, ln = Math.hypot(N.l[0], N.l[1]) || 1, xs = o.x ? o.x / Math.max(.4, ln) : 0;
  const O = [N.tip[0] + N.l[0] * xs + N.f[0] * o.y + N.d[0] * o.lift, N.tip[1] + N.l[1] * xs + N.f[1] * o.y + N.d[1] * o.lift], R = Math.ceil(h * W / TW + W), q = E.q;
  const bx = Math.floor(O[0] + N.f[0] * h * W / TW / 2 - R / 2 - W * .3), by = Math.floor(O[1] + N.f[1] * h * W / TW / 2 - R / 2 - W * .3), S = Math.ceil((R + W * .6) * q);
  if (layC.width < S || layC.height < S) layC.width = layC.height = S; else { lay.globalCompositeOperation = 'source-over'; lay.clearRect(0, 0, layC.width, layC.height); }
  // 손가락에 떨어지는 그림자: 뿌리 쪽 짧은 부분만, 빛 반대쪽으로 번지게
  if (!o.noShadow) {
    c.save(); nailShadow(c, N, W, O, E, o.alpha); c.restore();
  }
  lay.save(); lay.globalCompositeOperation = 'source-over'; lay.scale(q, q); lay.translate(-bx, -by); lay.imageSmoothingQuality = 'high';
  const side = Math.hypot(N.d[0], N.d[1]);
  if (side > .06 || Math.abs(N.f[2]) > .1) wrap(lay, rimC, h, N, W, O, W * .055, false);
  wrap(lay, litC, h, N, W, O, 0, true); lay.restore();
  finish(lay, S, E);
  c.save(); c.globalAlpha = o.alpha; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(layC, 0, 0, S, S, bx, by, S / q, S / q); c.restore();
}
function nailShadow(c, N, W, O, E, al) {
  const x = O[0] + N.f[0] * W * .5 - E.L[0] * W * .07, y = O[1] + N.f[1] * W * .5 - E.L[1] * W * .07; c.transform(N.l[0] * W, N.l[1] * W, N.f[0] * W, N.f[1] * W, x, y);
  const g = c.createRadialGradient(0, 0, .3, 0, 0, .68); g.addColorStop(0, `rgba(60,18,14,${.34 * al})`); g.addColorStop(.62, `rgba(60,18,14,${.24 * al})`); g.addColorStop(1, 'rgba(60,18,14,0)'); c.fillStyle = g; c.fillRect(-.7, -.7, 1.4, 1.2);
}
function finish() {}
