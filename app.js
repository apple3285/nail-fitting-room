{
const $ = id => document.getElementById(id), KEY = 'nailroom.v1', FN = ['엄지', '검지', '중지', '약지', '소지'];
const clone = x => JSON.parse(JSON.stringify(x));
const FIT0 = { fw: 100, fy: 0, fx: 0, fauto: true, fhide: true, fmir: true, ff: Array.from({ length: 5 }, () => ({ fw: 100, fy: 0, fx: 0 })) };
let S = { name: PRESETS[16].name, nails: clone(PRESETS[16].nails), shape: 'almond', len: 45, matte: false, skin: SKINS[1], mine: [], ...clone(FIT0) };
try { const o = JSON.parse(localStorage.getItem(KEY)); if (o?.nails?.length === 5) { S = { ...S, ...o }; if (o.v !== 3) { const { fw, fy, fx, ff } = clone(FIT0); Object.assign(S, { fw, fy, fx, ff }); } } S.v = 3; } catch {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
let mode = 'demo', finger = -1, fitF = -1, ab = 'a', cat = 'all', hist = [], bare = false, facing = 'user', timer = false, autoT = 0, busy = false;
let hands = [], skinNow = null, stream = null, token = 0, shots = [], dl = null;
const view = $('view'), vc = view.getContext('2d'), frame = document.createElement('canvas'), fc = frame.getContext('2d');
const probeC = document.createElement('canvas'), pc = probeC.getContext('2d', { willReadFrequently: true });
const video = document.createElement('video'); video.playsInline = true; video.muted = true;
const say = t => { if ($('msg').textContent !== t) $('msg').textContent = t; };
const ease = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

/* 앞에 있는 다른 손가락이 가리는 부분을 도려낸다 */
const cutC = document.createElement('canvas'), cut = cutC.getContext('2d');
function blockers(N, caps, reach) {
  return caps.filter(c => {
    if (c.i === N.i) return false; const m = [N.tip[0] + N.f[0] * reach / 2, N.tip[1] + N.f[1] * reach / 2], ux = c.b[0] - c.a[0], uy = c.b[1] - c.a[1];
    const t = Math.max(0, Math.min(1, ((m[0] - c.a[0]) * ux + (m[1] - c.a[1]) * uy) / (ux * ux + uy * uy || 1)));
    if (Math.hypot(c.a[0] + ux * t - m[0], c.a[1] + uy * t - m[1]) > c.r + reach) return false;
    return c.a[2] + (c.b[2] - c.a[2]) * t < N.tip[2] - N.w * .7;
  });
}
function drawCut(c, N, caps) {
  const R = Math.ceil(N.w * 3.6), hide = blockers(N, caps, N.w * 1.6); if (!hide.length) return drawNail(c, N);
  if (cutC.width < R * 2) cutC.width = cutC.height = R * 2; else cut.clearRect(0, 0, cutC.width, cutC.height);
  const x = Math.round(N.tip[0] - R), y = Math.round(N.tip[1] - R); cut.save(); cut.translate(-x, -y); drawNail(cut, N);
  cut.globalCompositeOperation = 'destination-out'; cut.lineCap = 'round'; cut.strokeStyle = '#000';
  for (const q of hide) { cut.lineWidth = q.r * 2; cut.beginPath(); cut.moveTo(q.a[0], q.a[1]); cut.lineTo(q.b[0], q.b[1]); cut.stroke(); }
  cut.restore(); c.drawImage(cutC, x, y);
}

/* 손톱 그리기 */
function drawNail(c, N, bareNail) {
  const live = mode !== 'demo'; if (live && !TRY_VIEW && N.raw) N = N.raw; const own = S.ff[N.i];
  const fit = live ? S.fw * own.fw / 1e4 : 1, W = N.w * fit, found = live && N.at, WW = found ? N.wide * fit : W, ln = !found || bareNail ? S.len / 100 : Math.max(S.len < 4 ? -9 : S.len / 100, ((N.real / WW - Math.min(0, S.fy + own.fy) / 100) * 1.02 - 1.14) / 1.35); // 원래 손톱보다 짧게 그리지 않는다
  const al = live && S.fhide ? ease(.03, .2, N.face) : 1; if (al <= 0) return;
  const plate = live && N.skin ? N.skin.map((v, i) => Math.round(Math.min(255, v * [1.06, 1.1, 1.14][i]))) : rgb(mix(S.skin, '#ffd9d2', .5));
  drawNail3D(c, N, bareNail ? { k: 'syrup', a: '#fbe3dc', b: '#fff' } : S.nails[N.i], bareNail ? 'round' : S.shape, bareNail ? 0 : ln, !bareNail && S.matte, plate, live ? scene : LIGHT, {
    W: WW, alpha: al, lift: live ? .46 * W : 0, noShadow: bareNail, x: live ? (S.fx + own.fx) / 100 * WW : 0, y: live ? (found ? 0 : N.base * N.w) + (S.fy + own.fy) / 100 * WW : -.52 * W
  });
}
// 0 관절로 짐작, 1 손톱 직접 인식, 2 손톱 인식 + 실제 빛(기본). ?try 를 붙여 열면 셋을 바꿔 가며 비교할 수 있다
const TRY = new URLSearchParams(location.search).has('try'); let TRY_VIEW = 2;
let netState = () => {};
const scene = clone(LIGHT); scene.real = true; let fresh = true, tickQ = 0, resting = false;
let tiltDemo = 0;
function render() {
  if (mode === 'demo') {
    if (view.width !== 1200 || view.height !== 900) { view.width = 1200; view.height = 900; }
    drawDemo(vc, S.skin, S.nails); demoNails(tiltDemo).forEach(N => { drawNail(vc, N, true); if (!bare) drawNail(vc, N); }); return;
  }
  if (view.width !== frame.width || view.height !== frame.height) { view.width = frame.width; view.height = frame.height; }
  vc.save(); if (mode === 'cam' && S.fmir && facing === 'user') { vc.translate(view.width, 0); vc.scale(-1, 1); }
  vc.drawImage(frame, 0, 0);
  if (!bare) for (const h of hands) [...h.nails].sort((a, b) => b.tip[2] - a.tip[2]).forEach(N => drawCut(vc, N, h.caps));
  vc.restore();
}
/* 샘플 손: 포인터를 움직이면 빛이 따라 움직인다 */
const still = matchMedia('(prefers-reduced-motion:reduce)').matches; let ptr = null, last = 0;
view.addEventListener('pointermove', e => { const r = view.getBoundingClientRect(); ptr = ((e.clientX - r.left) / r.width - .5) * 1.3; if (still && mode === 'demo') { tiltDemo = ptr; render(); } });
view.addEventListener('pointerleave', () => ptr = null);
(function tick(t) { requestAnimationFrame(tick); if (still || mode !== 'demo' || t - last < 45 || document.hidden) return; last = t; const to = ptr ?? Math.sin(t / 1500) * .45, nx = tiltDemo + (to - tiltDemo) * .2; if (Math.round(nx * 28) !== Math.round(tiltDemo * 28)) { tiltDemo = nx; render(); } else tiltDemo = nx; })(0);

/* 인식 결과 */
onHands = r => {
  if (mode !== 'cam' && mode !== 'photo') return;
  const W = r.image.width, H = r.image.height; if (frame.width !== W || frame.height !== H) { frame.width = W; frame.height = H; }
  fc.drawImage(r.image, 0, 0, W, H);
  const list = (r.multiHandLandmarks || []).map((lm, i) => ({ lm, right: r.multiHandedness[i].label === 'Left' }));
  let probe = null;
  if (list.length) { const k = Math.min(1, 640 / Math.max(W, H)), w = Math.round(W * k), h = Math.round(H * k); if (probeC.width !== w || probeC.height !== h) { probeC.width = w; probeC.height = h; } pc.drawImage(frame, 0, 0, w, h); probe = { data: pc.getImageData(0, 0, w, h).data, W: w, H: h, k }; }
  hands = solveHands(list, W, H, probe, mode === 'photo', S.fauto);
  const was = { ...scene }; if (probe && hands.length) { scene.hold = mode === 'photo'; readScene(scene, probe, hands[0].skin, mode === 'photo' || fresh); hands.forEach(h => readShade(h, probe, mode === 'photo')); if (mode === 'photo' || fresh || ++tickQ % 4 === 0) readQuality(scene, fc, hands[0], mode === 'photo' || fresh); fresh = false; }
  let front = 0, dark = false;
  for (const h of hands) { h.nails.forEach(n => n.skin = h.skin); if (h.skin) { const y = .3 * h.skin[0] + .59 * h.skin[1] + .11 * h.skin[2]; dark = y < 55; skinNow = h.skin; } front += h.nails.filter(n => n.face > .15).length; }
  if (nailNet && hands.length) refineNails(nailNet, frame, hands, mode === 'photo'); // 피부색과 그늘을 읽은 뒤에 해야 관절 방식이 원래대로 보인다
  if (probe && hands.length) { if (resting) calmScene(scene, was); resting = mode === 'cam' && steadyNails(hands, probe); }
  if (mode === 'cam') say(!hands.length ? '손등이 화면에 다 들어오게 비춰 주세요.' : !front && S.fhide ? '손바닥이 보여요. 손등 쪽으로 돌려 주세요.' : dark ? '조금 더 밝은 곳이면 색이 정확해요.' : `${S.name} 착용 중`);
  render(); tone();
};
async function ready() {
  // 손톱 인식 파일을 못 받아도 관절로 짐작한 자리로 쓸 수 있으니 처음 한 번만 잠깐 기다린다. 늦게 오면 그때부터 쓴다
  const net = nailNet ? null : loadNailNet().then(() => { netState(); if (mode === 'photo' && hands.length && !hands.some(h => h.nails.some(n => n.at))) { refineNails(nailNet, frame, hands, true); render(); } }, e => { console.error('nailnet', e); netState(); });
  await engineReady(); if (net && !netLate) await Promise.race([net, new Promise(ok => setTimeout(() => { netLate = !nailNet; ok(); }, 1500))]);
}
let netLate = false;
async function engineReady() {
  if (engine) return; $('load').hidden = false; $('loadTxt').textContent = '손 인식 준비 중' + (await engineSaved() ? '' : ' (처음 한 번, 약 10MB)');
  try { await loadEngine(p => { $('bar').style.width = p * 100 + '%'; if (p >= 1) $('loadTxt').textContent = '거의 다 됐어요'; }); } finally { $('load').hidden = true; }
}
function setMode(m) { mode = m; bare = false; $('dockDemo').hidden = m !== 'demo'; $('dockLive').hidden = m === 'demo'; $('flip').hidden = $('timer').hidden = m !== 'cam'; view.classList.toggle('contain', m === 'photo'); view.classList.toggle('demo', m === 'demo'); if (m === 'demo') render(); }
function stopCam() { token++; stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; hands = []; }
async function startCam() {
  if (busy) return; busy = true; $('camOn').disabled = true; let mine;
  try {
    stopCam(); mine = token;
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotAllowedError' });
    try { sessionStorage.setItem('nailcam', Date.now()); } catch {}
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } } });
    try { sessionStorage.removeItem('nailcam'); } catch {}
    video.srcObject = stream; await video.play(); await ready(); if (!stream) return;
    tracks = []; fresh = true; resting = false; const my = ++token; setMode('cam'); say('손등이 화면에 다 들어오게 비춰 주세요.');
    stream.getVideoTracks()[0].onended = () => { if (my === token) { stopCam(); setMode('demo'); say('카메라 연결이 끊겼어요. 다시 켜 주세요.'); } };
    (async () => { while (my === token) { if (video.readyState >= 2 && !document.hidden) await engine.send({ image: video }); await new Promise(r => requestAnimationFrame(r)); } })().catch(err => { console.error(err); if (my === token) { stopCam(); setMode('demo'); say('손 인식이 멈췄어요. 카메라를 다시 켜 주세요.'); } });
  } catch (e) {
    console.error(e); if (mine !== undefined && mine !== token) return; stopCam(); setMode('demo');
    say(e.name === 'NotAllowedError' ? '여기서는 카메라를 쓸 수 없거나 권한이 꺼져 있어요. Chrome·Safari에서 이 페이지를 열어 카메라를 허용하거나, 손 사진을 올려 주세요.' : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? '연결된 카메라를 찾지 못했어요. 손 사진으로도 입혀 볼 수 있어요.' : e.name === 'NotReadableError' ? '다른 앱이 카메라를 쓰고 있어요. 닫고 다시 켜 주세요.' : '손 인식을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
  } finally { busy = false; $('camOn').disabled = false; }
}
async function usePhoto(file) {
  if (!file) return; let my;
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw Object.assign(new Error(), { name: 'Img' }); });
    stopCam(); my = token; await ready(); if (my !== token) return; const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    tracks = []; setMode('photo'); say('손톱을 찾는 중이에요.'); const r = await detectPhoto(c, () => my === token); if (my !== token) return; if (r) onHands(r);
    say(hands.length ? (hands.some(h => h.nails.some(n => n.face > .15)) || !S.fhide ? `${S.name} 착용 중` : '손바닥 사진 같아요. 손등 사진을 올려 주세요.') : '사진에서 손을 찾지 못했어요. 손등 전체가 나온 밝은 사진을 올려 주세요.');
  } catch (e) { console.error(e); if (my !== undefined && my !== token) return; if (mode === 'cam' && my === undefined) return say('이 사진 형식은 열 수 없어요. JPG나 PNG로 올려 주세요.'); setMode('demo'); say(e.name === 'Img' ? '이 사진 형식은 열 수 없어요. JPG나 PNG로 올려 주세요.' : '손 인식을 불러오지 못했어요. 잠시 후 다시 올려 주세요.'); }
}

