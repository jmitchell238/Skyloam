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
