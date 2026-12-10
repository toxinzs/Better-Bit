// The game's one source of randomness.
//
// Every gameplay roll goes through `random()` instead of Math.random(), so a
// life can be replayed exactly from a seed (tests, bug reports, golden runs).
// Unseeded - the normal case in the app - it is plain Math.random(), so play
// feels exactly as before. Cosmetic-only randomness (confetti, idle animation,
// the start screen's look roller) stays on Math.random on purpose: it must not
// advance the game's sequence.

let state: number | null = null;
const CLOCK_START = 1_700_000_000_000;
let clock = CLOCK_START;

// mulberry32: tiny, fast, good enough statistically for a life sim.
function next(): number {
  state = (state! + 0x6d2b79f5) | 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function random(): number {
  return state === null ? Math.random() : next();
}

/** Start a repeatable sequence. Pass null to go back to real randomness. */
export function seedRandom(seed: number | null): void {
  state = seed === null ? null : seed | 0;
  clock = CLOCK_START;
}

export function isSeeded(): boolean {
  return state !== null;
}

/** Run `fn` with a fixed seed, then put the previous sequence back. */
export function withSeed<T>(seed: number, fn: () => T): T {
  const prev = state;
  state = seed | 0;
  try {
    return fn();
  } finally {
    state = prev;
  }
}

/**
 * Date.now() for ids and timestamps that live inside the game. Under a seed it
 * is a counter that only moves forward, so a replayed life produces the same
 * ids and the same ordering every time.
 */
export function nowMs(): number {
  if (state === null) return Date.now();
  clock += 1000;
  return clock;
}