/* 상태 변경 */
const LK = ['name', 'nails', 'shape', 'len', 'matte'], look = () => clone(Object.fromEntries(LK.map(k => [k, S[k]])));
function change(fn, coalesce) { const now = Date.now(); if (!coalesce || hist.key !== coalesce || now - hist.t > 900) { hist.push(look()); if (hist.length > 50) hist.shift(); } hist.key = coalesce; hist.t = now; fn(); store(); ui(); render(); if (mode === 'photo') say(`${S.name} 착용 중`); }
const each = fn => S.nails.forEach((q, i) => { if (finger < 0 || finger === i) fn(q, i); });
const icon = (spec, shape = S.shape, len = S.len / 100, f = 2) => { const t = nailTile(spec, shape, len, S.matte, 0, f), c = document.createElement('canvas'); c.width = t.width; c.height = t.height; c.getContext('2d').drawImage(t, 0, 0); return c; };
function setCard(L) { // 네일 팁 5개를 손끝처럼 배열. 위쪽이 손톱 끝
  const c = document.createElement('canvas'); const ln = (L.len ?? S.len) / 100, z = Math.min(1, 1.75 / nailRatio(ln)); c.width = 300; c.height = 118; const g = c.getContext('2d');
  [[0, 44, .34], [1, 16, .39], [2, 4, .41], [3, 13, .39], [4, 36, .32]].map(([i, y, s]) => [i, y, s * z]).forEach(([i, y, s], j) => { const t = nailTile(L.nails[i], L.shape || S.shape, (L.len ?? S.len) / 100, L.matte ?? S.matte, 0, i), h = t.height * s; g.save(); g.translate(30 + j * 60, y + h); g.scale(1, -1); g.drawImage(t, -TW * s / 2, 0, TW * s, h); g.restore(); }); return c;
}
const fitOf = () => fitF < 0 ? S : S.ff[fitF], fitText = k => { const v = fitOf()[k]; $(k + 'O').textContent = k === 'fw' ? v + '%' : (v > 0 ? '+' : '') + v; };
const press = (el, on) => el.setAttribute('aria-pressed', !!on);
function btn(label, on, fn, art) { const b = document.createElement('button'); if (art) b.append(art); b.append(label); press(b, on); b.onclick = fn; return b; }
const CATS = [['all', '전체'], ['simple', '심플'], ['french', '프렌치'], ['shine', '반짝이'], ['art', '아트']];
function sameLook(L) { return JSON.stringify(L.nails) === JSON.stringify(S.nails); }
function wear(L) { change(() => { S.nails = clone(L.nails); S.name = L.name; for (const k of ['shape', 'len', 'matte']) if (L[k] !== undefined) S[k] = L[k]; }); }
function ui() {
  const y = document.querySelector('.body').scrollTop, foc = document.activeElement, box = foc?.closest?.('.cards,.kinds,.sw,.chips,.fing'), at = box ? [...box.querySelectorAll('button')].indexOf(foc) : -1;
  $('undo').disabled = !hist.length;
  $('cats').replaceChildren(...CATS.map(([k, t]) => btn(t, cat === k, () => { cat = k; ui(); })));
  const card = (L, i, mine) => { const d = document.createElement('div'), b = btn(L.name, sameLook(L), () => wear(L), setCard(L)); b.className = 'pick'; d.append(b); if (mine) { const x = document.createElement('button'); x.className = 'del'; x.textContent = '×'; x.setAttribute('aria-label', L.name + ' 찜 삭제'); x.onclick = () => { S.mine.splice(i, 1); store(); ui(); }; d.append(x); } return d; };
  $('looks').replaceChildren(...PRESETS.filter(p => cat === 'all' || p.cat === cat).map(p => card(p)));
  $('mineH').hidden = !S.mine.length; $('mine').replaceChildren(...S.mine.map((L, i) => card(L, i, true)));
  $('fing').replaceChildren(btn('전체', finger < 0, () => { finger = -1; ui(); }), ...FN.map((t, i) => { const ic = icon(S.nails[i], S.shape, S.len / 100, i); ic.style.transform = 'scaleY(-1)'; return btn(t, finger === i, () => { finger = i; ui(); }, ic); }));
  const cur = S.nails[finger < 0 ? 2 : finger];
  $('kinds').replaceChildren(...KINDS.map(([k, t]) => { const ic = icon({ ...cur, k }, 'round', .3); ic.style.transform = 'scaleY(-1)'; return btn(t, finger < 0 ? S.nails.every(q => q.k === k) : cur.k === k, () => change(() => { each(q => { q.k = k; if (q.a.toLowerCase() === q.b.toLowerCase()) q.b = '#ffffff'; }); S.name = '나만의 네일'; }), ic); }));
  $('ab').querySelectorAll('button').forEach(b => { press(b, b.dataset.ab === ab); b.onclick = () => { ab = b.dataset.ab; ui(); }; });
  const sw = (h, on) => { const b = btn('', on, () => color(h)); b.style.background = h; b.setAttribute('aria-label', '색 ' + h); return b; };
  $('sw').replaceChildren(...COLORS.map(h => sw(h, rgb(cur[ab]).join() === rgb(h).join()))); $('pickc').value = '#' + rgb(cur[ab]).map(v => v.toString(16).padStart(2, '0')).join('');
  $('shapes').replaceChildren(...SHAPES.map(([k, t]) => { const ic = icon(cur, k, Math.max(.35, S.len / 100)); ic.style.transform = 'scaleY(-1)'; return btn(t, S.shape === k, () => change(() => S.shape = k), ic); }));
  $('len').value = S.len; $('lenO').textContent = S.len < 4 ? '내 길이' : S.len < 12 ? '숏' : S.len < 40 ? '미디엄' : S.len < 72 ? '롱' : '엑스트라';
  $('fin').querySelectorAll('button').forEach(b => { press(b, S.matte === !!+b.dataset.m); b.onclick = () => change(() => S.matte = !!+b.dataset.m); });
  $('ffing').replaceChildren(...['전체', ...FN].map((t, i) => btn(t, fitF === i - 1, () => { fitF = i - 1; ui(); })));
  for (const k of ['fw', 'fy', 'fx']) { $(k).value = fitOf()[k]; fitText(k); }
  for (const k of ['fauto', 'fhide', 'fmir']) $(k).checked = S[k];
  $('skins').replaceChildren(...SKINS.map((h, i) => { const b = btn('', S.skin === h, () => { S.skin = h; store(); ui(); render(); }); b.style.background = h; b.setAttribute('aria-label', `샘플 피부색 ${i + 1}`); return b; }));
  toneKey = ''; tone(); document.querySelector('.body').scrollTop = y; if (at >= 0) box.querySelectorAll('button')[at]?.focus({ preventScroll: true });
}
function color(h, co) { change(() => { each(q => q[ab] = h); S.name = '나만의 네일'; }, co); }

