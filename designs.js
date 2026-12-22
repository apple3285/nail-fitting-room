// 네일 디자인 그리기: 손톱 하나를 "타일" 캔버스로 만든다. y=0 이 큐티클, y=h 가 손톱 끝.
const TW = 128;
const KINDS = [
  ['solid','풀컬러'],['syrup','시럽'],['french','프렌치'],['mfrench','얇은 프렌치'],['vfrench','브이 프렌치'],['moon','하프문'],
  ['ombre','그라데이션'],['glitter','글리터'],['gfade','글리터 그라데'],['cat','자석 젤'],['chrome','크롬'],['aurora','오로라'],
  ['marble','마블'],['check','체크'],['tweed','트위드'],['tort','호피'],['line','골드 라인'],['dots','도트'],
  ['heart','하트'],['daisy','데이지'],['star','별'],['ribbon','리본'],['pearl','진주'],['snow','눈꽃']
];
const SHAPES = [['round','라운드'],['squoval','스퀘어 오벌'],['square','스퀘어'],['almond','아몬드'],['coffin','발레리나'],['stiletto','스틸레토']];
const n = (k, a, b) => ({ k, a, b });
const five = (k, a, b) => Array.from({ length: 5 }, () => n(k, a, b));
// nails: 엄지, 검지, 중지, 약지, 소지
const PRESETS = [
  { name: '체리 풀컬러', cat: 'simple', nails: five('solid', '#a80d2c', '#ffffff') },
  { name: '우유 시럽', cat: 'simple', nails: five('syrup', '#fbe9e4', '#ffffff') },
  { name: '장미 시럽', cat: 'simple', nails: five('syrup', '#dd6a80', '#ffffff') },
  { name: '모카 무스', cat: 'simple', nails: five('solid', '#8a6552', '#f0e0d2') },
  { name: '먹색 풀컬러', cat: 'simple', nails: five('solid', '#1d1a1f', '#ffffff') },
  { name: '복숭아 그라데', cat: 'simple', nails: five('ombre', '#ff9a86', '#ffe9df') },
  { name: '클래식 프렌치', cat: 'french', nails: five('french', '#ffffff', '#f3c9c0') },
  { name: '레드 얇은 프렌치', cat: 'french', nails: five('mfrench', '#c4122f', '#f3cdc4') },
  { name: '블랙 브이', cat: 'french', nails: five('vfrench', '#1c191d', '#f0cdc3') },
  { name: '코발트 하프문', cat: 'french', nails: five('moon', '#2747c9', '#f3d9d2') },
  { name: '와인 자석', cat: 'shine', nails: five('cat', '#5c0b25', '#ff9db4') },
  { name: '숲속 자석', cat: 'shine', nails: five('cat', '#0f3b32', '#a8f0cf') },
  { name: '실버 크롬', cat: 'shine', nails: five('chrome', '#b9bdc6', '#ffffff') },
  { name: '로즈골드 크롬', cat: 'shine', nails: five('chrome', '#d99a87', '#fff1ea') },
  { name: '진주 오로라', cat: 'shine', nails: five('aurora', '#f4e6ea', '#ffffff') },
  { name: '샴페인 글리터', cat: 'shine', nails: [n('gfade', '#e2bb78', '#f6d9cd'), n('gfade', '#e2bb78', '#f6d9cd'), n('glitter', '#e2bb78', '#caa05c'), n('gfade', '#e2bb78', '#f6d9cd'), n('gfade', '#e2bb78', '#f6d9cd')] },
  { name: '눈 오는 밤', cat: 'art', nails: [n('solid', '#1f3159', '#ffffff'), n('snow', '#1f3159', '#ffffff'), n('gfade', '#e8eefc', '#8fa6d6'), n('snow', '#8fa6d6', '#ffffff'), n('solid', '#1f3159', '#ffffff')] },
  { name: '크리스마스 체크', cat: 'art', nails: [n('solid', '#9d1029', '#ffffff'), n('check', '#a5142e', '#f7ede1'), n('solid', '#174a37', '#ffffff'), n('ribbon', '#f7ede1', '#a5142e'), n('solid', '#9d1029', '#ffffff')] },
  { name: '진주 리본', cat: 'art', nails: [n('syrup', '#f8d9d8', '#fff'), n('pearl', '#f8d9d8', '#ffffff'), n('ribbon', '#f8d9d8', '#ffffff'), n('mfrench', '#ffffff', '#f8d9d8'), n('pearl', '#f8d9d8', '#ffffff')] },
  { name: '하트 프렌치', cat: 'art', nails: [n('french', '#d8294c', '#f7d3cd'), n('heart', '#fbe3de', '#d8294c'), n('french', '#d8294c', '#f7d3cd'), n('heart', '#d8294c', '#fff0ee'), n('french', '#d8294c', '#f7d3cd')] },
  { name: '데이지 정원', cat: 'art', nails: [n('solid', '#8fb7e8', '#fff'), n('daisy', '#8fb7e8', '#ffffff'), n('solid', '#ffe08a', '#fff'), n('daisy', '#f6cfd6', '#ffffff'), n('solid', '#8fb7e8', '#fff')] },
  { name: '블랙 마블', cat: 'art', nails: [n('solid', '#26232a', '#fff'), n('marble', '#f7f3f0', '#5a5560'), n('line', '#26232a', '#e2bb78'), n('marble', '#f7f3f0', '#5a5560'), n('solid', '#26232a', '#fff')] },
  { name: '호피 포인트', cat: 'art', nails: [n('solid', '#5e3420', '#fff'), n('tort', '#c98237', '#3a1c10'), n('mfrench', '#5e3420', '#efcfbd'), n('tort', '#c98237', '#3a1c10'), n('solid', '#5e3420', '#fff')] },
  { name: '트위드 재킷', cat: 'art', nails: [n('solid', '#f0b7c1', '#fff'), n('tweed', '#f0b7c1', '#ffffff'), n('pearl', '#f0b7c1', '#ffffff'), n('tweed', '#f0b7c1', '#ffffff'), n('solid', '#f0b7c1', '#fff')] }
];
const COLORS = ['#a80d2c','#d8294c','#ff5b5b','#ff9a86','#f0b7c1','#f8d9d8','#fbe9e4','#ffffff','#ffe08a','#e2bb78','#c98237','#8a6552','#5e3420','#5c0b25','#8d5a9e','#c9b3e6','#8fb7e8','#2747c9','#1f3159','#0f3b32','#5f8f6b','#b7d8b0','#b9bdc6','#1d1a1f'];

const rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); };
const rgba = (h, a) => `rgba(${rgb(h).join()},${a})`;
const mix = (h1, h2, t) => { const a = rgb(h1), b = rgb(h2); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const rng = s => () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
const nailRatio = len => 1.14 + len * 1.35;

function nailPath(c, w, h, shape) {
  const cu = w * .34, m = w / 2;
  c.beginPath(); c.moveTo(0, cu);
  c.bezierCurveTo(w * .02, cu * .28, w * .2, 0, m, 0);
  c.bezierCurveTo(w * .8, 0, w * .98, cu * .28, w, cu);
  if (shape === 'square' || shape === 'squoval') {
    const r = w * (shape === 'square' ? .1 : .3);
    c.lineTo(w, h - r); c.quadraticCurveTo(w, h, w - r, h); c.lineTo(r, h); c.quadraticCurveTo(0, h, 0, h - r);
  } else if (shape === 'round') {
    const y = h - w * .46; c.lineTo(w, y); c.bezierCurveTo(w, h - w * .1, w * .76, h, m, h); c.bezierCurveTo(w * .24, h, 0, h - w * .1, 0, y);
  } else if (shape === 'almond') {
    const y = cu + (h - cu) * .3; c.lineTo(w, y); c.bezierCurveTo(w * .99, h * .8, w * .73, h, m, h); c.bezierCurveTo(w * .27, h, w * .01, h * .8, 0, y);
  } else if (shape === 'coffin') {
    const y = cu + (h - cu) * .25; c.lineTo(w, y); c.lineTo(w * .79, h - w * .05); c.quadraticCurveTo(w * .77, h, w * .7, h); c.lineTo(w * .3, h); c.quadraticCurveTo(w * .23, h, w * .21, h - w * .05); c.lineTo(0, y);
  } else {
    const y = cu + (h - cu) * .2; c.lineTo(w, y); c.bezierCurveTo(w * .9, h * .72, w * .6, h * .93, m, h); c.bezierCurveTo(w * .4, h * .93, w * .1, h * .72, 0, y);
  }
  c.closePath();
}

const shapeAt = {
  heart(c, x, y, r) { c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * 1.7, y - r * .1, x - r * .8, y - r * 1.3, x, y - r * .35); c.bezierCurveTo(x + r * .8, y - r * 1.3, x + r * 1.7, y - r * .1, x, y + r); c.fill(); },
  star(c, x, y, r) { c.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * .45 : r, t = i * Math.PI / 5 - Math.PI / 2; c.lineTo(x + q * Math.cos(t), y + q * Math.sin(t)); } c.fill(); },
  daisy(c, x, y, r, mid) { for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3; c.beginPath(); c.ellipse(x + r * .62 * Math.cos(t), y + r * .62 * Math.sin(t), r * .42, r * .3, t, 0, 7); c.fill(); } c.fillStyle = mid; c.beginPath(); c.arc(x, y, r * .3, 0, 7); c.fill(); },
  pearl(c, x, y, r) { c.fillStyle = 'rgba(60,20,20,.28)'; c.beginPath(); c.arc(x + r * .12, y + r * .22, r, 0, 7); c.fill(); const g = c.createRadialGradient(x - r * .35, y - r * .35, r * .05, x, y, r); g.addColorStop(0, '#fff'); g.addColorStop(.5, '#f6ece6'); g.addColorStop(.85, '#d9c6c1'); g.addColorStop(1, '#efe2dd'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
};

function sparkle(c, w, y0, y1, col, count, tilt, seed, fade) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const x = r() * w, u = r(), y = y0 + (fade ? Math.pow(u, .5) : u) * (y1 - y0), ph = r() * 6.28, s = 1 + r() * r() * 5.5;
    const tw = .5 + .5 * Math.sin(ph + tilt * 14);
    c.fillStyle = tw > .82 ? '#ffffff' : tw > .4 ? mix(col, '#ffffff', tw * .5) : mix(col, '#2a1408', .35 - tw * .3);
    c.globalAlpha = .55 + tw * .45; c.fillRect(x, y, s, s * (.7 + r() * .5));
  }
  c.globalAlpha = 1;
}

