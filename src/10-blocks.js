// ---------------------------------------------------------------- blocks, items, recipes (page + workers)
const BL = [];            // block definitions by id
const B = {};             // NAME -> id
// shapes: 0 none, 1 cube, 2 plant cross, 3 torch, 4 slab, 5 stairs, 6 fluid, 7 fence, 8 door, 9 ladder, 10 bed, 11 lantern, 12 chest, 13 pad, 14 cluster, 15 cactus, 16 farmland/path, 17 crop, 18 campfire, 19 waystone, 20 layer
const SH = { NONE: 0, CUBE: 1, CROSS: 2, TORCH: 3, SLAB: 4, STAIR: 5, FLUID: 6, FENCE: 7, DOOR: 8, LADDER: 9, BED: 10, LANTERN: 11, CHEST: 12, PAD: 13, CLUSTER: 14, CACTUS: 15, LOW: 16, CROP: 17, FIRE: 18, WAY: 19, LAYER: 20 };
const TEXN = [];          // texture names in layer order
const tid = n => { let i = TEXN.indexOf(n); if (i < 0) { i = TEXN.length; TEXN.push(n); } return i; };
function blk(name, label, o = {}) {
  const id = BL.length, d = Object.assign({ id, name, label, shape: SH.CUBE, solid: true, opaque: true, hard: 1, tool: null, tier: 0, drop: undefined, snd: 'stone', light: null, tint: 0, mat: 0, tex: null, cat: 'Natural', leaf: false, hidden: false }, o);
  if (d.shape !== SH.CUBE && o.opaque === undefined) d.opaque = false;
  if (d.tex == null) d.tex = name.toLowerCase();
  if (typeof d.tex === 'string') d.tex = [d.tex, d.tex, d.tex];            // [top, bottom, side]
  d.t = d.name === 'AIR' ? [0, 0, 0] : d.tex.map(tid);
  BL.push(d); B[name] = id; return id;
}
// mat: 0 plain, 1 grass-like (subsurface), 2 leaves, 3 metal, 4 emissive pulse, 5 snow sparkle, 6 glass, 7 lava, 8 wood
const S = SH;
blk('AIR', 'Air', { shape: 0, solid: false, opaque: false, hidden: true });
blk('STONE', 'Stone', { hard: 1.6, tool: 'pick', tier: 1, drop: 'COBBLE' });
blk('GRASS', 'Grassy loam', { tex: ['grass_top', 'dirt', 'grass_side'], tint: 1, mat: 1, hard: .6, tool: 'shovel', drop: 'DIRT', snd: 'grass' });
blk('DIRT', 'Loam', { hard: .5, tool: 'shovel', snd: 'dirt' });
blk('FOREST', 'Forest floor', { tex: ['forest_top', 'dirt', 'forest_side'], hard: .6, tool: 'shovel', drop: 'DIRT', snd: 'grass' });
blk('SAND', 'Sand', { hard: .5, tool: 'shovel', snd: 'sand', fall: true });
blk('REDSAND', 'Rust sand', { hard: .5, tool: 'shovel', snd: 'sand', fall: true });
blk('GRAVEL', 'Gravel', { hard: .6, tool: 'shovel', snd: 'gravel', fall: true });
blk('BEDROCK', 'Rootstone', { hard: Infinity, hidden: true });
blk('WATER', 'Water', { shape: S.FLUID, solid: false, opaque: false, hard: Infinity, tex: 'ice', hidden: true, fluid: 8, snd: 'water' });
for (let i = 7; i > 0; i--) blk('WATER' + i, 'Water', { shape: S.FLUID, solid: false, opaque: false, hard: Infinity, tex: 'ice', hidden: true, fluid: i, snd: 'water' });
blk('LAVA', 'Lava', { shape: S.FLUID, solid: false, opaque: false, hard: Infinity, hidden: true, fluid: 8, lava: true, light: [15, 9, 4], mat: 7, snd: 'lava' });
for (let i = 3; i > 0; i--) blk('LAVA' + i, 'Lava', { shape: S.FLUID, solid: false, opaque: false, hard: Infinity, tex: 'lava', hidden: true, fluid: i * 2 + 1, lava: true, light: [15, 9, 4], mat: 7, snd: 'lava' });
blk('SNOW', 'Snow block', { mat: 5, hard: .3, tool: 'shovel', snd: 'snow' });
blk('SNOWGRASS', 'Snowy loam', { tex: ['snow', 'dirt', 'snow_side'], mat: 5, hard: .6, tool: 'shovel', drop: 'DIRT', snd: 'snow' });
blk('ICE', 'Ice', { opaque: false, mat: 6, hard: .5, tool: 'pick', snd: 'glass', drop: null, alpha: true });
blk('BLUEICE', 'Glacier ice', { hard: 1, tool: 'pick', snd: 'glass' });
blk('SANDSTONE', 'Sandstone', { tex: ['sandstone_top', 'sandstone_top', 'sandstone'], hard: 1, tool: 'pick', tier: 1 });
blk('CARVEDSAND', 'Carved sandstone', { tex: ['sandstone_top', 'sandstone_top', 'carvedsand'], hard: 1, tool: 'pick', tier: 1, cat: 'Building' });
blk('REDROCK', 'Rust rock', { tex: ['redrock_top', 'redrock_top', 'redrock'], hard: 1, tool: 'pick', tier: 1 });
blk('CLAYRED', 'Red clay', { hard: 1, tool: 'pick' });
blk('CLAYORANGE', 'Orange clay', { hard: 1, tool: 'pick' });
blk('CLAYCREAM', 'Cream clay', { hard: 1, tool: 'pick' });
blk('CLAYPLUM', 'Plum clay', { hard: 1, tool: 'pick' });
blk('CLAY', 'Wet clay', { hard: .6, tool: 'shovel', snd: 'dirt' });
blk('MUD', 'Mud', { hard: .5, tool: 'shovel', snd: 'dirt' });
blk('MOSS', 'Moss', { mat: 1, hard: .3, snd: 'grass' });
blk('BASALT', 'Basalt', { tex: ['basalt_top', 'basalt_top', 'basalt'], hard: 1.8, tool: 'pick', tier: 1 });
blk('ASH', 'Ash', { hard: .5, tool: 'shovel', snd: 'sand' });
blk('CINDER', 'Cinder rock', { hard: 1.4, tool: 'pick', tier: 1, light: [5, 2, 0] });
blk('NIGHTGLASS', 'Nightglass', { hard: 12, tool: 'pick', tier: 4 });
blk('DEEPROCK', 'Deeprock', { hard: 2.4, tool: 'pick', tier: 1 });
blk('MARBLE', 'Marble', { hard: 1.6, tool: 'pick', tier: 1 });
blk('GRANITE', 'Rose granite', { hard: 1.6, tool: 'pick', tier: 1 });
blk('COALORE', 'Coal seam', { hard: 2, tool: 'pick', tier: 1, drop: 'coal', xp: 1 });
blk('COPPERORE', 'Copper ore', { hard: 2.2, tool: 'pick', tier: 1, drop: 'rawcopper' });
blk('IRONORE', 'Iron ore', { hard: 2.6, tool: 'pick', tier: 2, drop: 'rawiron' });
blk('GOLDORE', 'Gold ore', { hard: 2.6, tool: 'pick', tier: 3, drop: 'rawgold' });
blk('LUMENORE', 'Lumenite ore', { hard: 3, tool: 'pick', tier: 3, drop: 'lumenite', light: [1, 5, 9] });
blk('STARORE', 'Starsteel ore', { hard: 4.5, tool: 'pick', tier: 4, drop: 'starshard', light: [5, 2, 7] });
blk('CRYSTAL', 'Violet crystal', { hard: 1.6, tool: 'pick', tier: 1, light: [8, 3, 12], snd: 'glass' });
blk('CLUSTER', 'Crystal cluster', { shape: S.CLUSTER, tex: 'crystal', solid: false, hard: .6, light: [7, 3, 11], snd: 'glass', drop: 'crystalshard' });
const WOODS = ['OAK', 'BIRCH', 'PINE', 'MAPLE', 'BLOSSOM', 'JUNGLE'], WLAB = ['Oak', 'Birch', 'Pine', 'Maple', 'Blossom', 'Junglewood'];
WOODS.forEach((w, i) => blk(w + 'LOG', WLAB[i] + ' log', { tex: ['logtop_' + w.toLowerCase(), 'logtop_' + w.toLowerCase(), 'log_' + w.toLowerCase()], mat: 8, hard: 1.4, tool: 'axe', snd: 'wood', fuel: 6, log: true }));
WOODS.forEach((w, i) => blk(w + 'LEAF', WLAB[i] + ' leaves', { tex: 'leaf_' + ['oak', 'birch', 'pine', 'maple', 'blossom', 'jungle'][i], opaque: false, tint: [2, 3, 4, 5, 6, 7][i], mat: 2, leaf: true, hard: .25, tool: 'shears', snd: 'grass', drop: null }));
const PLK = ['OAK', 'BIRCH', 'PINE', 'BLOSSOM'], PLKL = ['Oak', 'Birch', 'Pine', 'Blossom'];
PLK.forEach((w, i) => blk(w + 'PLANK', PLKL[i] + ' planks', { tex: 'plank_' + w.toLowerCase(), mat: 8, hard: 1.2, tool: 'axe', snd: 'wood', fuel: 3, cat: 'Building' }));
// plants
const plant = (n, l, o = {}) => blk(n, l, Object.assign({ shape: S.CROSS, solid: false, hard: 0, snd: 'grass', mat: 1, cat: 'Plants', replace: true }, o));
plant('TALLGRASS', 'Meadow grass', { tint: 1, drop: null, seeds: true });
plant('FERN', 'Fern', { tint: 1, drop: null });
plant('POPPY', 'Emberpetal', {}); plant('BLUEBELL', 'Skybell'); plant('DAISY', 'Moondaisy'); plant('GOLDCUP', 'Goldcup');
plant('DEADBUSH', 'Dry brush', { drop: 'stick' });
plant('REED', 'Reeds', { replace: false }); plant('BROWNCAP', 'Brown mushroom'); plant('REDCAP', 'Red mushroom');
plant('GLOWCAP', 'Glowcap', { light: [2, 11, 10], mat: 4 });
plant('KELP', 'Kelp', { water: true, drop: null, hidden: true }); plant('SEAGRASS', 'Sea grass', { water: true, drop: null, hidden: true });
plant('CORALPINK', 'Pink coral', { water: true, hidden: true, light: [3, 1, 2] }); plant('CORALGOLD', 'Gold coral', { water: true, hidden: true, light: [3, 2, 0] });
plant('BERRYBUSH', 'Berry bush', { replace: false, drop: 'berries' });
plant('SAPLING', 'Sapling', { tint: 2, replace: false });
blk('LILY', 'Lily pad', { shape: S.PAD, solid: false, hard: 0, snd: 'grass', mat: 1, cat: 'Plants' });
blk('CACTUS', 'Cactus', { shape: S.CACTUS, tex: ['cactus_top', 'cactus_top', 'cactus'], hard: .4, snd: 'grass', mat: 0, cat: 'Plants' });
for (let i = 0; i < 4; i++) blk('WHEAT' + i, 'Wheat', { shape: S.CROP, solid: false, hard: 0, snd: 'grass', mat: 1, hidden: true, drop: i === 3 ? 'wheat' : 'seeds' });
blk('GIANTCAP', 'Giant mushroom cap', { hard: .4, tool: 'axe', snd: 'dirt', light: [2, 8, 8], mat: 4 });
blk('GIANTSTEM', 'Giant mushroom stem', { hard: .4, tool: 'axe', snd: 'dirt' });
// building
const bld = (n, l, o = {}) => blk(n, l, Object.assign({ hard: 1.8, tool: 'pick', tier: 1, cat: 'Building' }, o));
bld('COBBLE', 'Cobblestone'); bld('MOSSCOBBLE', 'Mossy cobblestone'); bld('BRICKSTONE', 'Stone bricks'); bld('CRACKBRICK', 'Cracked stone bricks');
bld('MOSSBRICK', 'Mossy stone bricks'); bld('POLISHED', 'Polished stone'); bld('BRICK', 'Clay bricks'); bld('MARBLEBRICK', 'Marble bricks'); bld('DARKBRICK', 'Nightglass bricks', { hard: 3 });
bld('RUNESTONE', 'Runestone', { light: [2, 9, 11], hard: 3 });
bld('GLASS', 'Glass', { opaque: false, alpha: true, mat: 6, hard: .3, tool: null, tier: 0, snd: 'glass' });
bld('THATCH', 'Thatch', { tool: null, tier: 0, hard: .5, snd: 'grass', fuel: 2 });
bld('PLASTER', 'White plaster', { hard: 1 });
bld('TIMBER', 'Timber frame', { tool: 'axe', tier: 0, snd: 'wood', hard: 1.2, fuel: 3 });
const DYE = [['WHITE', 'White'], ['RED', 'Red'], ['ORANGE', 'Orange'], ['YELLOW', 'Yellow'], ['GREEN', 'Green'], ['BLUE', 'Blue'], ['PURPLE', 'Purple'], ['BLACK', 'Charcoal']];
DYE.forEach(([n, l]) => bld('CLOTH' + n, l + ' cloth', { tex: 'cloth_' + n.toLowerCase(), tool: null, tier: 0, hard: .5, snd: 'cloth' }));
bld('COPPERBLOCK', 'Copper block', { mat: 3, tier: 2, hard: 2.6, snd: 'metal' }); bld('IRONBLOCK', 'Iron block', { mat: 3, tier: 2, hard: 2.6, snd: 'metal' });
bld('GOLDBLOCK', 'Gold block', { mat: 3, tier: 2, hard: 2.6, snd: 'metal' }); bld('STARBLOCK', 'Starsteel block', { mat: 3, tier: 3, hard: 4, snd: 'metal', light: [4, 2, 6] });
bld('LUMENLAMP', 'Lumen lamp', { light: [11, 14, 15], tool: null, tier: 0, hard: .4, snd: 'glass' });
bld('AMBERLAMP', 'Amber lamp', { light: [15, 12, 8], tool: null, tier: 0, hard: .4, snd: 'glass' });
bld('BOOKSHELF', 'Bookshelf', { tex: ['plank_oak', 'plank_oak', 'bookshelf'], tool: 'axe', tier: 0, snd: 'wood', fuel: 4, hard: 1.2 });
bld('HAY', 'Hay bale', { tex: ['hay_top', 'hay_top', 'hay'], tool: null, tier: 0, snd: 'grass', hard: .5 });
// functional
const fn = (n, l, o = {}) => blk(n, l, Object.assign({ cat: 'Utility', hard: 1.2 }, o));
fn('BENCH', 'Crafting bench', { tex: ['bench_top', 'plank_oak', 'bench_side'], tool: 'axe', snd: 'wood', use: 'bench' });
fn('FURNACE', 'Furnace', { tex: ['cobble', 'cobble', 'cobble'], front: 'furnace', tool: 'pick', tier: 1, hard: 2, use: 'furnace' });
fn('FURNACELIT', 'Furnace', { tex: ['cobble', 'cobble', 'cobble'], front: 'furnace_lit', tool: 'pick', tier: 1, hard: 2, use: 'furnace', light: [14, 10, 6], drop: 'FURNACE', hidden: true });
fn('CHEST', 'Chest', { shape: S.CHEST, tex: ['chest_top', 'chest_top', 'chest'], tool: 'axe', snd: 'wood', use: 'chest' });
fn('TORCH', 'Torch', { shape: S.TORCH, solid: false, hard: 0, light: [15, 12, 8], snd: 'wood', cat: 'Utility', att: 0 });
for (let i = 1; i < 5; i++) fn('TORCHW' + i, 'Torch', { shape: S.TORCH, tex: 'torch', solid: false, hard: 0, light: [15, 12, 8], snd: 'wood', att: i, drop: 'TORCH', hidden: true });
fn('LANTERN', 'Lantern', { shape: S.LANTERN, solid: true, hard: .4, light: [15, 12, 8], snd: 'metal' });
fn('LADDER', 'Ladder', { shape: S.LADDER, solid: false, hard: .4, snd: 'wood', dir: 0, climb: true });
for (let i = 1; i < 4; i++) fn('LADDER' + i, 'Ladder', { shape: S.LADDER, tex: 'ladder', solid: false, hard: .4, snd: 'wood', dir: i, climb: true, drop: 'LADDER', hidden: true });
fn('DOOR', 'Door', { shape: S.DOOR, tex: 'door_low', solid: true, snd: 'wood', use: 'door', half: 0, dir: 0, open: 0, hard: .8, tool: 'axe' });
for (let i = 1; i < 16; i++) fn('DOOR' + i, 'Door', { shape: S.DOOR, tex: (i & 8) ? 'door_up' : 'door_low', solid: !(i & 4), snd: 'wood', use: 'door', half: i >> 3, dir: i & 3, open: (i >> 2) & 1, drop: 'DOOR', hidden: true, hard: .8, tool: 'axe' });
for (let i = 0; i < 8; i++) fn(i ? 'BED' + i : 'BED', 'Bed', { shape: S.BED, tex: ['bed_top', 'plank_oak', 'cloth_red'], use: 'bed', dir: i & 3, half: i >> 2, drop: 'BED', hidden: i > 0, snd: 'cloth', hard: .4 });
fn('FARMLAND', 'Tilled loam', { shape: S.LOW, tex: ['farmland', 'dirt', 'dirt'], opaque: false, drop: 'DIRT', hard: .5, tool: 'shovel', snd: 'dirt', hidden: true });
fn('PATH', 'Trodden path', { shape: S.LOW, tex: ['path_top', 'dirt', 'path_side'], opaque: false, drop: 'DIRT', hard: .5, tool: 'shovel', snd: 'gravel' });
fn('CAMPFIRE', 'Campfire', { shape: S.FIRE, tex: 'log_oak', solid: false, light: [15, 11, 7], snd: 'wood', hard: .5, use: 'campfire' });
fn('BLASTKEG', 'Blast keg', { tex: ['keg_top', 'keg_top', 'keg'], snd: 'wood', hard: .2, use: 'keg' });
fn('WAYSTONE', 'Waystone', { shape: S.WAY, tex: 'polished', light: [3, 11, 13], tool: 'pick', tier: 1, hard: 6, use: 'waystone' });
fn('ALTAR', 'Colossus altar', { tex: ['altar_top', 'darkbrick', 'altar'], light: [10, 4, 12], hard: Infinity, use: 'altar', hidden: true });
fn('BOUNCE', 'Springcap', { tex: 'bounce', snd: 'dirt', hard: .3, light: [3, 7, 3] });
blk('SNOWLAYER', 'Snow layer', { shape: S.LAYER, tex: 'snow', solid: false, hard: .1, snd: 'snow', mat: 5, replace: true, drop: null, tool: 'shovel' });
// shaped blocks
const SLABS = [['OAK', 'Oak', 'plank_oak', 'wood'], ['PINE', 'Pine', 'plank_pine', 'wood'], ['STONE', 'Stone', 'polished', 'stone'], ['COBBLE', 'Cobble', 'cobble', 'stone'], ['BRICK', 'Brick', 'brick', 'stone'], ['SAND', 'Sandstone', 'sandstone_top', 'stone'], ['BLOSSOM', 'Blossom', 'plank_blossom', 'wood'], ['MARBLE', 'Marble', 'marblebrick', 'stone']];
for (const [n, l, t, s] of SLABS) bld(n + 'SLAB', l + ' slab', { shape: S.SLAB, tex: t, snd: s, tool: s === 'wood' ? 'axe' : 'pick', tier: s === 'wood' ? 0 : 1, mat: s === 'wood' ? 8 : 0 });
for (const [n, l, t, s] of SLABS) for (let i = 0; i < 4; i++) bld(n + 'STAIR' + (i || ''), l + ' stairs', { shape: S.STAIR, dir: i, tex: t, snd: s, tool: s === 'wood' ? 'axe' : 'pick', tier: s === 'wood' ? 0 : 1, drop: n + 'STAIR', hidden: i > 0, mat: s === 'wood' ? 8 : 0 });
for (const [n, l, t, s] of [['OAK', 'Oak', 'plank_oak', 'wood'], ['PINE', 'Pine', 'plank_pine', 'wood'], ['STONE', 'Stone', 'brickstone', 'stone']]) bld(n + 'FENCE', l + (n === 'STONE' ? ' wall' : ' fence'), { shape: S.FENCE, tex: t, snd: s, tool: s === 'wood' ? 'axe' : 'pick', tier: 0 });
// Upside-down stairs. A saved world holds block numbers, so new blocks only ever go here, after the last one.
for (const [n, l, t, s] of SLABS) for (let i = 0; i < 4; i++) { const k = n + 'STAIR' + (i || ''); BL[B[k]].flip = bld(n + 'STAIRU' + (i || ''), l + ' stairs', { shape: S.STAIR, dir: i, up: 1, tex: t, snd: s, tool: s === 'wood' ? 'axe' : 'pick', tier: s === 'wood' ? 0 : 1, drop: n + 'STAIR', hidden: true, mat: s === 'wood' ? 8 : 0 }); }
// Slabs in the top half of a block, after the stairs for the same reason.
for (const [n, l, t, s] of SLABS) BL[B[n + 'SLAB']].flip = bld(n + 'SLABU', l + ' slab', { shape: S.SLAB, up: 1, tex: t, snd: s, tool: s === 'wood' ? 'axe' : 'pick', tier: s === 'wood' ? 0 : 1, drop: n + 'SLAB', hidden: true, mat: s === 'wood' ? 8 : 0 });

