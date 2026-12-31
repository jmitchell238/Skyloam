// ---------------------------------------------------------------- worker: generation pool and the world keeper (light, meshes, fluids)
let gen = null, port = null;
self.onmessage = e => { const m = e.data; (m.role === 'gen' ? startGen : m.role === 'tex' ? startTex : startWorld)(m, e.ports); };
function startTex(m) { const t = paintTextures(m.size); self.postMessage({ t: 'tex', S: t.S, n: t.n, alb: t.alb, nrm: t.nrm, avg: t.avg }, [t.alb.buffer, t.nrm.buffer]); const v = paintNoise(m.noise); self.postMessage({ t: 'noise', N: m.noise, v }, [v.buffer]); }
// ------------------------------------------------------------ far terrain mesh
function meshFar(tx, tz, size) {
  const step = size === 128 ? 4 : 8, { n, P, H, id, ti, G, isT, isB } = gen.farTile(tx, tz, size, step), U = size === 128 ? 4 : 2, L = 0x000000ff; let mx = 0, mn = 999;
  const quadF = (buf, vs, layer, f, tint, mat, ao) => { const col = tint === null ? 0xffff : tint; for (let k = 0; k < 4; k++) buf.v(pos(Math.round(vs[k][0] * U), Math.round(vs[k][1] * U), Math.round(vs[k][2] * U), ao[k]), att(layer, f, 0, 0, 0, mat, tint === null ? 0 : 1, 0), L, col); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = (i + 1) + (j + 1) * P, h = H[k], d = BL[id[k]], x0 = i * step, z0 = j * step, x1 = x0 + step, z1 = z0 + step; mx = Math.max(mx, h); mn = Math.min(mn, h); let gt = d.tint ? (d.tint === 1 ? ti[k] : leafTint(d.tint, ti[k], tx * size + x0, 0, tz * size + z0)) : null; const mat = d.leaf ? 2 : d.mat, hi = q => H[q] > h + 1 ? 1 : 0;
    const e = hi(k + 1), w = hi(k - 1), s = hi(k + P), nn = hi(k - P), c = (a, b, q) => 3 - Math.min(2, a + b + (hi(q) && !a && !b ? 1 : 0)); quadF(out.solid, [[x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0]], d.t[0], 2, gt, mat, [c(w, s, k + P - 1), c(e, s, k + P + 1), c(e, nn, k - P + 1), c(w, nn, k - P - 1)]);
    const side = (q, f, a, b, bd) => { let o = H[q]; if (bd) o = Math.min(o, G[k]) - 6; if (o < h) { const id2 = d.leaf ? d.t[2] : d.t[2]; quadF(out.solid, [[a[0], o, a[1]], [b[0], o, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]], id2, f, d.leaf || d.id === B.GRASS && step > 4 ? gt : gt, mat, d.leaf ? [1, 1, 3, 3] : [2, 2, 3, 3]); } };
    side(k + 1, 0, [x1, z1], [x1, z0], i === n - 1); side(k - 1, 1, [x0, z0], [x0, z1], i === 0); side(k + P, 4, [x0, z1], [x1, z1], j === n - 1); side(k - P, 5, [x1, z0], [x0, z0], j === 0);
    if (G[k] < SEA && h <= SEA) { const y = SEA + .875; quadF(out.water, [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], 0, 2, null, 0, [3, 3, 3, 3]); }
    if (isT[k]) { const t = isT[k], b = isB[k]; mx = Math.max(mx, t); const g = BL[B.GRASS]; quadF(out.solid, [[x0, t, z1], [x1, t, z1], [x1, t, z0], [x0, t, z0]], g.t[0], 2, ti[k], 1, [3, 3, 3, 3]); quadF(out.solid, [[x0, b, z0], [x1, b, z0], [x1, b, z1], [x0, b, z1]], BL[B.STONE].t[0], 3, null, 0, [1, 1, 1, 1]);
      const s2 = (q, f, a, c) => { const T2 = isT[q], B2 = isB[q]; const sg = (lo, hi) => { if (lo < hi) quadF(out.solid, [[a[0], lo, a[1]], [c[0], lo, c[1]], [c[0], hi, c[1]], [a[0], hi, a[1]]], BL[B.STONE].t[0], f, null, 0, [2, 2, 3, 3]); }; if (!T2) sg(b, t); else { sg(b, B2); sg(T2, t); } }; s2(k + 1, 0, [x1, z1], [x1, z0]); s2(k - 1, 1, [x0, z0], [x0, z1]); s2(k + P, 4, [x0, z1], [x1, z1]); s2(k - P, 5, [x1, z0], [x0, z0]); }
  }
  const m = finish(); return { a: m.a, r: m.r, mx: Math.max(mx, SEA + 1), mn };
}
function startGen(m, ports) {
  gen = new WorldGen(m.seed); leafNoise = new Noise(m.seed ^ 77); TG = tid('tallgrass'); port = ports[0];
  port.onmessage = e => { const q = e.data; if (q.t === 'gen') { const r = gen.chunk(q.cx, q.cz); port.postMessage(r, [r.blocks.buffer, r.tint.buffer, r.bio.buffer]); } else { const r = meshFar(q.tx, q.tz, q.size); port.postMessage({ far: 1, tx: q.tx, tz: q.tz, size: q.size, a: r.a, r: r.r, mx: r.mx, mn: r.mn }, [r.a.buffer]); } };
}



