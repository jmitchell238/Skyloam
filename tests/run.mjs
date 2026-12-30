// Skyloam checks that need no browser. Run: node tests/run.mjs
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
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
