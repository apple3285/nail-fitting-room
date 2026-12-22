// 카메라를 켜기 전에 보이는 샘플 손 그림 (1200×900)
const SKINS = ['#f8dcc8', '#eec3a4', '#d9a27c', '#b57a53', '#835036', '#523023'];
const DEMO = [
  { p: [[452, 770], [352, 660], [283, 560], [240, 452]], r: [70, 52, 44, 37], w: 58 },
  { p: [[492, 570], [452, 420], [434, 318], [424, 234]], r: [50, 43, 38, 32], w: 49 },
  { p: [[584, 535], [572, 362], [568, 250], [566, 158]], r: [50, 44, 39, 33], w: 51 },
  { p: [[672, 548], [692, 384], [704, 278], [712, 192]], r: [48, 43, 37, 32], w: 48 },
  { p: [[748, 600], [798, 470], [826, 392], [848, 326]], r: [44, 36, 32, 27], w: 40 }
];
let demoCache = {};
function demoNails(tilt) {
  return DEMO.map((F, i) => {
    const a = F.p[2], b = F.p[3], q = Math.hypot(b[0] - a[0], b[1] - a[1]), f = [(b[0] - a[0]) / q, (b[1] - a[1]) / q, 0], r = tilt * .5, l = [-f[1] * Math.cos(r), f[0] * Math.cos(r), Math.sin(r)];
    return { i, tip: [b[0], b[1], 0], f, l, d: [-f[1] * Math.sin(r), f[0] * Math.sin(r), -Math.cos(r)], w: F.w, face: 1, tilt };
  });
}
function demoHand(skin) {
  if (demoCache.skin === skin) return demoCache.c;
  const mk = () => { const c = document.createElement('canvas'); c.width = 1200; c.height = 900; return c; };
  const C = mk(), c = C.getContext('2d'), dk = mix(skin, '#6b2018', .42), lt = mix(skin, '#fff4e6', .55);
  const limb = (g, F, grow = 0) => F.p.forEach((p, j) => { const r = F.r[j] + grow; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); if (!j) return; const o = F.p[j - 1], R = F.r[j - 1] + grow, t = Math.atan2(p[1] - o[1], p[0] - o[0]) + Math.PI / 2, x = Math.cos(t), y = Math.sin(t); g.beginPath(); g.moveTo(o[0] + x * R, o[1] + y * R); g.lineTo(p[0] + x * r, p[1] + y * r); g.lineTo(p[0] - x * r, p[1] - y * r); g.lineTo(o[0] - x * R, o[1] - y * R); g.fill(); });
  const palm = g => { g.beginPath(); g.moveTo(476, 920); g.bezierCurveTo(470, 850, 410, 830, 396, 735); g.bezierCurveTo(405, 660, 440, 640, 445, 560); g.bezierCurveTo(520, 480, 690, 480, 790, 590); g.bezierCurveTo(806, 720, 742, 800, 738, 920); g.closePath(); g.fill(); };
  c.fillStyle = skin; palm(c); DEMO.forEach(F => limb(c, F));
  // 손가락마다 오른쪽 그늘, 왼쪽 빛
  DEMO.forEach((F, i) => {
    const T = mk(), g = T.getContext('2d'); g.fillStyle = '#000'; limb(g, F); g.globalCompositeOperation = 'source-in';
    const a = F.p[0], b = F.p[3], q = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / q, ny = (b[0] - a[0]) / q, m = F.p[2], R = F.r[1] + (i ? 6 : 16);
    let G = g.createLinearGradient(m[0] - nx * R, m[1] - ny * R, m[0] + nx * R, m[1] + ny * R);
    [[0, rgba(dk, .5)], [.16, rgba(lt, .25)], [.36, rgba(lt, .6)], [.6, rgba(skin, 0)], [.84, rgba(dk, .5)], [1, rgba(dk, .95)]].forEach(s => G.addColorStop(...s)); g.fillStyle = G; g.fillRect(0, 0, 1200, 900);
    g.globalCompositeOperation = 'destination-in'; G = g.createLinearGradient(a[0], a[1], b[0], b[1]); G.addColorStop(.12, '#0000'); G.addColorStop(.46, '#000'); g.fillStyle = G; g.fillRect(0, 0, 1200, 900);
    c.drawImage(T, 0, 0);
    // 마디 주름
    c.lineCap = 'round'; c.strokeStyle = rgba(dk, .5);
    (i ? [1, 2] : [2]).forEach(j => { const p = F.p[j], ang = Math.atan2(b[1] - a[1], b[0] - a[0]); [-9, 0, 9].forEach((o, z) => { c.save(); c.translate(p[0], p[1]); c.rotate(ang); c.lineWidth = z === 1 ? 3 : 2; c.beginPath(); c.moveTo(o, -F.r[j] * .5); c.quadraticCurveTo(o + (z - 1) * 7, 0, o, F.r[j] * .5); c.stroke(); c.restore(); }); });
  });
  // 손등 뼈와 손목 그늘
  c.globalCompositeOperation = 'source-atop';
  DEMO.slice(1).forEach(F => { const p = F.p[0]; let G = c.createRadialGradient(p[0] - 8, p[1] + 14, 0, p[0], p[1] + 14, 48); G.addColorStop(0, rgba(lt, .55)); G.addColorStop(1, rgba(lt, 0)); c.fillStyle = G; c.fillRect(p[0] - 60, p[1] - 50, 120, 130); });
  DEMO.slice(1, 4).forEach((F, i) => { const p = F.p[0], q = DEMO[i + 2].p[0], x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2 - 10; const G = c.createRadialGradient(x, y, 0, x, y + 10, 50); G.addColorStop(0, rgba(dk, .55)); G.addColorStop(1, rgba(dk, 0)); c.fillStyle = G; c.fillRect(x - 60, y - 60, 120, 130); });
  let G = c.createRadialGradient(830, 800, 0, 830, 800, 210); G.addColorStop(0, rgba(dk, .85)); G.addColorStop(1, rgba(dk, 0)); c.fillStyle = G; c.fillRect(560, 560, 300, 340);
  G = c.createLinearGradient(0, 700, 0, 900); G.addColorStop(0, rgba(dk, 0)); G.addColorStop(1, rgba(dk, .4)); c.fillStyle = G; c.fillRect(300, 700, 600, 200);
  c.globalCompositeOperation = 'source-over';
  demoCache = { skin, c: C }; return C;
}
function drawDemo(c, skin, nails) {
  c.fillStyle = '#b3123a'; c.fillRect(0, 0, 1200, 900);
  c.fillStyle = '#ff9fb2'; c.beginPath(); c.arc(600, 470, 400, 0, 7); c.fill();
  c.fillStyle = '#ffc3cf'; c.beginPath(); c.ellipse(560, 420, 330, 320, -.3, 0, 7); c.fill();
  c.fillStyle = '#8f0c2a'; c.fillRect(0, 800, 1200, 100);
  // 지금 색이 담긴 매니큐어 병
  [[1030, nails[2]], [130, nails[1]]].forEach(([x, s], j) => {
    const y = 842 - j * 0, col = s.a; c.fillStyle = '#5c0b2566'; c.beginPath(); c.ellipse(x + 26, y, 100, 17, 0, 0, 7); c.fill();
    c.fillStyle = '#f7dfe4'; c.beginPath(); c.roundRect(x - 72, y - 170, 144, 172, 34); c.fill();
    c.fillStyle = col; c.beginPath(); c.roundRect(x - 58, y - 150, 116, 138, 24); c.fill();
    c.fillStyle = '#00000022'; c.beginPath(); c.roundRect(x + 22, y - 150, 36, 138, [0, 24, 24, 0]); c.fill();
    c.fillStyle = '#ffffffa0'; c.beginPath(); c.roundRect(x - 44, y - 132, 13, 92, 7); c.fill();
    c.fillStyle = '#2a0710'; c.beginPath(); c.moveTo(x - 32, y - 168); c.lineTo(x - 25, y - 330); c.quadraticCurveTo(x, y - 346, x + 25, y - 330); c.lineTo(x + 32, y - 168); c.fill();
    c.fillStyle = '#ffffff38'; c.fillRect(x - 17, y - 322, 8, 146);
  });
  const H = demoHand(skin); c.save(); c.globalAlpha = .28; c.filter = 'none'; c.translate(26, 24);
  if (!demoCache.sh) { const S = document.createElement('canvas'); S.width = 1200; S.height = 900; const g = S.getContext('2d'); g.drawImage(H, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#7a0c2c'; g.fillRect(0, 0, 1200, 900); demoCache.sh = S; }
  c.drawImage(demoCache.sh, 0, 0); c.restore(); c.drawImage(H, 0, 0);
}
