// 브라우저로 실제 페이지를 열어 확인한다. Chrome 위치가 다르면 CHROME_PATH 로 알려 준다
const { test, before, after } = require('node:test'), assert = require('node:assert'), http = require('http'), fs = require('fs'), path = require('path'), pp = require('puppeteer-core');
const ROOT = path.join(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript' };
let srv, browser, url, hits = [];

before(async () => {
  srv = http.createServer((q, r) => {
    const p = decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'), f = path.join(ROOT, p); hits.push(p.slice(1));
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => srv.listen(0, ok)); url = `http://localhost:${srv.address().port}/`;
  browser = await pp.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
});
after(async () => { await browser?.close(); srv?.close(); });
const open = async (q = '') => { const p = await browser.newPage(); await p.goto(url + q, { waitUntil: 'domcontentloaded' }); return p; };

test('빛을 받는 면은 주변보다 밝은 손가락에서 더 밝아진다', async () => {
  const p = await open();
  const [plain, bright] = await p.evaluate(() => [1, 1.15].map(near => {
    const N = { i: 2, f: [0, -1, 0], l: [1, 0, 0], d: [0, 0, -1], near, shade: 0, tilt: 0 };
    const h = lightTile(N, { k: 'solid', a: '#a05060', b: '#ffffff' }, 'round', .3, true, [230, 190, 180], { ...LIGHT, L: [0, 0, -1] });
    const d = lit.getImageData(TW / 2 - 4, Math.round(h * .85), 8, 4).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4);
  }));
  await p.close(); assert.ok(bright > plain + 6, `밝은 손가락 ${bright}, 보통 ${plain}`);
});

test('사진에서 손을 못 찾으면 기준을 낮추고, 가운데를 확대해 다시 찾는다', async () => {
  const p = await open();
  const out = await p.evaluate(async () => {
    const log = []; let conf = DETECT, cur;
    engine = { setOptions: o => conf = o.minDetectionConfidence, reset() {}, send: async ({ image }) => { cur = [conf, image.width, image.height]; if (log.at(-1)?.join() !== cur.join()) log.push(cur); const hit = image.width === image.height; collect({ multiHandLandmarks: hit ? [[{ x: .5, y: .25, z: .1 }]] : [], multiHandedness: hit ? [{ label: 'Left' }] : [] }); } };
    const c = document.createElement('canvas'); c.width = 400; c.height = 800;
    const r = await detectPhoto(c); return { log, lm: r.multiHandLandmarks[0][0], conf, left: collect };
  });
  await p.close();
  assert.deepStrictEqual(out.log, [[.55, 400, 800], [.15, 400, 800], [.15, 400, 400]]);
  assert.deepStrictEqual(out.lm, { x: .5, y: .375, z: .1 }); // 확대한 좌표를 원래 사진 좌표로 되돌린다
  assert.strictEqual(out.conf, .55); assert.strictEqual(out.left, null);
});

test('다시 방문하면 인식 파일을 새로 받지 않는다', async () => {
  const big = f => /\.part\d$|binarypb$/.test(f); let p = await open(); hits = [];
  await p.evaluate(() => loadEngine(() => {}).then(() => 1)); assert.strictEqual(hits.filter(big).length, 7);
  await p.waitForFunction(() => engineSaved()); await p.close();
  p = await open(); hits = []; const last = await p.evaluate(async () => { let v; await loadEngine(x => v = x); return v; });
  await p.close(); assert.deepStrictEqual(hits.filter(big), []); assert.strictEqual(last, 1);
});

test('손톱 인식 모델이 실제 손톱 자리와 너비를 찾는다', async () => {
  const p = await open();
  const out = await p.evaluate(async () => {
    const get = async f => { const i = await createImageBitmap(await (await fetch('tests/fixtures/' + f)).blob()), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c; };
    const img = await get('hand.jpg'), mc = await get('hand-mask.jpg'), W = mc.width, H = mc.height, d = mc.getContext('2d').getImageData(0, 0, W, H).data, on = i => d[i * 4] > 127, seen = new Uint8Array(W * H), net = await loadNailNet(), res = [];
    for (let s = 0; s < W * H; s++) { if (seen[s] || !on(s)) continue; const st = [s], pt = []; seen[s] = 1; while (st.length) { const o = st.pop(); pt.push([o % W, o / W | 0]); for (const q of [o - 1, o + 1, o - W, o + W]) if (q >= 0 && q < W * H && !seen[q] && on(q)) { seen[q] = 1; st.push(q); } }
      if (pt.length < 250) continue; const c = [0, 1].map(j => pt.reduce((a, b) => a + b[j], 0) / pt.length), w = Math.sqrt(pt.length / 1.1); // 일부러 너비의 25% 어긋난 자리에서 시작한다
      const r = measureNail(net, img, [c[0] + w * .25, c[1] - w * .2], [0, 1], w * 1.15, 2); if (!r) { res.push(9); continue; } const m = [0, 1].map(j => r.root[j] + r.u[j] * r.len / 2); res.push(Math.hypot(m[0] - c[0], m[1] - c[1]) / w); }
    return res;
  });
  await p.close(); assert.ok(out.length >= 4); assert.ok(out.filter(e => e < .15).length >= out.length - 1, out.map(e => e.toFixed(2)).join(' '));
});

test('비교 화면은 ?try 를 붙였을 때만 나온다', async () => {
  let p = await open(); assert.strictEqual(await p.$$eval('.top .chips button', b => b.length), 0); await p.close();
  p = await open('?try'); assert.strictEqual(await p.$$eval('.top .chips button', b => b.length), 3); await p.close();
});

test('짧고 넓은 손톱도 옆으로 돌아가지 않는다', async () => {
  const p = await open();
  const deg = await p.evaluate(() => {
    const a = 3 * Math.PI / 180, blob = () => { const m = new Float32Array(NM * NM); for (let y = 0; y < NM; y++) for (let x = 0; x < NM; x++) { const X = x - 15.5, Y = y - 15.5, u = X * Math.cos(a) + Y * Math.sin(a), v = Y * Math.cos(a) - X * Math.sin(a); m[y * NM + x] = (u / 6) ** 2 + (v / 4.2) ** 2 < 1 ? .95 : .02; } return m; };
    const keep = runNet; runNet = blob; const c = document.createElement('canvas'); c.width = c.height = 200; const r = measureNail({}, c, [100, 100], [0, -1], 40, 2); runNet = keep; return Math.atan2(r.u[0], -r.u[1]) * 180 / Math.PI;
  });
  await p.close(); assert.ok(Math.abs(deg) < 8, `${deg}도`);
});

test('예전 맞춤 값은 한 번만 지우고, 다른 설정은 남긴다', async () => {
  const p = await open(), read = () => p.evaluate(() => JSON.parse(localStorage.getItem('nailroom.v1')));
  await p.evaluate(() => { const n = { k: 'solid', a: '#112233', b: '#ffffff' }, f = { fw: 90, fy: 5, fx: 3 }; localStorage.setItem('nailroom.v1', JSON.stringify({ v: 2, name: '내 네일', nails: [n, n, n, n, n], len: 60, fw: 120, fy: 20, fx: -10, fmir: false, ff: [f, f, f, f, f] })); });
  await p.reload(); await p.$eval('#len', e => { e.value = 61; e.dispatchEvent(new Event('input')); }); let s = await read();
  assert.deepStrictEqual([s.v, s.fw, s.fy, s.fx, s.ff[0].fw, s.fmir, s.name, s.len], [3, 100, 0, 0, 100, false, '내 네일', 61]);
  await p.$eval('#fy', e => { e.value = 12; e.dispatchEvent(new Event('input')); }); await p.reload(); s = await read(); await p.close(); assert.strictEqual(s.fy, 12);
});

// 손톱을 그릴 때 넘긴 값을 적어 둔다
const spy = p => p.evaluate(() => { const real = drawNail3D; window.drawn = []; drawNail3D = (c, N, ...a) => { drawn.push({ i: N.i, at: !!N.at, W: a[6].W, x: a[6].x, y: a[6].y, len: a[2], real: N.real }); return real(c, N, ...a); }; });
const wearPhoto = async p => { await spy(p); await (await p.$('#photo')).uploadFile(path.join(__dirname, 'fixtures/hand.jpg')); await p.waitForFunction(() => /착용 중|못했어요/.test(document.getElementById('msg').textContent), { timeout: 60000 }); return p.evaluate(() => drawn); };
const slide = (p, id, v) => p.evaluate((id, v) => { drawn.length = 0; const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input')); return drawn; }, id, v);

test('손톱 인식 파일이 없으면 관절로 짐작한 자리에 그린다', async () => {
  const p = await browser.newPage(); await p.setRequestInterception(true); p.on('request', r => r.url().includes('nailnet.bin') ? r.abort() : r.continue()); await p.goto(url, { waitUntil: 'domcontentloaded' });
  const d = await wearPhoto(p); await p.close(); assert.ok(d.length >= 4); assert.ok(d.every(n => !n.at));
});

test('손톱 인식 파일이 멈춰 있어도 오래 기다리지 않고, 늦게 오면 사진에 반영한다', async () => {
  const p = await browser.newPage(); let go; await p.setRequestInterception(true); p.on('request', r => { if (r.url().includes('nailnet.bin')) go = () => r.continue(); else r.continue(); }); await p.goto(url, { waitUntil: 'domcontentloaded' });
  const d = await wearPhoto(p); assert.ok(d.length >= 4 && d.every(n => !n.at)); await p.evaluate(() => { drawn.length = 0; }); go();
  await p.waitForFunction(() => drawn.some(n => n.at), { timeout: 20000 }); await p.close();
});

test('평소 화면에서도 인식한 손톱 자리에 그리고, 맞춤 값을 그 위에 더한다', async () => {
  const p = await open(), a = await wearPhoto(p); assert.ok(a.filter(n => n.at).length >= 4); const at = d => d.find(n => n.at && n.i === 2), n = at(a);
  const y = at(await slide(p, 'fy', 30)); assert.ok(Math.abs(y.y - .3 * n.W) < 1e-6); await slide(p, 'fy', 0);
  const x = at(await slide(p, 'fx', -20)); assert.ok(Math.abs(x.x + .2 * n.W) < 1e-6); await slide(p, 'fx', 0);
  const w = at(await slide(p, 'fw', 120)); assert.ok(Math.abs(w.W - 1.2 * n.W) < 1e-6); await slide(p, 'fw', 100); await slide(p, 'fy', -30);
  const s = at(await slide(p, 'len', 0)); await p.close(); assert.ok((1.14 + 1.35 * s.len) * s.W + s.y >= s.real); // 뿌리 쪽으로 옮겨도 진짜 손톱 끝을 덮는다
});

test('손을 놓치거나 두 번 인식하거나 잘못 재도 손톱 크기가 튀지 않는다', async () => {
  const p = await open();
  const out = await p.evaluate(() => {
    let T = 1e6, seed = 7; performance.now = () => T; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5;
    // 손가락을 편 손. 손목에서 가운데 마디까지 200픽셀
    const hand = (x0, z = 1) => { const q = [[0, 0], [-60, -40], [-100, -90], [-130, -130], [-150, -165]]; for (const [x, h] of [[-50, 195], [0, 200], [45, 190], [85, 170]]) for (const k of [0, 70, 115, 150]) q.push([x, -h - k]); return q.map(([x, y]) => ({ x: (x0 + x * z + rnd() * 3) / 1280, y: (600 + y * z + rnd() * 3) / 720, z: 0 })); };
    const src = document.createElement('canvas'); let n = 0; measureNail = (net, s, c, u, w) => { n++; if (n % 7 === 0) return null; const W = 22 * zoom * (1 + rnd() * .3), o = 12 * zoom; return { root: [c[0] - u[0] * o, c[1] - u[1] * o], u, w: W, len: W * 1.3 * (1 + rnd() * .3) }; }; readNailLight = () => null;
    let zoom = 1; const step = (list, dt = 66) => { T += dt; const h = solveHands(list, 1280, 720, null, false); refineNails({}, src, h, false); return h; };
    const w = h => h.nails[2].wide * Math.hypot(h.nails[2].l[0], h.nails[2].l[1]), R = (x, z) => ({ lm: hand(x, z), right: true }), L = x => ({ lm: hand(x), right: false });
    const ws = []; for (let i = 0; i < 160; i++) { const h = step([R(500)]); if (i > 60) ws.push(w(h[0])); }
    const calm = (Math.max(...ws) - Math.min(...ws)) / ws[0], one = R(500), dup = step([one, { lm: one.lm.map(q => ({ ...q, x: q.x + .004 })), right: true }]).length, two = step([R(500), L(900)]).length;
    const back = w(step([R(560)], 3000)[0]) / ws.at(-1); let far; for (let i = 0; i < 25; i++) { zoom = 1 + .4 * Math.min(1, i / 15); far = w(step([R(500, zoom)])[0]) / ws.at(-1); }
    // 두 손을 보여 준 뒤 오른손, 왼손 차례로 사라졌다가 오른손이 왼손 자리에 나타나면 오른손의 기억을 쓴다
    zoom = 1; for (let i = 0; i < 9; i++) step([R(500), L(900)]); const [mr, ml] = step([R(500), L(900)]).map(h => h.mem); step([L(900)]); step([L(900)], 700); const side = step([R(900)], 2000)[0].mem === mr && ml !== mr;
    const jump = step([R(300)], 300)[0]; return { calm, dup, two, back, far, side, quick: jump.mem === mr, near: Math.abs(jump.nails[2].tip[0] - 300) };
  });
  await p.close(); assert.ok(out.calm < .06, `가만히 있을 때 ${out.calm}`); assert.strictEqual(out.dup, 1); assert.strictEqual(out.two, 2);
  assert.ok(out.side && out.quick); assert.ok(out.near < 30, `빠르게 옮긴 손 ${out.near}`); assert.ok(Math.abs(out.back - 1) < .06, `다시 찾았을 때 ${out.back}`); assert.ok(Math.abs(out.far - 1.4) < .1, `가까이 왔을 때 ${out.far}`);
});

test('네일의 밝기, 조명 색, 흐림, 노이즈가 화면을 따라간다', async () => {
  const p = await open(); await wearPhoto(p);
  const out = await p.evaluate(async () => {
    const im = await createImageBitmap(await (await fetch('tests/fixtures/hand.jpg')).blob()), W = im.width, H = im.height; let seed = 5; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647 - .5;
    const base = document.createElement('canvas'); base.width = W; base.height = H; base.getContext('2d').drawImage(im, 0, 0); const r = await detectPhoto(base), lm = r.multiHandLandmarks[0];
    const see = ({ mul = [1, 1, 1], blur = 0, noise = 0 }) => {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); if (blur) g.filter = `blur(${blur}px)`; g.drawImage(im, 0, 0); g.filter = 'none';
      const d = g.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const n = (rnd() + rnd() + rnd()) * noise * 2; for (let j = 0; j < 3; j++) d.data[i + j] = d.data[i + j] * mul[j] + n; } g.putImageData(d, 0, 0);
      tracks = []; const pr = { data: d.data, W, H, k: 1 }, hand = solveHands([{ lm, right: true }], W, H, pr, true)[0], E = { ...LIGHT }; readScene(E, pr, hand.skin, true); readQuality(E, g, hand, true); hand.nails.forEach(n => n.skin = hand.skin);
      // 손톱 하나를 회색 네일로 그려 화면에 나온 색과 거칠기를 잰다
      const o = document.createElement('canvas'); o.width = o.height = 160; const N = { i: 2, tip: [80, 20, 0], at: [80, 40], f: [0, 1, 0], l: [1, 0, 0], d: [0, 0, -1], w: 50, face: 1 }; drawNail3D(o.getContext('2d'), N, { k: 'solid', a: '#909090', b: '#ffffff' }, 'round', .3, true, [230, 190, 180], E, { W: 50, alpha: 1, lift: 0, x: 0, y: 0, noShadow: true });
      const q = o.getContext('2d').getImageData(68, 50, 24, 20).data, m = [0, 0, 0]; let rough = 0; for (let i = 0; i < q.length; i += 4) { for (let j = 0; j < 3; j++) m[j] += q[i + j] / 480; if (i % 96) rough += Math.abs(q[i] - q[i - 4]) / 460; } return { m, rough, sx: E.sx, sy: E.sy };
    };
    return { clean: see({}), dark: see({ mul: [.45, .45, .45] }), warm: see({ mul: [1, .82, .55] }), blur: see({ blur: 3 }), noisy: see({ noise: 14 }) };
  });
  await p.close(); const { clean, dark, warm, blur, noisy } = out, near = (a, b, e, t) => assert.ok(Math.abs(a / b - 1) < e, `${t}: ${a.toFixed(2)} 이어야 할 값 ${b.toFixed(2)}`);
  near(dark.m[1] / clean.m[1], .45, .15, '어두움'); near(warm.m[2] / warm.m[0], .55 * clean.m[2] / clean.m[0], .12, '노란 조명');
  assert.ok(blur.sx > clean.sx + 1.2 && blur.sy > clean.sy + 1.2, `흐림 ${clean.sx} → ${blur.sx}`); assert.ok(noisy.rough > clean.rough + 3, `노이즈 ${clean.rough} → ${noisy.rough}`); assert.ok(clean.sx < 1.6 && clean.sy < 1.6, `또렷한 사진을 흐리다고 읽음 ${clean.sx}, ${clean.sy}`);
});

test('기울어진 손가락, 어두운 노이즈, 피부색과 피부 결에 화면을 잘못 읽지 않는다', async () => {
  const p = await open();
  const out = await p.evaluate(() => {
    let seed = 7; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647 - .5;
    const see = ({ deg = 0, blur = 0, noise = 0, mul = [1, 1, 1], skin = [216, 168, 140], wall = [190, 190, 190], crease = 0 }) => {
      const c = document.createElement('canvas'); c.width = c.height = 400; const g = c.getContext('2d'), a = deg * Math.PI / 180, f = [Math.sin(a), -Math.cos(a)], css = v => `rgb(${v.join()})`;
      g.fillStyle = css(wall); g.fillRect(0, 0, 400, 400); if (blur) g.filter = `blur(${blur}px)`; g.strokeStyle = css(skin); g.lineCap = 'round'; g.lineWidth = 60; g.beginPath(); g.moveTo(200, 200); g.lineTo(200 - f[0] * 300, 200 - f[1] * 300); g.stroke(); g.filter = 'none';
      const d = g.getImageData(0, 0, 400, 400); for (let i = 0; i < d.data.length; i += 4) for (let j = 0; j < 3; j++) d.data[i + j] = d.data[i + j] * mul[j] + (rnd() + rnd() + rnd()) * noise * 2 + crease * Math.sin((i >> 2) / 400 * 1.1); g.putImageData(d, 0, 0);
      const E = { ...LIGHT }, sk = skin.map((v, j) => v * mul[j]); readScene(E, { data: d.data, W: 400, H: 400, k: 1 }, sk, true); readQuality(E, g, { nails: [{ i: 2, tip: [200, 200, 0], f: [...f, 0], w: 44 }], skin: sk }, true); return E;
    };
    const dark = [50, 50, 60];
    return { tilt: [0, 10, 20, 45, 70].map(deg => [see({ deg, wall: dark }), see({ deg, wall: dark, blur: 3 }), see({ deg, wall: dark, blur: 3, noise: 10, mul: [.5, .5, .5] })]), skins: [[240, 212, 198], [216, 168, 140], [150, 98, 68], [92, 58, 42]].map(skin => see({ skin })), dim: see({ mul: [.18, .13, .015] }), crease: see({ crease: 6 }).grain, noise: see({ noise: 10 }).grain };
  });
  await p.close();
  out.tilt.forEach(([sharp, soft, noisy], i) => { for (const k of ['sx', 'sy']) { assert.ok(sharp[k] < 1, `기울기 ${i}: 또렷한데 ${sharp[k]}`); assert.ok(soft[k] > 2.4 && soft[k] < 3.8, `기울기 ${i}: 흐림 3인데 ${soft[k]}`); assert.ok(noisy[k] > 1.8 && noisy[k] < 4.2, `기울기 ${i}: 어두운 노이즈에서 ${noisy[k]}`); } });
  out.skins.forEach((E, i) => { assert.ok(Math.max(...E.col) / Math.min(...E.col) < 1.15, `피부 ${i}: 흰빛인데 ${E.col}`); assert.ok(E.exp <= 1.05 && E.exp > .6, `피부 ${i}: 밝기 ${E.exp}`); });
  assert.ok(out.crease < 1, `피부 결을 노이즈로 읽음 ${out.crease}`); assert.ok(out.noise > 3, `노이즈를 놓침 ${out.noise}`);
  assert.ok(out.dim.exp < .3, `어두운 노란 조명 밝기 ${out.dim.exp}`);
});

test('손이 멈추면 네일도 멈추고, 떨리거나 움직이면 손을 따라간다', async () => {
  const p = await open();
  const out = await p.evaluate(async () => {
    // 가짜 카메라. 화면과 관절은 아래에서 직접 넣는다
    const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; const g = cv.getContext('2d', { willReadFrequently: true }); engine = { send: async () => {} }; netJob = Promise.resolve();
    navigator.mediaDevices.getUserMedia = async () => { const c = document.createElement('canvas'); c.width = c.height = 16; c.getContext('2d').fillRect(0, 0, 16, 16); return c.captureStream(30); };
    document.getElementById('camOn').click(); for (let i = 0; i < 100 && document.getElementById('dockLive').hidden; i++) await new Promise(ok => setTimeout(ok, 50));
    let T = performance.now() + 1e5, seed = 7, now = []; performance.now = () => T; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647 - .5;
    const base = [[0, 0], [-60, -40], [-100, -90], [-130, -130], [-150, -165]]; for (const [x, h] of [[-50, 195], [0, 200], [45, 190], [85, 170]]) for (const k of [0, 70, 115, 150]) base.push([x, -h - k]);
    drawNail3D = (c, N, sp, sh, ln, mt, pl, E, o) => { if (N.i === 2) now = [...N.tip, N.f[0], o.W]; };
    const step = (x, bad = 5, label = 'Left') => {
      T += 40; now = null; g.fillStyle = '#6d7f86'; g.fillRect(0, 0, 1280, 720); g.strokeStyle = '#d8a88c'; g.lineCap = 'round'; for (const f of [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [0, 9, 10, 11, 12], [0, 13, 14, 15, 16], [0, 17, 18, 19, 20]]) { g.lineWidth = 34; g.beginPath(); f.forEach(i => g.lineTo(x + base[i][0], 640 + base[i][1])); g.stroke(); }
      const d = g.getImageData(0, 0, 1280, 720), gain = 1 + .02 * rnd(); for (let i = 0; i < d.data.length; i++) if (i % 4 < 3) d.data[i] = d.data[i] * gain + rnd() * 16; g.putImageData(d, 0, 0);
      onHands({ image: cv, multiHandLandmarks: [base.map(([a, b]) => ({ x: (x + a + rnd() * bad) / 1280, y: (640 + b + rnd() * bad) / 720, z: rnd() * .01 }))], multiHandedness: [{ label }] }); return now && [now[0] - x, now[1] - 290, ...now.slice(3)];
    };
    const span = (a, j) => Math.max(...a.map(q => q[j])) - Math.min(...a.map(q => q[j])), all = a => a[0].map((_, j) => span(a, j));
    for (let i = 0; i < 50; i++) step(500); const calm = []; for (let i = 0; i < 80; i++) calm.push(step(500)); // 완전히 멈춘 손
    const shake = []; for (let i = 0; i < 60; i++) shake.push(step(500 + 2 * Math.sin(i / 5)));                    // 살짝 떨리는 손
    const go = []; let x = 500, last = null, leap = 0; for (let i = 0; i < 30; i++) { x += 12; const q = step(x); go.push(Math.abs(q[0])); if (last !== null) leap = Math.max(leap, Math.abs(q[0] - last)); last = q[0]; } // 빠르게 움직이는 손
    const stop = []; for (let i = 0; i < 45; i++) { if (i === 35) T += 700; /* 느린 기기에서 잠깐 멈칫한 경우 */ const q = step(x); if (i > 25) stop.push(q); } 
    x -= 50; let hop; for (let i = 0; i < 6; i++) hop = Math.abs(step(x)[0]); // 한 화면 만에 옆 손가락 자리로 옮긴 손
    let wrong = 0; T += 70000; step(x, 5, 'Right'); for (let i = 0; i < 30; i++) if (!step(x)) wrong = i + 1; // 처음 한 화면에서 왼손과 오른손을 잘못 읽은 경우
    return { calm: all(calm), shake: all(shake), go: Math.max(...go.slice(4)), leap, stop: all(stop), at: Math.hypot(stop[0][0], stop[0][1]), hop, wrong };
  });
  await p.close();
  assert.ok(Math.max(...out.calm) < .02, `멈춘 손에서 ${out.calm}`); assert.ok(out.shake[0] < 1.2 && out.shake[1] < 1.2, `떨리는 손에서 손톱과 어긋남 ${out.shake}`);
  assert.ok(out.go < 12, `움직이는 손에서 늦음 ${out.go}`); assert.ok(out.leap < 13, `풀릴 때 튐 ${out.leap}`); assert.ok(Math.max(...out.stop) < .5, `다시 멈춘 뒤 ${out.stop}`); assert.ok(out.at < 4, `멈춘 자리 ${out.at}`);
  assert.ok(out.hop < 8, `옆 손가락에 붙음 ${out.hop}`); assert.ok(out.wrong < 15, `왼손 오른손을 잘못 읽은 뒤 ${out.wrong}번째 화면까지 네일이 안 보임`);
});
