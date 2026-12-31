// ---------------------------------------------------------------- the page's copy of the world: blocks, edits, collisions, rays, saves
const G = { state: 'boot', chunks: new Map(), w: null, q: [], mobs: [], drops: [], shots: [], falls: [], parts: [], time: 0, dt: 0, near: [], msgs: [] };
const getCh = (x, z) => G.chunks.get(ckey(x >> 5, z >> 5));
function getB(x, y, z) { if (y < 0) return B.BEDROCK; if (y >= CH) return 0; const c = getCh(x, z); return c ? c.blocks[(x & 31) + (z & 31) * CS + y * LAYER] : B.BEDROCK; }
function noteEdit(x, y, z, id) { const k = ckey(x >> 5, z >> 5); let m = G.w.edits.get(k); if (!m) G.w.edits.set(k, m = new Map()); m.set((x & 31) + (z & 31) * CS + y * LAYER, id); m.pk = null; G.unsaved = 1; const c = G.chunks.get(k); if (!c) return; const i = ((x & 31) + (z & 31) * CS), mp = c.map; if (y >= mp[i * 2 + 1]) { let q = Math.min(CH - 1, y); while (q > 0 && !c.blocks[i + q * LAYER]) q--; mp[i * 2] = c.blocks[i + q * LAYER]; mp[i * 2 + 1] = q; G.topMoved = 1; } }
function setB(x, y, z, id) { if (y < 1 || y >= CH - 1) return; const c = getCh(x, z); if (!c) return; const i = (x & 31) + (z & 31) * CS + y * LAYER; if (c.blocks[i] === id) return; c.blocks[i] = id; noteEdit(x, y, z, id); G.q.push(x, y, z, id); }
function flushEdits() { if (G.q.length && G.worker) { G.worker.postMessage({ t: 'edit', list: G.q }); G.q = []; } }
const pkey = (x, y, z) => x + ',' + y + ',' + z;

