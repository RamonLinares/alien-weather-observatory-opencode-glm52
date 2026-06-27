import { CLIMATES, ClimateDef, Palette, WeatherType } from './climates';
import { mulberry32, randRange, randPick, toUint32 } from './prng';
import { planetName } from './names';
import { fbm3, makeNoise3D, Noise3D, warpedFbm } from './noise';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlanetTerrain {
  seaLevel: number;
  amplitude: number;
  frequency: number;
  ridge: boolean;
  octaves: number;
}

export interface PlanetWeather {
  /** Precipitation / particulate phenomenon. */
  type: WeatherType;
  /** True when the planet sports a persistent aurora. */
  hasAurora: boolean;
  /** Length of one calm <-> active cycle in seconds. */
  cycleSec: number;
  /** Fraction of the cycle during which weather is active. */
  activeFraction: number;
}

export interface ReadingRanges {
  temp: [number, number];
  pressure: [number, number];
  humidity: [number, number];
  wind: [number, number];
  visibility: [number, number];
}

export interface PlanetData {
  seed: number;
  climateId: string;
  climate: ClimateDef;
  name: string;
  designation: string;
  palette: Palette;
  /** Per-planet palette hue rotation applied in the shader (-1..1). */
  hueShift: number;
  sky: { top: string; bottom: string; nebula: string };
  terrain: PlanetTerrain;
  weather: PlanetWeather;
  atmosphereIntensity: number;
  rotationSpeed: number;
  axialTilt: number;
  readingRanges: ReadingRanges;
  gases: string[];
  signature: { name: string; desc: string };
  /** Elevation above which a reading counts as "highland". */
  highThreshold: number;
  /** Elevation below which a reading counts as "lowland / basin". */
  lowThreshold: number;
  noiseSeedE: number;
  noiseSeedW: number;
  noiseSeedM: number;
}

/** Deterministically select a climate index for a given seed. */
export function climateIdForSeed(seed: number): string {
  const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  return CLIMATES[Math.floor(rng() * CLIMATES.length) % CLIMATES.length].id;
}

/** Build the full planet description from a single 32-bit seed. */
export function generatePlanet(seed: number): PlanetData {
  const s = toUint32(seed);
  const climateId = climateIdForSeed(s);
  const climate = CLIMATES.find((c) => c.id === climateId)!;
  const rng = mulberry32((s ^ 0x27d4eb2f) >>> 0);

  const seaLevel = randRange(rng, climate.terrain.seaLevel[0], climate.terrain.seaLevel[1]);
  const amplitude = randRange(rng, climate.terrain.amplitude[0], climate.terrain.amplitude[1]);
  const frequency = randRange(rng, climate.terrain.frequency[0], climate.terrain.frequency[1]);

  const precipTypes = climate.weather.types.filter((t) => t !== 'clear' && t !== 'aurora');
  const precip: WeatherType = precipTypes.length ? randPick(rng, precipTypes) : 'clear';
  const hasAurora = climate.weather.types.includes('aurora');
  const cycleSec = randRange(rng, climate.weather.cycleSec[0], climate.weather.cycleSec[1]);
  const activeFraction = randRange(rng, climate.weather.activeFraction[0], climate.weather.activeFraction[1]);

  const highThreshold = Math.min(0.93, seaLevel + (1 - seaLevel) * 0.6);
  const lowThreshold = seaLevel > 0.1 ? seaLevel * 0.5 : 0.18;

  // A shuffled subset of the climate's gases for this planet's readings.
  const gases = [...climate.readings.gases];
  for (let i = gases.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [gases[i], gases[j]] = [gases[j], gases[i]];
  }

  const { name, designation } = planetName(s);

  return {
    seed: s,
    climateId,
    climate,
    name,
    designation,
    palette: climate.palette,
    hueShift: randRange(rng, -0.06, 0.06),
    sky: { top: climate.skyTop, bottom: climate.skyBottom, nebula: climate.nebula },
    terrain: {
      seaLevel,
      amplitude,
      frequency,
      ridge: climate.terrain.ridge,
      octaves: climate.terrain.octaves
    },
    weather: { type: precip, hasAurora, cycleSec, activeFraction },
    atmosphereIntensity: randRange(rng, climate.atmosphereIntensity[0], climate.atmosphereIntensity[1]),
    rotationSpeed: randRange(rng, 0.025, 0.06),
    axialTilt: randRange(rng, -0.32, 0.32),
    readingRanges: climate.readings,
    gases: gases.slice(0, 4),
    signature: climate.signature,
    highThreshold,
    lowThreshold,
    noiseSeedE: (s * 2654435761) >>> 0,
    noiseSeedW: (s * 40503 + 0x6a09e667) >>> 0,
    noiseSeedM: (s * 2246822519 + 0xbb67ae85) >>> 0
  };
}

