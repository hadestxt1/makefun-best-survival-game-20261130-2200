// Emberfall Hollow — deterministic randomness.
//
// Every random choice in the game flows through the small generators in
// this file, seeded from the ?seed= URL parameter (default 7). Game logic
// never touches Math.random or the wall clock, so a run replays exactly:
// same seed, same world, same wolves, same rain.

/** Turn a short text seed into a 32-bit integer. */
export function hashSeedText(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A fast seeded generator (mulberry32) with handy helpers attached. */
export function makeRng(seedInt) {
  let state = seedInt >>> 0;
  function nextFloat() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    float: nextFloat,
    /** Integer in [lo, hi], both ends included. */
    int(lo, hi) {
      return lo + Math.floor(nextFloat() * (hi - lo + 1));
    },
    /** Float in [lo, hi). */
    range(lo, hi) {
      return lo + nextFloat() * (hi - lo);
    },
    /** True with probability p. */
    chance(p) {
      return nextFloat() < p;
    },
    pick(list) {
      return list[Math.floor(nextFloat() * list.length)];
    },
  };
}

/** A stateless hash of (seed, a, b) -> [0,1). Used for noise lattices. */
export function hash01(seedInt, a, b) {
  let h = seedInt >>> 0;
  h = Math.imul(h ^ (a | 0), 0x9e3779b1);
  h = Math.imul(h ^ (b | 0), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * Smooth value noise over a tile grid: random lattice points every
 * `cell` tiles, bilinearly blended with a smoothstep curve. Returns a
 * function (x, y) -> [0,1).
 */
export function makeValueNoise(seedInt, cell) {
  const smooth = (t) => t * t * (3 - 2 * t);
  return function noiseAt(x, y) {
    const gx = Math.floor(x / cell);
    const gy = Math.floor(y / cell);
    const fx = smooth((x - gx * cell) / cell);
    const fy = smooth((y - gy * cell) / cell);
    const v00 = hash01(seedInt, gx, gy);
    const v10 = hash01(seedInt, gx + 1, gy);
    const v01 = hash01(seedInt, gx, gy + 1);
    const v11 = hash01(seedInt, gx + 1, gy + 1);
    const top = v00 + (v10 - v00) * fx;
    const bottom = v01 + (v11 - v01) * fx;
    return top + (bottom - top) * fy;
  };
}

/** Read the world seed from the page URL, with a fixed default. */
export function seedFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('seed');
  if (raw === null || raw === '') return 7;
  const asNumber = Number(raw);
  if (Number.isFinite(asNumber)) return Math.floor(Math.abs(asNumber)) % 1000000;
  return hashSeedText(raw) % 1000000;
}
