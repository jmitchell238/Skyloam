// Skyloam checks that need no browser. Run: node tests/run.mjs
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import zlib from 'zlib'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(D, f), 'utf8'), has = f => fs.existsSync(path.join(D, f));
let ok = 0, bad = 0; const t = (n, v) => { if (v) ok++; else { bad++; console.error('FAIL', n); } };

// ---- release: every copy of the version agrees, and index.html is built from the current source
const V = rd('js/config.js').match(/GAME_VERSION = '([^']+)'/)[1], page = rd('index.html'), sw = rd('sw.js');
t('version format', /^\d+\.\d+\.\d{3}$/.test(V)); t('sw.js cache version', sw.includes(`const CACHE = 'skyloam-${V}'`)); t('page version', page.includes(`SITE_VERSION = '${V}'`));
execFileSync(process.execPath, [path.join(D, 'build.mjs'), 'site']); t('index.html is up to date (run: node build.mjs site)', rd('index.html') === page && rd('sw.js') === sw);

// ---- every script parses, and nothing is loaded from another site
const scripts = [...page.matchAll(/<script(?: id="(\w+)")?[^>]*>([\s\S]*?)<\/script>/g)]; t('three scripts', scripts.length === 3);
const src = Object.fromEntries(scripts.map(m => [m[1] || 'page', m[2]]));
for (const [n, s] of [['worker', src.shared + '\n' + src.worker], ['page', src.shared + '\n' + src.page]]) { try { new vm.Script(s); t(n, true); } catch (e) { t(`${n} parses: ${e.message}`, false); } }
t('no outside files', !/(?:src|href)="(?:https?:)?\/\//.test(page) && !/url\(["']?https?:/.test(page) && !/googleapis|gstatic/.test(page));
t('no paths from the site root', !/(?:src|href)="\//.test(page));
for (const m of page.matchAll(/(?:href="|url\()((?:icons|fonts|js)\/[\w./-]+|manifest\.webmanifest)/g)) t('exists: ' + m[1], has(m[1]));

// ---- install
const mf = JSON.parse(rd('manifest.webmanifest')); t('manifest stays under the game folder', mf.start_url === './' && mf.scope === './' && mf.id === '/Skyloam/');
for (const i of mf.icons) { const b = fs.readFileSync(path.join(D, i.src)); t('icon size ' + i.src, `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}` === i.sizes); } t('maskable icon', mf.icons.some(i => i.purpose === 'maskable'));

// ---- hub button
const cameFromHub = vm.runInNewContext(rd('site/app.js').match(/function cameFromHub[^\n]+/)[0] + ';cameFromHub', { URLSearchParams });
t('hub: from address', cameFromHub('', '?from=hub', null)); t('hub: from the hub page', cameFromHub('https://jmitchell238.github.io/arcade-hub/', '', null)); t('hub: remembered', cameFromHub('', '', '1')); t('hub: opened directly', !cameFromHub('', '', null)); t('hub: other site', !cameFromHub('https://example.com/arcade-hub/', '', null));

// ---- frame pacing: a late or lost signal from the graphics card must never stop the game
{
  const code = rd('src/99-main.js'), part = code.slice(code.indexOf('const FEN ='), code.indexOf('// The longest recent pauses'));
  const play = (signal, sec = 60) => {                                      // signal(n, age) says whether frame n's fence has come back
    let now = 0, n = 0, longest = 0, at = 0, frames = 0; const gl = { TIMEOUT_EXPIRED: 1, clientWaitSync: f => signal(f.n, now - f.t) ? 2 : 1, deleteSync() { } }, c = vm.runInNewContext(`const R = { gl };${part};({ FEN, busy, drew(f, t) { drawn = t; if (lost < 3) FEN.push([f, t, 0]); }, size: () => FEN.length })`, { gl });
    for (; now < sec * 1000; now += 1000 / 60) { if (c.busy(now)) continue; longest = Math.max(longest, now - at); at = now; frames++; c.drew({ n: n++, t: now }, now); } return { longest, fps: frames / sec, size: c.size() };
  };
  const a = play((n, age) => age > 20), b = play((n, age) => n % 300 !== 299 && age > 20), d = play(() => false), e = play((n, age) => age > 400);
  t('pacing: steady at 60', a.fps > 58); t('pacing: a lost signal costs under 60 ms, was 4000', b.longest < 60); t('pacing: no signals at all', d.longest < 60 && d.fps > 50); t('pacing: signals 400 ms late', e.longest < 60 && e.fps > 24); t('pacing: nothing piles up', [a, b, d, e].every(q => q.size < 40));
}

// ---- automatic graphics: which level a device starts on, and how it settles
{
  const code = rd('src/99-main.js'), cut = (a, b) => code.slice(code.indexOf(a), code.indexOf(b));
  const guess = (gpu, o = {}) => vm.runInNewContext(`const MOBILE = ${!!o.m}, R = { gpu: ${JSON.stringify(gpu)} }, navigator = { deviceMemory: ${o.mem}, userAgent: ${JSON.stringify(o.ua || '')} };${cut('const OLDGPU', 'function speedTest')};guessPreset()`);
  const ios = v => `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${v} Safari/605.1.15`;
  for (const [want, gpu, o] of [['low', 'Apple GPU', { m: 1, ua: ios('16.7') }], ['medium', 'Apple GPU', { m: 1, ua: ios('26.1') }], ['tiny', 'Mali-T830', { m: 1 }], ['tiny', 'Adreno (TM) 306', { m: 1 }], ['tiny', 'Adreno (TM) 505', { m: 1 }], ['low', 'Adreno (TM) 610', { m: 1 }], ['tiny', 'Adreno (TM) 610', { m: 1, mem: 2 }], ['medium', 'Adreno (TM) 740', { m: 1 }], ['low', 'Mali-G52', { m: 1 }], ['tiny', 'PowerVR Rogue GE8320', { m: 1 }],
    ['tiny', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))', {}], ['low', 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', {}], ['high', 'ANGLE (NVIDIA GeForce GTX 1660)', {}], ['ultra', 'ANGLE (NVIDIA GeForce RTX 4080)', {}], ['high', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1)', {}]]) t(`first level: ${gpu} ${o.mem || ''} ${(/Version\S+/.exec(o.ua) || [''])[0]}`, guess(gpu, o) === want);
  const settle = (start, cost, sec = 90) => {                               // cost(level, scale) is the milliseconds a frame takes
    const c = vm.runInNewContext(`const Cfg = { preset: 'auto' }, G = { state: 'play', auto: '${start}' }, UI = {}, document = {}, saveCfg = () => { }; const R = { preset: '${start}', scaleMul: 1, next: null, preparePreset(n) { this.next = n; } };${cut('const Gov =', 'function lighterReady')};({ R, Gov, governor, LEVELS })`);
    let ready = 0, steps = 0; for (let now = 0; now < sec;) { const f = Math.max(1 / 60, cost(c.LEVELS.indexOf(c.R.preset), c.R.scaleMul) / 1000); now += f; if (c.R.next && !ready) ready = now + 1; if (ready && now > ready) { c.R.preset = c.R.next; c.R.next = null; ready = 0; steps++; c.R.scaleMul = Math.min(1, c.R.scaleMul + .2); } c.governor(f); } return { p: c.R.preset, s: c.R.scaleMul, steps, ms: cost(c.LEVELS.indexOf(c.R.preset), c.R.scaleMul) };
  };
  const model = k => (l, s) => k * [1, 7, 12, 17, 30][l] * (.4 + .6 * s * s); let r = settle('medium', model(1)); t('automatic: a fast phone stays where it is', r.p === 'medium' && r.s === 1); r = settle('medium', model(4)); t('automatic: a slower one ends up smooth ' + JSON.stringify(r), r.ms < 26 && r.p === 'low'); r = settle('low', model(14)); t('automatic: a very old one steps down to Super low ' + JSON.stringify(r), r.p === 'tiny' && r.ms < 26);
  r = settle('medium', () => 1000 / 30); t('automatic: battery saver at 30 keeps its level ' + JSON.stringify(r), r.p === 'medium' && r.s === 1); r = settle('tiny', () => 200); t('automatic: nothing below Super low', r.p === 'tiny' && r.s > .5);
}

// ---- land meshes: sorted by facing without losing or changing a corner
{
  const list = ['00-util.js', '10-blocks.js', '12-biomes.js', '35-mesher.js'].filter(f => has('src/' + f)).map(f => rd('src/' + f)).join('\n'), r = vm.runInNewContext(list + `;(() => { const rnd = i => (Math.imul(i + 7, 2654435761) >>> 0), want = []; for (const k of KINDS) for (let q = 0; q < 300; q++) { const v = []; for (let c = 0; c < 4; c++) v.push(rnd(q * 4 + c), (rnd(q) & ~0xe00 | (q % 8) << 9) >>> 0, q, c); for (let c = 0; c < 4; c++) out[k].v(...v.slice(c * 4, c * 4 + 4)); want.push(k + v.join()); }
    const m = finish(), got = [], face = i => m.a[i * 4 * 4 + 1] >>> 9 & 7, seen = {}; KINDS.forEach((k, j) => { const a = m.r[j * 2] / 6, n = m.r[j * 2 + 1] / 6; for (let q = a; q < a + n; q++) got.push(k + Array.from(m.a.subarray(q * 16, q * 16 + 16)).join()); });
    const order = [[0], [4], [1], [5], [2], [3], [6, 7]]; let q = 0, ok = 1; order.forEach((f, i) => { for (let n = m.r[10 + i] / 6; n--; q++) if (!f.includes(face(q))) ok = 0; }); let e = m.r[2] / 6; [[0, 1, 2, 3, 4, 5], [7], [6]].forEach((f, i) => { for (let n = m.r[17 + i] / 6; n--; e++) if (!f.includes(face(e))) ok = 0; });
    return { same: got.sort().join('|') === want.sort().join('|'), ok, all: q === 300 && e === m.r[2] / 6 + 300 }; })()`);
  t('meshes: every face kept as it was', r.same); t('meshes: groups face the right way', r.ok === 1 && r.all);
}

// ---- pictures of items: each one lands in its own place, whatever a canvas does
{
  const ui = rd('src/85-ui.js'), c = vm.runInNewContext(ui.slice(ui.indexOf('const ICELL ='), ui.indexOf('function makeIcons()')) + ';({ putIcon, pngFile, ICELL, ISIZE, IROW })', { ICOLS: 20, Uint8Array, Uint32Array, DataView, Math }), n = 233, rows = Math.ceil(n / 20), w = 20 * c.ICELL, h = rows * c.ICELL, W = c.IROW * c.ISIZE, buf = new Uint8Array(W * 4 * c.ISIZE * 4), sheet = new Uint8Array(w * h * 4);
  const col = i => [i, 255 - i, i * 7 & 255], drawn = new Uint32Array(buf.buffer); for (let st = 0; st < n; st += 40) { buf.fill(0); for (let i = st; i < Math.min(n, st + 40); i++) { const q = i - st, [r, g, b] = col(i), v = (255 << 24 | b << 16 | g << 8 | r) >>> 0, top = (255 << 24 | 9 << 16 | 9 << 8 | 9) >>> 0; for (let y = 0; y < c.ISIZE; y++) for (let x = 8; x < c.ISIZE; x++) drawn[((q / c.IROW | 0) * c.ISIZE + y) * W + (q % c.IROW) * c.ISIZE + x] = y >= c.ISIZE - 20 ? top : v; } for (let i = st; i < Math.min(n, st + 40); i++) c.putIcon(buf, i - st, sheet, i); }
  const png = Buffer.concat(c.pngFile(sheet, w, h)), at = png.indexOf('IDAT'), raw = zlib.inflateSync(png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4))); let own = 0, up = 0, clear = 0; for (let i = 0; i < n; i++) { const X = (i % 20) * c.ICELL, Y = Math.floor(i / 20) * c.ICELL, p = (x, y) => [...raw.subarray((Y + y) * (w * 4 + 1) + 1 + (X + x) * 4, (Y + y) * (w * 4 + 1) + 5 + (X + x) * 4)].join(); if (p(40, 50) === [...col(i), 255].join() && p(5, 78) === [...col(i), 255].join() && p(79, 11) === [...col(i), 255].join()) own++; if (p(40, 2) === '9,9,9,255') up++; if (p(1, 40) === '0,0,0,0') clear++; }
  t('icons: every item shows its own picture', own === n); t('icons: the right way up', up === n); t('icons: see-through where nothing is drawn', clear === n); t('icons: sheet size', png.readUInt32BE(16) === w && png.readUInt32BE(20) === h);
  let crc = 1; for (let o = 8; o < png.length;) { const l = png.readUInt32BE(o); if (zlib.crc32 && zlib.crc32(png.subarray(o + 4, o + 8 + l)) !== png.readUInt32BE(o + 8 + l)) crc = 0; o += 12 + l; } t('icons: a valid PNG', crc === 1); const mk = ui.slice(ui.indexOf('function makeIcons()'), ui.indexOf('function toast(')); t('icons: no canvas on the way', !/createElement|getContext|drawImage|toBlob/.test(mk));
}

// ---- villages: every door has both halves and a floor, whatever crosses it
{
  const g = vm.runInNewContext(['00-util.js', '10-blocks.js', '12-biomes.js', '30-worldgen.js', '31-structures.js'].map(f => rd('src/' + f)).join('\n') + ';({ WorldGen, B, BL, SHAPE, SH, SOLID, ckey })'); let doors = 0, bad = 0;
  for (let sd = 0; sd < 12; sd++) { const w = new g.WorldGen(sd * 7919 + 5); for (let rx = -2; rx <= 2; rx++) for (let rz = -2; rz <= 2; rz++) for (const s of w.region(rx, rz)) { const at = (x, y, z) => { let v; const a = s.b.get(g.ckey(x >> 5, z >> 5)), i = (x & 31) + (z & 31) * 32 + y * 1024; for (let q = 0; q < a.length; q += 2) if (a[q] === i) v = a[q + 1]; return v; }; for (const [x, y, z] of s.doors) { doors++; const lo = at(x, y, z), up = at(x, y + 1, z); if (g.SHAPE[lo] !== g.SH.DOOR || g.BL[lo].half || up !== lo + 8 || !g.SOLID[at(x, y - 1, z)]) bad++; } } }
  t(`villages: ${doors} doors, ${bad} broken`, doors > 200 && bad === 0);
  const wk = rd('src/40-worker.js'), md = wk.match(/function matchDoors[^\n]+/)[0], D = g.B.DOOR, bl = new Uint8Array(4096), run = (lo, up, m) => { bl.fill(0); bl[1029] = lo; bl[2053] = up; vm.runInNewContext(md + ';matchDoors(bl, m)', { bl, m: new Map(m), SHAPE: g.SHAPE, SH: g.SH, BL: g.BL, LAYER: 1024 }); return bl[1029]; };
  t('villages: a lower half follows an upper half the player opened', run(D, D + 12, [[2053, D + 12]]) === D + 4); t('villages: and goes if the player took the upper half away', run(D, 0, [[2053, 0]]) === 0); t('villages: a block the player put there stays', run(g.B.STONE, D + 8, [[1029, g.B.STONE]]) === g.B.STONE); t('villages: a door the player placed stays', run(D + 1, D + 9, [[1029, D + 1], [2053, D + 9]]) === D + 1);
}

// ---- walking: small steps under a low ceiling
{
  const w72 = rd('src/72-world.js'), world = new Map(), c = vm.runInNewContext(rd('src/00-util.js') + '\n' + rd('src/10-blocks.js') + '\n' + w72.slice(w72.indexOf('// collision and selection boxes'), w72.indexOf('const free =')) + ';({ sweep, B, SHAPE, SH })', { getB: (x, y, z) => world.get([x, y, z].join()) || 0 }), { B } = c;
  const walk = (dir, near, sill, roof, o = {}) => {                         // from x = 0 through an opening at 4 to 8, turned to face each side
    const [ux, uz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][dir], put = (a, y, b, id) => world.set([a * ux - b * uz, y, a * uz + b * ux].join(), id); world.clear(); for (let a = -2; a <= 10; a++) for (let b = -2; b <= 2; b++) { put(a, 0, b, a < 4 ? near : o.far || sill); if (a >= 4 && a < 4 + (o.deep || 1)) { put(a, 1, b, b ? B.STONE : o.at || 0); put(a, 2, b, b ? B.STONE : 0); put(a, roof, b, B.STONE); } } if (o.sill !== 0) put(4, 0, 0, sill);
    const e = { x: .5, y: o.y || 1, z: .5, w: .3, h: 1.8, ground: true }; for (let i = 0; i < 160; i++) { const r = c.sweep(e, ux * .05, -.02, uz * .05, .6); e.ground = r.ground; } return (e.x - .5) * ux + (e.z - .5) * uz;
  };
  for (let d = 0; d < 4; d++) { t('walking: path to doorway, side ' + d, walk(d, B.PATH, B.OAKPLANK, 3) > 7); t('walking: farmland under a low roof, side ' + d, walk(d, B.FARMLAND, B.STONE, 3, { deep: 4 }) > 7); t('walking: up a slab in a three block opening, side ' + d, walk(d, B.STONE, B.STONE, 4, { at: B.OAKSLAB }) > 7); t('walking: a slab in a two block opening still blocks, side ' + d, walk(d, B.STONE, B.STONE, 3, { at: B.OAKSLAB }) < 3.8); t('walking: a whole block still blocks, side ' + d, walk(d, B.STONE, B.STONE, 5, { at: B.STONE }) < 3.8); }
}

// ---- mouse: the browser lets go of it, or refuses it, and the view must neither stop partway nor turn by itself
{
  const ip = rd('src/88-input.js'), cut = (a, b) => ip.slice(ip.indexOf(a), ip.indexOf(b));
  const make = rule => vm.runInNewContext(`let clock = 5000, asks = 0, paused = 0, el = null; const performance = { now: () => clock }, timers = [], on = {}, IN = {}, Pad = {}, UI = { scr: null, open(n) { this.scr = n; paused++; freeMouse(); } }, G = { state: 'play', p: { hp: 20 }, mx: 450, my: 250 }, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), innerWidth = 900, innerHeight = 500; let yaw = 0, locked = false, freeLook = false;
    const setTimeout = (f, ms) => { timers.push([clock + ms, f]); return timers.length; }, clearTimeout = i => { if (timers[i - 1]) timers[i - 1][1] = null; }, look = x => { yaw += x; }, playing = () => !UI.scr && !G.hold, document = { get pointerLockElement() { return el; }, addEventListener: (n, f) => { on[n] = f; }, exitPointerLock() { el = null; on.pointerlockchange(); } };
    const rule = ${rule}, cv = { requestPointerLock() { asks++; if (rule(clock)) { el = cv; on.pointerlockchange(); return { catch() { } }; } return { catch(f) { f(); } }; } };
    ${cut('const Hold =', 'function look(')} ${cut('function sidePush(', "cv.addEventListener('mousedown'")}
    const pass = ms => { for (const end = clock + ms; clock < end; clock += 20) { sideTurn(.02); for (const t of timers) if (t[1] && t[0] <= clock) { const f = t[1]; t[1] = null; f(); } } }; ({ Hold, UI, lockMouse, escUp, pass, asks: () => asks, held: () => locked, loose: () => freeLook, paused: () => paused, yaw: () => yaw, esc() { el = null; on.pointerlockchange(); }, side(x) { G.mx = x > 0 ? 899 : 0; sidePush(x, 0); } })`);
  const ok = make('() => true'); ok.lockMouse(true); t('mouse: held when the browser allows it', ok.held() && !ok.loose()); ok.UI.scr = 'inv'; ok.esc(); ok.UI.scr = null; ok.lockMouse(); t('mouse: held again after a menu', ok.held()); ok.esc(); t('mouse: Esc in play opens the pause screen', ok.paused() === 1 && ok.UI.scr === 'pause');
  const late = make('c => c > 6200'); late.lockMouse(true); t('mouse: loose after a refusal', late.loose() && !late.held()); late.pass(1500); t('mouse: taken hold of again by itself after a refusal', late.held() && late.asks() === 2);
  const menu = make('() => true'); menu.UI.scr = 'chest'; menu.lockMouse(true); t('mouse: not taken while a menu is open', !menu.held() && menu.asks() === 0);
  const one = make('() => true'); one.lockMouse(true); one.UI.scr = 'inv'; one.esc(); one.Hold.esc = 5000; one.UI.scr = null; one.lockMouse(); t('Esc: the mouse is left alone while Esc is still down', !one.held() && one.asks() === 1); one.escUp(); one.pass(60); t('Esc: and taken once it is up', one.held()); one.pass(500); one.esc(); t('Esc: a second press pauses', one.UI.scr === 'pause');
  const echo = make('() => true'); echo.lockMouse(true); echo.UI.scr = 'chest'; echo.esc(); echo.Hold.esc = 5000; echo.UI.scr = null; echo.escUp(); echo.pass(40); echo.esc(); t('Esc: losing the mouse to the same press is not a pause', echo.UI.scr === null); echo.pass(1500); t('Esc: and the mouse comes back by itself', echo.held());
  const never = make('() => false'); for (let i = 0; i < 6; i++) { never.lockMouse(true); never.pass(500); } t('mouse: every click asks again, however often it was refused', never.asks() >= 6 && never.Hold.no >= 3); never.pass(9000); const n = never.asks(); never.pass(60000); t('mouse: it does not keep asking forever', never.asks() === n);
  const y0 = never.yaw(); never.side(40); never.pass(1500); const y1 = never.yaw(); never.pass(5000); t('mouse: a push against the side turns the view on', y1 - y0 > 150 && y1 - y0 < 500); t('mouse: and the view comes to rest', never.yaw() === y1); never.side(40); never.side(-3); const y2 = never.yaw(); never.pass(500); t('mouse: moving back stops it at once', never.yaw() === y2 || never.yaw() < y2);
}

// ---- stairs: upside down, and corners that join
{
  const g = vm.runInNewContext(rd('src/00-util.js') + '\n' + rd('src/10-blocks.js') + ';({ B, BL, ITEMS, REC, SHAPE, SH, DX, DZ, stairQuarters, stairBoxes, EMIT, ATTEN, SLABS })'), { B, BL, DX, DZ } = g, KINDS = g.SLABS.map(q => q[0]);
  t('stairs: blocks that were there before keep their numbers', B.OAKSTAIR === 175 && B.MARBLESTAIR3 === 206 && B.STONEFENCE === 209 && B.OAKSTAIRU === 210 && B.MARBLESTAIRU3 === 241 && BL.length <= 256);
  t('stairs: 32 new blocks, each the same stair turned over', KINDS.every(k => [0, 1, 2, 3].every(i => { const a = BL[B[k + 'STAIR' + (i || '')]], b = BL[a.flip]; return b && b.up && b.id === BL[B[k + 'STAIR']].flip + i && b.dir === a.dir && b.drop === k + 'STAIR' && b.t.join() === a.t.join() && b.hard === a.hard && g.ATTEN[b.id] === g.ATTEN[a.id]; })));
  t('stairs: still one of each in the lists and recipes', Object.values(g.ITEMS).filter(i => i.block !== undefined && g.SHAPE[i.block] === g.SH.STAIR && !i.hidden).length === KINDS.length && !g.REC.some(r => /STAIRU/.test(r.out)));
  // the solid eighths of a block, from its boxes
  const solid = (id, at) => { let f = 0; for (const b of g.stairBoxes(id, at)) for (let i = 0; i < 8; i++) { const a = i & 1, c = i >> 1 & 1, e = i >> 2; if (a >= b[0] && a < b[3] && c >= b[1] && c < b[4] && e >= b[2] && e < b[5]) f |= 1 << i; } return f; }, count = f => { let n = 0; for (; f; f &= f - 1) n++; return n; };
  // every pair side by side: exactly one of the two changes, and their steps then line up where they touch
  const edge = (f, k, y) => { const r = []; for (let i = 0; i < 2; i++) { const x = DX[k] > 0 ? 1 : DX[k] < 0 ? 0 : i, z = DZ[k] > 0 ? 1 : DZ[k] < 0 ? 0 : i; r.push(f >> (x + y * 2 + z * 4) & 1); } return r.join(''); };
  let pairs = 0, joined = 0, inner = 0, outer = 0, mixed = 1, alone = 1; for (const up of [0, 1]) for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let k = 0; k < 4; k++) { const ia = (up ? B.OAKSTAIRU : B.OAKSTAIR) + a, ib = (up ? B.BRICKSTAIRU : B.BRICKSTAIR) + b, fa = solid(ia, q => q === k ? ib : 0), fb = solid(ib, q => q === (k + 2 & 3) ? ia : 0), a0 = solid(ia, () => 0), b0 = solid(ib, () => 0); if (!((a ^ b) & 1)) { if (fa !== a0 || fb !== b0) alone = 0; continue; } pairs++; const n = count(fa !== a0 ? fa : fb); if ((fa !== a0) + (fb !== b0) === 1 && edge(fa, k, up ? 0 : 1) === edge(fb, k + 2 & 3, up ? 0 : 1)) joined++; if (n === 7) inner++; else if (n === 5) outer++; const ic = (up ? B.OAKSTAIR : B.OAKSTAIRU) + b; if (solid(ia, q => q === k ? ic : 0) !== a0) mixed = 0; }
  t('stairs: every corner joins and lines up, inside and outside, both ways up', pairs === 64 && joined === 64 && inner === 32 && outer === 32); t('stairs: only stairs the same way up join', mixed === 1); t('stairs: stairs in a row stay straight', alone === 1);
  // a square ring closes at all four corners
  const ring = (up, out) => { const m = new Map(), n = 4; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const e = i === 0 ? 0 : i === n - 1 ? 2 : j === 0 ? 1 : j === n - 1 ? 3 : -1; if (e >= 0) m.set(i + ',' + j, (up ? B.OAKSTAIRU : B.OAKSTAIR) + (out ? e : e + 2 & 3)); } return [[0, 0], [3, 0], [0, 3], [3, 3]].map(([x, z]) => count(solid(m.get(x + ',' + z), k => m.get((x + DX[k]) + ',' + (z + DZ[k])) || 0))).join(); };
  t('stairs: a ring closes at its corners', [0, 1].every(u => ring(u, 1) === '5,5,5,5' && ring(u, 0) === '7,7,7,7'));
  // turned over means turned over, and what is drawn, bumped into and pointed at is one shape
  const w72 = rd('src/72-world.js'), world = new Map(), w = vm.runInNewContext(rd('src/00-util.js') + '\n' + rd('src/10-blocks.js') + '\n' + w72.slice(w72.indexOf('// collision and selection boxes'), w72.indexOf('// ---------------------------------------------------------------- saves')) + ';({ cboxes, raycast, sweep })', { getB: (x, y, z) => world.get(x + ',' + y + ',' + z) || 0 }), put = (x, y, z, id) => world.set(x + ',' + y + ',' + z, id); const flip = f => { let r = 0; for (let i = 0; i < 8; i++) if (f >> i & 1) r |= 1 << (i ^ 2); return r; };
  let same = 1, over = 1; for (let i = 0; i < 4000; i++) { world.clear(); const u = i & 1, id = (u ? B.PINESTAIRU : B.PINESTAIR) + (i >> 1 & 3); put(0, 5, 0, id); let s = i; for (let k = 0; k < 4; k++) { s = Math.imul(s + 11, 1103515245) >>> 0; if (s >> 8 & 3) put(DX[k], 5, DZ[k], (s >> 12 & 1 ? B.COBBLESTAIR : B.COBBLESTAIRU) + (s >> 16 & 3)); } const at = k => world.get(DX[k] + ',5,' + DZ[k]) || 0, f = solid(id, at), turn = q => { const n = at(q); return n ? (BL[n].up ? n - B.COBBLESTAIRU + B.COBBLESTAIR : n - B.COBBLESTAIR + B.COBBLESTAIRU) : 0; }; if (solid(u ? id - B.PINESTAIRU + B.PINESTAIR : id - B.PINESTAIR + B.PINESTAIRU, turn) !== flip(f)) over = 0; const bx = w.cboxes(id, 0, 5, 0); let c = 0; for (let j = 0; j < 8; j++) { const a = (j & 1) / 2 + .25, y = (j >> 1 & 1) / 2 + .25, e = (j >> 2) / 2 + .25; if (bx.some(b => a > b[0] && a < b[3] && y > b[1] && y < b[4] && e > b[2] && e < b[5])) c |= 1 << j; } const h = w.raycast([.3, 9, .3], [0, -1, 0], 9); if (c !== f || !h || h.full !== f || Math.abs(h.p[1] - (f & 4 ? 6 : 5.5)) > 1e-6) same = 0; }
  t('stairs: upside down is the same shape turned over', over === 1); t('stairs: drawn, solid and pointed at agree', same === 1);
}

// ---- slabs in the top half
{
  const w72 = rd('src/72-world.js'), world = new Map(), w = vm.runInNewContext(rd('src/00-util.js') + '\n' + rd('src/10-blocks.js') + '\n' + w72.slice(w72.indexOf('// collision and selection boxes'), w72.indexOf('// ---------------------------------------------------------------- saves')) + ';({ B, BL, ITEMS, REC, SHAPE, SH, SLABS, OPAQUE, SOLID, EMIT, ATTEN, cboxes, sbox, raycast, sweep })', { getB: (x, y, z) => world.get(x + ',' + y + ',' + z) || 0 }), { B, BL } = w, K = w.SLABS.map(q => q[0]), put = (x, y, z, id) => world.set(x + ',' + y + ',' + z, id);
  t('slabs: 8 new blocks after the last one, and 6 numbers left', B.OAKSLABU === 242 && B.MARBLESLABU === 249 && BL.length === 250);
  t('slabs: each is the same slab in the top half', K.every(k => { const a = BL[B[k + 'SLAB']], b = BL[a.flip]; return b && b.id === B[k + 'SLABU'] && b.up && !a.up && b.drop === k + 'SLAB' && b.t.join() === a.t.join() && b.hard === a.hard && b.mat === a.mat && ['OPAQUE', 'SOLID', 'EMIT', 'ATTEN'].every(q => w[q][a.id] === w[q][b.id]); }));
  t('slabs: still one of each in the lists and recipes', Object.values(w.ITEMS).filter(i => i.block !== undefined && w.SHAPE[i.block] === w.SH.SLAB && !i.hidden).length === K.length && !w.REC.some(r => /SLABU/.test(r.out)));
  t('slabs: solid and outlined in the top half only', w.cboxes(B.OAKSLABU, 0, 0, 0).join() === '0,0.5,0,1,1,1' && w.sbox(B.OAKSLABU, 0, 0, 0).join() === '0,0.5,0,1,1,1' && w.cboxes(B.OAKSLAB, 0, 0, 0).join() === '0,0,0,1,0.5,1');
  put(0, 5, 0, B.OAKSLABU); const low = w.raycast([.5, 5.2, -2], [0, 0, 1], 6), high = w.raycast([.5, 5.8, -2], [0, 0, 1], 6), under = w.raycast([.5, 4, .5], [0, 1, 0], 6);
  t('slabs: you point past the empty half, and at the slab in the other', !low && high && high.id === B.OAKSLABU && under && Math.abs(under.p[1] - 5.5) < 1e-6 && under.n[1] === -1);
  const walk = (y0, setup, h = 1.8) => { world.clear(); for (let z = -3; z < 9; z++) for (let x = -1; x < 2; x++) put(x, 4, z, B.STONE); setup(); const e = { x: .5, y: y0, z: .5, w: .3, h, ground: true }; for (let i = 0; i < 90; i++) { w.sweep(e, 0, 0, .05, .6); const r = w.sweep(e, 0, -.08, 0); } return e; };
  const row = (y, id) => { for (let z = 3; z < 9; z++) for (let x = -1; x < 2; x++) put(x, y, z, id); };
  t('slabs: you walk under one two and a half blocks up, and not under one a block and a half up', walk(5, () => row(7, B.OAKSLABU)).z > 4 && walk(5, () => row(6, B.OAKSLABU)).z < 3 && walk(5, () => row(6, B.OAKSLABU), 1.45).z > 4);
  t('slabs: a slab, then a top slab, then a slab climb like steps', (() => { const e = walk(5, () => { for (let x = -1; x < 2; x++) { put(x, 5, 2, B.OAKSLAB); put(x, 5, 3, B.OAKSLABU); put(x, 6, 4, B.OAKSLAB); } for (let z = 5; z < 9; z++) for (let x = -1; x < 2; x++) put(x, 6, z, B.OAKSLABU); }); return Math.abs(e.y - 7) < 1e-3 && e.z > 4; })());
  t('slabs: one block up at once still needs a jump', walk(5, () => row(5, B.OAKSLABU)).z < 3);
}

// ---- third person: the camera and the crosshair
{
  const w72 = rd('src/72-world.js'), f75 = rd('src/75-player.js'), world = new Map(), G = { p: null, mobs: [], w: {} }, R = { cam: { fov: 75 }, W: 16, H: 9 }, IN = {}, held = { k: null }, w = vm.runInNewContext(rd('src/00-util.js') + '\n' + rd('src/10-blocks.js') + '\n' + w72.slice(w72.indexOf('// collision and selection boxes'), w72.indexOf('// ---------------------------------------------------------------- saves')) + '\n' + f75.slice(0, f75.indexOf('// ---------------------------------------------------------------- the figure')) + ';({ B, View, placeCamera, pivotAt, aimFrom, reached, raycast, free, nextView })', { G, R, IN, Snd: { play() {} }, document: { body: { classList: { toggle() {} } } }, heldKey: () => held.k, dirVec: () => { const p = G.p, c = Math.cos(p.pitch); return [Math.sin(p.yaw) * c, Math.sin(p.pitch), -Math.cos(p.yaw) * c]; }, getB: (x, y, z) => world.get(x + ',' + y + ',' + z) || 0 }), { B, View } = w, put = (x, y, z, id) => world.set(x + ',' + y + ',' + z, id);
  const go = (o, mode, n = 80) => { G.p = Object.assign({ x: .5, y: 5, z: .5, eye: 1.62, yaw: 0, pitch: 0, w: .3, h: 1.8 }, o); View.mode = mode; View.on = View.d = View.side = View.up = 0; for (let i = 0; i < n; i++) w.placeCamera(.05, R.cam); return R.cam; }, floor = () => { world.clear(); for (let x = -9; x < 10; x++) for (let z = -9; z < 10; z++) put(x, 4, z, B.STONE); };
  floor(); let c = go({}, 1); t('view: behind, over the shoulder, four blocks back', View.on === 1 && Math.abs(c.z - 4.5) < .01 && c.x > 1 && c.y > 6.62); c = go({}, 2); t('view: in front, looking back', View.on === 2 && c.z < -3 && Math.abs(c.yaw - Math.PI) < 1e-9);
  for (let x = -4; x < 5; x++) for (let h = 5; h < 9; h++) put(x, h, 2, B.OAKLEAF || B.STONE); c = go({}, 1); t('view: a wall behind brings the camera in', View.on === 1 && c.z < 2 && w.free(c.x, c.y - .2, c.z, .2, .4)); for (let x = -4; x < 5; x++) for (let h = 5; h < 9; h++) put(x, h, 1, B.STONE); go({}, 1); t('view: with no room it goes back to your eyes', View.on === 0 && View.mode === 1);
  floor(); for (let x = -3; x < 4; x++) for (let h = 5; h < 9; h++) put(x, h, -3, B.STONE); let same = 0, n = 0, over = 0; for (let y = -.5; y < .51; y += .1) for (let q = -.7; q < .4; q += .1) { go({ yaw: y, pitch: q }, 1, 60); const d = [Math.sin(y) * Math.cos(q), Math.sin(q), -Math.cos(y) * Math.cos(q)], see = w.raycast(w.pivotAt(), d, 70), o = [.5, 6.62, .5], a = w.aimFrom(o, d), h = w.reached(w.raycast(o, a.d, 7), a); if (h && h.t > 7) over++; if (see && Math.hypot(...see.p.map((v, i) => v - o[i])) < 6.9) { n++; if (h && h.x === see.x && h.y === see.y && h.z === see.z && h.n.join() === see.n.join()) same++; } }
  t('view: the block on the crosshair is the one you mine, side and all', n > 60 && same === n && !over); go({}, 0); const a0 = w.aimFrom([0, 0, 0], [0, 0, -1]); t('view: nothing changes in first person', a0.d.join() === '0,0,-1' && a0.seen === undefined && w.reached('x', a0) === 'x');
  View.mode = 0; const seq = [1, 2, 3].map(() => { w.nextView(); return View.mode; }); t('view: behind, in front, your eyes', seq.join() === '1,2,0'); const ip = rd('src/88-input.js'); t('view: F5 is kept from loading the page again, held down too, and only while playing', ip.indexOf("c === 'F5' && !e.ctrlKey") > 0 && ip.indexOf("c === 'F5' && !e.ctrlKey") < ip.indexOf('if (e.repeat)') && /G\.state === 'play'\) e\.preventDefault\(\); if \(e\.repeat\)/.test(ip));
}