// collision and selection boxes, local 0..1
const FULL = [[0, 0, 0, 1, 1, 1]];
function cboxes(id, x, y, z) {
  const d = BL[id]; if (!d.solid) return null; switch (d.shape) {
    case SH.CUBE: return FULL; case SH.SLAB: return d.up ? [[0, .5, 0, 1, 1, 1]] : [[0, 0, 0, 1, .5, 1]]; case SH.LOW: return [[0, 0, 0, 1, .9375, 1]]; case SH.BED: return [[0, 0, 0, 1, .56, 1]]; case SH.CHEST: return [[.06, 0, .06, .94, .88, .94]]; case SH.CACTUS: return [[.06, 0, .06, .94, 1, .94]]; case SH.LANTERN: return [[.3, 0, .3, .7, .6, .7]]; case SH.WAY: return [[.06, 0, .06, .94, 1, .94]];
    case SH.STAIR: return stairBoxes(id, k => getB(x + DX[k], y, z + DZ[k])).map(b => b.map(v => v / 2));
    case SH.FENCE: { const c = (a, b) => { const i = getB(x + a, y, z + b); return SHAPE[i] === SH.FENCE || (SOLID[i] && SHAPE[i] === 1); }, r = [[.36, 0, .36, .64, 1.5, .64]]; if (c(1, 0)) r.push([.5, 0, .4, 1, 1.5, .6]); if (c(-1, 0)) r.push([0, 0, .4, .5, 1.5, .6]); if (c(0, 1)) r.push([.4, 0, .5, .6, 1.5, 1]); if (c(0, -1)) r.push([.4, 0, 0, .6, 1.5, .5]); return r; }
    case SH.DOOR: { const ax = d.dir & 1; return ax ? [[0, 0, .37, 1, 1, .57]] : [[.37, 0, 0, .57, 1, 1]]; }
  } return FULL;
}
function sbox(id, x, y, z) {
  const d = BL[id]; switch (d.shape) { case SH.NONE: case SH.FLUID: return null; case SH.CROSS: case SH.CROP: return [.15, 0, .15, .85, .8, .85]; case SH.TORCH: { const a = d.att; return a ? [.35 + DX[a - 1] * .33, .2, .35 + DZ[a - 1] * .33, .65 + DX[a - 1] * .33, .95, .65 + DZ[a - 1] * .33] : [.38, 0, .38, .62, .66, .62]; } case SH.LAYER: return [0, 0, 0, 1, .13, 1]; case SH.PAD: return [0, 0, 0, 1, .06, 1]; case SH.CLUSTER: return [.12, 0, .12, .88, .7, .88]; case SH.FIRE: return [0, 0, 0, 1, .4, 1]; case SH.LADDER: { const k = d.dir; return [k === 0 ? .88 : 0, 0, k === 1 ? .88 : 0, k === 2 ? .12 : 1, 1, k === 3 ? .12 : 1]; } case SH.DOOR: if (d.open) { const s = d.dir > 1; return d.dir & 1 ? (s ? [.8, 0, 0, 1, 1, 1] : [0, 0, 0, .2, 1, 1]) : (s ? [0, 0, .8, 1, 1, 1] : [0, 0, 0, 1, 1, .2]); } }
  const b = cboxes(id, x, y, z); if (!b) return [0, 0, 0, 1, 1, 1]; const r = b[0].slice(); for (const q of b) { for (let i = 0; i < 3; i++) { r[i] = Math.min(r[i], q[i]); r[i + 3] = Math.max(r[i + 3], q[i + 3]); } } r[4] = Math.min(1, r[4]); return r;
}
function gather(x0, y0, z0, x1, y1, z1) { const r = []; for (let y = Math.floor(y0) - 1; y <= Math.floor(y1); y++) for (let z = Math.floor(z0); z <= Math.floor(z1); z++) for (let x = Math.floor(x0); x <= Math.floor(x1); x++) { const id = getB(x, y, z); if (!SOLID[id]) continue; for (const b of cboxes(id, x, y, z) || []) if (x + b[0] < x1 && x + b[3] > x0 && y + b[1] < y1 && y + b[4] > y0 && z + b[2] < z1 && z + b[5] > z0) r.push([x + b[0], y + b[1], z + b[2], x + b[3], y + b[4], z + b[5]]); } return r; }
// moves a body {x,y,z,w,h} through the world, returns what it hit
function sweep(e, dx, dy, dz, step = 0) {
  const E = 1e-4, w = e.w, tryMove = (dx, dy, dz) => {
    const L = gather(e.x - w + Math.min(0, dx) - .01, e.y + Math.min(0, dy) - .01, e.z - w + Math.min(0, dz) - .01, e.x + w + Math.max(0, dx) + .01, e.y + e.h + Math.max(0, dy) + .01, e.z + w + Math.max(0, dz) + .01); let y = e.y, x = e.x, z = e.z, oy = dy, ox = dx, oz = dz;
    for (const b of L) if (x + w > b[0] + E && x - w < b[3] - E && z + w > b[2] + E && z - w < b[5] - E) { if (dy < 0 && y >= b[4] - E) dy = Math.max(dy, b[4] - y); else if (dy > 0 && y + e.h <= b[1] + E) dy = Math.min(dy, b[1] - y - e.h); } y += dy;
    for (const b of L) if (y + e.h > b[1] + E && y < b[4] - E && z + w > b[2] + E && z - w < b[5] - E) { if (dx < 0 && x - w >= b[3] - E) dx = Math.max(dx, b[3] - x + w); else if (dx > 0 && x + w <= b[0] + E) dx = Math.min(dx, b[0] - x - w); } x += dx;
    for (const b of L) if (y + e.h > b[1] + E && y < b[4] - E && x + w > b[0] + E && x - w < b[3] - E) { if (dz < 0 && z - w >= b[5] - E) dz = Math.max(dz, b[5] - z + w); else if (dz > 0 && z + w <= b[2] + E) dz = Math.min(dz, b[2] - z - w); } z += dz;
    return { x, y, z, hx: Math.abs(dx - ox) > 1e-6, hy: Math.abs(dy - oy) > 1e-6, hz: Math.abs(dz - oz) > 1e-6 }; };
  let r = tryMove(dx, dy, dz); const ground = r.hy && dy < 0;
  if (step && (r.hx || r.hz) && (ground || e.ground)) { const o = [e.x, e.y, e.z]; let g0 = (r.x - o[0]) ** 2 + (r.z - o[2]) ** 2;
    // Lift only as far as what is in the way needs, lowest first. Always lifting the whole step would bump the head in a doorway two blocks high.
    const tops = [step]; for (const b of gather(e.x - w + Math.min(0, dx) - .01, e.y + 1e-3, e.z - w + Math.min(0, dz) - .01, e.x + w + Math.max(0, dx) + .01, e.y + step, e.z + w + Math.max(0, dz) + .01)) { const t = b[4] - o[1]; if (t > E && t < step && !tops.some(q => Math.abs(q - t) < E)) tops.push(t); } tops.sort((a, b) => a - b);
    for (const lift of tops) { const u = tryMove(0, lift, 0); e.y = u.y; const m = tryMove(dx, 0, dz); e.x = m.x; e.z = m.z; const d = tryMove(0, -(u.y - o[1]) + Math.min(0, dy), 0), g1 = (m.x - o[0]) ** 2 + (m.z - o[2]) ** 2; [e.x, e.y, e.z] = o; if (g1 > g0 + 1e-6 && d.hy) { g0 = g1; r = { x: m.x, y: d.y, z: m.z, hx: m.hx, hy: true, hz: m.hz, stepped: d.y - o[1] }; } } }
  e.x = r.x; e.y = r.y; e.z = r.z; r.ground = dy <= 0 && r.hy; return r;
}
const free = (x, y, z, w, h) => gather(x - w, y, z - w, x + w, y + h, z + w).length === 0;
function rayBox(o, d, b0, b1, b2, b3, b4, b5) { let t0 = 0, t1 = 1e9, ax = -1, sg = 0; const lo = [b0, b1, b2], hi = [b3, b4, b5]; for (let i = 0; i < 3; i++) { if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return null; continue; } let a = (lo[i] - o[i]) / d[i], b = (hi[i] - o[i]) / d[i], s = -1; if (a > b) { const t = a; a = b; b = t; s = 1; } if (a > t0) { t0 = a; ax = i; sg = s; } if (b < t1) t1 = b; if (t0 > t1) return null; } return { t: t0, ax, sg }; }
function rayStair(o, d, id, x, y, z) {                                       // points at the steps themselves, not at the block around them
  let r = null; const parts = cboxes(id, x, y, z); for (const b of parts) { const h = rayBox(o, d, x + b[0], y + b[1], z + b[2], x + b[3], y + b[4], z + b[5]); if (h && (!r || h.t < r.t)) r = h; } if (!r) return null;
  let full = 0; for (const b of parts) for (let i = 0; i < 8; i++) { const a = (i & 1) / 2, c = (i >> 1 & 1) / 2, e = (i >> 2) / 2; if (a >= b[0] && a < b[3] && c >= b[1] && c < b[4] && e >= b[2] && e < b[5]) full |= 1 << i; }
  const n = [0, 0, 0]; if (r.ax >= 0) n[r.ax] = r.sg; else n[1] = 1; return { x, y, z, id, t: r.t, n, box: [0, 0, 0, 1, 1, 1], parts, full, p: o.map((v, k) => v + d[k] * r.t) };
}
function raycast(o, d, max, fluid = false) {
  let x = Math.floor(o[0]), y = Math.floor(o[1]), z = Math.floor(o[2]); const sx = Math.sign(d[0]), sy = Math.sign(d[1]), sz = Math.sign(d[2]), nx = v => v || 1e-12; let tx = ((sx > 0 ? x + 1 : x) - o[0]) / nx(d[0]), ty = ((sy > 0 ? y + 1 : y) - o[1]) / nx(d[1]), tz = ((sz > 0 ? z + 1 : z) - o[2]) / nx(d[2]); if (!sx) tx = 1e9; if (!sy) ty = 1e9; if (!sz) tz = 1e9; const dx = Math.abs(1 / nx(d[0])), dy = Math.abs(1 / nx(d[1])), dz = Math.abs(1 / nx(d[2])); let t = 0;
  for (let i = 0; i < 200 && t <= max; i++) { const id = getB(x, y, z); if (id) { if (fluid && FLUID[id] === 8) return { x, y, z, id, t, n: [0, 1, 0], box: [0, 0, 0, 1, .875, 1], p: o.map((v, k) => v + d[k] * t) }; if (SHAPE[id] === SH.STAIR) { const h = rayStair(o, d, id, x, y, z); if (h && h.t <= max) return h; } else { const b = sbox(id, x, y, z); if (b) { const h = rayBox(o, d, x + b[0], y + b[1], z + b[2], x + b[3], y + b[4], z + b[5]); if (h && h.t <= max) { const n = [0, 0, 0]; if (h.ax >= 0) n[h.ax] = h.sg; else n[1] = 1; return { x, y, z, id, t: h.t, n, box: b, p: o.map((v, k) => v + d[k] * h.t) }; } } } } if (tx < ty && tx < tz) { t = tx; tx += dx; x += sx; } else if (ty < tz) { t = ty; ty += dy; y += sy; } else { t = tz; tz += dz; z += sz; } } return null;
}

