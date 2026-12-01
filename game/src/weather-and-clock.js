// Emberfall Hollow — the day/night clock and the weather.
//
// One full cycle is four minutes of play: a short dawn, a long safe day,
// a golden dusk, then a night where the duskfangs hunt. Rain arrives on
// a seeded schedule: it chills the wanderer, slows the wolves, and
// shrinks the campfire's light, so weather is a trade-off, not wallpaper.

import { hash01 } from './seeded-random.js';

/** Simulation ticks per second (the game steps at a fixed 60 Hz). */
export const TICKS_PER_SECOND = 60;
/** Ticks in one full day/night cycle: four minutes. */
export const CYCLE_TICKS = 240 * TICKS_PER_SECOND;

// Cycle fractions where each phase begins.
const DAWN_END = 0.12;
const DAY_END = 0.5;
const DUSK_END = 0.62;

/** Where the clock stands at a tick: day count, phase, light, rain. */
export function clockAt(seed, tick) {
  const day = Math.floor(tick / CYCLE_TICKS) + 1;
  const frac = (tick % CYCLE_TICKS) / CYCLE_TICKS;
  let phase;
  if (frac < DAWN_END) phase = 'dawn';
  else if (frac < DAY_END) phase = 'day';
  else if (frac < DUSK_END) phase = 'dusk';
  else phase = 'night';
  return {
    day,
    frac,
    phase,
    light: lightLevelAt(frac),
    raining: rainAt(seed, day, frac),
    isNight: phase === 'night',
  };
}

/** Daylight strength in [0,1]: 1 at noon, 0.06 in deep night. */
export function lightLevelAt(frac) {
  // Piecewise ramps: dawn climbs, day holds, dusk falls, night rests low.
  if (frac < DAWN_END) return 0.25 + 0.75 * (frac / DAWN_END);
  if (frac < DAY_END) return 1;
  if (frac < DUSK_END) return 1 - 0.78 * ((frac - DAY_END) / (DUSK_END - DAY_END));
  return 0.22 - 0.16 * ((frac - DUSK_END) / (1 - DUSK_END));
}

/**
 * Rain schedule, decided by (seed, day) alone: roughly one day in three
 * gets a shower, and the shower's window is seeded too. With the default
 * seed the second dawn is wet, which the dawn screenshot relies on.
 */
export function rainAt(seed, day, frac) {
  const roll = hash01(seed * 31 + 7, day, 101);
  if (roll > 0.42) return false;
  const start = hash01(seed * 17 + 3, day, 202) * 0.7;
  const length = 0.18 + hash01(seed * 13 + 5, day, 303) * 0.2;
  return frac >= start && frac < start + length;
}

/** A friendly label for the HUD dial. */
export function phaseLabel(phase) {
  if (phase === 'dawn') return 'Dawn';
  if (phase === 'day') return 'Day';
  if (phase === 'dusk') return 'Dusk';
  return 'Night';
}

/** Sun/moon position along its arc, for the HUD dial: 0..1 across. */
export function dialProgress(frac) {
  return frac;
}