/* 피부톤 추천 */
let toneKey = '';
const TONES = { cool: [['#d8294c', '#f0b7c1', '#8fb7e8', '#8d5a9e', '#b9bdc6', '#1f3159'], ['#a80d2c', '#dd6a80', '#5c0b25', '#2747c9', '#c9b3e6', '#ffffff'], ['#c2185b', '#ffffff', '#c9b3e6', '#2747c9', '#b9bdc6', '#5c0b25']], neutral: [['#dd6a80', '#fbe9e4', '#8a6552', '#a80d2c', '#5f8f6b', '#e2bb78'], ['#a80d2c', '#8a6552', '#0f3b32', '#f0b7c1', '#e2bb78', '#1d1a1f'], ['#ff5b5b', '#e2bb78', '#ffffff', '#5c0b25', '#0f3b32', '#f0b7c1']], warm: [['#ff9a86', '#ff5b5b', '#e2bb78', '#8a6552', '#5f8f6b', '#fbe9e4'], ['#c98237', '#ff5b5b', '#5e3420', '#0f3b32', '#e2bb78', '#a80d2c'], ['#ffe08a', '#ff5b5b', '#e2bb78', '#ffffff', '#c98237', '#5f8f6b']] };
function lab(c) { let [r, g, b] = c.map(v => (v /= 255) > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92); const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; }
function tone() {
  const src = mode === 'demo' ? rgb(S.skin) : skinNow, el = $('toneTxt'); if (!src) return;
  const [L, a, b] = lab(src), hue = Math.atan2(b, a) * 180 / Math.PI, u = hue < 50 ? 'cool' : hue > 61 ? 'warm' : 'neutral', d = L > 70 ? 0 : L > 48 ? 1 : 2, key = u + d + mode;
  if (key === toneKey) return; toneKey = key;
  el.textContent = `${mode === 'demo' ? '샘플 손' : '지금 조명에서 내 손'}은 ${['밝은', '중간 밝기의', '깊은'][d]} ${{ cool: '쿨톤', neutral: '중간 톤', warm: '웜톤' }[u]} 쪽이에요. ${mode === 'demo' ? '카메라를 켜면 내 손으로 다시 골라 드려요.' : '조명 색에 따라 달라질 수 있으니 자연광에서 보면 더 정확해요.'}`;
  $('tone').replaceChildren(...TONES[u][d].map(h => { const x = btn('', false, () => { ab = 'a'; color(h); }); x.style.background = h; x.setAttribute('aria-label', '추천 색 ' + h); return x; }));
}