function paint(c, w, h, s, tilt, f) {
  const { k, a, b } = s, nat = w * 1.14, base = (col, al) => { c.fillStyle = rgba(col, al); c.fillRect(0, 0, w, h); };
  const lg = (x0, y0, x1, y1, st) => { const g = c.createLinearGradient(x0, y0, x1, y1); st.forEach(([p, q]) => g.addColorStop(Math.min(1, Math.max(0, p)), q)); return g; };
  const smile = (y, d) => { c.beginPath(); c.moveTo(-2, y - d); c.quadraticCurveTo(w / 2, y + d, w + 2, y - d); c.lineTo(w + 2, h + 2); c.lineTo(-2, h + 2); c.closePath(); c.fill(); };
  const r = rng(977 + f * 131);
  switch (k) {
    case 'solid': base(a, 1); break;
    case 'syrup': base(a, .62); c.fillStyle = lg(0, 0, 0, h, [[0, rgba(a, 0)], [1, rgba(a, .8)]]); c.fillRect(0, 0, w, h); break;
    case 'french': base(b, .8); c.fillStyle = a; smile(h - w * .3, w * .16); break;
    case 'mfrench': base(b, .8); c.strokeStyle = a; c.lineWidth = w * .2; nailPath(c, w, h, s._shape); c.save(); c.beginPath(); c.rect(0, h - w * .42, w, w); c.clip(); nailPath(c, w, h, s._shape); c.stroke(); c.restore(); break;
    case 'vfrench': base(b, .8); c.fillStyle = a; c.beginPath(); c.moveTo(0, h - w * .62); c.lineTo(w / 2, h - w * .12); c.lineTo(w, h - w * .62); c.lineTo(w, h); c.lineTo(0, h); c.fill(); break;
    case 'moon': base(a, 1); c.fillStyle = b; c.beginPath(); c.ellipse(w / 2, w * .02, w * .4, w * .3, 0, 0, 7); c.fill(); break;
    case 'ombre': c.fillStyle = lg(0, h * .1, 0, h * .92, [[0, rgba(b, .85)], [1, a]]); c.fillRect(0, 0, w, h); break;
    case 'glitter': base(mix(a, b, .5), 1); sparkle(c, w, 0, h, a, 1500, tilt, 11 + f); break;
    case 'gfade': base(b, .75); sparkle(c, w, h * .15, h, a, 900, tilt, 11 + f, 1); break;
    case 'cat': {
      base(a, 1); c.save(); c.translate(w * (.5 + tilt * .55), h / 2); c.rotate(-.5);
      const g = c.createLinearGradient(-w * .42, 0, w * .42, 0); [[0, 0], [.3, .22], [.5, .95], [.7, .22], [1, 0]].forEach(([p, q]) => g.addColorStop(p, rgba(b, q)));
      c.fillStyle = g; c.fillRect(-w * .42, -h, w * .84, h * 2); c.restore();
      c.globalAlpha = .35; sparkle(c, w, 0, h, mix(a, b, .6), 260, tilt, 5 + f); break;
    }
    case 'chrome': {
      const t = tilt * .5, d = mix(a, '#241d26', .55), l = mix(a, '#ffffff', .75);
      c.fillStyle = lg(0, 0, w, h * .25, [[0, d], [.16 + t * .3, a], [.34 + t, l], [.46 + t, '#ffffff'], [.56 + t, mix(a, d, .5)], [.74 + t * .5, a], [.9, l], [1, d]]); c.fillRect(0, 0, w, h);
      c.fillStyle = lg(0, 0, 0, h, [[0, 'rgba(255,255,255,.35)'], [.4, 'rgba(255,255,255,0)'], [1, rgba(d, .35)]]); c.fillRect(0, 0, w, h); break;
    }
    case 'aurora': {
      base(a, .92); const H = 360 * (.5 + tilt);
      c.globalAlpha = .5; c.fillStyle = lg(0, 0, w, h, [0, .25, .5, .75, 1].map((p, i) => [p, `hsl(${(H + i * 62) % 360} 85% 80%)`])); c.fillRect(0, 0, w, h); c.globalAlpha = 1;
      c.fillStyle = lg(w * (.1 + tilt * .6), 0, w * (.9 + tilt * .6), h * .3, [[0, 'rgba(255,255,255,0)'], [.5, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(0, 0, w, h); break;
    }
    case 'marble': base(a, 1); for (let i = 0; i < 7; i++) { c.strokeStyle = rgba(b, .15 + r() * .5); c.lineWidth = i < 3 ? 7 + r() * 8 : 1 + r() * 2.2; if (i < 3) c.strokeStyle = rgba(b, .16); let x = r() * w, y = -5; c.beginPath(); c.moveTo(x, y); while (y < h + 9) { const q = (r() - .5) * 70; c.quadraticCurveTo(x + q, y + 14, x += (r() - .42) * 50, y += 20 + r() * 26); } c.stroke(); } break;
    case 'check': { base(b, 1); const q = w / 5; c.fillStyle = rgba(a, .55); for (let i = 0; i < w / q; i += 2) c.fillRect(i * q, 0, q, h); for (let i = 0; i < h / q; i += 2) c.fillRect(0, i * q, w, q); c.strokeStyle = 'rgba(226,187,120,.9)'; c.lineWidth = 2; for (let x = q * 1.5; x < w; x += q * 2) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } break; }
    case 'tweed': base(a, 1); c.lineWidth = 3; for (let i = 0; i < 520; i++) { const x = Math.floor(r() * w / 7) * 7, y = Math.floor(r() * h / 7) * 7, v = r() > .5; c.strokeStyle = [b, mix(a, '#4a2030', .55), mix(a, '#ffffff', .4), '#e2bb78'][Math.floor(r() * 3.35)]; c.globalAlpha = .75; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (v ? 9 : 1), y + (v ? 1 : 9)); c.stroke(); } c.globalAlpha = 1; break;
    case 'tort': base(a, 1); for (let i = 0; i < 26; i++) { c.fillStyle = rgba(b, .3 + r() * .55); c.beginPath(); c.ellipse(r() * w, r() * h, 8 + r() * 20, 6 + r() * 12, r() * 3, 0, 7); c.fill(); } break;
    case 'line': base(a, 1); c.strokeStyle = b; c.lineWidth = 4; c.beginPath(); c.moveTo(w * .28, 0); c.lineTo(w * .28, h); c.moveTo(w * .28, h * .55); c.lineTo(w, h * .3); c.stroke(); break;
    case 'dots': base(a, 1); c.fillStyle = b; for (let y = 14, j = 0; y < h; y += 26, j++) for (let x = j % 2 ? 14 : 30; x < w; x += 33) { c.beginPath(); c.arc(x, y, 6.5, 0, 7); c.fill(); } break;
    case 'heart': base(a, 1); c.fillStyle = b; shapeAt.heart(c, w * .5, h * .5, w * .23); shapeAt.heart(c, w * .24, h * .24, w * .08); shapeAt.heart(c, w * .74, h * .76, w * .08); break;
    case 'star': base(a, 1); c.fillStyle = b; [[.5, .46, .2], [.25, .24, .09], [.76, .26, .06], [.3, .74, .07], [.72, .72, .11]].forEach(p => shapeAt.star(c, p[0] * w, p[1] * h, p[2] * w)); break;
    case 'daisy': base(a, 1);[[.32, .3, .23], [.72, .55, .2], [.34, .8, .17]].forEach(p => { c.fillStyle = b; shapeAt.daisy(c, p[0] * w, p[1] * h, p[2] * w, '#f2b632'); }); break;
    case 'snow': base(a, 1); c.strokeStyle = c.fillStyle = b; c.lineCap = 'round'; [[.46, .44, .27], [.78, .8, .13]].forEach(([x, y, q]) => { c.lineWidth = q * 15; for (let i = 0; i < 6; i++) { c.save(); c.translate(x * w, y * h); c.rotate(i * Math.PI / 3 + .2); const R = q * w; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -R); c.moveTo(0, -R * .55); c.lineTo(R * .26, -R * .82); c.moveTo(0, -R * .55); c.lineTo(-R * .26, -R * .82); c.stroke(); c.restore(); } }); for (let i = 0; i < 16; i++) { c.beginPath(); c.arc(r() * w, r() * h, 1.2 + r() * 2.6, 0, 7); c.fill(); } break;
    case 'pearl': base(a, .75);[.2, .35, .5, .65, .8].forEach((x, i) => shapeAt.pearl(c, x * w, h * .16 + w * .13 * (1 - Math.pow((x - .5) / .3, 2)), w * (i === 2 ? .1 : .065))); break;
    case 'ribbon': {
      base(a, a === '#f7ede1' ? 1 : .8); const x = w / 2, y = h * .42, q = w * .3, dk = mix(b, '#5a1c28', .22);
      c.fillStyle = b; c.strokeStyle = dk; c.lineWidth = 2;
      for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + d * q * .5, y + q * .5, x + d * q * .75, y + q * 1.5); c.lineTo(x + d * q * .35, y + q * 1.35); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + d * q * .5, y - q * .95, x + d * q * 1.35, y - q * .7, x + d * q * 1.2, y); c.bezierCurveTo(x + d * q * 1.3, y + q * .6, x + d * q * .5, y + q * .5, x, y); c.fill(); c.stroke(); }
      shapeAt.pearl(c, x, y, w * .075); break;
    }
  }
}