// ------------------------------------------------------------ world keeper
const chunks = new Map(), pending = new Set(); let pool = [], edits = new Map(), want = [], px = 0, pz = 0, R = 6, FR = 0, farWant = [], farHave = new Set(), farPend = new Set(), dirtyMesh = [];
const getC = (cx, cz) => chunks.get(ckey(cx, cz));
const nine = (cx, cz) => { const r = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) r.push(getC(cx + a, cz + b)); return r; };
const blockAt = (x, y, z) => { if (y < 0 || y >= CH) return 0; const c = getC(x >> 5, z >> 5); return c ? c.blocks[(x & 31) + (z & 31) * CS + y * LAYER] : B.STONE; };
let Q = new Int32Array(1 << 18), qh = 0, qt = 0; const QM = (1 << 18) - 1;
const push = v => { Q[qt] = v; qt = (qt + 1) & QM; };
function flood(nb) {                                                        // spreads packed sky|r|g|b light. Entries: chunk index in the 3x3 << 18 | cell
  while (qh !== qt) {
    const e = Q[qh]; qh = (qh + 1) & QM; const ci = e >> 18, i = e & 0x3ffff, c = nb[ci], v = c.light[i], x = i & 31, z = i >> 5 & 31, y = i >> 10, s = v >> 12, r = v >> 8 & 15, g = v >> 4 & 15, b = v & 15; if (v === 0) continue;
    for (let f = 0; f < 6; f++) {
      let cj = ci, j; if (f === 0) { if (x === 31) { if (ci % 3 === 2) continue; cj = ci + 1; j = i - 31; } else j = i + 1; } else if (f === 1) { if (x === 0) { if (ci % 3 === 0) continue; cj = ci - 1; j = i + 31; } else j = i - 1; } else if (f === 2) { if (z === 31) { if (ci > 5) continue; cj = ci + 3; j = i - 31 * 32; } else j = i + 32; } else if (f === 3) { if (z === 0) { if (ci < 3) continue; cj = ci - 3; j = i + 31 * 32; } else j = i - 32; } else if (f === 4) { if (y === CH - 1) continue; j = i + LAYER; } else { if (y === 0) continue; j = i - LAYER; }
      const n = nb[cj]; if (!n || !n.light) continue; const a = ATTEN[n.blocks[j]]; if (a > 14) continue; const w = n.light[j];
      let S = f === 5 && s === 15 ? 16 - a : s - a, Rr = r - 1, Gg = g - 1, Bb = b - 1; const ws = w >> 12, wr = w >> 8 & 15, wg = w >> 4 & 15, wb = w & 15; if (S <= ws && Rr <= wr && Gg <= wg && Bb <= wb) continue; if (S < ws) S = ws; if (Rr < wr) Rr = wr; if (Gg < wg) Gg = wg; if (Bb < wb) Bb = wb; n.light[j] = S << 12 | Rr << 8 | Gg << 4 | Bb; push(cj << 18 | j);
    }
  }
}
function lightChunk(c) {
  const L = c.light = new Uint16Array(CVOL), b = c.blocks, top = c.top = new Int16Array(LAYER); qh = qt = 0;
  for (let i = 0; i < LAYER; i++) { let l = 15, y = CH - 1; top[i] = 0; for (; y >= 0; y--) { const id = b[i + y * LAYER], a = ATTEN[id]; if (a > 14) { if (!top[i]) top[i] = y; break; } if (l === 15) l = 16 - a; else l -= a; if (l < 15 && !top[i]) top[i] = y; if (l <= 0) break; L[i + y * LAYER] = l << 12; } }
  const me = 4 << 18; for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) { const i = x + z * CS; let m = 0; if (x > 0) m = Math.max(m, top[i - 1]); if (x < 31) m = Math.max(m, top[i + 1]); if (z > 0) m = Math.max(m, top[i - 32]); if (z < 31) m = Math.max(m, top[i + 32]); for (let y = Math.min(m + 1, CH - 1); y >= 0; y--) { const j = i + y * LAYER; if (!L[j]) break; push(me | j); } }
  for (let i = 0; i < CVOL; i++) { const e = EMIT[b[i]]; if (e) { L[i] = L[i] & 0xf000 | e; push(me | i); } }
  const nb = nine(c.cx, c.cz); nb[4] = c; const H = CH - 1;
  const edge = (ci, f, g) => { const n = nb[ci]; if (!n || !n.light) return; for (let k = 0; k < 32; k++) for (let y = 0; y < H; y++) { const i = f(k) + y * LAYER, j = g(k) + y * LAYER; if (L[i] !== n.light[j]) { if (L[i]) push(me | i); if (n.light[j]) push(ci << 18 | j); } } };
  edge(3, k => k * 32, k => 31 + k * 32); edge(5, k => 31 + k * 32, k => k * 32); edge(1, k => k, k => k + 31 * 32); edge(7, k => k + 31 * 32, k => k); flood(nb);
}
function relight(x0, y0, z0, x1, y1, z1, dirty) {                           // box around edited cells
  const cx = x0 + x1 >> 6, cz = z0 + z1 >> 6, nb = nine(cx, cz); if (!nb[4]) return; const ox = (cx - 1) * CS, oz = (cz - 1) * CS; const ax = Math.max(x0 - 15, ox + 1), bx = Math.min(x1 + 15, ox + 94), az = Math.max(z0 - 15, oz + 1), bz = Math.min(z1 + 15, oz + 94), top = Math.min(CH - 1, y1 + 15);
  const loc = (x, z) => { x -= ox; z -= oz; return ((x >> 5) + (z >> 5) * 3) << 18 | (x & 31) + (z & 31) * 32; }; let lowest = y0; 
  // how far down can sky change: to the bottom of the open column below the edit, plus sideways spread
  let bot = Math.max(0, y0 - 15); for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { let y = y0; while (y > 0 && ATTEN[blockAt(x, y - 1, z)] < 15) y--; bot = Math.min(bot, Math.max(0, y - 15)); }
  const W = bx - ax + 1, D = bz - az + 1, Hh = top - bot + 1, old = new Uint16Array(W * D * Hh); qh = qt = 0; let q = 0;
  for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) { const e = loc(x, z), c = nb[e >> 18], i = e & 0x3ffff; if (!c || !c.light) { q += Hh; continue; } for (let y = bot; y <= top; y++) { const j = i + y * LAYER; old[q++] = c.light[j]; c.light[j] = EMIT[c.blocks[j]]; } let l = top === CH - 1 ? 15 : c.light[i + (top + 1) * LAYER] >> 12; if (l === 15) for (let y = top; y >= bot; y--) { const j = i + y * LAYER, a = ATTEN[c.blocks[j]]; if (a > 14) break; l = l === 15 ? 16 - a : l - a; if (l <= 0) break; c.light[j] |= l << 12; } }
  for (let z = az - 1; z <= bz + 1; z++) for (let x = ax - 1; x <= bx + 1; x++) { const e = loc(x, z), c = nb[e >> 18]; if (!c || !c.light) continue; const i = e & 0x3ffff, out = x < ax || x > bx || z < az || z > bz; if (out) { for (let y = bot; y <= top; y++) if (c.light[i + y * LAYER]) push(e + y * LAYER); } else { if (top < CH - 1 && c.light[i + (top + 1) * LAYER]) push(e + (top + 1) * LAYER); if (bot > 0 && c.light[i + (bot - 1) * LAYER]) push(e + (bot - 1) * LAYER);
      for (let y = bot; y <= top; y++) { const j = i + y * LAYER, v = c.light[j]; if (!v) continue; if (v & 0xfff) { push(e + y * LAYER); continue; } if (x === ax || x === bx || z === az || z === bz) { push(e + y * LAYER); continue; } const lx = j & 31, lz = j >> 5 & 31; if (lx > 0 && lx < 31 && lz > 0 && lz < 31) { const s = v >> 12; if ((c.light[j + 1] >> 12) < s - 1 || (c.light[j - 1] >> 12) < s - 1 || (c.light[j + 32] >> 12) < s - 1 || (c.light[j - 32] >> 12) < s - 1 || (y > bot && (c.light[j - LAYER] >> 12) < s - 1)) push(e + y * LAYER); } else push(e + y * LAYER); } } if (((qt - qh) & QM) > QM - 60000) flood(nb); }
  flood(nb); q = 0; for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) { const e = loc(x, z), c = nb[e >> 18], i = e & 0x3ffff; if (!c || !c.light) { q += Hh; continue; } for (let y = bot; y <= top; y++) if (old[q++] !== c.light[i + y * LAYER]) markDirty(x, y, z, dirty); }
}
function markDirty(x, y, z, set) { const f = (a, b, c) => { if (b >= 0 && b < CH) set.add((a >> 5) + ',' + (c >> 5) + ',' + (b >> 5)); }; f(x, y, z); const lx = x & 31, ly = y & 31, lz = z & 31; const ex = lx === 0 ? -1 : lx === 31 ? 1 : 0, ey = ly === 0 ? -1 : ly === 31 ? 1 : 0, ez = lz === 0 ? -1 : lz === 31 ? 1 : 0; if (ex) f(x + ex, y, z); if (ey) f(x, y + ey, z); if (ez) f(x, y, z + ez); if (ex && ez) f(x + ex, y, z + ez); if (ex && ey) f(x + ex, y + ey, z); if (ez && ey) f(x, y + ey, z + ez); if (ex && ey && ez) f(x + ex, y + ey, z + ez); }
function buildSection(c, sy) { const nb = nine(c.cx, c.cz); for (const n of nb) if (!n || !n.light) return null; const s = meshSection(c, sy, nb), m = finish(); return { cx: c.cx, cz: c.cz, sy, a: m.a, r: m.r, sky: s.sky }; }
function sendMeshes(list, extra = {}) { if (list.length) self.postMessage(Object.assign({ t: 'mesh', list }, extra), list.map(m => m.a.buffer)); }
function remesh(dirty) { const list = []; for (const k of dirty) { const [cx, cz, sy] = k.split(',').map(Number), c = getC(cx, cz); if (!c || !c.meshed) continue; const m = buildSection(c, sy); if (m) list.push(m); } sendMeshes(list, { edit: 1 }); }
const fluidQ = [new Set(), new Set()]; let tickN = 0;
const N7 = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
const fk = (x, y, z) => x + ',' + y + ',' + z;
function setBlock(x, y, z, id, dirty, noFluid) { const c = getC(x >> 5, z >> 5); if (!c || y < 0 || y >= CH) return 0; const i = (x & 31) + (z & 31) * CS + y * LAYER, o = c.blocks[i]; if (o === id) return 0; c.blocks[i] = id; let m = edits.get(ckey(c.cx, c.cz)); if (!m) edits.set(ckey(c.cx, c.cz), m = new Map()); m.set(i, id); markDirty(x, y, z, dirty);
  if (!noFluid) { let w = WATERQ[o] | WATERQ[id], v = LAVAQ[o] | LAVAQ[id]; for (const [a, b, e] of N7) { const n = blockAt(x + a, y + b, z + e); w |= WATERQ[n]; v |= LAVAQ[n]; } for (const [a, b, e] of N7) { if (w) fluidQ[0].add(fk(x + a, y + b, z + e)); if (v) fluidQ[1].add(fk(x + a, y + b, z + e)); } } return 1; }
