// ---------------------------------------------------------------- structures. Each region of 176 blocks may hold one surface and one buried structure.
const REG = 176;
class Build {                                                               // collects blocks, bucketed by chunk
  constructor(g, r) { this.g = g; this.r = r; this.b = new Map(); this.box = []; this.chests = []; this.ways = []; this.npcs = []; this.altars = []; this.doors = []; }
  set(x, y, z, id) { if (y < 1 || y >= CH - 1) return; const k = ckey(x >> 5, z >> 5); let a = this.b.get(k); if (!a) this.b.set(k, a = []); a.push((x & 31) + (z & 31) * CS + y * LAYER, id); }
  fill(x0, y0, z0, x1, y1, z1, id) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, typeof id === 'function' ? id(x, y, z) : id); }
  h(x, z) { return this.g.height(x, z); }
  found(x0, z0, x1, z1, y, id) { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) for (let k = y - 1, n = this.h(x, z); k > n - 1 && k > y - 14; k--) this.set(x, k, z, id); }
  chest(x, y, z, t) { this.set(x, y, z, B.CHEST); this.chests.push([x, y, z, t]); }
  way(x, y, z) { this.set(x, y, z, B.WAYSTONE); this.ways.push([x, y, z]); }
  foot(x0, z0, x1, z1) { this.box.push([x0, z0, x1, z1]); }
}
const pickOf = (r, ...a) => a[r() * a.length | 0];
Object.assign(WorldGen.prototype, {
  region(rx, rz) {
    const k = ckey(rx, rz); let v = this.regions.get(k); if (v) return v; if (this.regions.size > 260) this.regions.clear();
    v = []; this.regions.set(k, v); const r = RNG(hash3(rx, this.seed + 61, rz)), near = Math.abs(rx) + Math.abs(rz) < 3;
    const x = Math.floor((rx + .22 + .56 * r()) * REG), z = Math.floor((rz + .22 + .56 * r()) * REG), o = this.col(x, z), b = o.b, h = Math.floor(o.h), roll = r();
    const flat = R => { let lo = 1e9, hi = -1e9; for (let a = 0; a < 8; a++) for (const q of [.5, 1]) { const t = this.height(x + Math.round(Math.cos(a * .785) * R * q), z + Math.round(Math.sin(a * .785) * R * q)); lo = Math.min(lo, t); hi = Math.max(hi, t); } return lo > SEA && hi - lo < R * .36; };
    const add = f => { const s = new Build(this, r); f.call(this, s, x, h, z, r, b); v.push(s); };
    if ([BI.MEADOW, BI.SAVANNA, BI.DESERT, BI.FROST, BI.SNOWPINE, BI.BLOSSOM, BI.AMBER].includes(b) && roll < (near ? .95 : .62) && flat(26)) add(this.village);
    else if (b === BI.DESERT) { if (roll < .9 && flat(16)) add(this.pyramid); } else if (b === BI.JUNGLE) { if (roll < .85) add(this.temple); }
    else if (b === BI.ASH) { if (roll < .8 && !o.lava && flat(9)) add(this.forge); } else if (b === BI.OCEAN) { if (roll < .6 && h < 52) add(this.wreck); }
    else if (h > SEA + 1 && roll < .72 && flat(8)) add(pickOf(r, this.tower, this.tower, this.circle, this.ruin)); else if (h > SEA + 1 && h < 140 && roll < .9 && flat(6)) add(this.cabin);
    // buried
    const s2 = new Build(this, r), ux = Math.floor((rx + .3 + .4 * r()) * REG), uz = Math.floor((rz + .3 + .4 * r()) * REG); (r() < .5 ? this.mine : this.vault).call(this, s2, ux, 16 + (r() * 16 | 0), uz, r); v.push(s2);
    return v;
  },
  near(x0, z0, x1, z1, f) { for (let rz = Math.floor((z0 - 50) / REG); rz <= Math.floor((z1 + 50) / REG); rz++) for (let rx = Math.floor((x0 - 50) / REG); rx <= Math.floor((x1 + 50) / REG); rx++) for (const s of this.region(rx, rz)) if (f(s)) return true; return false; },
  inStructure(x, z) { return this.near(x, z, x, z, s => s.box.some(b => x >= b[0] - 3 && z >= b[1] - 3 && x <= b[2] + 3 && z <= b[3] + 3)); },
  structures(bl, X0, Z0, meta) {
    const k = ckey(X0 >> 5, Z0 >> 5), inn = p => p[0] >> 5 === X0 >> 5 && p[2] >> 5 === Z0 >> 5;
    this.near(X0, Z0, X0 + 31, Z0 + 31, s => { const a = s.b.get(k); if (a) for (let i = 0; i < a.length; i += 2) if (bl[a[i]] !== B.BEDROCK) bl[a[i]] = a[i + 1]; for (const n of ['chests', 'ways', 'npcs', 'altars']) for (const p of s[n]) if (inn(p)) meta[n].push(p); });
    this.skyThings(bl, X0, Z0, meta);
  },
  skyThings(bl, X0, Z0, meta) {                                             // shrine and waterfall on floating islands
    const seen = new Set(); for (let dz = -48; dz <= 80; dz += 16) for (let dx = -48; dx <= 80; dx += 16) {
      const q = this.island(X0 + dx, Z0 + dz); if (!q || seen.has(q.id)) continue; seen.add(q.id); const c = this.island(q.cx, q.cz); if (!c) continue;
      const s = new Build(this, RNG(q.id)), r = s.r, { cx: x, cz: z } = q, y = c.t;
      if (q.R > 30) this.shrine(s, x, y, z, r); else { s.chest(x, y + 1, z, 'sky'); s.set(x, y, z, B.RUNESTONE); }
      const a = r() * 6.28; for (let d = 4; d < q.R * 1.5; d += .5) { const wx = Math.round(x + Math.cos(a) * d * 1.0), wz = Math.round(z + Math.sin(a) * d), i = this.island(wx, wz); if (d < 9) continue; if (i) { for (const [e, f] of [[0, 0], [1, 0], [0, 1]]) { const j = this.island(wx + e, wz + f); if (j) { s.set(wx + e, j.t, wz + f, B.WATER); s.set(wx + e, j.t + 1, wz + f, 0); } } } else { const g = Math.max(this.height(wx, wz) + 1, SEA + 1); for (const [e, f] of [[0, 0], [1, 0], [0, 1]]) for (let k = y; k >= g; k--) s.set(wx + e, k, wz + f, k === y ? B.WATER : B.WATER7); break; } }
      const arr = s.b.get(ckey(X0 >> 5, Z0 >> 5)); if (arr) for (let i = 0; i < arr.length; i += 2) { const cur = bl[arr[i]], id = arr[i + 1]; if ((id === B.WATER7 || id === B.WATER) && OPAQUE[cur] && cur !== B.GRASS && cur !== B.DIRT) continue; bl[arr[i]] = id; }
      for (const n of ['chests', 'ways', 'npcs', 'altars']) for (const p of s[n]) if (p[0] >> 5 === X0 >> 5 && p[2] >> 5 === Z0 >> 5) meta[n].push(p);
    }
  },
  shrine(s, x, y, z, r) {
    s.fill(x - 7, y, z - 7, x + 7, y, z + 7, (a, b, c) => Math.max(Math.abs(a - x), Math.abs(c - z)) === 7 ? B.MARBLEBRICK : (a + c & 1) ? B.MARBLE : B.MARBLEBRICK); s.fill(x - 7, y + 1, z - 7, x + 7, y + 10, z + 7, 0); s.found(x - 7, z - 7, x + 7, z + 7, y, B.MARBLE);
    for (const [a, c] of [[-6, -6], [6, -6], [-6, 6], [6, 6], [-6, 0], [6, 0], [0, -6], [0, 6]]) { s.fill(x + a, y + 1, z + c, x + a, y + 6, z + c, B.MARBLE); s.set(x + a, y + 6, z + c, B.RUNESTONE); if (a && c) s.fill(Math.min(x + a, x), y + 7, z + c, Math.max(x + a, x), y + 7, z + c, B.MARBLEBRICK), s.fill(x + a, y + 7, Math.min(z + c, z), x + a, y + 7, Math.max(z + c, z), B.MARBLEBRICK); }
    s.set(x, y + 1, z, B.ALTAR); s.altars.push([x, y + 1, z]); s.chest(x, y + 1, z - 4, 'sky'); s.way(x + 4, y + 1, z + 4); for (const [a, c] of [[-3, -3], [3, -3], [-3, 3]]) s.set(x + a, y, z + c, B.LUMENLAMP);
  },
  // a small house: x,z is the corner; door faces side `f` (0 +x, 1 +z, 2 -x, 3 -z)
  house(s, x, z, w, d, f, P, r, kind) {
    const y = s.h(x + (w >> 1), z + (d >> 1)) + 1, x1 = x + w - 1, z1 = z + d - 1, H = 4; s.foot(x - 1, z - 1, x1 + 1, z1 + 1);
    s.fill(x - 1, y, z - 1, x1 + 1, y + 9, z1 + 1, 0); s.found(x, z, x1, z1, y - 1, P.base); s.fill(x, y - 1, z, x1, y - 1, z1, (a, b, c) => a === x || c === z || a === x1 || c === z1 ? P.base : P.floor);
    for (let k = 0; k < H; k++) for (let a = x; a <= x1; a++) for (let c = z; c <= z1; c++) { const e = a === x || a === x1, g = c === z || c === z1; if (!e && !g) continue; const cor = e && g, mid = e ? (c - z) : (a - x), len = e ? d : w; let id = cor ? P.post : k === 0 ? P.low : P.wall; if (!cor && k === 2 - 1 + 0 && mid % 3 === 2 && mid < len - 1) id = B.GLASS; if (!cor && k === H - 1) id = P.beam; s.set(a, y + k, c, id); }
    // gable roof along the longer axis
    const ax = w >= d, span = ax ? d : w, st = P.stair; for (let i = 0; i <= (span + 1) >> 1; i++) { const yy = y + H - 1 + i; const lo = (ax ? z : x) - 1 + i, hi = (ax ? z1 : x1) + 1 - i; if (lo > hi) break;
      for (let k = (ax ? x : z) - 1; k <= (ax ? x1 : z1) + 1; k++) { const put = (q, dir) => ax ? s.set(k, yy, q, st + dir) : s.set(q, yy, k, st + dir); if (lo === hi) { ax ? s.set(k, yy, lo, P.slab) : s.set(lo, yy, k, P.slab); } else { put(lo, ax ? 1 : 0); put(hi, ax ? 3 : 2); } }
      if (lo + 1 <= hi - 1 && i > 0) for (const e of ax ? [x, x1] : [z, z1]) for (let q = lo + 1; q < hi; q++) ax ? s.set(e, yy, q, P.wall) : s.set(q, yy, e, P.wall); }
    // door, light, furniture
    const mx = x + (w >> 1), mz = z + (d >> 1), dx = f === 0 ? x1 : f === 2 ? x : mx, dz = f === 1 ? z1 : f === 3 ? z : mz, dd = f & 1 ? 1 : 0;
    s.set(dx, y, dz, B.DOOR + dd); s.set(dx, y + 1, dz, B.DOOR + dd + 8); s.set(dx, y - 1, dz, P.floor); s.doors.push([dx, y, dz, dd, P.floor]); s.set(dx + DX[f], y - 1, dz + DZ[f], B.PATH); s.set(dx + DX[f], y, dz + DZ[f], 0);
    s.set(mx, y + H - 1, mz, B.LANTERN); const ix = f === 0 ? x + 1 : x1 - 1, iz = f === 1 ? z + 1 : z1 - 1;
    if (kind === 'smith') { s.set(ix, y, iz, B.FURNACE); s.set(ix, y, f & 1 ? iz : iz - 1, B.FURNACE); s.chest(x + 1, y, z + 1, 'village'); s.set(x1 - 1, y, z + 1, B.BENCH); }
    else if (kind === 'library') { for (let a = x + 1; a < x1; a++) if (a !== dx) { s.set(a, y, f === 3 ? z1 - 1 : z + 1, B.BOOKSHELF); s.set(a, y + 1, f === 3 ? z1 - 1 : z + 1, B.BOOKSHELF); } s.set(mx, y, mz, B.OAKSLAB); }
    else { const bz = f === 3 ? z1 - 1 : z + 1; if (dx !== x1 - 1 || 1) { s.set(x1 - 1, y, bz, B.BED + 4 + 0); s.set(x1 - 2, y, bz, B.BED + 0); } s.set(x + 1, y, bz, r() < .5 ? B.BENCH : B.BOOKSHELF); if (r() < .4) s.chest(x + 1, y, f === 3 ? z + 1 : z1 - 1, 'village'); }
    s.npcs.push([mx, y, mz]); return [dx + DX[f] * 2, dz + DZ[f] * 2];
  },
  village(s, x, h, z, r, b) {
    const sand = b === BI.DESERT || b === BI.SAVANNA, cold = b === BI.FROST || b === BI.SNOWPINE;
    const P = sand ? { base: B.SANDSTONE, floor: B.CARVEDSAND, low: B.SANDSTONE, wall: B.PLASTER, post: B.CARVEDSAND, beam: B.CARVEDSAND, stair: B.SANDSTAIR, slab: B.SANDSLAB, fence: B.OAKFENCE }
      : cold ? { base: B.COBBLE, floor: B.PINEPLANK, low: B.PINELOG, wall: B.PINEPLANK, post: B.PINELOG, beam: B.PINELOG, stair: B.COBBLESTAIR, slab: B.COBBLESLAB, fence: B.PINEFENCE }
        : b === BI.BLOSSOM ? { base: B.BRICKSTONE, floor: B.BIRCHPLANK, low: B.BRICKSTONE, wall: B.PLASTER, post: B.PINELOG, beam: B.PINEPLANK, stair: B.PINESTAIR, slab: B.PINESLAB, fence: B.PINEFENCE }
          : { base: B.COBBLE, floor: B.OAKPLANK, low: B.COBBLE, wall: B.TIMBER, post: B.OAKLOG, beam: B.OAKPLANK, stair: r() < .5 ? B.BRICKSTAIR : B.PINESTAIR, slab: B.PINESLAB, fence: B.OAKFENCE };
    if (P.stair === B.BRICKSTAIR) P.slab = B.BRICKSLAB;
    const path = (ax, az, bx, bz) => { const n = Math.max(Math.abs(bx - ax), Math.abs(bz - az)); let px = ax, pz = az; for (let i = 0; i <= n; i++) { const X = Math.round(lerp(ax, bx, i / n) + Math.sin(i * .3) * .8), Z = Math.round(lerp(az, bz, i / n)); for (const [e, f] of [[0, 0], [1, 0], [0, 1]]) { const q = s.h(X + e, Z + f); if (q > SEA) { s.set(X + e, q, Z + f, sand ? B.SANDSTONE : B.PATH); s.set(X + e, q + 1, Z + f, 0); } } px = X; pz = Z; } };
    const G = s.h(x, z); s.foot(x - 6, z - 6, x + 6, z + 6);
    for (let c = -6; c <= 6; c++) for (let a = -6; a <= 6; a++) { const q = a * a + c * c; if (q > 40) continue; for (let k = 1; k < 8; k++) s.set(x + a, G + k, z + c, 0); for (let k = G; k > s.h(x + a, z + c) && k > G - 9; k--) s.set(x + a, k, z + c, P.base); s.set(x + a, G, z + c, q > 30 ? P.base : sand ? B.SANDSTONE : (hash3(a, 3, c) & 3) ? B.PATH : B.COBBLE); }
    // well
    s.fill(x - 1, G, z - 1, x + 1, G + 1, z + 1, P.base); s.set(x, G + 1, z, 0); s.set(x, G, z, B.WATER); s.set(x, G - 1, z, B.WATER); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.fill(x + a, G + 2, z + c, x + a, G + 3, z + c, P.fence); s.fill(x - 1, G + 4, z - 1, x + 1, G + 4, z + 1, P.slab); s.set(x, G + 3, z, B.LANTERN);
    s.way(x + 4, G + 1, z - 3); s.npcs.push([x - 3, G + 1, z + 3], [x + 3, G + 1, z + 3]);
    const n = 6 + (r() * 3 | 0), done = []; for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + r() * .3, R = 16 + r() * 8 + (i & 1) * 5, w = 6 + (r() * 3 | 0), d = 6 + (r() * 3 | 0), hx = Math.round(x + Math.cos(a) * R - w / 2), hz = Math.round(z + Math.sin(a) * R - d / 2);
      if (done.some(q => hx < q[2] + 3 && hx + w > q[0] - 3 && hz < q[3] + 3 && hz + d > q[1] - 3)) continue; done.push([hx, hz, hx + w, hz + d]); const g0 = s.h(hx + (w >> 1), hz + (d >> 1)); if (g0 <= SEA || Math.abs(g0 - G) > 9) continue;
      const ca = Math.cos(a), sa = Math.sin(a), f = Math.abs(ca) > Math.abs(sa) ? (ca > 0 ? 2 : 0) : (sa > 0 ? 3 : 1);
      if (i === 2) { // farm
        s.foot(hx, hz, hx + 8, hz + 6); for (let c = 0; c < 7; c++) for (let e = 0; e < 9; e++) { for (let k = 1; k < 6; k++) s.set(hx + e, g0 + k, hz + c, 0); const ed = c === 0 || e === 0 || c === 6 || e === 8; s.found(hx + e, hz + c, hx + e, hz + c, g0, B.DIRT); s.set(hx + e, g0, hz + c, ed ? P.post : e === 4 ? B.WATER : B.FARMLAND); if (!ed && e !== 4) s.set(hx + e, g0 + 1, hz + c, B.WHEAT0 + 1 + (r() * 3 | 0)); } s.set(hx, g0 + 1, hz, B.LANTERN); s.set(hx + 8, g0 + 1, hz + 6, B.HAY); path(x, z, hx + 4, hz + 3 - Math.sign(sa) * 4); continue;
      }
      const e = this.house(s, hx, hz, w, d, f, P, r, i === 0 ? 'smith' : i === 1 ? 'library' : 'home'); path(Math.round(x + ca * 6), Math.round(z + sa * 6), e[0], e[1]);
    }
    for (const [a, b, c, dd, floor] of s.doors) { s.set(a, b - 1, c, floor); s.set(a, b, c, B.DOOR + dd); s.set(a, b + 1, c, B.DOOR + dd + 8); } // paths are laid after the houses and may have crossed a doorway
    // market stall and lamp posts
    const cl = pickOf(r, B.CLOTHRED, B.CLOTHBLUE, B.CLOTHORANGE); for (let e = 0; e < 4; e++) for (let c = 0; c < 3; c++) s.set(x - 5 + e, G + 4, z - 6 + c, e & 1 ? B.CLOTHWHITE : cl); for (const [e, c] of [[0, 0], [3, 0], [0, 2], [3, 2]]) s.fill(x - 5 + e, G + 1, z - 6 + c, x - 5 + e, G + 3, z - 6 + c, P.fence); s.fill(x - 4, G + 1, z - 4, x - 3, G + 1, z - 4, P.slab); s.npcs.push([x - 4, G + 1, z - 5]);
    for (let i = 0; i < 7; i++) { const a = i * .9 + .4, X = Math.round(x + Math.cos(a) * 11), Z = Math.round(z + Math.sin(a) * 11), g = s.h(X, Z); if (g <= SEA || done.some(q => X >= q[0] - 1 && X <= q[2] + 1 && Z >= q[1] - 1 && Z <= q[3] + 1)) continue; s.fill(X, g + 1, Z, X, g + 3, Z, P.fence); s.set(X, g + 4, Z, B.LANTERN); }
  },
  pyramid(s, x, h, z, r) {
    const R = 15, y = h; s.foot(x - R, z - R, x + R, z + R); s.found(x - R, z - R, x + R, z + R, y, B.SANDSTONE);
    for (let k = 0; k <= R; k++) for (let c = -(R - k); c <= R - k; c++) for (let a = -(R - k); a <= R - k; a++) { const e = Math.max(Math.abs(a), Math.abs(c)) === R - k; s.set(x + a, y + k, z + c, e ? ((k % 5 === 4) ? B.CARVEDSAND : B.SANDSTONE) : k > 6 && k < 8 ? B.SANDSTONE : B.SANDSTONE); }
    s.fill(x - 6, y + 1, z - 6, x + 6, y + 6, z + 6, 0); s.fill(x - 6, y, z - 6, x + 6, y, z + 6, (a, b, c) => (a + c) % 4 === 0 ? B.CLAYORANGE : B.CARVEDSAND); s.fill(x - 1, y + 1, z + 6, x + 1, y + 3, z + R + 1, 0); s.fill(x - 1, y, z + 6, x + 1, y, z + R, B.CARVEDSAND);
    for (const [a, c] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { s.fill(x + a, y + 1, z + c, x + a, y + 6, z + c, B.CARVEDSAND); s.set(x + a, y + 3, z + c, B.AMBERLAMP); }
    s.set(x, y + 1, z, B.GOLDBLOCK); s.set(x, y + 2, z, B.LUMENLAMP); s.chest(x - 5, y + 1, z - 5, 'desert'); s.chest(x + 5, y + 1, z - 5, 'desert'); s.set(x, y + R + 1, z, B.GOLDBLOCK);
    // hidden vault
    s.fill(x - 3, y - 7, z - 3, x + 3, y - 3, z + 3, (a, b, c) => Math.max(Math.abs(a - x), Math.abs(c - z)) === 3 || b === y - 7 || b === y - 3 ? B.CARVEDSAND : 0); s.chest(x, y - 6, z, 'desert'); s.chest(x + 1, y - 6, z, 'temple'); s.set(x - 2, y - 6, z - 2, B.AMBERLAMP); s.fill(x, y - 5, z + 5, x, y + 0, z + 5, B.LADDER + 1); s.fill(x, y - 5, z + 3, x, y - 5, z + 5, 0); s.fill(x, y - 6, z + 3, x, y - 5, z + 5, (a, b, c) => c === z + 5 ? B.LADDER + 1 : 0); s.way(x + 4, y + 1, z + 13);
    for (const a of [-3, 3]) { s.fill(x + a, y + 1, z + R + 2, x + a, y + 5, z + R + 2, B.CARVEDSAND); s.set(x + a, y + 6, z + R + 2, B.CAMPFIRE); s.found(x + a, z + R + 2, x + a, z + R + 2, y + 1, B.SANDSTONE); }
  },
  temple(s, x, h, z, r) {
    const y = h, R = 9; s.foot(x - R, z - R, x + R, z + R); const M = () => pickOf(r, B.MOSSCOBBLE, B.MOSSBRICK, B.BRICKSTONE, B.MOSSBRICK, B.CRACKBRICK); s.found(x - R, z - R, x + R, z + R, y, B.MOSSCOBBLE); s.fill(x - R, y + 1, z - R, x + R, y + 20, z + R, 0);
    for (let t = 0; t < 3; t++) { const q = R - t * 2, y0 = y + t * 4; s.fill(x - q, y0, z - q, x + q, y0 + 4, z + q, (a, b, c) => Math.max(Math.abs(a - x), Math.abs(c - z)) === q || b === y0 + 4 || b === y0 ? M() : 0); }
    s.fill(x - 3, y + 12, z - 3, x + 3, y + 16, z + 3, (a, b, c) => { const e = Math.max(Math.abs(a - x), Math.abs(c - z)) === 3; return b === y + 16 || b === y + 12 ? M() : e && (Math.abs(a - x) === 3 && Math.abs(c - z) === 3) ? B.MOSSBRICK : 0; }); s.set(x, y + 13, z, B.RUNESTONE); s.way(x + 1, y + 13, z + 1);
    for (let k = 0; k <= 12; k++) s.fill(x - 1, y + k, z + R + 6 - k, x + 1, y + k, z + R + 6 - k, B.COBBLESTAIR + 3), s.fill(x - 1, y + k + 1, z + R + 6 - k, x + 1, y + k + 3, z + R + 6 - k, 0), k && s.found(x - 1, z + R + 6 - k, x + 1, z + R + 6 - k, y + k, B.MOSSCOBBLE);
    s.fill(x - R, y + 1, z - 1, x - R + 1, y + 3, z + 1, 0); s.chest(x + 5, y + 1, z - 5, 'temple'); s.chest(x - 4, y + 5, z - 4, 'temple'); s.set(x, y + 1, z, B.RUNESTONE); s.set(x + 5, y + 1, z + 5, B.LUMENLAMP); s.fill(x + 3, y + 1, z - 3, x + 3, y + 8, z - 3, B.LADDER + 2); s.fill(x + 2, y + 1, z - 3, x + 2, y + 8, z - 3, B.MOSSBRICK);
  },
  tower(s, x, h, z, r) {
    const y = h + 1, R = 4, H = 14 + (r() * 6 | 0), brk = r() * 6.28; s.foot(x - 6, z - 6, x + 6, z + 6); s.found(x - R, z - R, x + R, z + R, y, B.COBBLE); s.fill(x - 5, y, z - 5, x + 5, y + H + 5, z + 5, 0);
    for (let k = -1; k < H; k++) for (let c = -R - 1; c <= R + 1; c++) for (let a = -R - 1; a <= R + 1; a++) { const d = Math.hypot(a, c), wall = d <= R + .4 && d > R - .7; const ruin = k > H * .62 && Math.cos(Math.atan2(c, a) - brk) > 1 - (k / H - .62) * 3.2; if (k === -1 && d <= R + .4 || (k + 1) % 5 === 0 && d <= R - .7 && !(a === 2 && c === 0)) { if (!ruin) s.set(x + a, y + k, z + c, k === -1 ? B.BRICKSTONE : B.OAKPLANK); } else if (wall && !ruin) s.set(x + a, y + k, z + c, k % 5 === 2 && (a === 0 || c === 0) ? 0 : pickOf(r, B.BRICKSTONE, B.BRICKSTONE, B.COBBLE, B.CRACKBRICK, B.MOSSBRICK)); }
    for (let k = 0; k < H - 1; k++) s.set(x + 2, y + k, z, B.LADDER), s.set(x + 3, y + k, z, B.BRICKSTONE); s.fill(x - 1, y, z + 3, x + 1, y + 2, z + R + 1, 0); s.fill(x - 1, y - 1, z + 3, x + 1, y - 1, z + R + 1, B.COBBLE);
    s.chest(x - 2, y + ((H - 1) / 5 | 0) * 5, z - 1, 'ruin'); s.chest(x - 1, y, z - 2, 'ruin'); s.set(x - 3, y + 3, z, B.TORCHW1 + 2); s.set(x, y + 5, z - 2, B.LANTERN); s.way(x + 6, h + 1, z + 5); s.set(x + 6, h, z + 5, B.BRICKSTONE);
  },
  circle(s, x, h, z, r) {
    s.foot(x - 9, z - 9, x + 9, z + 9); for (let i = 0; i < 10; i++) { const a = i * .6283, X = Math.round(x + Math.cos(a) * 8), Z = Math.round(z + Math.sin(a) * 8), g = s.h(X, Z), H = 3 + (r() * 3 | 0); for (let k = -1; k <= H; k++) s.set(X, g + k, Z, k === H - 1 ? B.RUNESTONE : pickOf(r, B.DEEPROCK, B.MOSSCOBBLE)); if (i % 3 === 0) { const X2 = Math.round(x + Math.cos(a + .6283) * 8), Z2 = Math.round(z + Math.sin(a + .6283) * 8); for (let t = 0; t <= 6; t++) s.set(Math.round(lerp(X, X2, t / 6)), g + H + 1, Math.round(lerp(Z, Z2, t / 6)), B.DEEPROCK); } }
    for (let c = -3; c <= 3; c++) for (let a = -3; a <= 3; a++) if (a * a + c * c < 11) s.set(x + a, s.h(x + a, z + c), z + c, (a * a + c * c) % 5 < 2 ? B.POLISHED : B.MOSSCOBBLE); s.way(x, h + 1, z); s.chest(x + 2, h - 3, z, 'temple');
  },
  ruin(s, x, h, z, r) {
    const w = 11, d = 9, x0 = x - 5, z0 = z - 4, y = h + 1; s.foot(x0, z0, x0 + w, z0 + d); s.found(x0, z0, x0 + w - 1, z0 + d - 1, y, B.COBBLE); s.fill(x0, y, z0, x0 + w - 1, y + 7, z0 + d - 1, 0);
    s.fill(x0, y - 1, z0, x0 + w - 1, y - 1, z0 + d - 1, () => pickOf(r, B.BRICKSTONE, B.MOSSBRICK, B.CRACKBRICK, B.GRASS)); for (let a = 0; a < w; a++) for (let c = 0; c < d; c++) if (a === 0 || c === 0 || a === w - 1 || c === d - 1) { const H = Math.floor(1 + 5 * (.5 + .5 * Math.sin(a * .7 + c * 1.1 + h)) + r()); for (let k = 0; k < H; k++) if (!(k === 1 && (a + c) % 4 === 2)) s.set(x0 + a, y + k, z0 + c, pickOf(r, B.BRICKSTONE, B.MOSSBRICK, B.CRACKBRICK, B.MOSSCOBBLE)); }
    s.fill(x0 + 5, y, z0 + d - 1, x0 + 6, y + 2, z0 + d - 1, 0); s.chest(x0 + 2, y, z0 + 2, 'ruin'); s.set(x0 + 8, y, z0 + 2, B.CAMPFIRE); s.way(x0 + 8, y, z0 + 6);
  },
  cabin(s, x, h, z, r, b) {
    const P = { base: B.COBBLE, floor: B.PINEPLANK, low: B.PINELOG, wall: B.PINELOG, post: B.PINELOG, beam: B.PINEPLANK, stair: B.PINESTAIR, slab: B.PINESLAB }; this.house(s, x, z, 7, 6, r() * 4 | 0, P, r, 'smith'); s.npcs.length = 0; s.chest(x + 1, s.h(x + 3, z + 3) + 1, z + 1, b === BI.FROST || b === BI.SNOWPINE ? 'frost' : 'village');
  },
  forge(s, x, h, z, r) {
    const y = h + 1, R = 6; s.foot(x - R, z - R, x + R, z + R); s.found(x - R, z - R, x + R, z + R, y, B.BASALT); for (let k = -1; k < 16; k++) { const q = k < 12 ? R - (k / 4 | 0) : 3; s.fill(x - q, y + k, z - q, x + q, y + k, z + q, (a, b, c) => { const m = Math.max(Math.abs(a - x), Math.abs(c - z)), cor = Math.abs(a - x) === q && Math.abs(c - z) === q; return k === -1 || k === 11 ? B.DARKBRICK : m === q ? (cor ? B.BASALT : k % 4 === 2 && (a === x || c === z) ? B.CINDER : k > 12 && (a + c & 1) ? 0 : B.DARKBRICK) : 0; }); }
    s.fill(x - 1, y, z + R - 1, x + 1, y + 3, z + R, 0); s.fill(x - 1, y - 1, z - 1, x + 1, y - 1, z + 1, B.LAVA); s.fill(x - 1, y - 2, z - 1, x + 1, y - 2, z + 1, B.NIGHTGLASS); s.chest(x - 4, y, z - 4, 'forge'); s.chest(x + 4, y, z - 4, 'forge'); s.set(x + 4, y, z + 3, B.FURNACE); s.way(x - 4, y, z + 4); for (const a of [-5, 5]) s.fill(x + a, y, z + 9, x + a, y + 4, z + 9, B.BASALT), s.set(x + a, y + 5, z + 9, B.CAMPFIRE), s.found(x + a, z + 9, x + a, z + 9, y, B.BASALT);
  },
  wreck(s, x, h, z, r) {
    const y = h + 1, L = 9; s.foot(x - L, z - 4, x + L, z + 4); for (let a = -L; a <= L; a++) { const w = Math.round(3.4 * Math.sqrt(Math.max(0, 1 - (a / (L + .5)) ** 2))); for (let k = 0; k < 5; k++) for (let c = -w; c <= w; c++) { const hull = Math.abs(c) >= w - (k < 1 ? 1 : 0) || k === 0; if (r() < .1) continue; if (hull) s.set(x + a, y + k, z + c, k === 4 ? B.PINELOG : B.PINEPLANK); else if (k === 3 && a < -2) s.set(x + a, y + k, z + c, B.OAKPLANK); else s.set(x + a, y + k, z + c, B.WATER); } }
    for (let k = 1; k < 13; k++) s.set(x + 1 + (k / 5 | 0), y + k, z, B.PINELOG); s.fill(x + 1, y + 8, z - 3, x + 1, y + 8, z + 3, B.PINELOG); s.chest(x - 5, y + 1, z, 'wreck'); s.chest(x + 5, y + 1, z, 'wreck'); s.set(x - 4, y + 1, z + 1, B.LUMENLAMP);
  },
  vault(s, x, y, z, r) {
    const n = 3 + (r() * 3 | 0), M = () => pickOf(r, B.BRICKSTONE, B.CRACKBRICK, B.MOSSBRICK, B.BRICKSTONE), rooms = []; let px = x, pz = z;
    for (let i = 0; i < n; i++) { const w = 4 + (r() * 3 | 0), d = 4 + (r() * 3 | 0); s.fill(px - w, y - 1, pz - d, px + w, y + 5, pz + d, (a, b, c) => Math.abs(a - px) === w || Math.abs(c - pz) === d || b === y - 1 || b === y + 5 ? M() : 0); rooms.push([px, pz, w, d]); const q = r() * 4 | 0; if (i < n - 1) { px += DX[q] * 15; pz += DZ[q] * 15; } }
    for (let i = 1; i < rooms.length; i++) { const [a, b] = rooms[i - 1], [c, d] = rooms[i]; const x0 = Math.min(a, c), x1 = Math.max(a, c), z0 = Math.min(b, d), z1 = Math.max(b, d); s.fill(x0 - 1, y, z0 - 1, x1 + 1, y + 2, z1 + 1, 0); s.fill(x0 - 1, y - 1, z0 - 1, x1 + 1, y - 1, z1 + 1, M); }
    rooms.forEach(([a, b, w, d], i) => { for (const [e, f] of [[-w + 1, -d + 1], [w - 1, d - 1]]) s.set(a + e, y, b + f, i === rooms.length - 1 ? B.LUMENLAMP : B.LANTERN); if (i) s.chest(a - w + 2, y, b + d - 1, 'dungeon'); if (i === rooms.length - 1) { s.set(a, y - 1, b, B.RUNESTONE); s.chest(a, y, b, 'temple'); } });
    const [a, b] = rooms[0], g = s.h(a, b); if (g > SEA + 1) { for (let k = y; k <= g; k++) { s.fill(a - 1, k, b - 1, a + 1, k, b + 1, (e, q, f) => e === a && f === b ? B.LADDER + 3 : e === a + 0 && f === b + 1 ? 0 : k > y + 4 || (f === b - 1) ? M() : 0); if (k > y + 4) s.set(a, k, b + 1, 0), s.set(a, k, b + 2, M()), s.set(a - 1, k, b + 1, M()), s.set(a + 1, k, b + 1, M()); } s.foot(a - 2, b - 2, a + 2, b + 2); s.fill(a - 2, g, b - 2, a + 2, g, b + 3, (e, q, f) => e === a && f === b ? B.LADDER + 3 : e === a && f === b + 1 ? 0 : B.MOSSBRICK); s.set(a + 2, g + 1, b - 2, B.MOSSBRICK); s.set(a + 2, g + 2, b - 2, B.LANTERN); s.set(a - 2, g + 1, b - 2, B.MOSSBRICK); }
  },
  mine(s, x, y, z, r) {
    const dig = (x0, z0, dir, len, dep) => { for (let i = 0; i < len; i++) { const X = x0 + DX[dir] * i, Z = z0 + DZ[dir] * i, px = DZ[dir], pz = DX[dir]; for (let e = -1; e <= 1; e++) { for (let k = 0; k < 3; k++) s.set(X + px * e, y + k, Z + pz * e, 0); if (r() < .55) s.set(X + px * e, y - 1, Z + pz * e, r() < .7 ? B.OAKPLANK : B.GRAVEL); }
        if (i % 5 === 2) { for (const e of [-1, 1]) { s.set(X + px * e, y, Z + pz * e, B.OAKFENCE); s.set(X + px * e, y + 1, Z + pz * e, B.OAKFENCE); } for (let e = -1; e <= 1; e++) s.set(X + px * e, y + 2, Z + pz * e, B.OAKPLANK); if (r() < .5) s.set(X + DX[dir], y + 2, Z + DZ[dir], 0), s.set(X, y + 1, Z, 0), s.set(X + px, y + 1, Z + pz, B.OAKFENCE), s.set(X, y - 1, Z, B.OAKPLANK), s.set(X + DX[dir], y, Z + DZ[dir], r() < .7 ? B.TORCH : 0), s.set(X + DX[dir], y - 1, Z + DZ[dir], B.OAKPLANK); }
        if (r() < .02) s.chest(X + px, y, Z + pz, 'mine'); if (dep && i > 6 && i % 9 === 0) dig(X, Z, (dir + (r() < .5 ? 1 : 3)) & 3, 9 + (r() * 14 | 0), dep - 1); } };
    for (let d = 0; d < 4; d++) dig(x, z, d, 18 + (r() * 12 | 0), 2); s.chest(x + 2, y, z + 1, 'mine'); s.chest(x - 2, y, z - 1, 'mine');
  },
});
// ---------------------------------------------------------------- distant terrain tiles, same vertex format as chunks but coarser
const FARLEAF = { oak: 'OAKLEAF', oakbig: 'OAKLEAF', birch: 'BIRCHLEAF', pine: 'PINELEAF', pinebig: 'PINELEAF', jungle: 'JUNGLELEAF', bush: 'JUNGLELEAF', palm: 'JUNGLELEAF', blossom: 'BLOSSOMLEAF', blossombig: 'BLOSSOMLEAF', maple: 'MAPLELEAF', maplebig: 'MAPLELEAF', swamp: 'OAKLEAF', umbra: 'OAKLEAF', spike: 'BLUEICE', capgiant: 'GIANTCAP', obelisk: 'BASALT' };
WorldGen.prototype.farTile = function (tx, tz, size, step) {
  const n = size / step, P = n + 2, H = new Float32Array(P * P), id = new Uint8Array(P * P), ti = new Uint16Array(P * P), G = new Float32Array(P * P), isT = new Float32Array(P * P), isB = new Float32Array(P * P); const X0 = tx * size, Z0 = tz * size;
  for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) {
    const x = X0 + (i - 1) * step + (step >> 1), z = Z0 + (j - 1) * step + (step >> 1), o = this.col(x, z), k = i + j * P; let h = Math.floor(o.h), t = this.topBlock(o, h, o.M > .4 && h > 90 ? 3 : 0, x, z) || B.CLAYORANGE; if (o.lava > h) { h = o.lava; t = B.LAVA; }
    ti[k] = this.tint(o); G[k] = h; if (h < SEA) { if (o.T < -.4) { h = SEA; t = B.ICE; } } H[k] = h + 1; id[k] = t;
    if (h > SEA) { let best = null; const c = step === 4 ? 6 : 6, gx = Math.floor(x / c), gz = Math.floor(z / c); const r = this.treeAt(gx, gz, c); if (r && r.k && !r.isl && FARLEAF[r.k]) best = r; if (best && rnd3(x, 9, z) < (step === 4 ? .8 : 1)) { const big = /big|jungle|spike/.test(best.k); H[k] = h + 1 + (big ? 11 : 6) + rnd3(x, 8, z) * 3; id[k] = B[FARLEAF[best.k]]; } }
    const q = this.island(x, z); if (q) { isT[k] = q.t + 1; isB[k] = q.b; }
  }
  return { n, P, H, id, ti, G, isT, isB };
};