for (const d of BL) { if (d.front) d.ft = tid(d.front); if (d.drop === undefined) d.drop = d.name; }
const N_BLOCKS = BL.length;
const OPAQUE = new Uint8Array(256), SOLID = new Uint8Array(256), SHAPE = new Uint8Array(256), ATTEN = new Uint8Array(256), FLUID = new Uint8Array(256), LAVAQ = new Uint8Array(256), EMIT = new Uint16Array(256), WATERQ = new Uint8Array(256);
for (const d of BL) {
  const i = d.id; OPAQUE[i] = d.opaque ? 1 : 0; SOLID[i] = d.solid ? 1 : 0; SHAPE[i] = d.shape; FLUID[i] = d.fluid || 0; LAVAQ[i] = d.lava ? 1 : 0;
  WATERQ[i] = (d.fluid && !d.lava) || d.water ? 1 : 0;
  ATTEN[i] = d.opaque ? 15 : d.leaf ? 2 : WATERQ[i] ? 2 : d.lava ? 3 : 1;
  if (d.light) EMIT[i] = d.light[0] << 8 | d.light[1] << 4 | d.light[2];
}
// Stairs that meet at a corner join up. The shape comes from the stairs next to it, so it is never saved, and drawing, bumping into it and pointing at it all use the same boxes.
// The step fills some of the four quarters of the block: bit x + 2z. HALFQ: the two quarters on the high side, by direction. at(k): the block next to it in direction k.
const HALFQ = [10, 12, 5, 3];
function stairQuarters(id, at) {
  const d = BL[id], f = d.dir, way = k => { const i = at(k); return SHAPE[i] === SH.STAIR && !BL[i].up === !d.up ? BL[i].dir : -1; }, m = HALFQ[f], a = way(f), b = way(f + 2 & 3);
  if (a >= 0 && (a ^ f) & 1 && way(a + 2 & 3) !== f) return m & HALFQ[a];      // behind the high side: an outer corner, one quarter left
  if (b >= 0 && (b ^ f) & 1 && way(b) !== f) return m | HALFQ[b];              // in front of the low side: an inner corner, one quarter more
  return m;
}
function stairBoxes(id, at) {                                                 // in half blocks
  const d = BL[id], y = d.up ? 0 : 1, q = stairQuarters(id, at), r = [[0, 1 - y, 0, 2, 2 - y, 2]], h = HALFQ[d.dir], add = m => { let x0 = 2, z0 = 2, x1 = 0, z1 = 0; for (let i = 0; i < 4; i++) if (m >> i & 1) { x0 = Math.min(x0, i & 1); x1 = Math.max(x1, (i & 1) + 1); z0 = Math.min(z0, i >> 1); z1 = Math.max(z1, (i >> 1) + 1); } r.push([x0, y, z0, x1, y + 1, z1]); };
  add(q & h); if (q & ~h) add(q & ~h); r.q = q; return r;
}
const isSource = id => id === B.WATER || id === B.LAVA;