export interface PlanetSamplers {
  /** Terrain elevation in [0, 1] for a unit direction on the sphere. */
  elevation: (dir: Vec3) => number;
  /** Moisture in [0, 1] for a unit direction on the sphere. */
  moisture: (dir: Vec3) => number;
}

/** Create reusable noise samplers for a planet (shared by the mesh and readings). */
export function createSamplers(planet: PlanetData): PlanetSamplers {
  const eNoise = makeNoise3D(planet.noiseSeedE);
  const wNoise = makeNoise3D(planet.noiseSeedW);
  const mNoise = makeNoise3D(planet.noiseSeedM);
  const { frequency, octaves, ridge } = planet.terrain;

  const elevation = (dir: Vec3): number => {
    const n = warpedFbm(eNoise, wNoise, dir.x * frequency, dir.y * frequency, dir.z * frequency, {
      octaves,
      persistence: 0.5,
      lacunarity: 2.0,
      frequency: 1,
      ridge
    });
    // n ~ [-1, 1] -> [0, 1], with a gentle contrast stretch for richer relief.
    let v = n * 0.5 + 0.5;
    v = Math.max(0, Math.min(1, v));
    v = Math.max(0, Math.min(1, (v - 0.5) * 1.35 + 0.5));
    return v;
  };

  const moisture = (dir: Vec3): number => {
    const n = fbm3(mNoise, dir.x * frequency * 1.7, dir.y * frequency * 1.7, dir.z * frequency * 1.7, {
      octaves: 3,
      persistence: 0.5,
      frequency: 1
    });
    return Math.max(0, Math.min(1, n * 0.5 + 0.5));
  };

  return { elevation, moisture };
}

/** Weather activity at a given absolute time (in seconds). */
export function weatherAt(planet: PlanetData, timeSec: number): { active: boolean; intensity: number } {
  const { cycleSec, activeFraction } = planet.weather;
  const phase = (timeSec % cycleSec) / cycleSec; // 0..1
  if (phase >= activeFraction) {
    // Tail end of the cycle: weather eases out smoothly.
    const tail = (phase - activeFraction) / (1 - activeFraction);
    const intensity = Math.max(0, 1 - tail * 1.6);
    return { active: intensity > 0.12, intensity };
  }
  // Ramp up at the start, plateau through the active window.
  const ramp = Math.min(1, phase / Math.max(0.08, activeFraction * 0.25));
  return { active: true, intensity: ramp };
}

/**
 * Sample the elevation field at many points and set high/low thresholds from
 * its percentiles, so "highland" and "basin" discoveries are always reachable
 * regardless of the climate's elevation distribution. Deterministic per planet.
 */
export function calibrateThresholds(planet: PlanetData, samplers: PlanetSamplers, samples = 4000): void {
  const rng = mulberry32(planet.seed ^ 0x12345678);
  const elevs = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const u = rng();
    const v = rng();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const dir: Vec3 = {
      x: Math.sin(phi) * Math.cos(theta),
      y: Math.cos(phi),
      z: Math.sin(phi) * Math.sin(theta)
    };
    elevs[i] = samplers.elevation(dir);
  }
  elevs.sort((a, b) => a - b);
  const at = (frac: number) => elevs[Math.min(samples - 1, Math.floor(samples * frac))];
  const p18 = at(0.18);
  const p82 = at(0.82);
  const p97 = at(0.97);
  const sl = planet.terrain.seaLevel;

  // Highland must be genuine land (above sea) yet still reachable, so clamp it
  // to the 97th percentile at worst. Basin is underwater when an ocean exists,
  // otherwise it is simply a low region of a dry world.
  let high = Math.max(p82, sl + 0.06);
  if (high > p97) high = p97;
  let low = sl > 0.12 ? Math.min(p18, sl - 0.03) : p18;
  if (low < 0) low = 0;
  if (high <= low + 0.02) high = Math.min(0.99, low + 0.05);

  planet.lowThreshold = low;
  planet.highThreshold = high;
}

/** Generate a planet, build its samplers, and calibrate discovery thresholds. */
export function preparePlanet(seed: number): { planet: PlanetData; samplers: PlanetSamplers } {
  const planet = generatePlanet(seed);
  const samplers = createSamplers(planet);
  calibrateThresholds(planet, samplers);
  return { planet, samplers };
}
