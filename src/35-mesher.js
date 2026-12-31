// ------------------------------------------------------------ mesh building
class Buf { constructor(n = 8192) { this.a = new Uint32Array(n * 4); this.n = 0; } v(a, b, c, d) { let i = this.n * 4; if (i + 4 > this.a.length) { const q = new Uint32Array(this.a.length * 2); q.set(this.a); this.a = q; } this.a[i] = a; this.a[i + 1] = b; this.a[i + 2] = c; this.a[i + 3] = d; this.n++; } }
const out = { solid: new Buf(65536), cut: new Buf(65536), alpha: new Buf(4096), water: new Buf(16384), fuzz: new Buf(65536) }, KINDS = ['solid', 'cut', 'alpha', 'water', 'fuzz'];
// Quads go out sorted by the way they face, so the page can leave out the ones that point away from the camera or the sun, and drop small plants far away.
const SORT = { solid: [[0, 2, 4, 5, 1, 3, 6, 6], 7], cut: [[0, 0, 0, 0, 0, 0, 2, 1], 3] };
function place(b, a, o, [ord, m]) { const s = b.a, n = b.n >> 2, c = new Array(m).fill(0), at = []; for (let i = 0; i < n; i++) c[ord[s[i * 16 + 1] >>> 9 & 7]]++; let q = o * 4; for (const v of c) { at.push(q); q += v * 16; } for (let i = 0; i < n; i++) { const k = i * 16, j = ord[s[k + 1] >>> 9 & 7]; let t = at[j]; at[j] += 16; for (let e = k; e < k + 16; e++) a[t++] = s[e]; } return c.map(v => v * 6); }
function finish() { let n = 0; for (const k of KINDS) n += out[k].n; const a = new Uint32Array(n * 4), r = []; let o = 0, x = []; for (const k of KINDS) { if (SORT[k]) x = x.concat(place(out[k], a, o, SORT[k])); else a.set(out[k].a.subarray(0, out[k].n * 4), o * 4); r.push(o / 4 * 6, out[k].n / 4 * 6); o += out[k].n; out[k].n = 0; } return { a, r: r.concat(x) }; }
const pos = (x, y, z, ao) => (x + 16 | y + 16 << 10 | z + 16 << 20 | ao << 30) >>> 0;                       // 1/16 units with a one block margin
const att = (layer, nr, u, v, wave, mat, tint, wet) => (layer | nr << 9 | u << 12 | v << 17 | wave << 22 | mat << 24 | tint << 28 | wet << 31) >>> 0;
const PS = 34, PA = PS * PS, pb = new Uint8Array(PS * PS * PS), pl = new Uint16Array(PS * PS * PS), pi = (x, y, z) => (x + 1) + (z + 1) * PS + (y + 1) * PA;
// face tables: direction, then four corners counter-clockwise seen from outside, with u,v
const FD = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const FC = [[[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]];
const FUV = (f, x, y, z) => f === 0 ? [16 - z, 16 - y] : f === 1 ? [z, 16 - y] : f === 2 ? [x, z] : f === 3 ? [x, 16 - z] : f === 4 ? [x, 16 - y] : [16 - x, 16 - y];
const FT = FD.map((d, f) => FC[f].map(c => { const ax = d[0] ? 0 : d[1] ? 1 : 2, o = [0, 1, 2].filter(a => a !== ax), s = [0, 0, 0], t = [0, 0, 0]; s[o[0]] = c[o[0]] ? 1 : -1; t[o[1]] = c[o[1]] ? 1 : -1; const D = v => v[0] + v[2] * PS + v[1] * PA; const uv = FUV(f, c[0] * 16, c[1] * 16, c[2] * 16); return { c, s: D(d) + D(s), t: D(d) + D(t), k: D(d) + D(s) + D(t), u: uv[0], v: uv[1] }; }));
const FO = FD.map(d => d[0] + d[2] * PS + d[1] * PA);
const lite = v => (((v >> 12) * 17) | ((v >> 8 & 15) * 17) << 8 | ((v >> 4 & 15) * 17) << 16 | ((v & 15) * 17) << 24) >>> 0;
const pack565 = (r, g, b) => (clamp(r, 0, 1) * 31 | 0) << 11 | (clamp(g, 0, 1) * 63 | 0) << 5 | (clamp(b, 0, 1) * 31 | 0);
let leafNoise = null, solo = 0, lawn = 1;                                    // lawn: short grass on every grass block, for the levels that show it
function leafTint(t, gt, wx, wy, wz) {
  const n = leafNoise.n2(wx / 13, wz / 13), m = leafNoise.n2(wx / 4 + wy / 5, wz / 4), r = (gt >> 11) / 31, g = (gt >> 5 & 63) / 63, b = (gt & 31) / 31, k = 1 + m * .13;
  switch (t) {
    case 2: return pack565(lerp(r, .36, .45) * k * .92, lerp(g, .58, .45) * k * .92, lerp(b, .16, .4) * k * .9);
    case 3: return pack565((.60 + n * .12) * k, .72 * k, .28 * k);
    case 4: return pack565(.22 * k, (.43 + n * .06) * k, .27 * k);
    case 5: { const q = clamp(.5 + n * 1.1 + m * .25, 0, 1); return q < .5 ? pack565(lerp(.80, .93, q * 2) * k, lerp(.22, .48, q * 2) * k, .12 * k) : pack565(lerp(.93, .96, q * 2 - 1) * k, lerp(.48, .74, q * 2 - 1) * k, lerp(.12, .2, q * 2 - 1) * k); }
    case 6: { const q = clamp(.5 + n * 1.2 + m * .3, 0, 1); return pack565(1, lerp(.56, .82, q), lerp(.66, .84, q)); }
    case 7: return pack565(.20 * k, (.56 + n * .08) * k, .13 * k);
  } return 0xffff;
}
const CROSSD = [[2, 2, 14, 14], [14, 2, 2, 14]];
function meshSection(ch, sy, nb) {                                          // nb: 3x3 chunks. Fills `out`.
  const y0 = sy * SECT; skyL = 0;
  for (let y = -1; y <= 32; y++) { const wy = y0 + y; for (let z = -1; z <= 32; z++) { const cz = z < 0 ? 0 : z > 31 ? 2 : 1, lz = z & 31; let q = pi(-1, y, z); if (wy < 0) { pb.fill(B.BEDROCK, q, q + PS); pl.fill(0, q, q + PS); continue; } if (wy >= CH) { pb.fill(0, q, q + PS); pl.fill(0xF000, q, q + PS); continue; }
    const row = lz * CS + wy * LAYER, c0 = nb[cz * 3], c1 = nb[cz * 3 + 1], c2 = nb[cz * 3 + 2]; pb[q] = c0.blocks[row + 31]; pl[q] = c0.light[row + 31]; q++; const s1 = c1.blocks, l1 = c1.light; for (let x = 0; x < 32; x++, q++) { pb[q] = s1[row + x]; pl[q] = l1[row + x]; } pb[q] = c2.blocks[row]; pl[q] = c2.light[row]; } }
  const X0 = ch.cx * CS, Z0 = ch.cz * CS, T = ch.tint;
  for (let y = 0; y < 32; y++) for (let z = 0; z < 32; z++) for (let x = 0, p = pi(0, y, z); x < 32; x++, p++) {
    if (pb[p]) emit(p, x, y, z, X0 + x, y0 + y, Z0 + z, T);
  }
  return { any: 1, sky: skyL };
}
let skyL = 0;
function emit(p, x, y, z, wx, wy, wz, T) {
  const id = pb[p], sh = SHAPE[id]; { if (OPAQUE[id] && OPAQUE[pb[p + 1]] && OPAQUE[pb[p - 1]] && OPAQUE[pb[p + PS]] && OPAQUE[pb[p - PS]] && OPAQUE[pb[p + PA]] && OPAQUE[pb[p - PA]]) return;
    const d = BL[id]; let gt = 0xffff;
    if (d.tint) { gt = T[x + z * 33]; if (d.tint > 1) gt = leafTint(d.tint, gt, wx, wy, wz); }
    if (sh === 1) {
      const buf = d.alpha ? out.alpha : d.leaf ? out.cut : out.solid, tintF = d.tint ? 1 : 0, wave = d.leaf ? 1 : 0; let open = 0;
      for (let f = 0; f < 6; f++) {
        const np = p + FO[f], nid = pb[np]; if (OPAQUE[nid] || (nid === id && !OPAQUE[id])) continue; open++; if (d.front && f !== 2 && f !== 3) { } const layer = d.ft !== undefined && f !== 2 && f !== 3 ? d.ft : f === 2 ? d.t[0] : f === 3 ? d.t[1] : d.t[2], wet = WATERQ[nid];
        const F = FT[f], vs = []; let a0, a1, a2, a3; const lc = [0, 0, 0, 0], sm = tintF && d.tint === 1;
        for (let k = 0; k < 4; k++) {
          const q = F[k], b1 = pb[p + q.s], b2 = pb[p + q.t], b3 = pb[p + q.k], o1 = OPAQUE[b1], o2 = OPAQUE[b2], o3 = OPAQUE[b3], lf = (o1 ? 0 : SHAPE[b1] === 1) + (o2 ? 0 : SHAPE[b2] === 1);
          let ao = o1 && o2 ? 0 : 3 - (o1 + o2 + o3); if (lf && ao > 1) ao -= 1; let l = pl[np], n = 1, s = l >> 12, r = l >> 8 & 15, g = l >> 4 & 15, bb = l & 15;
          if (!o1) { l = pl[p + q.s]; s += l >> 12; r += l >> 8 & 15; g += l >> 4 & 15; bb += l & 15; n++; } if (!o2) { l = pl[p + q.t]; s += l >> 12; r += l >> 8 & 15; g += l >> 4 & 15; bb += l & 15; n++; } if (!o3 && !(o1 && o2)) { l = pl[p + q.k]; s += l >> 12; r += l >> 8 & 15; g += l >> 4 & 15; bb += l & 15; n++; }
          const m = 17 / n; if (s) skyL = 1; lc[k] = ((s * m | 0) | (r * m | 0) << 8 | (g * m | 0) << 16 | (bb * m | 0) << 24) >>> 0; if (k === 0) a0 = ao; else if (k === 1) a1 = ao; else if (k === 2) a2 = ao; else a3 = ao;
        }
        const ao = [a0, a1, a2, a3], st = a0 + a2 < a1 + a3 || (a0 + a2 === a1 + a3 && (lc[0] & 255) + (lc[2] & 255) < (lc[1] & 255) + (lc[3] & 255)) ? 1 : 0;
        for (let j = 0; j < 4; j++) { const k = (j + st) & 3, q = F[k], c = q.c, t = sm ? T[(x + c[0]) + (z + c[2]) * 33] : gt; buf.v(pos((x + c[0]) * 16, (y + c[1]) * 16, (z + c[2]) * 16, ao[k]), att(layer, f, q.u, q.v, wave, d.mat, tintF, wet), lc[k], t); }
      }
      if (d.leaf && open && !solo) {                                                 // bushy cards break up the cube outline
        const l = lite(pl[p] | (pl[p + PA] & 0xf000)), h = hash3(wx, wy, wz), o = (h & 3) - 1, L = d.t[0], e = 5; const card = (ax, az, bx, bz) => { for (const [s] of [[0]]) { out.cut.v(pos(x * 16 + ax, y * 16 - 4 + o, z * 16 + az, 2), att(L, 7, 0, 16, 1, 2, 1, 0), l, gt); out.cut.v(pos(x * 16 + bx, y * 16 - 4 + o, z * 16 + bz, 2), att(L, 7, 16, 16, 1, 2, 1, 0), l, gt); out.cut.v(pos(x * 16 + bx, y * 16 + 20 + o, z * 16 + bz, 3), att(L, 7, 16, 0, 1, 2, 1, 0), l, gt); out.cut.v(pos(x * 16 + ax, y * 16 + 20 + o, z * 16 + az, 3), att(L, 7, 0, 0, 1, 2, 1, 0), l, gt); } };
        card(-e, -e, 16 + e, 16 + e); card(16 + e, -e, -e, 16 + e);
      }
      if (lawn && id === B.GRASS && !OPAQUE[pb[p + PA]] && SHAPE[pb[p + PA]] !== 1 && !FLUID[pb[p + PA]] && SHAPE[pb[p + PA]] !== SH.LAYER) { const l = lite(pl[p + PA]), L = TG; for (let k = 0; k < 4; k++) { const h = hash3(wx, k + 5, wz), cx = x * 16 + (k & 1) * 8 + (h & 7), cz = z * 16 + (k >> 1) * 8 + (h >> 3 & 7), a = (h >> 6 & 15) * .3927, s = 5 + (h >> 10 & 3), hh = 5 + (h >> 12 & 3), dx = Math.round(Math.cos(a) * s), dz = Math.round(Math.sin(a) * s), yy = y * 16 + 16; const sway = 1; out.fuzz.v(pos(cx - dx, yy, cz - dz, 2), att(L, 6, 0, 16, 0, 1, 1, 0), l, gt); out.fuzz.v(pos(cx + dx, yy, cz + dz, 2), att(L, 6, 16, 16, 0, 1, 1, 0), l, gt); out.fuzz.v(pos(cx + dx, yy + hh, cz + dz, 3), att(L, 6, 16, 4, 2, 1, 1, 0), l, gt); out.fuzz.v(pos(cx - dx, yy + hh, cz - dz, 3), att(L, 6, 0, 4, 2, 1, 1, 0), l, gt); } }
      return;
    }
    if (pl[p] >> 12) skyL = 1; model(d, x, y, z, p, wx, wy, wz, gt);
  }
}
function blockMesh(id) {                                                     // one block on its own, for icons, hands and drops
  pb.fill(0); pl.fill(0xF000); const T = new Uint16Array(33 * 33).fill(pack565(.42, .66, .24)), p = pi(0, 0, 0); pb[p] = id; solo = 1; emit(p, 0, 0, 0, 0, 0, 0, T); solo = 0; if (SHAPE[id] === SH.DOOR) { pb[p + PA] = id + 8; emit(p + PA, 0, 1, 0, 0, 1, 0, T); } out.fuzz.n = 0; return finish();
}
const CL = new Uint32Array(4);
function corners(p) {                                                       // smooth light at the four vertical edges of a cell, for blocks that do not fill it
  for (let k = 0; k < 4; k++) { const a = k & 1 ? 1 : -1, b = k & 2 ? PS : -PS; let n = 0, s = 0, r = 0, g = 0, c = 0; const o1 = OPAQUE[pb[p + a]], o2 = OPAQUE[pb[p + b]]; for (const q of [p, o1 ? -1 : p + a, o2 ? -1 : p + b, o1 && o2 || OPAQUE[pb[p + a + b]] ? -1 : p + a + b]) { if (q < 0) continue; const l = pl[q]; s += l >> 12; r += l >> 8 & 15; g += l >> 4 & 15; c += l & 15; n++; } const m = 17 / n; CL[k] = ((s * m | 0) | (r * m | 0) << 8 | (g * m | 0) << 16 | (c * m | 0) << 24) >>> 0; }
}
function box(buf, d, x, y, z, p, x0, y0, z0, x1, y1, z1, t, o = {}) {       // a box inside the cell, in 1/16 units
  const l = lite(o.l !== undefined ? o.l : pl[p]), c = [[x0, y0, z0], [x1, y1, z1]], sm = o.l === undefined && x1 - x0 > 7 && z1 - z0 > 7; if (sm) corners(p);
  for (let f = 0; f < 6; f++) {
    const n = FD[f], edge = f === 0 ? x1 === 16 : f === 1 ? x0 === 0 : f === 2 ? y1 === 16 : f === 3 ? y0 === 0 : f === 4 ? z1 === 16 : z0 === 0; if (edge && OPAQUE[pb[p + FO[f]]]) continue; if (o.skip && o.skip & 1 << f) continue;
    const layer = Array.isArray(t) ? t[f === 2 ? 0 : f === 3 ? 1 : 2] : t; for (let k = 0; k < 4; k++) { const q = FC[f][k], X = c[q[0]][0], Y = c[q[1]][1], Z = c[q[2]][2], uv = o.uv ? o.uv(f, q) : FUV(f, clamp(X, 0, 16), clamp(Y, 0, 16), clamp(Z, 0, 16)); buf.v(pos(x * 16 + X, y * 16 + Y, z * 16 + Z, o.ao !== undefined ? o.ao : (Y === 0 && f !== 3 ? 2 : 3)), att(layer, f, uv[0], uv[1], 0, o.mat !== undefined ? o.mat : d.mat, o.tint || 0, WATERQ[pb[p + PA]]), sm ? CL[(X > 7 ? 1 : 0) | (Z > 7 ? 2 : 0)] : l, o.gt || 0xffff); }
  }
}
function quad(buf, x, y, z, a, b, h0, h1, t, l, gt, o = {}) { const u0 = 0, u1 = 16, w = o.wave === undefined ? 2 : o.wave, m = o.mat === undefined ? 1 : o.mat, ti = gt !== 0xffff ? 1 : 0; buf.v(pos(x * 16 + a[0], y * 16 + h0, z * 16 + a[1], 2), att(t, 6, u0, 16, 0, m, ti, o.wet || 0), l, gt); buf.v(pos(x * 16 + b[0], y * 16 + h0, z * 16 + b[1], 2), att(t, 6, u1, 16, 0, m, ti, o.wet || 0), l, gt); buf.v(pos(x * 16 + b[0], y * 16 + h1, z * 16 + b[1], 3), att(t, 6, u1, 0, w, m, ti, o.wet || 0), l, gt); buf.v(pos(x * 16 + a[0], y * 16 + h1, z * 16 + a[1], 3), att(t, 6, u0, 0, w, m, ti, o.wet || 0), l, gt); }
let TG = 0;
function fluidH(p, lava) { const id = pb[p], w = lava ? LAVAQ[id] : WATERQ[id]; if (!w) return -1; const up = pb[p + PA]; if (lava ? LAVAQ[up] : WATERQ[up]) return 16; return (FLUID[id] || 8) * 14 / 8; }
function fluid(d, x, y, z, p, lava) {
  const buf = lava ? out.solid : out.water, same = i => lava ? LAVAQ[i] : WATERQ[i], up = pb[p + PA], l = lite(pl[p]), T = tid('lava'), mat = lava ? 7 : 0, full = same(up); const hh = [];
  for (const [cx, cz] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { let s = 0, n = 0, mx = full ? 16 : 0; for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const q = p + (cx + a) + (cz + b) * PS, h = fluidH(q, lava); if (h === 16) mx = 16; if (h >= 0) { const w = h >= 14 ? 6 : 1; s += h * w; n += w; } else if (!OPAQUE[pb[q]]) { n++; } } hh.push(mx || Math.max(1, Math.round(s / n))); }
  const h = (cx, cz) => hh[cz ? (cx ? 2 : 3) : (cx ? 1 : 0)]; let fx = h(0, 0) + h(0, 1) - h(1, 0) - h(1, 1), fz = h(0, 0) + h(1, 0) - h(0, 1) - h(1, 1); const flow = fx || fz ? 16 | (Math.round(Math.atan2(fz, fx) / 6.2832 * 16) & 15) : 0;
  for (let f = 0; f < 6; f++) { const nid = pb[p + FO[f]]; if (same(nid) || (f !== 2 && OPAQUE[nid])) continue; if (f === 2 && full) continue; if (!lava && f !== 2 && SHAPE[nid] === 1 && BL[nid].alpha) continue;
    for (let k = 0; k < 4; k++) { const c = FC[f][k], Y = c[1] ? h(c[0], c[2]) : 0, uv = FUV(f, c[0] * 16, Y, c[2] * 16); buf.v(pos((x + c[0]) * 16, y * 16 + Y, (z + c[2]) * 16, 3), att(T, f, uv[0], uv[1], 0, mat, 0, 0), l, 0xffff | ((f === 2 ? flow : 32) << 16)); } }
}
function model(d, x, y, z, p, wx, wy, wz, gt) {
  const id = d.id, t = d.t, S = out.solid, C = out.cut, l = lite(pl[p]), h = hash3(wx, wy, wz), sol = q => SOLID[pb[q]] && SHAPE[pb[q]] !== SH.DOOR;
  if (d.water) fluid(d, x, y, z, p, 0);
  switch (d.shape) {
    case SH.FLUID: fluid(d, x, y, z, p, d.lava); break;
    case SH.CROSS: { const ox = solo ? 0 : (h & 7) - 3, oz = solo ? 0 : (h >> 3 & 7) - 3, H = 14 + (h >> 6 & 3) + (id === B.TALLGRASS ? (h >> 9 & 7) : 0), full = id === B.REED || id === B.KELP; for (const [a, b, c, e] of CROSSD) quad(C, x, y, z, full ? [a, b] : [a + ox, b + oz], full ? [c, e] : [c + ox, e + oz], 0, full ? 16 : H, t[2], l, gt, { wave: full ? 1 : 2, mat: d.mat, wet: d.water ? 1 : 0 }); break; }
    case SH.CROP: for (const k of [4, 12]) { quad(C, x, y, z, [0, k], [16, k], -1, 15, t[2], l, 0xffff); quad(C, x, y, z, [k, 0], [k, 16], -1, 15, t[2], l, 0xffff); } break;
    case SH.TORCH: { const a = d.att, uv = (f, q) => f === 2 ? [q[0] ? 9 : 7, 2] : f === 3 ? [8, 15] : [(f < 2 ? q[2] : q[0]) ? 9 : 7, q[1] ? 0 : 16], ox = a ? DXW[a - 1] * 6 : 0, oz = a ? DZW[a - 1] * 6 : 0, oy = a ? 4 : 0; box(S, d, x, y, z, p, 7 + ox, oy, 7 + oz, 9 + ox, 10 + oy, 9 + oz, t[2], { uv, ao: 3 }); break; }
    case SH.LANTERN: { const o = OPAQUE[pb[p + PA]] || (SHAPE[pb[p + PA]] === SH.SLAB && !BL[pb[p + PA]].up) ? 6 : 0; box(S, d, x, y, z, p, 5, o, 5, 11, 8 + o, 11, t[2], { ao: 3, uv: (f, q) => f === 2 || f === 3 ? [1, 1] : [(f < 2 ? q[2] : q[0]) * 16, 16 - q[1] * 16] }); box(S, d, x, y, z, p, 6, 8 + o, 6, 10, 10 + o, 10, tid('nightglass')); break; }
    case SH.SLAB: box(S, d, x, y, z, p, 0, d.up ? 8 : 0, 0, 16, d.up ? 16 : 8, 16, t); break;
    case SH.STAIR: { const b = stairBoxes(id, k => pb[p + DX[k] + DZ[k] * PS]), join = d.up ? 4 : 8; for (let i = 0; i < b.length; i++) { const e = b[i].map(v => v * 8); box(S, d, x, y, z, p, ...e, t, { skip: i ? join | (i > 1 ? 1 << [0, 4, 1, 5][d.dir] : 0) : 0 }); } break; }
    case SH.FENCE: { const w = id === B.STONEFENCE, a = w ? 4 : 6, b = 16 - a; box(S, d, x, y, z, p, a, 0, a, b, 16, b, t); const con = q => { const i = pb[q]; return SHAPE[i] === SH.FENCE || (SOLID[i] && SHAPE[i] === 1); }; const rail = (x0, z0, x1, z1) => { if (w) box(S, d, x, y, z, p, x0, 0, z0, x1, 13, z1, t); else { box(S, d, x, y, z, p, x0, 12, z0, x1, 15, z1, t); box(S, d, x, y, z, p, x0, 5, z0, x1, 8, z1, t); } }; const e = w ? 5 : 7, g = 16 - e; if (con(p + 1)) rail(b, e, 16, g); if (con(p - 1)) rail(0, e, a, g); if (con(p + PS)) rail(e, b, g, 16); if (con(p - PS)) rail(e, 0, g, a); break; }
    case SH.DOOR: { const ax = d.dir & 1 ^ d.open, uv = (f, q) => { const s = (f < 2 ? q[2] : f > 3 ? q[0] : 0) * 16; return f === 2 || f === 3 ? [8, 1] : [s, 16 - q[1] * 16]; }; if (d.open) { const s = d.dir > 1 ? 13 : 0; ax ? box(S, d, x, y, z, p, 0, 0, s, 16, 16, s + 3, t[2], { uv }) : box(S, d, x, y, z, p, s, 0, 0, s + 3, 16, 16, t[2], { uv }); } else ax ? box(S, d, x, y, z, p, 0, 0, 6, 16, 16, 9, t[2], { uv }) : box(S, d, x, y, z, p, 6, 0, 0, 9, 16, 16, t[2], { uv }); break; }
    case SH.LADDER: { const k = d.dir, a = k === 0 ? [15, 0, 15, 16] : k === 2 ? [1, 16, 1, 0] : k === 1 ? [16, 15, 0, 15] : [0, 1, 16, 1]; quad(C, x, y, z, [a[0], a[1]], [a[2], a[3]], 0, 16, t[2], l, 0xffff, { wave: 0, mat: 8 }); break; }
    case SH.BED: { const q = d.dir, hd = d.half; box(S, d, x, y, z, p, 0, 3, 0, 16, 9, 16, [t[0], t[1], t[2]]); box(S, d, x, y, z, p, 0, 0, 0, 3, 3, 3, t[1]); box(S, d, x, y, z, p, 13, 0, 13, 16, 3, 16, t[1]); if (hd) { const e = [[9, 2, 15, 14], [2, 9, 14, 15], [1, 2, 7, 14], [2, 1, 14, 7]][q]; box(S, d, x, y, z, p, e[0], 9, e[1], e[2], 11, e[3], tid('cloth_white')); const b = [[15, 0, 16, 16], [0, 15, 16, 16], [0, 0, 1, 16], [0, 0, 16, 1]][q]; box(S, d, x, y, z, p, b[0], 3, b[1], b[2], 15, b[3], t[1]); } break; }
    case SH.CHEST: box(S, d, x, y, z, p, 1, 0, 1, 15, 14, 15, t, { ao: 3 }); box(S, d, x, y, z, p, 7, 6, 0, 9, 10, 16, tid('goldblock'), { mat: 3 }); break;
    case SH.PAD: { const c = [[0, 0], [16, 0], [16, 16], [0, 16]], r = h & 3; for (const s of [0, 1]) for (let k = 0; k < 4; k++) { const q = c[s ? k : 3 - k], e = (s ? k : 3 - k) + r & 3; C.v(pos(x * 16 + q[0], y * 16, z * 16 + q[1], 3), att(t[2], 2, c[e][0], c[e][1], 0, 1, 0, 0), l, 0xffff); if (s) break; } if (0) break; break; }
    case SH.CLUSTER: { const dn = OPAQUE[pb[p + PA]] && !OPAQUE[pb[p - PA]]; for (let k = 0; k < 5; k++) { const g = hash3(wx, wy + k * 7, wz), a = 2 + (g & 7), b = 2 + (g >> 3 & 7), w = 2 + (g >> 6 & 1), H = 4 + (g >> 8 & 7); box(S, d, x, y, z, p, a, dn ? 16 - H : 0, b, a + w, dn ? 16 : H, b + w, t[2], { ao: 3 }); } break; }
    case SH.CACTUS: box(S, d, x, y, z, p, 1, 0, 1, 15, 16, 15, t, { skip: (pb[p + PA] === id ? 4 : 0) | (pb[p - PA] === id ? 8 : 0) }); break;
    case SH.LOW: box(S, d, x, y, z, p, 0, 0, 0, 16, 15, 16, t, { ao: 3 }); break;
    case SH.FIRE: box(S, d, x, y, z, p, 1, 0, 3, 15, 3, 6, tid('log_oak')); box(S, d, x, y, z, p, 1, 0, 10, 15, 3, 13, tid('log_oak')); box(S, d, x, y, z, p, 3, 3, 1, 6, 6, 15, tid('log_oak')); box(S, d, x, y, z, p, 10, 3, 1, 13, 6, 15, tid('log_oak')); box(S, d, x, y, z, p, 4, 1, 4, 12, 4, 12, tid('cinder')); break;
    case SH.WAY: box(S, d, x, y, z, p, 1, 0, 1, 15, 3, 15, t[2]); box(S, d, x, y, z, p, 4, 3, 4, 12, 14, 12, tid('runestone'), { uv: (f, q) => f === 2 || f === 3 ? [q[0] * 16, q[2] * 16] : [(f < 2 ? q[2] : q[0]) * 16, 16 - q[1] * 16] }); box(S, d, x, y, z, p, 3, 14, 3, 13, 16, 13, t[2]); break;
    case SH.LAYER: box(S, d, x, y, z, p, 0, 0, 0, 16, 2, 16, t[2], { ao: 3 }); break;
  }
}
const DXW = DX, DZW = DZ;

