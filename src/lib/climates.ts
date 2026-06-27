// Climate archetypes. Each one drives palette, terrain, sky, weather, and the
// believable ranges used for atmospheric readings. Colours are pastel but kept
// away from anything cartoonish: muted, layered, slightly desaturated.

export type WeatherType = 'clear' | 'rain' | 'snow' | 'dust' | 'ash' | 'aurora';

export interface Palette {
  /** Deepest ocean / basin. */
  deep: string;
  /** Shallow sea / low liquid. */
  ocean: string;
  /** Coastline / lowland. */
  low: string;
  /** Rolling land. */
  mid: string;
  /** Upland. */
  high: string;
  /** Peaks / ice caps / cloud tops. */
  peak: string;
  /** Steep terrain, cliffs. */
  cliff: string;
  /** Atmospheric halo colour. */
  atmo: string;
}

export interface ClimateDef {
  id: string;
  name: string;
  /** Font Awesome icon class (without the fa-solid prefix). */
  icon: string;
  tagline: string;
  palette: Palette;
  skyTop: string;
  skyBottom: string;
  nebula: string;
  terrain: {
    seaLevel: [number, number];
    amplitude: [number, number];
    frequency: [number, number];
    ridge: boolean;
    octaves: number;
  };
  weather: {
    types: WeatherType[];
    activeFraction: [number, number];
    cycleSec: [number, number];
  };
  atmosphereIntensity: [number, number];
  readings: {
    temp: [number, number];
    pressure: [number, number];
    humidity: [number, number];
    wind: [number, number];
    visibility: [number, number];
    gases: string[];
  };
  /** The planet's unique, flavour-text "signature" discovery. */
  signature: { name: string; desc: string };
}