// ---------------------------------------------------------------- items. An item key is a block NAME or one of these.
const ITEMS = {};
const item = (k, label, o = {}) => { ITEMS[k] = Object.assign({ k, label, max: 64, cat: 'Materials' }, o); };
for (const d of BL) if (d.id) item(d.name, d.label, { block: d.id, cat: d.cat, hidden: d.hidden, fuel: d.fuel });
item('stick', 'Stick', { fuel: 1, icon: 'stick' });
item('coal', 'Coal', { fuel: 16, icon: 'lump', col: '#23242b' }); item('charcoal', 'Charcoal', { fuel: 16, icon: 'lump', col: '#3a2f2a' });
item('rawcopper', 'Raw copper', { icon: 'lump', col: '#c8693c' }); item('rawiron', 'Raw iron', { icon: 'lump', col: '#c9a489' }); item('rawgold', 'Raw gold', { icon: 'lump', col: '#efb732' });
item('copper', 'Copper ingot', { icon: 'ingot', col: '#d97a48' }); item('iron', 'Iron ingot', { icon: 'ingot', col: '#d4d8df' }); item('gold', 'Gold ingot', { icon: 'ingot', col: '#ffc93f' });
item('lumenite', 'Lumenite', { icon: 'gem', col: '#4fd8ff', glow: 1 }); item('starshard', 'Star shard', { icon: 'gem', col: '#c88cff', glow: 1 }); item('starsteel', 'Starsteel ingot', { icon: 'ingot', col: '#8f7bd6', glow: .35 });
item('crystalshard', 'Crystal shard', { icon: 'gem', col: '#a25cff', glow: 1 }); item('brickitem', 'Clay brick', { icon: 'ingot', col: '#b4583c' });
item('seeds', 'Wheat seeds', { icon: 'seeds', col: '#a9b04a', plant: 'WHEAT0' }); item('wheat', 'Wheat', { icon: 'wheat' }); item('fiber', 'Plant fiber', { icon: 'fiber', col: '#8fb35a' });
item('hide', 'Hide', { icon: 'hide', col: '#a56b3f' }); item('wool', 'Tuft of wool', { icon: 'tuft', col: '#f1ede2' }); item('feather', 'Feather', { icon: 'feather', col: '#e8f2ff' });
item('gloom', 'Gloom essence', { icon: 'orb', col: '#5b3bd1', glow: .6 }); item('emberheart', 'Ember heart', { icon: 'orb', col: '#ff7a2c', glow: 1 }); item('colossuscore', 'Colossus core', { icon: 'orb', col: '#ffe08a', glow: 1, max: 4 });
item('coin', 'Wayfolk coin', { icon: 'coin', col: '#f2c14e' });
const food = (k, l, f, h, o) => item(k, l, Object.assign({ food: f, heal: h, cat: 'Food' }, o));
food('apple', 'Apple', 4, 0, { icon: 'apple', col: '#d8322f' }); food('berries', 'Berries', 3, 0, { icon: 'berries', col: '#b3264d', plant: 'BERRYBUSH' }); food('bread', 'Bread', 6, 0, { icon: 'bread', col: '#c98a45' });
food('meat', 'Raw meat', 2, 0, { icon: 'meat', col: '#d1605e' }); food('roast', 'Roast meat', 8, 1, { icon: 'meat', col: '#8b4a26' }); food('fish', 'Raw fish', 2, 0, { icon: 'fish', col: '#6fa7c9' }); food('grilledfish', 'Grilled fish', 7, 1, { icon: 'fish', col: '#b9824d' });
food('stew', 'Mushroom stew', 9, 2, { icon: 'bowl', col: '#a4683d', max: 8 }); food('pie', 'Berry pie', 10, 3, { icon: 'pie', col: '#d79a52', max: 16 }); food('tonic', 'Healing tonic', 0, 10, { icon: 'flask', col: '#ff5c7a', max: 8, glow: .3 });
const TIERS = { wood: { l: 'Wooden', t: 1, sp: 2.2, dmg: 0, dur: 70, col: '#a9794a', mat: 'OAKPLANK' }, stone: { l: 'Stone', t: 2, sp: 4, dmg: 1, dur: 150, col: '#8d929b', mat: 'COBBLE' }, copper: { l: 'Copper', t: 3, sp: 5.4, dmg: 2, dur: 260, col: '#d97a48', mat: 'copper' }, iron: { l: 'Iron', t: 4, sp: 7.2, dmg: 3, dur: 480, col: '#b4bac4', mat: 'iron' }, lumen: { l: 'Lumenite', t: 5, sp: 10, dmg: 4, dur: 1100, col: '#59dcff', mat: 'lumenite', glow: .6 }, star: { l: 'Starsteel', t: 6, sp: 14, dmg: 6, dur: 2600, col: '#b79bff', mat: 'starsteel', glow: .5 } };
const TOOLT = { pick: ['pickaxe', 2], axe: ['axe', 4], shovel: ['shovel', 1], sword: ['sword', 5], hoe: ['hoe', 1] };
for (const [tk, t] of Object.entries(TIERS)) for (const [k, [l, d]] of Object.entries(TOOLT)) item(tk + k, t.l + ' ' + l, { max: 1, cat: 'Tools', tool: k, tier: t.t, speed: t.sp, dmg: d + t.dmg, dur: t.dur, icon: k, col: t.col, glow: t.glow });
item('bow', 'Longbow', { max: 1, cat: 'Tools', tool: 'bow', dur: 320, icon: 'bow', col: '#9a6a3c' }); item('arrow', 'Arrow', { cat: 'Tools', icon: 'arrow', col: '#dfe4ec' });
item('shears', 'Shears', { max: 1, cat: 'Tools', tool: 'shears', dur: 240, icon: 'shears', col: '#dfe4ec', speed: 6, dmg: 1 }); item('glider', 'Glider', { max: 1, cat: 'Tools', icon: 'glider', col: '#e8643c', tool: 'glider' });
item('bucket', 'Bucket', { max: 16, cat: 'Tools', icon: 'bucket', col: '#cfd5de' }); item('waterbucket', 'Water bucket', { max: 1, cat: 'Tools', icon: 'bucket', col: '#cfd5de', fill: '#3f8fe0' }); item('lavabucket', 'Lava bucket', { max: 1, cat: 'Tools', icon: 'bucket', col: '#cfd5de', fill: '#ff7a22', fuel: 100 });
item('fishingrod', 'Fishing rod', { max: 1, cat: 'Tools', icon: 'rod', col: '#9a6a3c', tool: 'rod', dur: 90 });
for (const [k, l, c, a, m] of [['hide', 'Hide', '#a56b3f', 1, 'hide'], ['copper', 'Copper', '#d97a48', 2, 'copper'], ['iron', 'Iron', '#d4d8df', 3, 'iron'], ['star', 'Starsteel', '#a58af0', 5, 'starsteel']]) {
  item(k + 'helm', l + ' helm', { max: 1, cat: 'Tools', armor: a, slot: 0, icon: 'helm', col: c }); item(k + 'chest', l + ' cuirass', { max: 1, cat: 'Tools', armor: a * 2, slot: 1, icon: 'cuirass', col: c }); item(k + 'boots', l + ' boots', { max: 1, cat: 'Tools', armor: a, slot: 2, icon: 'boots', col: c });
}

