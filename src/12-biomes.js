// ---------------------------------------------------------------- world generation: pure functions of (seed, position). Runs in workers.
const BIOMES = [
  ['Open Ocean', '#2f6fae'], ['Shoreline', '#e6d5a0'], ['Longmeadow', '#8fc250'], ['Greenwood', '#4f8f3a'], ['Pinehold', '#3f7358'], ['Frostspire', '#dcecf7'], ['Goldwaste Dunes', '#e8c777'], ['Rust Canyons', '#c4693a'], ['Mirefen', '#5a6b3a'],
  ['Verdant Deep', '#2f8f33'], ['Blossom Vale', '#f0a3c0'], ['Amberwood', '#d98a2e'], ['Stormcrown Peaks', '#9aa3ad'], ['Cinderlands', '#4a3d3f'], ['Sunreach', '#c2a94e'], ['Snowy Pinehold', '#b7d2d0'],
  ['Crystal Hollows', '#9b5cf0'], ['Glowcap Grotto', '#2fc6b8'], ['Magma Depths', '#ff6a2a'], ['Sky Isles', '#a9e0ff'], ['Deep Caves', '#6b7280']];
const BI = { OCEAN: 0, BEACH: 1, MEADOW: 2, WOOD: 3, PINE: 4, FROST: 5, DESERT: 6, CANYON: 7, SWAMP: 8, JUNGLE: 9, BLOSSOM: 10, AMBER: 11, PEAK: 12, ASH: 13, SAVANNA: 14, SNOWPINE: 15 };