export const CLIMATES: ClimateDef[] = [
  {
    id: 'verdant',
    name: 'Verdant',
    icon: 'fa-leaf',
    tagline: 'Gentle rains over soft green continents.',
    palette: {
      deep: '#0e3b2e',
      ocean: '#2f6f6b',
      low: '#4f8f6a',
      mid: '#7fb37a',
      high: '#c7d9a8',
      peak: '#f2f0d8',
      cliff: '#6b5b4a',
      atmo: '#8fd9c1'
    },
    skyTop: '#0c1a24',
    skyBottom: '#1d3340',
    nebula: '#3a7a6a',
    terrain: { seaLevel: [0.42, 0.52], amplitude: [0.07, 0.12], frequency: [1.1, 1.7], ridge: false, octaves: 5 },
    weather: { types: ['clear', 'rain'], activeFraction: [0.32, 0.5], cycleSec: [22, 34] },
    atmosphereIntensity: [0.55, 0.8],
    readings: {
      temp: [4, 26],
      pressure: [0.9, 1.2],
      humidity: [55, 92],
      wind: [3, 26],
      visibility: [6, 18],
      gases: ['Azurine', 'Vitalis', 'Lumen', 'Moth-ash']
    },
    signature: { name: 'Verdant Bloom', desc: 'Bioluminescent pollen drifts on the evening thermals.' }
  },
  {
    id: 'cryo',
    name: 'Cryosphere',
    icon: 'fa-snowflake',
    tagline: 'A hushed world of pale ice and lilac dawn.',
    palette: {
      deep: '#16314a',
      ocean: '#3a6b8c',
      low: '#6f9fc0',
      mid: '#a9c7e0',
      high: '#e4eef6',
      peak: '#ffffff',
      cliff: '#8a93a6',
      atmo: '#bfe0ff'
    },
    skyTop: '#0a1426',
    skyBottom: '#243a5a',
    nebula: '#5a78b0',
    terrain: { seaLevel: [0.3, 0.4], amplitude: [0.05, 0.09], frequency: [1.0, 1.5], ridge: true, octaves: 5 },
    weather: { types: ['clear', 'snow', 'aurora'], activeFraction: [0.34, 0.52], cycleSec: [24, 38] },
    atmosphereIntensity: [0.6, 0.9],
    readings: {
      temp: [-58, -8],
      pressure: [0.6, 0.95],
      humidity: [30, 70],
      wind: [4, 30],
      visibility: [4, 16],
      gases: ['Cryon', 'Helice', 'Palladine', 'Frost-ether']
    },
    signature: { name: 'Cryosphere Hymn', desc: 'Resonant ice sheets ring at sub-audible frequencies.' }
  },
  {
    id: 'pyre',
    name: 'Pyre',
    icon: 'fa-fire',
    tagline: 'A slow-burning world of ember seas and ash rain.',
    palette: {
      deep: '#1a0b0b',
      ocean: '#6b1f1f',
      low: '#3a1414',
      mid: '#7a2a1a',
      high: '#c75a2a',
      peak: '#ffb14e',
      cliff: '#2a1a16',
      atmo: '#ff7a4a'
    },
    skyTop: '#180406',
    skyBottom: '#3a1014',
    nebula: '#8a2a1a',
    terrain: { seaLevel: [0.34, 0.46], amplitude: [0.08, 0.14], frequency: [1.2, 1.8], ridge: true, octaves: 5 },
    weather: { types: ['clear', 'ash'], activeFraction: [0.36, 0.54], cycleSec: [20, 32] },
    atmosphereIntensity: [0.7, 1.0],
    readings: {
      temp: [120, 480],
      pressure: [1.4, 3.2],
      humidity: [2, 18],
      wind: [8, 44],
      visibility: [1, 8],
      gases: ['Pyron', 'Sulfarine', 'Cinderine', 'Magma-vapour']
    },
    signature: { name: 'Pyre Heart', desc: 'A magma chamber pulses with the planet\'s slow heartbeat.' }
  },
  {
    id: 'tide',
    name: 'Tidewater',
    icon: 'fa-water',
    tagline: 'A warm ocean world beneath towering storm cells.',
    palette: {
      deep: '#06242b',
      ocean: '#0f4e57',
      low: '#1f7f86',
      mid: '#54c2b0',
      high: '#bfe8d6',
      peak: '#f4c7b8',
      cliff: '#355b5b',
      atmo: '#7fe8d2'
    },
    skyTop: '#061a22',
    skyBottom: '#15414a',
    nebula: '#2a8a86',
    terrain: { seaLevel: [0.62, 0.74], amplitude: [0.04, 0.08], frequency: [0.9, 1.4], ridge: false, octaves: 5 },
    weather: { types: ['clear', 'rain'], activeFraction: [0.42, 0.6], cycleSec: [18, 30] },
    atmosphereIntensity: [0.65, 0.95],
    readings: {
      temp: [16, 38],
      pressure: [1.0, 1.35],
      humidity: [70, 99],
      wind: [6, 40],
      visibility: [3, 14],
      gases: ['Hydrine', 'Brine-ether', 'Azure', 'Soft-zephyr']
    },
    signature: { name: 'Tidewater Choir', desc: 'Storm cells harmonise across the endless sea in low tones.' }
  },
  {
    id: 'dust',
    name: 'Dustveil',
    icon: 'fa-wind',
    tagline: 'Wind-carved dunes beneath a thin, rose sky.',
    palette: {
      deep: '#2a1a14',
      ocean: '#5a3a28',
      low: '#8a5a3a',
      mid: '#c79a6a',
      high: '#e8c89a',
      peak: '#f6e6c8',
      cliff: '#6a4a34',
      atmo: '#e8b88a'
    },
    skyTop: '#1a0e0a',
    skyBottom: '#3a201a',
    nebula: '#8a5a3a',
    terrain: { seaLevel: [0.02, 0.08], amplitude: [0.06, 0.11], frequency: [1.0, 1.6], ridge: true, octaves: 5 },
    weather: { types: ['clear', 'dust'], activeFraction: [0.36, 0.54], cycleSec: [22, 34] },
    atmosphereIntensity: [0.4, 0.65],
    readings: {
      temp: [6, 44],
      pressure: [0.4, 0.8],
      humidity: [2, 20],
      wind: [10, 60],
      visibility: [2, 12],
      gases: ['Silar', 'Ochre-vapour', 'Tindra', 'Dry-zephyr']
    },
    signature: { name: 'Dustveil Lattice', desc: 'Dunes align to a hidden grid beneath the blowing sand.' }
  },
  {
    id: 'lumina',
    name: 'Lumina',
    icon: 'fa-meteor',
    tagline: 'An indigo twilight wrapped in living aurora.',
    palette: {
      deep: '#0c1230',
      ocean: '#1a2a5a',
      low: '#2a3a7a',
      mid: '#4a5aa0',
      high: '#8aa0d8',
      peak: '#d8c4f0',
      cliff: '#2a2a4a',
      atmo: '#8a7fff'
    },
    skyTop: '#070a1c',
    skyBottom: '#1a1f44',
    nebula: '#4a4aa0',
    terrain: { seaLevel: [0.36, 0.46], amplitude: [0.05, 0.09], frequency: [1.0, 1.5], ridge: false, octaves: 5 },
    weather: { types: ['clear', 'aurora', 'snow'], activeFraction: [0.4, 0.6], cycleSec: [20, 32] },
    atmosphereIntensity: [0.75, 1.1],
    readings: {
      temp: [-30, 8],
      pressure: [0.5, 0.9],
      humidity: [20, 55],
      wind: [4, 28],
      visibility: [5, 16],
      gases: ['Luminine', 'Aether', 'Violetine', 'Hush-ether']
    },
    signature: { name: 'Lumina Veil', desc: 'The aurora answers probe transmissions with soft light.' }
  },
  {
    id: 'mire',
    name: 'Mire',
    icon: 'fa-seedling',
    tagline: 'A foggy swamp world of moss, ochre, and still water.',
    palette: {
      deep: '#0e1a12',
      ocean: '#1f3a2a',
      low: '#2f5a3a',
      mid: '#4f7a4a',
      high: '#8aa86a',
      peak: '#c8c47a',
      cliff: '#3a3a2a',
      atmo: '#a8c47a'
    },
    skyTop: '#0c140e',
    skyBottom: '#20301e',
    nebula: '#3a5a2a',
    terrain: { seaLevel: [0.48, 0.58], amplitude: [0.04, 0.08], frequency: [0.9, 1.3], ridge: false, octaves: 5 },
    weather: { types: ['clear', 'rain'], activeFraction: [0.4, 0.58], cycleSec: [20, 32] },
    atmosphereIntensity: [0.5, 0.75],
    readings: {
      temp: [10, 30],
      pressure: [1.0, 1.3],
      humidity: [75, 99],
      wind: [2, 16],
      visibility: [1, 7],
      gases: ['Mire-vapour', 'Greenline', 'Peat-ether', 'Still-air']
    },
    signature: { name: 'Mire Lanterns', desc: 'Still pools flicker with a calm, unexplained light.' }
  }
];

export const CLIMATE_BY_ID: Record<string, ClimateDef> = Object.fromEntries(
  CLIMATES.map((c) => [c.id, c])
);

export function getClimate(id: string): ClimateDef {
  return CLIMATE_BY_ID[id] ?? CLIMATES[0];
}