// ---------------------------------------------------------------- recipes: [output, count, {ingredients}, station]. '#plank', '#log', '#cloth' and '#stone' match any of a kind.
const TAGS = { '#plank': PLK.map(p => p + 'PLANK'), '#log': WOODS.map(w => w + 'LOG'), '#cloth': DYE.map(d => 'CLOTH' + d[0]), '#fuel': ['coal', 'charcoal'], '#flower': ['POPPY', 'BLUEBELL', 'DAISY', 'GOLDCUP'], '#cap': ['BROWNCAP', 'REDCAP'] };
const TAGL = { '#plank': 'Any planks', '#log': 'Any log', '#cloth': 'Any cloth', '#fuel': 'Coal', '#flower': 'Any flower', '#cap': 'Any mushroom' };
const REC = [];
const rec = (out, n, ing, st = 'hand') => REC.push({ out, n, ing, st });
rec('OAKPLANK', 4, { OAKLOG: 1 }); rec('OAKPLANK', 4, { MAPLELOG: 1 }); rec('OAKPLANK', 4, { JUNGLELOG: 1 }); rec('BIRCHPLANK', 4, { BIRCHLOG: 1 }); rec('PINEPLANK', 4, { PINELOG: 1 }); rec('BLOSSOMPLANK', 4, { BLOSSOMLOG: 1 });
rec('stick', 4, { '#plank': 2 }); rec('BENCH', 1, { '#plank': 4 }); rec('TORCH', 4, { stick: 1, '#fuel': 1 }); rec('TORCH', 2, { stick: 1, fiber: 2 }); rec('CAMPFIRE', 1, { stick: 4, '#log': 2 }); rec('CLOTHWHITE', 1, { wool: 2 }); rec('CLOTHWHITE', 1, { fiber: 6 });
rec('FURNACE', 1, { COBBLE: 8 }, 'bench'); rec('CHEST', 1, { '#plank': 8 }, 'bench'); rec('LADDER', 4, { stick: 7 }, 'bench'); rec('DOOR', 2, { '#plank': 6 }, 'bench'); rec('BED', 1, { '#cloth': 3, '#plank': 3 }, 'bench'); rec('LANTERN', 1, { iron: 1, TORCH: 1 }, 'bench'); rec('LANTERN', 2, { copper: 2, TORCH: 2 }, 'bench');
rec('BOOKSHELF', 1, { '#plank': 6, hide: 3 }, 'bench'); rec('BLASTKEG', 1, { '#plank': 4, gloom: 2, '#fuel': 4 }, 'bench'); rec('LUMENLAMP', 2, { lumenite: 1, GLASS: 2 }, 'bench'); rec('AMBERLAMP', 2, { gold: 1, GLASS: 2, TORCH: 1 }, 'bench'); rec('WAYSTONE', 1, { POLISHED: 6, lumenite: 2, crystalshard: 4 }, 'bench'); rec('BOUNCE', 2, { GLOWCAP: 3, MOSS: 1 }, 'bench');
for (const [tk, t] of Object.entries(TIERS)) { const m = tk === 'wood' ? '#plank' : t.mat; const st = 'bench'; rec(tk + 'pick', 1, { [m]: 3, stick: 2 }, st); rec(tk + 'axe', 1, { [m]: 3, stick: 2 }, st); rec(tk + 'shovel', 1, { [m]: 1, stick: 2 }, st); rec(tk + 'sword', 1, { [m]: 2, stick: 1 }, st); rec(tk + 'hoe', 1, { [m]: 2, stick: 2 }, st); }
rec('bow', 1, { stick: 3, fiber: 4 }, 'bench'); rec('arrow', 6, { stick: 1, COBBLE: 1, feather: 1 }, 'bench'); rec('arrow', 4, { stick: 2, COBBLE: 1 }, 'bench'); rec('shears', 1, { iron: 2 }, 'bench'); rec('bucket', 1, { iron: 3 }, 'bench'); rec('bucket', 1, { copper: 4 }, 'bench'); rec('fishingrod', 1, { stick: 3, fiber: 3 }, 'bench'); rec('glider', 1, { stick: 6, '#cloth': 4, hide: 2 }, 'bench');
for (const [k, m] of [['hide', 'hide'], ['copper', 'copper'], ['iron', 'iron'], ['star', 'starsteel']]) { rec(k + 'helm', 1, { [m]: 4 }, 'bench'); rec(k + 'chest', 1, { [m]: 7 }, 'bench'); rec(k + 'boots', 1, { [m]: 3 }, 'bench'); }
rec('BRICKSTONE', 4, { STONE: 4 }, 'bench'); rec('POLISHED', 4, { COBBLE: 4 }, 'bench'); rec('MOSSCOBBLE', 1, { COBBLE: 1, fiber: 1 }, 'bench'); rec('MOSSBRICK', 1, { BRICKSTONE: 1, fiber: 1 }, 'bench'); rec('BRICK', 1, { brickitem: 4 }, 'bench'); rec('MARBLEBRICK', 4, { MARBLE: 4 }, 'bench'); rec('DARKBRICK', 4, { NIGHTGLASS: 1, DEEPROCK: 3 }, 'bench'); rec('CARVEDSAND', 2, { SANDSTONE: 2 }, 'bench'); rec('SANDSTONE', 1, { SAND: 4 }); rec('THATCH', 2, { wheat: 4 }); rec('THATCH', 2, { REED: 4 }); rec('HAY', 1, { wheat: 9 }); rec('PLASTER', 4, { CLAY: 2, SAND: 2 }, 'bench'); rec('TIMBER', 4, { PLASTER: 2, '#plank': 2 }, 'bench'); rec('RUNESTONE', 1, { BRICKSTONE: 1, crystalshard: 2 }, 'bench');
const SLM = { OAK: '#plank', PINE: 'PINEPLANK', STONE: 'POLISHED', COBBLE: 'COBBLE', BRICK: 'BRICK', SAND: 'SANDSTONE', BLOSSOM: 'BLOSSOMPLANK', MARBLE: 'MARBLEBRICK' };
for (const [n] of SLABS) { rec(n + 'SLAB', 6, { [SLM[n]]: 3 }, 'bench'); rec(n + 'STAIR', 4, { [SLM[n]]: 6 }, 'bench'); }
rec('OAKFENCE', 3, { '#plank': 2, stick: 2 }, 'bench'); rec('PINEFENCE', 3, { PINEPLANK: 2, stick: 2 }, 'bench'); rec('STONEFENCE', 6, { BRICKSTONE: 6 }, 'bench');
for (const [c, f] of [['RED', 'POPPY'], ['BLUE', 'BLUEBELL'], ['YELLOW', 'GOLDCUP'], ['ORANGE', 'berries'], ['GREEN', 'FERN'], ['PURPLE', 'crystalshard'], ['BLACK', 'coal']]) rec('CLOTH' + c, 4, { CLOTHWHITE: 4, [f]: 1 });
rec('COPPERBLOCK', 1, { copper: 9 }, 'bench'); rec('IRONBLOCK', 1, { iron: 9 }, 'bench'); rec('GOLDBLOCK', 1, { gold: 9 }, 'bench'); rec('STARBLOCK', 1, { starsteel: 9 }, 'bench'); rec('starsteel', 1, { starshard: 2, iron: 2, lumenite: 1 }, 'bench'); rec('CRYSTAL', 1, { crystalshard: 4 });
rec('bread', 1, { wheat: 3 }); rec('stew', 1, { '#cap': 3, '#plank': 1 }); rec('pie', 1, { berries: 4, wheat: 3, apple: 1 }, 'bench'); rec('tonic', 1, { GLOWCAP: 1, '#flower': 2, berries: 2, GLASS: 1 }, 'bench');
const SMELT = { rawcopper: 'copper', rawiron: 'iron', rawgold: 'gold', COPPERORE: 'copper', IRONORE: 'iron', GOLDORE: 'gold', SAND: 'GLASS', REDSAND: 'GLASS', COBBLE: 'STONE', CLAY: 'brickitem', meat: 'roast', fish: 'grilledfish', BRICKSTONE: 'CRACKBRICK' };
for (const w of WOODS) SMELT[w + 'LOG'] = 'charcoal';
const matches = (tag, k) => tag === k || (TAGS[tag] && TAGS[tag].includes(k));
const ilabel = k => TAGL[k] || (ITEMS[k] ? ITEMS[k].label : k);

