import { PlanetData } from './planet';
import { Reading } from './readings';

export interface DiscoveryCtx {
  /** Total readings collected on this planet so far (including the current one). */
  readingsCount: number;
}

export interface DiscoveryDef {
  id: number; // 0..4, also the bitmask bit position
  icon: string; // Font Awesome class
  name: (p: PlanetData) => string;
  desc: (p: PlanetData) => string;
  test: (reading: Reading, planet: PlanetData, ctx: DiscoveryCtx) => boolean;
}

export const DISCOVERY_DEFS: DiscoveryDef[] = [
  {
    id: 0,
    icon: 'fa-satellite-dish',
    name: () => 'Atmospheric Baseline',
    desc: () => 'The first probe returned a clean, stable atmospheric profile.',
    test: (_r, _p, ctx) => ctx.readingsCount >= 1
  },
  {
    id: 1,
    icon: 'fa-cloud-bolt',
    name: () => 'Active Phenomenon',
    desc: () => 'A live weather event was sampled mid-cycle.',
    test: (r) => r.weatherActive && r.weatherType !== 'clear'
  },
  {
    id: 2,
    icon: 'fa-mountain',
    name: () => 'Highland Survey',
    desc: () => 'A probe touched the planet\u2019s upper ridges.',
    test: (r, p) => r.elevation >= p.highThreshold
  },
  {
    id: 3,
    icon: 'fa-water',
    name: () => 'Basin Descent',
    desc: () => 'A probe reached a low basin or open sea.',
    test: (r, p) => r.elevation <= p.lowThreshold
  },
  {
    id: 4,
    icon: 'fa-star',
    name: (p) => p.signature.name,
    desc: (p) => p.signature.desc,
    test: (_r, _p, ctx) => ctx.readingsCount >= 4
  }
];

export const TOTAL_DISCOVERIES = DISCOVERY_DEFS.length;

export interface EvaluationResult {
  mask: number;
  newlyUnlocked: DiscoveryDef[];
}

/** Evaluate all discovery tests and report which ones are newly unlocked. */
export function evaluateDiscoveries(
  currentMask: number,
  reading: Reading,
  planet: PlanetData,
  ctx: DiscoveryCtx
): EvaluationResult {
  let mask = currentMask;
  const newlyUnlocked: DiscoveryDef[] = [];
  for (const d of DISCOVERY_DEFS) {
    const bit = 1 << d.id;
    if ((mask & bit) === 0 && d.test(reading, planet, ctx)) {
      mask |= bit;
      newlyUnlocked.push(d);
    }
  }
  return { mask, newlyUnlocked };
}

export function isUnlocked(mask: number, id: number): boolean {
  return (mask & (1 << id)) !== 0;
}

export function countUnlocked(mask: number): number {
  let n = 0;
  let m = mask;
  while (m) {
    n += m & 1;
    m >>>= 1;
  }
  return n;
}