/* 촬영: 사진 아래에 네일숍용 주문 정보를 붙인다 */
function shoot() {
  const W = Math.max(900, Math.min(1600, view.width)), k = W / view.width, H = Math.round(view.height * k), strip = Math.round(W * .17), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H + strip;
  g.drawImage(view, 0, 0, W, H); g.fillStyle = '#fff'; g.fillRect(0, H, W, strip); g.fillStyle = '#3d0614'; const q = strip / 150;
  g.font = `${46 * q}px Jua, sans-serif`; g.fillText(S.name, 34 * q, H + 68 * q, W * .55); g.font = `${26 * q}px 'Gothic A1', sans-serif`;
  g.fillText([SHAPES.find(s => s[0] === S.shape)[1], $('lenO').textContent, S.matte ? '무광' : '유광'].join(' · '), 34 * q, H + 112 * q, W * .55);
  S.nails.forEach((s, i) => { const t = nailTile(s, S.shape, S.len / 100, S.matte, 0, i), h = 118 * q, w = h * t.width / t.height; g.save(); g.translate(W - (5 - i) * 76 * q - 14 * q, H + 134 * q); g.scale(1, -1); g.drawImage(t, 0, 0, Math.min(w, 62 * q), Math.min(w, 62 * q) * t.height / t.width); g.restore(); });
  const f = $('flash'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 60);
  const url = c.toDataURL('image/jpeg', .92), bin = atob(url.split(',')[1]), buf = Uint8Array.from(bin, x => x.charCodeAt(0));
  // 캔버스는 휴대폰이 나중에 비워 버릴 수 있어 찍는 순간 JPEG 파일로 굳혀 둔다
  shots.unshift({ url, file: new File([buf], `nail-${Date.now()}.jpg`, { type: 'image/jpeg' }), name: S.name }); c.width = c.height = 0; shots.length = Math.min(shots.length, 12); gallery(); say('사진첩에 담았어요.');
}
function gallery() {
  document.querySelector('[data-t=gal]').textContent = shots.length ? `사진첩 ${shots.length}` : '사진첩';
  $('gal').replaceChildren(...shots.map((s, i) => { const f = document.createElement('figure'), im = new Image(), r = document.createElement('div'); im.src = s.url; im.alt = s.name + ' 착용 사진'; r.className = 'row'; const sv = document.createElement('button'), x = document.createElement('button'); sv.className = x.className = 'btn'; sv.textContent = '저장'; x.textContent = '삭제'; sv.onclick = () => saveShot(s, sv); x.onclick = () => { shots.splice(i, 1); gallery(); }; r.append(sv); if (canShare) { const sh = document.createElement('button'); sh.className = 'btn'; sh.textContent = '공유'; sh.onclick = () => shareShot(s); r.append(sh); } r.append(x); f.append(im, r); return f; }));
}
async function saveShot(s, b) {
  try {
    if (dl) await dl.save({ filename: s.file.name, data: s.file });
    else if (!window.claude) { const a = document.createElement('a'), u = URL.createObjectURL(s.file); a.href = u; a.download = s.file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
    else { b.textContent = '사진을 길게 눌러 저장'; return; }
    b.textContent = '저장됨';
  } catch { b.textContent = '다시 저장'; }
}
async function shareShot(s) { try { await navigator.share({ files: [s.file], title: s.name }); } catch (e) { if (e.name !== 'AbortError') say('공유를 열지 못했어요. 저장한 뒤 보내 주세요.'); } }
const canShare = (() => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] }); } catch { return false; } })();
window.claude?.use?.('downloads').then(d => dl = d).catch(() => {});
async function trigger() {
  if (!timer || mode !== 'cam') return shoot(); if (!$('count').hidden) return;
  for (let i = 3; i; i--) { $('count').hidden = false; $('count').textContent = i; await new Promise(r => setTimeout(r, 1000)); } $('count').hidden = true; if (mode === 'cam') shoot();
}