// ---- worlds are kept, and the player hears about it when they are not
{
  const src = rd('src/72-world.js'), code = src.slice(src.indexOf('// ---------------------------------------------------------------- saves'));
  // a small stand-in for the browser's storage: mode '' works, 'full' stops every write, 'never' never opens, 'no' refuses
  const make = (disk, state) => { const run = f => queueMicrotask(f), idb = { open() { const r = {}; if (state.mode === 'never') return r; run(() => { if (state.mode === 'no') { r.error = { name: 'UnknownError' }; return r.onerror(); } r.result = { objectStoreNames: { contains: () => true }, close() { }, transaction(s, m) { const t = {}, work = [], undo = new Map(disk); let dead = 0; const req = f => { const q = {}; work.push(() => { q.result = f(); if (q.onsuccess) q.onsuccess(); }); return q; }; t.commit = () => { }; t.abort = () => { dead = 1; }; t.objectStore = n => ({ get: id => req(() => disk.get(n + id)), getAll: () => req(() => [...disk].filter(([k]) => k.startsWith(n)).map(([, v]) => ({ ...v }))), put: (v, k) => req(() => { if (state.mode === 'full') dead = 1; else disk.set(n + (k || v.id), { ...v }); }), delete: id => req(() => disk.delete(n + id)) }); const go = () => { while (work.length && !dead) work.shift()(); if (dead) { disk.clear(); undo.forEach((v, k) => disk.set(k, v)); t.error = { name: 'QuotaExceededError' }; t.onabort(); } else t.oncomplete(); }; run(go); return t; } }; r.onsuccess(); }); return r; } };
    return vm.runInNewContext(rd('src/00-util.js') + '\n' + code + ';Store.WAIT = 20; Store.SLOW = 40; ({ Store, unpackWorld, packWorld })', { indexedDB: idb, setTimeout, clearTimeout, navigator: {}, G: {}, console }); };
  const disk = new Map(), st = { mode: '' }, W = (o = {}) => ({ id: 'w1', name: 'Home', last: 10, edits: [], ...o }), at = () => disk.get('worldsw1');
  const a = make(disk, st); t('saves: a world is stored', await a.Store.put(W()) === true && at().name === 'Home' && !('had' in at()));
  st.mode = 'full'; const f1 = await a.Store.put(W({ last: 20, name: 'Two' })); t('saves: a write that fails says so, keeps the last good one, and holds the new one', f1 === false && at().name === 'Home' && (await a.Store.all())[0].name === 'Two'); st.mode = ''; t('saves: and it is stored once that works', await a.Store.put(a.Store.mem.get('w1')) === true && at().name === 'Two' && !a.Store.mem.size);
  st.mode = 'no'; const b = make(disk, st); t('saves: storage that will not open is not called saved', await b.Store.put(W({ id: 'w2' })) === false); t('saves: worlds that can not be read are not taken for none', (await b.Store.all()).length === 1 && b.Store.unread === true); st.mode = ''; t('saves: the next try opens it again', (await b.Store.all()).length === 2 && b.Store.unread === false);
  st.mode = 'never'; const c = make(disk, st); t('saves: no answer is told in time too', await c.Store.put(W({ id: 'w3' })) === false);
  st.mode = ''; const d = make(disk, st), e = make(disk, st), wa = d.unpackWorld(await d.Store.take({ id: 'w1' })), wb = e.unpackWorld(await e.Store.take({ id: 'w1' })); t('saves: opened in a second window, the first stops saving over it', await e.Store.put({ ...e.packWorld(wb), last: Date.now() + 5, name: 'Newer' }) === true && await d.Store.put({ ...d.packWorld(wa), last: Date.now() + 9, name: 'Older' }) === 'other' && at().name === 'Newer');
  const old = make(new Map([['worldsw9', { id: 'w9', name: 'Old', last: 5, edits: [['0,0', new Int32Array([7, 3])]], v: 1 }]]), { mode: '' }), w9 = old.unpackWorld(await old.Store.take({ id: 'w9' })); t('saves: a world from an earlier version opens whole and saves', w9.edits.get('0,0').get(7) === 3 && await old.Store.put({ ...old.packWorld(w9), last: Date.now() + 5 }) === true);
}

