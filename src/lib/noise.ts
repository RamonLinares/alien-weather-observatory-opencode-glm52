import { createNoise3D } from 'simplex-noise';
import { mulberry32 } from './prng';

export type Noise3D = (x: number, y: number, z: number) => number;

/** Build a deterministic 3D simplex noise function from a seed. */
export function makeNoise3D(seed: number): Noise3D {
  return createNoise3D(mulberry32(seed));
}

export interface FbmOpts {
  octaves?: number;
  persistence?: number;
  lacunarity?: number;
  frequency?: number;
  ridge?: boolean;
}

/** Fractal brownian motion over a 3D noise field. Returns roughly [-1, 1]. */
export function fbm3(noise: Noise3D, x: number, y: number, z: number, opts: FbmOpts = {}): number {
  const { octaves = 5, persistence = 0.5, lacunarity = 2.0, frequency = 1.0, ridge = false } = opts;
  let amp = 1;
  let freq = frequency;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    let n = noise(x * freq, y * freq, z * freq);
    if (ridge) n = 1 - Math.abs(n);
    sum += n * amp;
    norm += amp;
    amp *= persistence;
    freq *= lacunarity;
  }
  return norm > 0 ? sum / norm : 0;
}

/**
 * Domain-warped fbm for more organic continent edges.
 * Returns a value in [-1, 1].
 */
export function warpedFbm(
  noise: Noise3D,
  warp: Noise3D,
  x: number,
  y: number,
  z: number,
  opts: FbmOpts = {}
): number {
  const wfreq = (opts.frequency ?? 1) * 0.5;
  const wx = fbm3(warp, x + 5.2, y + 1.3, z + 2.7, { octaves: 2, frequency: wfreq });
  const wy = fbm3(warp, x + 3.1, y + 7.4, z + 1.1, { octaves: 2, frequency: wfreq });
  const wz = fbm3(warp, x + 1.7, y + 2.9, z + 6.3, { octaves: 2, frequency: wfreq });
  return fbm3(noise, x + wx * 1.5, y + wy * 1.5, z + wz * 1.5, opts);
}