// ---------------------------------------------------------------- saves live in this browser (IndexedDB)
// When the browser won't store them, worlds wait in memory, the player is told, and the game keeps trying. ok: the storage is open. err: why the last try failed.
const Store = {
  db: null, mem: new Map(), ok: false, err: '', wait: null, me: Math.random().toString(36).slice(2), WAIT: 4000, SLOW: 8000,
  connect() {                                                                // one try at a time, and a late answer still counts
    if (this.wait) return this.wait; return this.wait = new Promise(res => { const no = e => { this.err = String(e && (e.name || e.message) || 'closed'); this.wait = null; res(false); }; let r; try { r = indexedDB.open('skyloam', 1); } catch (e) { return no(e); }
      r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('worlds')) d.createObjectStore('worlds', { keyPath: 'id' }); if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); }; r.onerror = () => no(r.error);
      r.onsuccess = () => { const d = this.db = r.result; this.ok = true; this.err = ''; this.wait = null; d.onclose = () => { if (this.db === d) this.lost('closed'); }; d.onversionchange = () => { d.close(); if (this.db === d) this.lost('closed'); }; res(true); }; });
  },
  open() { return this.ok ? Promise.resolve(true) : Promise.race([this.connect(), new Promise(r => setTimeout(r, this.WAIT, false))]); },
  lost(e) { this.ok = false; this.db = null; this.err = String(e); },
  tx(s, m, f) {                                                              // a try that never answers counts as failed, and the next one starts with a fresh connection
    return new Promise((res, rej) => { const d = this.db, late = setTimeout(() => { if (this.db === d) this.lost('no answer'); try { d.close(); } catch (e) { } rej(new Error('no answer')); }, this.SLOW), end = (g, v) => { clearTimeout(late); g(v); }; let t, r; try { t = d.transaction(s, m); r = f(t.objectStore(s), t); } catch (e) { if (e.name === 'InvalidStateError' && this.db === d) this.lost('closed'); return end(rej, e); } t.oncomplete = () => end(res, r && r.result); t.onerror = t.onabort = () => end(rej, t.error || new Error('stopped')); });
  },
  // true: stored. false: only in memory. 'other': another window has gone on with this world, and its copy is left alone.
  async put(w) {
    const keep = e => { this.err = String(e && (e.name || e.message) || e); this.mem.set(w.id, w); return false; }; if (!this.ok && !await this.open()) return keep(this.err || 'no answer'); let other = 0;
    try { await this.tx('worlds', 'readwrite', (s, t) => { const g = s.get(w.id); g.onsuccess = () => { const o = g.result; if (o && o.by && o.by !== this.me && o.last > (w.had || 0)) { other = 1; return; } const c = Object.assign({}, w, { by: this.me }); delete c.had; try { s.put(c); if (t.commit) t.commit(); } catch (e) { this.err = e.name; t.abort(); } }; }); if (other) return 'other'; this.mem.delete(w.id); this.err = ''; return true; } catch (e) { return keep(e); }
  },
  // Opens a world as it is stored now, and marks it as this window's. A window that had it open before sees that and stops saving over it.
  async take(w) { if (this.mem.has(w.id)) return this.mem.get(w.id); let o = null; if (await this.open()) try { await this.tx('worlds', 'readwrite', s => { const g = s.get(w.id); g.onsuccess = () => { if (!g.result) return; o = g.result; o.by = this.me; o.last = Math.max(Date.now(), o.last + 1); s.put(o); }; }); } catch (e) { o = null; } return o || w; },
  async all() { let l = []; if (await this.open()) try { l = await this.tx('worlds', 'readonly', s => s.getAll()); this.unread = false; } catch (e) { this.unread = true; } else this.unread = true; return l.filter(q => !this.mem.has(q.id)).concat([...this.mem.values()]); },
  async del(id) { this.mem.delete(id); if (this.ok) try { await this.tx('worlds', 'readwrite', s => s.delete(id)); await this.kv('tiles:' + id, null); } catch (e) { } },
  async kv(k, v) { try { if (v === undefined) return this.ok ? await this.tx('kv', 'readonly', s => s.get(k)) : undefined; if (this.ok) { await this.tx('kv', 'readwrite', s => v === null ? s.delete(k) : s.put(v, k)); return true; } } catch (e) { } },
};
function packWorld(w) { const e = []; for (const [k, m] of w.edits) { let a = m.pk; if (!a) { a = m.pk = new Int32Array(m.size * 2); let i = 0; for (const [q, id] of m) { a[i++] = q; a[i++] = id; } } e.push([k, a]); } const o = Object.assign({}, w, { edits: e, v: 1 }); if (TILES.kept === w.id) delete o.tiles; return o; }
// The explored map is big and only for show, so it is stored on its own, less often, in one piece. Worlds from 0.1.000 carry it inside, and it moves out by itself.
const TILES = { dirty: 0, kept: null };
async function saveTiles() { const w = G.w; if (!w || !TILES.dirty) return; TILES.dirty = 0; const k = Object.keys(w.tiles), a = new Uint16Array(k.length * 1024); k.forEach((q, i) => a.set(w.tiles[q], i * 1024)); if (Store.ok && await Store.kv('tiles:' + w.id, { k, a })) TILES.kept = w.id; }
async function loadTiles(w) { TILES.kept = null; TILES.dirty = 1; const m = await Store.kv('tiles:' + w.id); if (!m || !m.k) return; m.k.forEach((q, i) => { if (!w.tiles[q]) w.tiles[q] = m.a.subarray(i * 1024, i * 1024 + 1024); }); if (G.w === w) TILES.kept = w.id; }
function keepData() { try { navigator.storage.persist().catch(() => { }); } catch (e) { } }   // asks the browser not to throw worlds away when the disk fills up. It does not stop a browser set to erase sites on closing.
function unpackWorld(o) { const m = new Map(); for (const [k, a] of o.edits || []) { const q = new Map(); for (let i = 0; i < a.length; i += 2) q.set(a[i], a[i + 1]); m.set(k, q); } const w = Object.assign({}, o, { edits: m, had: o.had || o.last }); delete w.other; return w; }