/* 연결 */
$('camOn').onclick = () => { facing = matchMedia('(pointer:coarse)').matches ? 'environment' : 'user'; startCam(); };
// 버튼에 다가가면 미리 받아 두어 바로 켜지게 한다
for (const id of ['camOn', 'photoBtn']) $(id).addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !engine && !enginePromise) loadEngine(p => { $('bar').style.width = p * 100 + '%'; }).then(() => { if (mode === 'demo') say('손 인식 준비 완료. 이제 바로 입혀 볼 수 있어요.'); }).catch(e => console.error('engine', e)); });
$('photoBtn').onclick = () => $('photo').click(); $('photo').onchange = e => { usePhoto(e.target.files[0]); e.target.value = ''; };
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); usePhoto([...e.dataTransfer.files].find(f => f.type.startsWith('image/'))); });
$('flip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; startCam(); };
$('stop').onclick = () => { stopCam(); setMode('demo'); say('샘플 손으로 돌아왔어요.'); toneKey = ''; tone(); };
$('timer').onclick = () => { timer = !timer; press($('timer'), timer); };
$('shot').onclick = $('shot2').onclick = trigger;
const cmp = on => { if (bare !== on) { bare = on; render(); } }, cb = $('compare');
cb.onpointerdown = e => { cb.setPointerCapture(e.pointerId); cmp(true); }; cb.onpointerup = cb.onpointercancel = cb.onblur = () => cmp(false); cb.oncontextmenu = e => e.preventDefault();
cb.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); cmp(true); } }; cb.onkeyup = () => cmp(false);
$('undo').onclick = () => { const L = hist.pop(); if (L) { Object.assign(S, L); hist.key = ''; store(); ui(); render(); } };
$('rand').onclick = () => change(() => {
  const R = a => a[Math.floor(Math.random() * a.length)], m = R(COLORS), p = R(COLORS.filter(c => c !== m)), base = ['solid', 'syrup', 'french', 'mfrench', 'cat', 'chrome', 'ombre'], art = ['heart', 'daisy', 'star', 'ribbon', 'pearl', 'snow', 'marble', 'check', 'tweed', 'gfade', 'glitter', 'line', 'dots'], b = R(base), t = R(art);
  S.nails = [n(b, m, p), n(R([b, t]), m, p), n(t, m, p), n(R(['solid', b]), p, m), n(b, m, p)]; S.shape = R(SHAPES)[0]; S.name = '랜덤 믹스';
});
$('auto').onclick = () => { if (autoT) { clearInterval(autoT); autoT = 0; } else { const next = () => { const l = PRESETS.filter(p => cat === 'all' || p.cat === cat); wear(l[(l.findIndex(sameLook) + 1) % l.length]); }; next(); autoT = setInterval(next, 3000); } press($('auto'), autoT); $('auto').textContent = autoT ? '넘겨보기 멈추기' : '3초마다 넘겨보기'; };
$('save').onclick = () => { S.mine.unshift(look()); S.mine.length = Math.min(S.mine.length, 12); store(); ui(); say('찜한 네일에 담았어요.'); };
$('pickc').oninput = e => color(e.target.value, 'pick');
$('len').oninput = e => change(() => S.len = +e.target.value, 'len');
for (const k of ['fw', 'fy', 'fx']) $(k).oninput = e => { fitOf()[k] = +e.target.value; store(); fitText(k); render(); };
for (const k of ['fauto', 'fhide', 'fmir']) $(k).onchange = e => { S[k] = e.target.checked; store(); render(); };
$('fitReset').onclick = () => { if (fitF < 0) Object.assign(S, clone(FIT0)); else S.ff[fitF] = clone(FIT0.ff[0]); store(); ui(); render(); };
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { document.querySelectorAll('.tabs button').forEach(x => { x.setAttribute('aria-selected', x === b); $('t-' + x.dataset.t).hidden = x !== b; }); });
addEventListener('pagehide', stopCam);
try { if (Date.now() - sessionStorage.getItem('nailcam') < 60000) say('카메라가 허용됐으면 카메라 켜기를 한 번 더 눌러 주세요.'); sessionStorage.removeItem('nailcam'); } catch {}
if (TRY) { // 비교 단추
  const box = document.createElement('div'); box.className = 'chips'; box.style.cssText = 'pointer-events:auto;justify-content:flex-end'; $('msg').parentElement.append(box);
  const draw = () => box.replaceChildren(...['예전 방식', '손톱 인식', '손톱 인식+빛'].map((t, i) => btn(t, TRY_VIEW === i, () => { TRY_VIEW = i; scene.real = i > 1; draw(); render(); }))); draw();
  netState = () => {
    if (nailNet) { if (box.children[1].disabled) { TRY_VIEW = 2; scene.real = true; draw(); render(); } return; }
    TRY_VIEW = 0; scene.real = false; draw(); [...box.children].forEach((b, i) => b.disabled = !!i); say('손톱 인식 파일을 못 받아 예전 방식으로 보여 줘요. 새로고침해 주세요.');
  };
}
ui(); render(); document.fonts?.ready.then(() => render());
}