function applyEdits(list) {                                                 // [x,y,z,id,...] from the page
  const dirty = new Set(); let bb = null; const flush = () => { if (bb) relight(...bb, dirty); bb = null; };
  for (let k = 0; k < list.length; k += 4) { const x = list[k], y = list[k + 1], z = list[k + 2], id = list[k + 3], o = blockAt(x, y, z); if (!setBlock(x, y, z, id, dirty)) continue; if (ATTEN[o] === ATTEN[id] && EMIT[o] === EMIT[id]) continue; if (bb && (x > bb[0] + 12 || x < bb[3] - 12 || z > bb[2] + 12 || z < bb[5] - 12)) flush(); bb = bb ? [Math.min(bb[0], x), Math.min(bb[1], y), Math.min(bb[2], z), Math.max(bb[3], x), Math.max(bb[4], y), Math.max(bb[5], z)] : [x, y, z, x, y, z]; }
  flush(); remesh(dirty);
}
function fluidTick() {
  tickN++; for (const lava of [0, 1]) {
    if (lava && tickN % 4) continue; const set = fluidQ[lava]; if (!set.size) continue; const cells = [...set]; set.clear(); const ch = [], dirty = new Set(), S = lava ? B.LAVA : B.WATER, dec = lava ? 2 : 1, same = i => lava ? LAVAQ[i] : WATERQ[i], lvl = i => same(i) ? (FLUID[i] || 8) : 0, idOf = l => lava ? B.LAVA + 4 - ((l - 1) >> 1) : B.WATER + 8 - l; let n = 0;
    for (const k of cells) { if (n++ > 700) { set.add(k); continue; } const [x, y, z] = k.split(',').map(Number), id = blockAt(x, y, z), d = BL[id]; if (id === S || (same(id) && !FLUID[id]) || !(id === 0 || FLUID[id] || d.replace || SHAPE[id] === SH.TORCH || SHAPE[id] === SH.PAD)) continue; if (FLUID[id] && !same(id)) continue;
      let L = 0, src = 0; if (same(blockAt(x, y + 1, z))) L = 7; else for (let i = 0; i < 4; i++) { const nx = x + DX[i], nz = z + DZ[i], q = blockAt(nx, y, nz), l = lvl(q); if (!l) continue; const un = blockAt(nx, y - 1, nz); if (l === 8) src++; if (l === 8 || SOLID[un] || un === S) L = Math.max(L, l === 8 ? (lava ? 7 : 7) : l - dec); }
      const below = blockAt(x, y - 1, z); let nid = L > 0 ? idOf(L) : (same(id) ? 0 : id); if (!lava && src > 1 && (SOLID[below] || below === S)) nid = S; if (nid !== id) ch.push(x, y, z, nid); }
    const report = []; let bb = null; for (let k = 0; k < ch.length; k += 4) { const [x, y, z, id] = [ch[k], ch[k + 1], ch[k + 2], ch[k + 3]]; let v = id; if (FLUID[id]) for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0]]) { const n = blockAt(x + a, y + b, z + c); if (lava ? WATERQ[n] : LAVAQ[n]) { if (lava) v = B.COBBLE; else { const hit = n === B.LAVA ? B.NIGHTGLASS : B.COBBLE; if (setBlock(x + a, y + b, z + c, hit, dirty)) report.push(x + a, y + b, z + c, hit); } } }
      if (setBlock(x, y, z, v, dirty)) { report.push(x, y, z, v); if (lava) bb = bb ? [Math.min(bb[0], x), Math.min(bb[1], y), Math.min(bb[2], z), Math.max(bb[3], x), Math.max(bb[4], y), Math.max(bb[5], z)] : [x, y, z, x, y, z]; } }
    if (bb && bb[3] - bb[0] < 30 && bb[5] - bb[2] < 30) relight(...bb, dirty); if (report.length) { self.postMessage({ t: 'edits', list: report }); remesh(dirty); }
  }
}
function retarget() {
  const cx = Math.floor(px / CS), cz = Math.floor(pz / CS); want = []; const G = R + 1; for (let b = -G; b <= G; b++) for (let a = -G; a <= G; a++) { const d = a * a + b * b; if (d > (G + .5) * (G + .5)) continue; want.push([cx + a, cz + b, d]); } want.sort((p, q) => p[2] - q[2]);
  for (const [k, c] of chunks) if (Math.max(Math.abs(c.cx - cx), Math.abs(c.cz - cz)) > R + 3) { chunks.delete(k); self.postMessage({ t: 'drop', cx: c.cx, cz: c.cz }); }
  farWant = []; if (FR) { const seen = new Set(), S = 256, n = Math.ceil(FR / S), fx = Math.floor(px / S), fz = Math.floor(pz / S); for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) { const tx = fx + a, tz = fz + b, d = Math.hypot(Math.max(0, Math.abs((tx + .5) * S - px) - S / 2), Math.max(0, Math.abs((tz + .5) * S - pz) - S / 2)); if (d > FR) continue; if (d < 190) { for (let q = 0; q < 4; q++) farWant.push([tx * 2 + (q & 1), tz * 2 + (q >> 1), 128, d]); } else farWant.push([tx, tz, 256, d]); } farWant.sort((p, q) => p[3] - q[3]);
    const keep = new Set(farWant.map(f => f[0] + ',' + f[1] + ',' + f[2])); self.postMessage({ t: 'farkeep', keep: [...keep] }); for (const k of farHave) if (!keep.has(k)) farHave.delete(k); }
  pump();
}
function pump() {
  for (const g of pool) while (g.busy < 2) { let job = null; for (const w of want) { const k = ckey(w[0], w[1]); if (!chunks.has(k) && !pending.has(k)) { job = { t: 'gen', cx: w[0], cz: w[1] }; pending.add(k); break; } } if (!job) for (const f of farWant) { const k = f[0] + ',' + f[1] + ',' + f[2]; if (!farHave.has(k) && !farPend.has(k)) { job = { t: 'far', tx: f[0], tz: f[1], size: f[2] }; farPend.add(k); break; } } if (!job) break; g.busy++; g.port.postMessage(job); }
}
let meshBusy = false;
function meshSome() { const t = performance.now(); while (performance.now() - t < 14) { let c = null; for (const w of want) { if (w[2] > (R + .5) * (R + .5)) break; const q = getC(w[0], w[1]); if (q && !q.meshed && q.light && nine(q.cx, q.cz).every(n => n && n.light)) { c = q; break; } } if (!c) { meshBusy = false; return; } c.meshed = 1; const list = []; for (let s = 0; s < NSEC; s++) { const m = buildSection(c, s); if (m) list.push(m); } sendMeshes(list, { full: 1 }); } setTimeout(meshSome, 0); }
const kick = () => { if (!meshBusy) { meshBusy = true; setTimeout(meshSome, 0); } };
// A village door that was only a top half in an older version now has both. If the player had already taken that top half away or opened it, the new lower half follows it.
function matchDoors(bl, m) { const door = id => SHAPE[id] === SH.DOOR; for (const [i] of m) { const lo = i - LAYER; if (lo < 0 || m.has(lo) || !door(bl[lo]) || BL[bl[lo]].half) continue; const up = bl[i]; if (!door(up) || !BL[up].half) bl[lo] = 0; else bl[lo] = up - 8; } }
function onGen(g, r) {
  g.busy--; if (r.far) { const k = r.tx + ',' + r.tz + ',' + r.size; farPend.delete(k); farHave.add(k); self.postMessage({ t: 'far', k, tx: r.tx, tz: r.tz, size: r.size, a: r.a, r: r.r, mx: r.mx, mn: r.mn }, [r.a.buffer]); pump(); return; }
  const k = ckey(r.cx, r.cz); pending.delete(k); const m = edits.get(k); if (m) { for (const [i, id] of m) r.blocks[i] = id; matchDoors(r.blocks, m); } chunks.set(k, r); lightChunk(r);
  const mt = new Uint8Array(LAYER * 2); for (let i = 0; i < LAYER; i++) { let y = CH - 1; while (y > 0 && !r.blocks[i + y * LAYER]) y--; mt[i * 2] = r.blocks[i + y * LAYER]; mt[i * 2 + 1] = y; } const bc = r.blocks.slice(); self.postMessage({ t: 'chunk', cx: r.cx, cz: r.cz, blocks: bc, bio: r.bio, map: mt, tint: r.tint.slice(), meta: r.meta }, [bc.buffer, mt.buffer]); pump(); kick();
}
function startWorld(m, ports) {
  leafNoise = new Noise(m.seed ^ 77); TG = tid('tallgrass'); gen = new WorldGen(m.seed); for (const [k, a] of m.edits || []) { const q = new Map(); for (let i = 0; i < a.length; i += 2) q.set(a[i], a[i + 1]); edits.set(k, q); }
  pool = ports.map(p => { const g = { port: p, busy: 0 }; p.onmessage = e => onGen(g, e.data); return g; }); setInterval(fluidTick, 220);
  self.onmessage = e => { const q = e.data; switch (q.t) {
    case 'pos': px = q.x; pz = q.z; R = q.r; FR = q.far; if (q.lawn && !lawn) for (const c of chunks.values()) c.meshed = 0; lawn = q.lawn; retarget(); kick(); break;
    case 'edit': applyEdits(q.list); break;
    case 'light': { const o = new Uint16Array(q.p.length / 3); for (let i = 0; i < o.length; i++) { const x = Math.floor(q.p[i * 3]), y = clamp(Math.floor(q.p[i * 3 + 1]), 0, CH - 1), z = Math.floor(q.p[i * 3 + 2]), c = getC(x >> 5, z >> 5); o[i] = c && c.light ? c.light[(x & 31) + (z & 31) * CS + y * LAYER] : 0xf000; } self.postMessage({ t: 'light', id: q.id, l: o }); break; }
    case 'spots': { const r = []; for (let i = 0; i < q.n; i++) { const a = Math.random() * 6.283, d = q.min + Math.random() * (q.max - q.min), x = Math.floor(q.x + Math.cos(a) * d), z = Math.floor(q.z + Math.sin(a) * d); let y = Math.floor(q.y + (Math.random() - .5) * 40); y = clamp(y, 3, CH - 4); if (Math.random() < .5) { y = CH - 3; while (y > 3 && !SOLID[blockAt(x, y - 1, z)] && !FLUID[blockAt(x, y - 1, z)]) y--; } else { let n = 0; while (y > 3 && !SOLID[blockAt(x, y - 1, z)] && n++ < 24) y--; } const c = getC(x >> 5, z >> 5), g = blockAt(x, y - 1, z); if (!c || !c.light || blockAt(x, y, z) && !BL[blockAt(x, y, z)].replace || SOLID[blockAt(x, y + 1, z)]) continue; const l = c.light[(x & 31) + (z & 31) * CS + y * LAYER]; r.push([x + .5, y, z + .5, l, g, c.bio[(x & 31) + (z & 31) * CS]]); } self.postMessage({ t: 'spots', r }); break; }
    case 'grow': { const list = []; gen.tree({ x: q.x, y: q.y, z: q.z, k: q.k, r: Math.random() * 1e9 | 0 }, (x, y, z, id, hard) => { if (y < 1 || y >= CH - 1) return; const c = blockAt(x, y, z); if (hard ? !OPAQUE[c] || y >= q.y && BL[c].leaf : c === 0 || SHAPE[c] === SH.CROSS || SHAPE[c] === SH.LAYER) { if (hard && y < q.y) return; list.push(x, y, z, id); } }); applyEdits(list); self.postMessage({ t: 'edits', list }); break; }
    case 'spawn': { const nice = [BI.MEADOW, BI.BLOSSOM, BI.AMBER, BI.SAVANNA, BI.WOOD]; let best = null; const RV = 6; for (let a = -RV; a <= RV; a++) for (let b = -RV; b <= RV; b++) { const s = gen.region(a, b)[0]; if (!s || s.npcs.length < 5) continue; const v = s.npcs[0], o = gen.col(v[0], v[2]), d = Math.hypot(v[0], v[2]) + (nice.includes(o.b) ? 0 : 900) + (o.b === BI.BLOSSOM || o.b === BI.MEADOW || o.b === BI.AMBER ? -150 : 0); if (!best || d < best.d) best = { d, x: v[0], z: v[2] }; } let r = null; if (best) for (let i = 0; i < 40 && !r; i++) { const a = i * 2.4 + 1, D = 38 + i * .8, x = Math.round(best.x + Math.cos(a) * D), z = Math.round(best.z + Math.sin(a) * D), o = gen.col(x, z); if (o.h > SEA + 1.5 && Math.abs(o.h - gen.height(x + 3, z)) < 3) r = { x, z, lx: best.x, lz: best.z }; } if (!r) for (let i = 0; i < 4000 && !r; i++) { const a = i * 2.4, D = Math.sqrt(i) * 16, x = Math.round(Math.cos(a) * D), z = Math.round(Math.sin(a) * D), o = gen.col(x, z); if (nice.includes(o.b) && o.h > SEA + 2) r = { x, z, lx: x + 10, lz: z }; } self.postMessage(Object.assign({ t: 'spawn' }, r || { x: 0, z: 0, lx: 1, lz: 0 })); break; }
    case 'locate': { const o = gen.col(q.x, q.z); self.postMessage({ t: 'locate', id: q.id, h: Math.floor(o.h), b: o.b }); break; }
  } };
}
