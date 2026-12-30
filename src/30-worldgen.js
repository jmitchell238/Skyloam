
class WorldGen {
  constructor(seed) {
    this.seed = seed >>> 0; const N = i => new Noise(hash3(seed, i, 77));
    this.nC = N(1); this.nT = N(2); this.nH = N(3); this.nW = N(4); this.nM = N(5); this.nR = N(6); this.nD = N(7); this.nV = N(8); this.c1 = N(9); this.c2 = N(10); this.c3 = N(11); this.nU = N(12);
    this.o = { h: 0, b: 0, T: 0, H: 0, W: 0, M: 0, river: 0, ash: 0, mesa: 0, lava: 0 };
    this.regions = new Map(); this.spawn = null;
  }
  // full description of one column. Result object is reused.
  col(x, z) {
    const o = this.o, D = this.nD, wx = x + 34 * D.n2(x / 210, z / 210), wz = z + 34 * D.n2(x / 210 + 91, z / 210 - 40);
    let C = this.nC.f2(wx / 1250, wz / 1250, 3) * 1.25 + .12; const r2 = x * x + z * z; C += .45 * Math.exp(-r2 / 360000);
    const T = this.nT.f2(wx / 860 + 5.3, wz / 860, 2) * 1.75 + .04, H = this.nH.f2(wx / 720, wz / 720 + 8.1, 2) * 1.75, W = this.nW.f2(wx / 640 - 3.7, wz / 640, 2) * 1.75;
    const land = smooth(-.17, .03, C);
    let M = smooth(.12, .5, this.nM.f2(wx / 900, wz / 900, 2) * 1.6) * smooth(-.02, .16, C);
    const ash = smooth(.5, .66, -W) * smooth(-.2, 0, T) * land, dry = smooth(.3, .46, T);
    const des = dry * smooth(.06, -.1, H) * (1 - ash), mesa = des * smooth(.05, .2, W); M *= 1 - Math.max(des * .85, ash * .7);
    const swamp = smooth(.32, .46, H) * smooth(.34, .2, T) * smooth(-.2, -.06, T) * smooth(.3, .1, Math.abs(W)) * (1 - M);
    const roll = this.nV.f2(wx / 170, wz / 170, 3), fine = this.nV.n2(x / 37, z / 37);
    let h = lerp(34 + roll * 9, 67 + C * 10, land);
    h += land * (roll * 11 * (1 - des * .6) + fine * 1.6 + 2);
    if (M > .001) { const R = this.nR.ridge(wx / 330, wz / 330, 4); h += M * (R * R * 104 + R * 16) + M * fine * 3; }
    if (des > .01) { const d = 1 - Math.abs(D.n2(wx / 78, wz / 130)); h += des * (1 - mesa) * d * d * 8; }
    if (mesa > .01) { const p = this.nM.f2(wx / 150 + 40, wz / 150, 3); let q = smooth(-.03, .07, p) * 15 + smooth(.12, .2, p) * 14 + smooth(.27, .33, p) * 12; h += mesa * q; }
    if (ash > .01) { h += ash * this.nR.ridge(wx / 120, wz / 120, 2) * 9; }
    if (swamp > .01) h = lerp(h, 62.1 + this.nV.n2(x / 21, z / 21) * 2.1, swamp * .96);
    // rivers cut valleys inland
    const rv = Math.abs(this.nU.f2(wx / 640, wz / 640, 2)), rk = land * (1 - M * .9) * (1 - ash) * (1 - swamp) * (1 - mesa * .6);
    const valley = smooth(.13, .025, rv) * rk, riv = smooth(.034, .016, rv) * rk;
    if (h > 63) h = lerp(h, 64 + (h - 64) * .25, valley * .9); if (riv > 0) h = lerp(h, 55.5 + fine * 1.5, riv);
    // volcanoes in the Cinderlands
    o.lava = 0; if (ash > .3) { const vc = 420, vx = Math.floor(x / vc), vz = Math.floor(z / vc), ex = (vx + .3 + .4 * rnd3(vx, 901 + this.seed, vz)) * vc, ez = (vz + .3 + .4 * rnd3(vx, 902 + this.seed, vz)) * vc, d = Math.hypot(x - ex, z - ez) / (110 + 7 * fine);
      if (d < 1) { const k = ash * (1 - d) * (1 - d) * 96; h += k; if (d < .13) { h = Math.min(h, 66 + 62 * ash + (d > .1 ? (d - .1) * 400 : 0)); if (d < .1) o.lava = Math.floor(66 + 62 * ash) + 3; } } }
    h = clamp(h, 14, CH - 22);
    let b;
    if (h < SEA - .5 && riv < .4 && swamp < .4) b = BI.OCEAN;
    else if (ash > .5) b = BI.ASH;
    else if (h < SEA + 2.6 && C < .1 && swamp < .4 && riv < .2) b = BI.BEACH;
    else if (M > .35 && h > 104) b = BI.PEAK;
    else if (swamp > .5) b = BI.SWAMP;
    else if (T < -.36) b = H < .02 ? BI.FROST : BI.SNOWPINE;
    else if (T < -.13) b = BI.PINE;
    else if (des > .5) b = mesa > .5 ? BI.CANYON : BI.DESERT;
    else if (T > .36) b = H > .26 ? BI.JUNGLE : BI.SAVANNA;
    else if (W > .36) b = BI.BLOSSOM; else if (W < -.3) b = BI.AMBER;
    else b = H > .02 ? BI.WOOD : BI.MEADOW;
    o.h = h; o.b = b; o.T = T; o.H = H; o.W = W; o.M = M; o.river = riv; o.ash = ash; o.mesa = mesa; return o;
  }
  height(x, z) { return Math.floor(this.col(x, z).h); }
  tint(o) {                                                                // grass colour from climate, as rgb565
    let r = .43, g = .63, b = .23; const mix = (R, G, B, t) => { r += (R - r) * t; g += (G - g) * t; b += (B - b) * t; };
    mix(.36, .58, .20, smooth(-.1, .4, o.H)); mix(.40, .57, .38, smooth(-.05, -.4, o.T)); mix(.74, .67, .32, smooth(.2, .45, o.T) * smooth(.3, .1, o.H)); mix(.30, .62, .16, smooth(.25, .45, o.T) * smooth(.15, .35, o.H));
    mix(.54, .72, .36, smooth(.18, .4, o.W) * smooth(.45, .3, Math.abs(o.T))); mix(.70, .60, .24, smooth(-.12, -.32, o.W) * smooth(.5, .3, Math.abs(o.T))); mix(.39, .44, .20, smooth(.3, .5, o.H) * smooth(.3, .1, o.T)); mix(.42, .40, .30, o.ash);
    return (Math.round(r * 31) << 11) | (Math.round(g * 63) << 5) | Math.round(b * 31);
  }
  topBlock(o, h, steep, x, z) {
    const cold = o.T < -.36, n = this.nV.n2(x / 11, z / 11);
    if (h < SEA - 1) return h < 46 ? (n > .2 ? B.GRAVEL : B.SAND) : o.b === BI.SWAMP ? B.MUD : o.river > .3 ? (n > .15 ? B.CLAY : n > -.2 ? B.SAND : B.GRAVEL) : n > .55 ? B.CLAY : B.SAND;
    switch (o.b) {
      case BI.OCEAN: case BI.BEACH: return cold ? B.GRAVEL : B.SAND;
      case BI.DESERT: return B.SAND;
      case BI.CANYON: return steep > 2 ? 0 : (h > 80 ? (n > .1 ? B.CLAYORANGE : B.REDSAND) : B.REDSAND);
      case BI.ASH: return steep > 2 ? B.BASALT : n > .35 ? B.CINDER : n > -.1 ? B.ASH : B.BASALT;
      case BI.FROST: case BI.SNOWPINE: return steep > 3 ? B.STONE : B.SNOWGRASS;
      case BI.PEAK: if (h > 118 + n * 7 || cold) return steep > 4 ? B.STONE : B.SNOW; return steep > 2 || n > .25 ? B.STONE : B.GRASS;
      case BI.SWAMP: return h < SEA ? B.MUD : n > .45 ? B.MUD : B.GRASS;
      case BI.PINE: return steep > 3 ? B.STONE : n > .18 ? B.FOREST : B.GRASS;
      case BI.AMBER: return steep > 3 ? B.STONE : n > .3 ? B.FOREST : B.GRASS;
      case BI.JUNGLE: return steep > 4 ? B.MOSSCOBBLE : n > .5 ? B.MOSS : B.GRASS;
      default: return steep > 3 ? (n > .2 ? B.GRAVEL : B.STONE) : h < SEA ? B.DIRT : B.GRASS;
    }
  }
  island(x, z) {                                                           // floating islands: {t, b} heights or null
    const G = 300, gx = Math.floor(x / G), gz = Math.floor(z / G), s = this.seed ^ 0x51ed;
    if (rnd3(gx, s, gz) > .42 || (gx === 0 || gx === -1) && (gz === 0 || gz === -1) && rnd3(gx, s, gz) > .2) return null;
    const cx = (gx + .3 + .4 * rnd3(gx, s + 1, gz)) * G, cz = (gz + .3 + .4 * rnd3(gx, s + 2, gz)) * G, R = 22 + 26 * rnd3(gx, s + 3, gz), dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz > R * R * 1.9) return null;
    const n = this.nV.n2(x / 19, z / 19), d = Math.hypot(dx, dz) / (R * (1 + .28 * this.nV.n2(x / 26 + 50, z / 26))); if (d >= 1) return null;
    const cy = 148 + 12 * rnd3(gx, s + 4, gz), k = 1 - d * d;
    return { t: Math.floor(cy + k * (3 + 3.5 * n) + 1), b: Math.floor(cy - Math.pow(1 - d, .75) * R * .62 * (.75 + .5 * this.nV.n2(x / 7, z / 7 + 9)) - k * 3), d, cx: Math.floor(cx), cz: Math.floor(cz), R, cy, id: hash3(gx, s, gz) };
  }

  // ------------------------------------------------------------ one 32x32 chunk
  chunk(cx, cz) {
    const X0 = cx * CS, Z0 = cz * CS, bl = new Uint8Array(CVOL), P = CS + 2, hs = new Int16Array(P * P), cols = new Array(P * P), seed = this.seed;
    const tint = new Uint16Array(33 * 33), bio = new Uint8Array(LAYER), under = new Int8Array(LAYER);
    for (let z = -1; z <= CS; z++) for (let x = -1; x <= CS; x++) {
      const o = this.col(X0 + x, Z0 + z), i = (x + 1) + (z + 1) * P; hs[i] = Math.floor(o.h);
      cols[i] = { b: o.b, T: o.T, H: o.H, W: o.W, M: o.M, river: o.river, ash: o.ash, mesa: o.mesa, lava: o.lava };
      if (x >= 0 && z >= 0) tint[x + z * 33] = this.tint(o); if (x >= 0 && z >= 0 && x < CS && z < CS) bio[x + z * CS] = o.b;
    }
    // coarse cave field
    const GN = 9, GY = CH / 4 + 1, ca = new Float32Array(GN * GN * GY), cb = new Float32Array(GN * GN * GY), cc = new Float32Array(GN * GN * GY), ur = new Float32Array(GN * GN);
    let maxH = 0; for (const v of hs) if (v > maxH) maxH = v;
    for (let k = 0; k < GN; k++) for (let i = 0; i < GN; i++) {
      const wx = X0 + i * 4, wz = Z0 + k * 4; ur[i + k * GN] = this.nU.n2(wx / 170 + 300, wz / 170); const u = Math.abs(ur[i + k * GN]);
      for (let j = 0; j < GY && j * 4 <= maxH + 4; j++) { const q = i + k * GN + j * GN * GN, y = j * 4;
        ca[q] = this.c1.n3(wx / 52, y / 34, wz / 52); cb[q] = this.c2.n3(wx / 52, y / 34, wz / 52); cc[q] = this.c3.n3(wx / 62, y / 30, wz / 62) + (y < 58 ? smooth(.28, .5, u) * .16 * smooth(58, 44, y) : 0) - smooth(34, 74, y) * .22; }
    }
    const lerp3 = (f, x, y, z) => { const i = x >> 2, j = y >> 2, k = z >> 2, a = (x & 3) / 4, b = (y & 3) / 4, c = (z & 3) / 4, q = i + k * GN + j * GN * GN, L = GN * GN;
      const e = f[q] + (f[q + 1] - f[q]) * a, g = f[q + GN] + (f[q + GN + 1] - f[q + GN]) * a, e2 = f[q + L] + (f[q + L + 1] - f[q + L]) * a, g2 = f[q + L + GN] + (f[q + L + GN + 1] - f[q + L + GN]) * a;
      const m = e + (g - e) * c; return m + (e2 + (g2 - e2) * c - m) * b; };
    const BANDS = [B.CLAYORANGE, B.CLAYRED, B.CLAYORANGE, B.CLAYCREAM, B.CLAYRED, B.CLAYPLUM, B.CLAYORANGE, B.REDROCK, B.CLAYCREAM, B.CLAYRED];
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const pi = (x + 1) + (z + 1) * P, h = hs[pi], o = cols[pi], wx = X0 + x, wz = Z0 + z, ci = x + z * CS;
      const steep = Math.max(Math.abs(h - hs[pi + 1]), Math.abs(h - hs[pi - 1]), Math.abs(h - hs[pi + P]), Math.abs(h - hs[pi - P]));
      const top = this.topBlock(o, h, steep, wx, wz), jit = rnd3(wx, 5, wz), fd = 2 + (jit * 3 | 0), u = ur[(x >> 2) + (z >> 2) * GN];
      const entr = this.nV.n2(wx / 90 + 70, wz / 90) > .24 && h > SEA + 2, sub = h <= SEA + 1, deepY = 26 + this.nV.n2(wx / 40, wz / 40) * 6; let carved = 0;
      for (let y = 0; y <= h; y++) {
        let id;
        if (y < 2 || y < 4 && rnd3(wx, y, wz) < .5) id = B.BEDROCK;
        else {
          const d = h - y;
          if (y > 4 && !(sub && d < 9) && (entr || d > 5)) {
            const a = lerp3(ca, x, y, z), b = lerp3(cb, x, y, z), w = (.0085 + (y < 40 ? .006 : 0)) * (d < 8 ? .55 + d * .06 : 1);
            if (a * a + b * b < w || (d > 7 && lerp3(cc, x, y, z) > .41)) { if (y <= 9) bl[ci + y * LAYER] = B.LAVA; carved = 1; continue; }
          }
          if (d === 0 && top) id = top;
          else if (o.b === BI.CANYON && y > 44) id = d < 34 && y > 58 ? BANDS[(y + (this.nV.n2(wx / 60, wz / 60) * 3 | 0) + 40) % 10] : B.REDROCK;
          else if (d < fd + 1 && top) id = top === B.SAND ? (d < 4 ? B.SAND : B.SANDSTONE) : top === B.GRASS || top === B.FOREST || top === B.SNOWGRASS || top === B.MOSS ? B.DIRT : top === B.MUD ? B.MUD : top === B.SNOW ? B.SNOW : top;
          else if (o.b === BI.DESERT && d < 12) id = B.SANDSTONE;
          else if (o.b === BI.ASH && y > 40) id = B.BASALT;
          else if (y < deepY) id = B.DEEPROCK; else id = B.STONE;
        }
        bl[ci + y * LAYER] = id;
      }
      if (o.lava) for (let y = h + 1; y <= o.lava; y++) bl[ci + y * LAYER] = B.LAVA;
      if (h < SEA) { for (let y = h + 1; y <= SEA; y++) if (!bl[ci + y * LAYER]) bl[ci + y * LAYER] = B.WATER; if (o.T < -.4 && o.b !== BI.ASH && this.nV.n2(wx / 23, wz / 23) > -.35) bl[ci + SEA * LAYER] = B.ICE; }
      under[ci] = carved ? (u > .33 ? 1 : u < -.33 ? 2 : 3) : 0;
      const is = this.island(wx, wz);
      if (is) for (let y = Math.max(is.b, h + 8); y <= is.t && y < CH - 8; y++) bl[ci + y * LAYER] = y === is.t ? B.GRASS : y > is.t - 3 ? B.DIRT : rnd3(wx, y, wz) < .025 ? B.LUMENORE : (y + (wx >> 3)) % 9 < 2 ? B.MARBLE : B.STONE;
    }
    this.rocks(bl, X0, Z0); this.ores(bl, X0, Z0, cx, cz);
    const meta = { chests: [], ways: [], npcs: [], altars: [] };
    this.decorCaves(bl, X0, Z0, under, hs, P);
    this.structures(bl, X0, Z0, meta);
    this.trees(bl, X0, Z0); this.plants(bl, X0, Z0, hs, cols, P);
    return { cx, cz, blocks: bl, tint, bio, meta };
  }
  rocks(bl, X0, Z0) {                                                      // blobs of granite and marble
    for (let i = 0; i < 10; i++) { const r = RNG(hash3(X0 + i, this.seed + 11, Z0)); this.blob(bl, r() * 32, 8 + r() * 80, r() * 32, 2.5 + r() * 2.5, i & 1 ? B.GRANITE : B.MARBLE); }
  }
  blob(bl, cx, cy, cz, R, id) {
    for (let y = Math.max(3, cy - R | 0); y <= cy + R && y < CH; y++) for (let z = Math.max(0, cz - R | 0); z <= cz + R && z < CS; z++) for (let x = Math.max(0, cx - R | 0); x <= cx + R && x < CS; x++) {
      const i = x + z * CS + y * LAYER, d = (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2; if (d < R * R && (bl[i] === B.STONE || bl[i] === B.DEEPROCK)) bl[i] = id; }
  }
  ores(bl, X0, Z0, cx, cz) {
    const r = RNG(hash3(cx, this.seed + 21, cz)), HOST = [B.STONE, B.DEEPROCK, B.GRANITE, B.MARBLE, B.BASALT, B.REDROCK, B.SANDSTONE];
    for (const [id, n, lo, hi, sz] of [[B.COALORE, 44, 10, 140, 9], [B.COPPERORE, 30, 24, 100, 7], [B.IRONORE, 30, 6, 74, 6], [B.GOLDORE, 13, 5, 40, 5], [B.LUMENORE, 11, 5, 28, 4], [B.STARORE, 5, 4, 15, 3]])
      for (let k = 0; k < n; k++) { let x = r() * 32 | 0, y = lo + r() * (hi - lo) | 0, z = r() * 32 | 0; const m = 2 + r() * sz | 0;
        for (let j = 0; j < m; j++) { if (x >= 0 && z >= 0 && x < 32 && z < 32 && y > 3) { const i = x + z * 32 + y * LAYER; if (HOST.includes(bl[i])) bl[i] = id; } const q = r() * 6 | 0; if (q < 2) x += q * 2 - 1; else if (q < 4) z += q * 2 - 5; else y += q * 2 - 9; } }
  }
  decorCaves(bl, X0, Z0, under, hs, P) {
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const u = under[x + z * CS]; if (!u) continue; const top = Math.min(hs[(x + 1) + (z + 1) * P] - 6, 72), wx = X0 + x, wz = Z0 + z;
      for (let y = 5; y < top; y++) {
        const i = x + z * CS + y * LAYER; if (bl[i]) continue; const f = bl[i - LAYER], c = bl[i + LAYER], r = rnd3(wx, y, wz + 7), r2 = rnd3(wx + 3, y, wz);
        if (f && OPAQUE[f] && f !== B.BEDROCK) {
          if (u === 1 && y < 56) { if (r < .05) bl[i] = B.CLUSTER; else if (r < .062) { const H = 2 + (r2 * 5 | 0); for (let k = 0; k < H && !bl[i + k * LAYER]; k++) bl[i + k * LAYER] = B.CRYSTAL; } else if (r < .2) bl[i - LAYER] = B.CRYSTAL; else if (r < .5) bl[i - LAYER] = B.MARBLE; }
          else if (u === 2 && y < 58) { bl[i - LAYER] = r2 < .75 ? B.MOSS : B.MUD; if (r < .1) bl[i] = B.GLOWCAP; else if (r < .2) bl[i] = B.FERN; else if (r < .215 && x > 2 && z > 2 && x < 29 && z < 29) this.giantCap(bl, x, y, z, 3 + (r2 * 5 | 0)); }
          else { if (r < .012) { const H = 1 + (r2 * 3 | 0); for (let k = 0; k < H && !bl[i + k * LAYER]; k++) bl[i + k * LAYER] = f; } else if (r < .02) bl[i] = B.BROWNCAP; else if (r < .024) bl[i] = B.CLUSTER; else if (y < 16 && r < .16) bl[i - LAYER] = B.CINDER; }
        }
        if (c && OPAQUE[c] && r2 < (u === 1 ? .06 : .02)) { if (u === 1) { const H = 1 + (r * 5 | 0); for (let k = 0; k < H && y - k > 4 && !bl[i - k * LAYER]; k++) bl[i - k * LAYER] = B.CRYSTAL; } else if (u === 2 && r < .5) bl[i] = B.LUMENLAMP + 0 === 0 ? 0 : B.GIANTCAP; else { const H = 1 + (r * 3 | 0); for (let k = 0; k < H && y - k > 4 && !bl[i - k * LAYER]; k++) bl[i - k * LAYER] = c; } }
      }
    }
  }
  giantCap(bl, x, y, z, H) {
    const at = (a, b, c) => a + c * CS + b * LAYER; for (let k = 0; k < H + 2; k++) if (bl[at(x, y + k, z)] && OPAQUE[bl[at(x, y + k, z)]]) return;
    for (let k = 0; k < H; k++) bl[at(x, y + k, z)] = B.GIANTSTEM;
    for (let c = -2; c <= 2; c++) for (let a = -2; a <= 2; a++) { const r = a * a + c * c; if (r > 6) continue; const yy = y + H - (r > 3 ? 1 : 0), i = at(x + a, yy, z + c); if (!OPAQUE[bl[i]]) bl[i] = B.GIANTCAP; }
  }
  // ------------------------------------------------------------ trees
  treeAt(gx, gz, G) {                                                       // one candidate per G x G cell
    const s = this.seed + 31, x = gx * G + (rnd3(gx, s, gz) * G | 0), z = gz * G + (rnd3(gx, s + 1, gz) * G | 0), r = rnd3(gx, s + 2, gz), is = this.island(x, z), o = this.col(x, z), h = Math.floor(o.h);
    if (is && is.d < .8) return { x, z, y: is.t + 1, k: r < .3 ? 'blossom' : r < .55 ? 'birch' : null, r: hash3(x, s, z), isl: 1 };
    if (h <= SEA && !(o.b === BI.SWAMP && h > SEA - 3)) return null; let k = null; const cl = this.nU.n2(x / 60, z / 60);
    switch (o.b) {
      case BI.MEADOW: if (r < .035 + (cl > .35 ? .25 : 0)) k = r < .02 ? 'oakbig' : r < .1 ? 'birch' : 'oak'; break;
      case BI.WOOD: if (r < .62) k = r < .1 ? 'oakbig' : r < .44 ? 'oak' : 'birch'; break;
      case BI.PINE: if (r < .5) k = r < .1 ? 'pinebig' : 'pine'; break;
      case BI.SNOWPINE: if (r < .42) k = r < .06 ? 'pinebig' : 'pine'; break;
      case BI.FROST: if (r < .05) k = 'spike'; else if (r < .075) k = 'pine'; break;
      case BI.SWAMP: if (r < .3) k = r < .24 ? 'swamp' : 'capgiant'; break;
      case BI.JUNGLE: if (r < .75) k = r < .2 ? 'jungle' : r < .5 ? 'palm' : 'bush'; break;
      case BI.BLOSSOM: if (r < .34) k = r < .07 ? 'blossombig' : 'blossom'; break;
      case BI.AMBER: if (r < .5) k = r < .1 ? 'maplebig' : 'maple'; break;
      case BI.SAVANNA: if (r < .07) k = 'umbra'; break;
      case BI.BEACH: if (o.T > .05 && r < .12) k = 'palm'; break;
      case BI.PEAK: if (h < 112 && r < .1) k = 'pine'; break;
      case BI.ASH: if (r < .07) k = 'dead'; else if (r < .1) k = 'obelisk'; break;
      case BI.DESERT: if (r < .02) k = 'palm'; break;
      case BI.CANYON: if (r < .03) k = 'dead'; break;
    }
    return k ? { x, z, y: h + 1, k, r: hash3(x, s, z) } : null;
  }
  trees(bl, X0, Z0) {
    const G = 6, M = 9, set = (x, y, z, id, hard) => { x -= X0; z -= Z0; if (x < 0 || z < 0 || x >= CS || z >= CS || y < 1 || y >= CH - 1) return; const i = x + z * CS + y * LAYER, c = bl[i]; if (hard ? !OPAQUE[c] : c === 0 || SHAPE[c] === SH.CROSS || (c === B.WATER && id === B.MOSS)) bl[i] = id; };
    for (let gz = Math.floor((Z0 - M) / G); gz <= Math.floor((Z0 + CS + M) / G); gz++) for (let gx = Math.floor((X0 - M) / G); gx <= Math.floor((X0 + CS + M) / G); gx++) {
      const t = this.treeAt(gx, gz, G); if (!t || !t.k || this.inStructure(t.x, t.z)) continue;
      if (t.x >= X0 && t.z >= Z0 && t.x < X0 + CS && t.z < Z0 + CS) { const g = bl[(t.x - X0) + (t.z - Z0) * CS + (t.y - 1) * LAYER]; if (!OPAQUE[g]) { if (!g || g === B.LAVA) continue; } else if (SHAPE[g] === 1 && (g === B.GRASS || g === B.FOREST)) bl[(t.x - X0) + (t.z - Z0) * CS + (t.y - 1) * LAYER] = B.DIRT; }
      this.tree(t, set);
    }
  }
  tree(t, set) {
    const r = RNG(t.r), { x, y, z } = t;
    const ball = (cx, cy, cz, R, RY, id, hole = .12) => { for (let b = -Math.ceil(RY); b <= RY; b++) for (let c = -Math.ceil(R); c <= R; c++) for (let a = -Math.ceil(R); a <= R; a++) { const d = (a * a + c * c) / (R * R) + b * b / (RY * RY); if (d < 1 && !(d > .62 && rnd3(cx + a, cy + b, cz + c) < hole * 3)) set(cx + a, cy + b, cz + c, id); } };
    const limb = (x0, y0, z0, x1, y1, z1, id) => { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))); for (let i = 0; i <= n; i++) set(Math.round(lerp(x0, x1, i / n)), Math.round(lerp(y0, y1, i / n)), Math.round(lerp(z0, z1, i / n)), id, 1); };
    const round = (log, leaf, H, R) => { ball(x, y + H, z, R, R * .85, leaf); for (let i = 0; i < 4; i++) { const a = r() * 6.28, d = R * .6; ball(Math.round(x + Math.cos(a) * d), y + H - 1 + (r() * 2 | 0), Math.round(z + Math.sin(a) * d), R * .68, R * .6, leaf); } limb(x, y - 1, z, x, y + H, z, log); };
    const big = (log, leaf, H, n, R) => { limb(x, y - 1, z, x, y + H, z, log); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (r() < .75) limb(x + a, y - 2, z + c, x + a, y + (r() * 2 | 0), z + c, log);
      for (let i = 0; i < n; i++) { const a = i / n * 6.28 + r(), d = 3 + r() * 2.4, bx = Math.round(x + Math.cos(a) * d), bz = Math.round(z + Math.sin(a) * d), by = y + H - 2 + (r() * 3 | 0); ball(bx, by + 1, bz, R, R * .72, leaf); limb(x, y + H - 4 + (r() * 2 | 0), z, bx, by, bz, log); } ball(x, y + H + 1, z, R + .5, R * .85, leaf); limb(x, y, z, x, y + H, z, log); };
    switch (t.k) {
      case 'oak': round(B.OAKLOG, B.OAKLEAF, 4 + (r() * 3 | 0), 2.6 + r() * .7); break;
      case 'oakbig': big(B.OAKLOG, B.OAKLEAF, 8 + (r() * 3 | 0), 5, 3.1); break;
      case 'maple': round(B.MAPLELOG, B.MAPLELEAF, 5 + (r() * 3 | 0), 2.7 + r() * .7); break;
      case 'maplebig': big(B.MAPLELOG, B.MAPLELEAF, 9 + (r() * 3 | 0), 5, 3.2); break;
      case 'birch': { const H = 6 + (r() * 4 | 0); ball(x, y + H - 1, z, 2.2, 3.4, B.BIRCHLEAF); limb(x, y - 1, z, x, y + H, z, B.BIRCHLOG); break; }
      case 'pine': case 'pinebig': { const g = t.k === 'pinebig', H = (g ? 14 : 8) + (r() * (g ? 6 : 5) | 0), W = g ? 4.2 : 2.9; let k = 0; for (let b = g ? 4 : 2; b <= H + 1; b++) { const f = 1 - (b - 1) / (H + 2), R = Math.max(.5, W * f * ((k++ & 1) ? .62 : 1.08)); for (let c = -4; c <= 4; c++) for (let a = -4; a <= 4; a++) if (a * a + c * c <= R * R + .3) set(x + a, y + b, z + c, B.PINELEAF); } set(x, y + H + 2, z, B.PINELEAF); limb(x, y - 1, z, x, y + H, z, B.PINELOG); if (g) for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) limb(x + a, y - 2, z + c, x + a, y + (r() * 2 | 0), z + c, B.PINELOG); break; }
      case 'blossom': case 'blossombig': { const g = t.k === 'blossombig', H = (g ? 7 : 4) + (r() * 2 | 0), a = r() * 6.28, bx = Math.round(x + Math.cos(a) * 2), bz = Math.round(z + Math.sin(a) * 2); limb(x, y - 1, z, x, y + (H >> 1), z, B.BLOSSOMLOG); limb(x, y + (H >> 1), z, bx, y + H, bz, B.BLOSSOMLOG);
        const n = g ? 6 : 3; for (let i = 0; i < n; i++) { const q = a + i / n * 6.28, d = g ? 4 : 2.2, ex = Math.round(bx + Math.cos(q) * d), ez = Math.round(bz + Math.sin(q) * d), ey = y + H + (r() * 2 | 0); ball(ex, ey + 1, ez, g ? 3.1 : 2.6, 1.9, B.BLOSSOMLEAF, .1); limb(bx, y + H - 1, bz, ex, ey, ez, B.BLOSSOMLOG); } ball(bx, y + H + 2, bz, g ? 3.6 : 2.9, 2.2, B.BLOSSOMLEAF, .1);
        for (let i = 0; i < (g ? 14 : 7); i++) { const q = r() * 6.28, d = r() * (g ? 6 : 4), ex = Math.round(bx + Math.cos(q) * d), ez = Math.round(bz + Math.sin(q) * d), L = 1 + (r() * 3 | 0); for (let k = 0; k < L; k++) set(ex, y + H - 1 - k, ez, B.BLOSSOMLEAF); } break; }
      case 'jungle': { const H = 15 + (r() * 9 | 0); for (const [a, c] of [[0, 0], [1, 0], [0, 1], [1, 1]]) limb(x + a, y - 2, z + c, x + a, y + H, z + c, B.JUNGLELOG); for (const [a, c] of [[-1, 0], [2, 1], [0, -1], [1, 2]]) limb(x + a, y - 2, z + c, x + a, y + 1 + (r() * 3 | 0), z + c, B.JUNGLELOG);
        ball(x, y + H + 1, z, 5.4, 2.6, B.JUNGLELEAF); for (let i = 0; i < 4; i++) { const a = i * 1.57 + r(), by = y + H - 4 - (r() * 5 | 0), bx = Math.round(x + Math.cos(a) * 5), bz = Math.round(z + Math.sin(a) * 5); limb(x, by - 2, z, bx, by, bz, B.JUNGLELOG); ball(bx, by + 1, bz, 3, 1.7, B.JUNGLELEAF); }
        for (let i = 0; i < 16; i++) { const a = r() * 6.28, d = 3 + r() * 2.4, L = 3 + (r() * 7 | 0), ex = Math.round(x + Math.cos(a) * d), ez = Math.round(z + Math.sin(a) * d); for (let k = 0; k < L; k++) set(ex, y + H - 1 - k, ez, B.JUNGLELEAF); } break; }
      case 'bush': ball(x, y, z, 2.1, 1.7, B.JUNGLELEAF); set(x, y, z, B.JUNGLELOG, 1); break;
      case 'palm': { const H = 6 + (r() * 4 | 0), a = r() * 6.28; let px = x, pz = z; for (let k = -1; k <= H; k++) { px = Math.round(x + Math.cos(a) * (k / H) ** 2 * 2.6); pz = Math.round(z + Math.sin(a) * (k / H) ** 2 * 2.6); set(px, y + k, pz, B.JUNGLELOG, 1); } for (let i = 0; i < 8; i++) { const q = i * .785, c = Math.cos(q), s = Math.sin(q); for (let d = 1; d <= 4; d++) set(Math.round(px + c * d), y + H + 1 - (d > 3 ? 2 : d > 2 ? 1 : 0), Math.round(pz + s * d), B.JUNGLELEAF); } set(px, y + H + 1, pz, B.JUNGLELEAF); break; }
      case 'umbra': { const H = 5 + (r() * 3 | 0), a = r() * 6.28, bx = Math.round(x + Math.cos(a) * 3), bz = Math.round(z + Math.sin(a) * 3); limb(x, y - 1, z, x, y + H - 3, z, B.OAKLOG); limb(x, y + H - 3, z, bx, y + H, bz, B.OAKLOG); ball(bx, y + H + 1, bz, 4.4, 1.35, B.OAKLEAF, .08); if (r() < .6) { const cx = 2 * x - bx, cz = 2 * z - bz; limb(x, y + H - 4, z, cx, y + H - 2, cz, B.OAKLOG); ball(cx, y + H - 1, cz, 3, 1.2, B.OAKLEAF, .08); } break; }
      case 'swamp': { const H = 6 + (r() * 3 | 0); limb(x, y - 3, z, x, y + H, z, B.OAKLOG); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (r() < .7) limb(x + a, y - 3, z + c, x + a, y, z + c, B.OAKLOG); ball(x, y + H, z, 4, 1.8, B.OAKLEAF); for (let i = 0; i < 12; i++) { const a = r() * 6.28, ex = Math.round(x + Math.cos(a) * 3.4), ez = Math.round(z + Math.sin(a) * 3.4), L = 1 + (r() * 4 | 0); for (let k = 0; k < L; k++) set(ex, y + H - 1 - k, ez, B.OAKLEAF); } break; }
      case 'capgiant': { const H = 5 + (r() * 3 | 0); limb(x, y - 1, z, x, y + H, z, B.GIANTSTEM); for (let c = -3; c <= 3; c++) for (let a = -3; a <= 3; a++) { const q = a * a + c * c; if (q <= 5) set(x + a, y + H + 1, z + c, B.GIANTCAP); else if (q <= 11) set(x + a, y + H, z + c, B.GIANTCAP); if (q > 7 && q <= 11 && r() < .5) set(x + a, y + H - 1, z + c, B.GIANTCAP); } break; }
      case 'spike': { const H = 8 + (r() * 22 | 0), R = 1.6 + H * .07; for (let k = -2; k < H; k++) { const q = R * (1 - k / H); for (let c = -4; c <= 4; c++) for (let a = -4; a <= 4; a++) if (a * a + c * c <= q * q + .2) set(x + a, y + k, z + c, B.BLUEICE, 1); } break; }
      case 'dead': { const H = 4 + (r() * 4 | 0); limb(x, y - 1, z, x, y + H, z, B.PINELOG); for (let i = 0; i < 3; i++) { const a = r() * 6.28, h = 2 + (r() * (H - 1) | 0); limb(x, y + h, z, Math.round(x + Math.cos(a) * 3), y + h + 2, Math.round(z + Math.sin(a) * 3), B.PINELOG); } break; }
      case 'obelisk': { const H = 3 + (r() * 9 | 0); for (let k = -2; k < H; k++) for (const [a, c] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]]) if (k < H * (.4 + .6 * rnd3(x + a, 3, z + c))) set(x + a, y + k, z + c, k > H * .7 && rnd3(x + a, k, z + c) < .3 ? B.CINDER : B.BASALT, 1); break; }
    }
  }
  plants(bl, X0, Z0, hs, cols, P) {
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = X0 + x, wz = Z0 + z, o = cols[(x + 1) + (z + 1) * P], h = hs[(x + 1) + (z + 1) * P], r = rnd3(wx, 41, wz), q = rnd3(wx, 43, wz), fl = this.nV.n2(wx / 17 + 200, wz / 17), i = x + z * CS + (h + 1) * LAYER; let g = bl[i - LAYER];
      const isl = this.island(wx, wz); if (isl && isl.t < CH - 10) { const k = x + z * CS + (isl.t + 1) * LAYER; if (bl[k - LAYER] === B.GRASS && !bl[k]) bl[k] = r < .45 ? B.TALLGRASS : r < .52 ? B.BLUEBELL : r < .57 ? B.DAISY : 0; }
      if (bl[i] === B.WATER) {
        if (h < SEA - 2 && o.T > -.36) { if (o.T > .15 && h > 40 && r < .1) bl[i] = q < .4 ? B.CORALPINK : q < .7 ? B.CORALGOLD : B.SEAGRASS; else if (r < .16) bl[i] = B.SEAGRASS; else if (r < .2 && fl > 0) for (let y = h + 1; y < SEA - 1 - (q * 5 | 0); y++) bl[x + z * CS + y * LAYER] = B.KELP; }
        if (o.b === BI.SWAMP && r < .16 && !bl[x + z * CS + (SEA + 1) * LAYER]) bl[x + z * CS + (SEA + 1) * LAYER] = B.LILY; continue;
      }
      if (bl[i] || !OPAQUE[g]) continue;
      let p = 0; const nearW = h <= SEA + 1 && h >= SEA - 1, gr = g === B.GRASS;
      if (gr) {
        if (nearW && r < .2 && fl > -.1) { for (let k = 0; k < 2 + (q * 2 | 0); k++) bl[i + k * LAYER] = B.REED; continue; }
        const lush = [0, 0, .42, .3, .22, 0, 0, 0, .34, .55, .36, .3, .15, 0, .5, 0][o.b] || .2;
        if (r < lush * (fl > -.2 ? 1.15 : .6)) p = q < ([0, 0, 0, .35, .4, 0, 0, 0, .2, .55][o.b] || .04) ? B.FERN : B.TALLGRASS;
        else if (r > .985 - (fl > .28 ? .16 : 0) - (o.b === BI.MEADOW || o.b === BI.BLOSSOM ? .03 : 0)) p = [B.POPPY, B.BLUEBELL, B.DAISY, B.GOLDCUP][(fl > .28 ? Math.floor((this.nU.n2(wx / 45, wz / 45) + 1) * 4) & 3 : q * 4 | 0)];
        else if (r > .978 && r < .981 && (o.b === BI.WOOD || o.b === BI.MEADOW || o.b === BI.PINE)) p = B.BERRYBUSH; else if (r > .974 && r < .976) p = q < .5 ? B.BROWNCAP : B.REDCAP;
        if (o.b === BI.SWAMP && r > .93 && r < .95) p = B.GLOWCAP;
      } else if (g === B.FOREST) p = r < .22 ? B.FERN : r < .25 ? B.BROWNCAP : r < .265 ? B.REDCAP : r < .275 ? B.BERRYBUSH : 0;
      else if (g === B.MOSS) p = r < .4 ? B.FERN : 0;
      else if (g === B.SAND && o.b === BI.DESERT) { if (r < .005) { for (let k = 0; k < 2 + (q * 3 | 0); k++) bl[i + k * LAYER] = B.CACTUS; continue; } p = r < .015 ? B.DEADBUSH : 0; }
      else if (g === B.REDSAND) { if (r < .004) { for (let k = 0; k < 2 + (q * 2 | 0); k++) bl[i + k * LAYER] = B.CACTUS; continue; } p = r < .02 ? B.DEADBUSH : 0; }
      else if (g === B.ASH) p = r < .012 ? B.DEADBUSH : 0;
      else if ((g === B.SNOWGRASS || g === B.SNOW || g === B.STONE) && (o.T < -.36 || h > 116)) p = B.SNOWLAYER;
      if (p) bl[i] = p;
    }
    // snow settles on cold trees
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) { const o = cols[(x + 1) + (z + 1) * P]; if (o.T > -.33) continue; for (let y = CH - 12; y > 60; y--) { const i = x + z * CS + y * LAYER, c = bl[i]; if (c) { if ((BL[c].leaf || BL[c].log || c === B.THATCH) && !bl[i + LAYER]) bl[i + LAYER] = B.SNOWLAYER; break; } } }
  }
}