// ---- Shift crouches
{
  const ip = rd('src/88-input.js'), up = ip.match(/const shiftUp = [^\n]*/)[0], poll = ip.match(/IN\.crouch = [^;]*; IN\.sprint = [^;]*;/)[0], run = (KEY, e) => { const IN = {}; new Function('KEY', 'k', 'IN', 'e', up + ' if (e) shiftUp(e); ' + poll)(KEY, KEY, IN, e); return IN; };
  t('keys: either Shift or C crouches, R sprints, Ctrl does neither', ['ShiftLeft', 'ShiftRight', 'KeyC'].every(c => run({ [c]: 1 }).crouch) && run({ KeyR: 1 }).sprint && !run({ ShiftLeft: 1 }).sprint && !run({ ControlLeft: 1 }).crouch);
  t('keys: a Shift whose release got lost does not stick', !run({ ShiftLeft: 1, ShiftRight: 1 }, { shiftKey: false }).crouch && !!run({ ShiftLeft: 1 }, { shiftKey: true }).crouch);
}

// ---- Tab and the map
{
  const ip = rd('src/88-input.js'), a = ip.indexOf('const ARROW ='), src = ip.slice(a, ip.indexOf("addEventListener('keyup'"));
  const press = (scr, code, extra = {}) => vm.runInNewContext(`let fn, log = []; const KEY = {}, Pad = {}, IN = {}, G = { state: 'play', w: { sel: 0 }, p: {} }, Hold = { no: 0 }, locked = true, Cfg = {}, performance = { now: () => 0 }, UI = { scr: ${JSON.stringify(scr)}, open(n) { log.push('open ' + n); }, back() { log.push('back'); } }, padNav = d => log.push('move ' + d), setTouch = () => { }, selHot = () => { }, addEventListener = (n, f) => { fn = f; }; ${src}; fn(Object.assign({ code: ${JSON.stringify(code)}, target: { tagName: 'BODY' }, preventDefault() { log.push('stop'); } }, ${JSON.stringify(extra)})); log.join()`);
  t('Tab opens the map, also while sprinting', press(null, 'Tab') === 'stop,open map' && press(null, 'Tab', { shiftKey: true }) === 'stop,open map'); t('Tab and M both close the map', press('map', 'Tab') === 'stop,back' && press('map', 'KeyM') === 'stop,back'); t('M still opens the map', press(null, 'KeyM') === 'open map');
  t('Tab is left alone in the other menus', ['inv', 'chest', 'furnace', 'trade', 'journal', 'pause', 'settings', 'help'].every(n => press(n, 'Tab') === '')); t('Alt, Ctrl and a held Tab do not open the map', !/open/.test(press(null, 'Tab', { altKey: true }) + press(null, 'Tab', { ctrlKey: true }) + press(null, 'Tab', { repeat: true }))); t('arrow keys reach the buttons on the map', press('map', 'ArrowLeft') === 'stop,move -1,0');
}

