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
const open = async () => { const p = await browser.newPage(); await p.goto(url, { waitUntil: 'domcontentloaded' }); return p; };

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
