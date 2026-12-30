'use strict';
// ---------------------------------------------------------------- shared constants and maths (page + workers)
const CS = 32, CH = 192, SEA = 62, SECT = 32, NSEC = CH / SECT;           // chunk width, world height, sea level, section size
const LAYER = CS * CS, CVOL = LAYER * CH;                                 // index = x + z*32 + y*1024
const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const ckey = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
const fmod = (a, n) => ((a % n) + n) % n;
function hash3(x, y, z) {                                                  // integer hash -> uint32
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); return (h ^ (h >>> 14)) >>> 0;
}
const rnd3 = (x, y, z) => hash3(x, y, z) / 4294967296;
function RNG(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function strSeed(s) { s = String(s); if (/^-?\d+$/.test(s)) return (+s | 0) >>> 0; let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

class Noise {                                                              // gradient noise, 2D and 3D, about -1..1
  constructor(seed) {
    const r = RNG(seed), p = new Uint8Array(256); for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = p[i]; p[i] = p[j]; p[j] = t; }
    this.p = new Uint8Array(512); for (let i = 0; i < 512; i++) this.p[i] = p[i & 255];
    this.gx = new Float32Array(256); this.gy = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const a = r() * 6.2831853; this.gx[i] = Math.cos(a); this.gy[i] = Math.sin(a); }
  }
  n2(x, y) {
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, p = this.p, gx = this.gx, gy = this.gy;
    const a = p[X & 255] + (Y & 255), b = p[(X + 1) & 255] + (Y & 255);
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const h00 = p[a & 511], h10 = p[b & 511], h01 = p[(a + 1) & 511], h11 = p[(b + 1) & 511];
    const n00 = gx[h00] * fx + gy[h00] * fy, n10 = gx[h10] * (fx - 1) + gy[h10] * fy;
    const n01 = gx[h01] * fx + gy[h01] * (fy - 1), n11 = gx[h11] * (fx - 1) + gy[h11] * (fy - 1);
    const q = n00 + u * (n10 - n00); return (q + v * (n01 + u * (n11 - n01) - q)) * 1.5;
  }
  n3(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z; const p = this.p, xi = X & 255, yi = Y & 255, zi = Z & 255;
    const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
    const A = p[xi] + yi, AA = p[A & 511] + zi, AB = p[(A + 1) & 511] + zi, B = p[xi + 1] + yi, BA = p[B & 511] + zi, BB = p[(B + 1) & 511] + zi;
    const g = (h, x, y, z) => { h &= 15; const a = h < 8 ? x : y, b = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -a : a) + ((h & 2) ? -b : b); };
    const l = (t, a, b) => a + t * (b - a);
    return l(w, l(v, l(u, g(p[AA & 511], x, y, z), g(p[BA & 511], x - 1, y, z)), l(u, g(p[AB & 511], x, y - 1, z), g(p[BB & 511], x - 1, y - 1, z))),
      l(v, l(u, g(p[(AA + 1) & 511], x, y, z - 1), g(p[(BA + 1) & 511], x - 1, y, z - 1)), l(u, g(p[(AB + 1) & 511], x, y - 1, z - 1), g(p[(BB + 1) & 511], x - 1, y - 1, z - 1))));
  }
  f2(x, y, o) { let s = 0, a = 1, t = 0; for (let i = 0; i < o; i++) { s += a * this.n2(x, y); t += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; } return s / t; }
  ridge(x, y, o) { let s = 0, a = 1, t = 0, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(this.n2(x, y)) * 1.25; n = n < 0 ? 0 : n * n; s += a * n * w; t += a; w = clamp(n * 1.6, 0, 1); a *= .5; x = x * 2.07 + 31.4; y = y * 2.07 + 11.9; } return s / t; }
}