const tiles = new Map();
function nailTile(spec, shape, len, matte, tilt, finger, flat) { // flat: 빛을 뺀 디자인만
  const q = Math.round(Math.max(-1, Math.min(1, tilt)) * 14);
  const key = [spec.k, spec.a, spec.b, shape, Math.round(len * 40), +matte, q, finger, +!!flat].join();
  let t = tiles.get(key); if (t) { tiles.delete(key); tiles.set(key, t); return t; }
  tilt = q / 14; const w = TW, h = Math.round(TW * nailRatio(Math.round(len * 40) / 40));
  t = document.createElement('canvas'); t.width = w; t.height = h; const c = t.getContext('2d');
  c.save(); nailPath(c, w, h, shape); c.clip(); paint(c, w, h, { ...spec, _shape: shape }, tilt, finger); c.globalAlpha = 1;
  if (flat) { c.restore(); tiles.set(key, t); if (tiles.size > 700) tiles.delete(tiles.keys().next().value); return t; }
  // 손톱의 가로 곡면
  let g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(40,5,15,.38)'); g.addColorStop(.2, 'rgba(40,5,15,.06)'); g.addColorStop(.5, 'rgba(255,255,255,.05)'); g.addColorStop(.82, 'rgba(40,5,15,.1)'); g.addColorStop(1, 'rgba(40,5,15,.42)');
  c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(0, 0, w, h);
  g = c.createLinearGradient(0, 0, 0, w * .3); g.addColorStop(0, 'rgba(40,5,15,.22)'); g.addColorStop(1, 'rgba(40,5,15,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w * .3);
  const hx = w * (.33 + tilt * .4);
  if (matte) { g = c.createRadialGradient(hx, h * .4, 0, hx, h * .4, w * .8); g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
  else {
    const y0 = w * .24, y1 = h - w * .22;
    g = c.createLinearGradient(hx - w * .3, 0, hx + w * .3, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(255,255,255,.88)'); g.addColorStop(.5, 'rgba(255,255,255,.42)'); g.addColorStop(1, 'rgba(255,255,255,.05)');
    c.fillStyle = g; c.beginPath(); c.moveTo(hx - w * .035, y1); c.quadraticCurveTo(hx - w * .1, (y0 + y1) / 2, hx - w * .02, y0); c.quadraticCurveTo(hx + w * .1, y0 - w * .03, hx + w * .065, y0 + w * .12); c.quadraticCurveTo(hx + w * .01, (y0 + y1) / 2, hx - w * .035, y1); c.fill();
    c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.ellipse(w * (.78 + tilt * .1), h * .62, w * .025, h * .17, .05, 0, 7); c.fill();
  }
  c.restore();
  tiles.set(key, t); if (tiles.size > 700) tiles.delete(tiles.keys().next().value);
  return t;
}