// ---- piles on the ground: how many are shown, and that none hides inside another
{
  const e = rd('src/74-entities.js'), c = vm.runInNewContext(e.slice(e.indexOf('const PILE ='), e.indexOf('const inPile =')) + ';({ PILE, pileSize })'); t('piles: 1 to 5 show their true number', [1, 2, 3, 4, 5].every(n => c.pileSize(n) === n)); let up = 1; for (let n = 2; n <= 64; n++) if (c.pileSize(n) < c.pileSize(n - 1) || c.pileSize(n) > c.PILE.length) up = 0; t('piles: more never looks like less', up === 1);
  t('piles: no two sit inside each other', c.PILE.every((a, i) => c.PILE.every((b, j) => i === j || Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > .95)));
}

// ---- service worker, run against stand-ins for the browser
const ROOT = 'https://jmitchell238.github.io/Skyloam/';
class Req { constructor(u, o = {}) { this.url = new URL(u.url || u, ROOT).href; this.method = 'GET'; this.mode = o.mode || 'cors'; } }
class Res { constructor(b, ok = true) { this.b = b; this.ok = ok; } clone() { return new Res(this.b, this.ok); } }
function world() {
  const store = new Map(), on = {}, net = { up: true, slow: false, tag: 'v1', n: 0 }, strip = u => u.split('?')[0], key = u => new URL(u.url || u, ROOT).href;
  const cache = n => { if (!store.has(n)) store.set(n, new Map()); const m = store.get(n); return { match: async (r, o) => m.get(o && o.ignoreSearch ? strip(key(r)) : key(r)), put: async (r, v) => { m.set(key(r), v); }, addAll: async L => { const got = await Promise.all(L.map(r => ctx.fetch(r))); if (got.some(r => !r.ok)) throw new Error('add'); L.forEach((r, i) => m.set(key(r), got[i])); } }; };
  const ctx = { Request: Req, URL, Promise, console, setTimeout: (f, ms, v) => setTimeout(f, ms / 100, v), caches: { open: async n => cache(n), keys: async () => [...store.keys()], delete: async n => store.delete(n) }, fetch: async r => { net.n++; if (!net.up) throw new Error('offline'); if (net.slow) await new Promise(q => setTimeout(q, 300)); const f = new URL(r.url).pathname.replace('/Skyloam/', ''); return new Res(net.tag + ':' + f, f === '' || has(f)); } };
  ctx.self = { addEventListener: (n, f) => on[n] = f, skipWaiting: async () => { ctx.skipped = true; }, clients: { claim: async () => { } }, registration: { scope: ROOT } }; vm.runInNewContext(sw, ctx);
  const life = async n => { let p; on[n]({ waitUntil: q => p = q }); await p; }, get = async (u, mode) => { let p; on.fetch({ request: new Req(u, { mode }), respondWith: q => p = q, waitUntil() { } }); return p && (await p).b; }; return { store, net, life, get };
}
{
  const w = world(); w.store.set('arcade-hub-1.1.071', new Map()); w.store.set('blockden-1.9.188', new Map()); w.store.set('skyloam-0.0.001', new Map()); await w.life('install'); await w.life('activate');
  t('sw: old copy of this game goes, other games stay', JSON.stringify([...w.store.keys()].sort()) === JSON.stringify(['arcade-hub-1.1.071', 'blockden-1.9.188', 'skyloam-' + V]));
  w.net.tag = 'v2'; t('sw: online gets the newest page', await w.get('./?from=hub', 'navigate') === 'v2:'); w.net.up = false; t('sw: offline opens the saved page from the hub link', await w.get('./?from=hub', 'navigate') === 'v2:'); t('sw: offline fonts', await w.get('fonts/figtree-latin.woff2') === 'v1:fonts/figtree-latin.woff2');
  w.net.up = true; w.net.slow = true; w.net.tag = 'v3'; t('sw: a weak connection opens the saved page', await w.get('./', 'navigate') === 'v2:'); await new Promise(r => setTimeout(r, 400)); w.net.up = false; t('sw: and the newer page is there next time', await w.get('./', 'navigate') === 'v3:');
  t('sw: leaves other games alone', await w.get('https://jmitchell238.github.io/arcade-hub/', 'navigate') === undefined);
  const x = world(); x.net.up = false; let failed = false; try { await x.life('install'); } catch (e) { failed = true; } t('sw: a failed download does not count as installed', failed);
}
for (const m of sw.matchAll(/'\.\/([^']+)'/g)) t('saved for offline: ' + m[1], has(m[1]));
console.log(`Passed: ${ok}  Failed: ${bad}`); process.exit(bad ? 1 : 0);