// ---------------------------------------------------------------- loot tables: [item, min, max, chance]
const LOOT = {
  village: [['bread', 2, 5, .8], ['coin', 2, 7, .9], ['apple', 1, 4, .6], ['iron', 1, 3, .4], ['seeds', 2, 6, .5], ['CLOTHRED', 1, 4, .3], ['copper', 1, 4, .4], ['arrow', 4, 10, .3]],
  ruin: [['coal', 2, 7, .7], ['copper', 1, 5, .6], ['iron', 1, 4, .5], ['arrow', 4, 12, .5], ['coin', 3, 9, .5], ['tonic', 1, 1, .25], ['ironsword', 1, 1, .12], ['gold', 1, 3, .3], ['BLASTKEG', 1, 2, .2]],
  desert: [['gold', 2, 7, .8], ['coin', 5, 15, .8], ['lumenite', 1, 3, .4], ['iron', 2, 5, .5], ['tonic', 1, 2, .4], ['AMBERLAMP', 1, 2, .3], ['lumenpick', 1, 1, .1]],
  temple: [['gold', 2, 5, .6], ['lumenite', 1, 4, .5], ['crystalshard', 3, 9, .7], ['tonic', 1, 2, .5], ['RUNESTONE', 1, 3, .4], ['lumensword', 1, 1, .12]],
  dungeon: [['iron', 2, 5, .6], ['gloom', 1, 4, .6], ['coal', 3, 9, .6], ['bread', 1, 3, .5], ['lumenite', 1, 2, .3], ['ironhelm', 1, 1, .15], ['ironchest', 1, 1, .1], ['BLASTKEG', 1, 3, .3]],
  mine: [['coal', 4, 12, .9], ['rawiron', 2, 6, .7], ['rawgold', 1, 4, .4], ['ironpick', 1, 1, .2], ['TORCH', 4, 12, .8], ['lumenite', 1, 2, .3], ['BLASTKEG', 1, 3, .4]],
  wreck: [['coin', 4, 12, .8], ['fish', 1, 4, .5], ['gold', 1, 4, .5], ['fishingrod', 1, 1, .3], ['iron', 1, 4, .5], ['CLOTHBLUE', 1, 4, .4], ['glider', 1, 1, .15]],
  sky: [['glider', 1, 1, .9], ['starshard', 2, 5, .8], ['lumenite', 2, 6, .7], ['tonic', 2, 3, .7], ['gold', 2, 6, .5], ['starsword', 1, 1, .12]],
  frost: [['hidechest', 1, 1, .4], ['roast', 2, 5, .7], ['coal', 3, 8, .7], ['iron', 1, 4, .5], ['lumenite', 1, 3, .4], ['hideboots', 1, 1, .4], ['coin', 2, 8, .5]],
  forge: [['starshard', 2, 5, .7], ['emberheart', 1, 2, .6], ['gold', 3, 8, .6], ['lumenite', 2, 5, .5], ['ironchest', 1, 1, .3], ['starpick', 1, 1, .08]],
};
