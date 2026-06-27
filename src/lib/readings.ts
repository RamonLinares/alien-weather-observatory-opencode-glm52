import { mulberry32, randRange } from './prng';
import { PlanetData, PlanetSamplers, Vec3 } from './planet';
import { WeatherType } from './climates';

export interface GasReading {
  name: string;
  pct: number;
}

export interface Reading {
  id: number;
  elevation: number;
  moisture: number;
  biome: string;
  lat: number;
  lon: number;
  temp: number;
  pressure: number;
  wind: number;
  windDir: string;
  humidity: number;
  visibility: number;
  gases: GasReading[];
  weatherActive: boolean;
  weatherType: WeatherType;
  note: string;
  time: number;
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

const NOTES_CLEAR = [
  'The sky holds a long, patient stillness.',
  'Air moves in slow ribbons over the surface.',
  'A clean column of calm reaches the ground.',
  'Distant clouds drift without intent.',
  'The atmosphere reads quiet and undisturbed.'
];

const NOTES_RAIN = [
  'Soft precipitation drums on the probe shell.',
  'A veil of rain blurs the middle atmosphere.',
  'Hydrometeors fall in steady, even threads.',
  'A gentle deluge coats the sampling port.'
];

const NOTES_SNOW = [
  'Crystals spiral down in near-silence.',
  'A slow sift of frost descends through calm air.',
  'Ice motes hang almost weightless above the surface.',
  'Powder snow whispers against the hull.'
];

const NOTES_DUST = [
  'Fine dust streams along the surface in long sheets.',
  'A haze of mineral grit scours the lower atmosphere.',
  'Wind lifts pale sand into slow, rolling walls.',
  'Suspended dust turns the air soft and opaque.'
];

const NOTES_ASH = [
  'Glowing embers drift upward on the thermals.',
  'A fall of warm ash settles over the probe.',
  'The air tastes of cinder and slow heat.',
  'Ash clouds pulse with faint internal light.'
];

const NOTES_AURORA = [
  'Ribbons of light lean toward the probe, then away.',
  'The aurora breathes in time with the readings.',
  'Cold light folds across the upper atmosphere.',
  'A silent glow answers the probe\'s instruments.'
];

function notesFor(type: WeatherType, active: boolean): string[] {
  if (!active) return NOTES_CLEAR;
  switch (type) {
    case 'rain': return NOTES_RAIN;
    case 'snow': return NOTES_SNOW;
    case 'dust': return NOTES_DUST;
    case 'ash': return NOTES_ASH;
    case 'aurora': return NOTES_AURORA;
    default: return NOTES_CLEAR;
  }
}

function biomeLabel(planet: PlanetData, elev: number): string {
  const sl = planet.terrain.seaLevel;
  if (elev < sl * 0.45) return 'Abyssal Basin';
  if (elev < sl) return 'Open Sea';
  if (elev < sl + 0.06) return 'Coastal Margin';
  const land = (elev - sl) / Math.max(0.001, 1 - sl);
  if (land < 0.25) return 'Lowland Plain';
  if (land < 0.5) return 'Rolling Expanse';
  if (land < 0.72) return 'Upland Plateau';
  if (land < 0.88) return 'Highland Ridge';
  return 'Summit Cap';
}

export interface GenerateReadingArgs {
  planet: PlanetData;
  samplers: PlanetSamplers;
  dir: Vec3;
  weatherActive: boolean;
  weatherType: WeatherType;
  index: number;
  time: number;
}

export function generateReading(args: GenerateReadingArgs): Reading {
  const { planet, samplers, dir, weatherActive, weatherType, index, time } = args;
  const rng = mulberry32((planet.seed ^ Math.imul(index + 1, 0x9e3779b9) ^ (Math.floor(time) >>> 0)) >>> 0);

  const elevation = samplers.elevation(dir);
  const moisture = samplers.moisture(dir);
  const sl = planet.terrain.seaLevel;
  const landFactor = Math.max(0, elevation - sl) / Math.max(0.001, 1 - sl); // 0 at sea, 1 at peak

  // Temperature: climate baseline, cooled by altitude, nudged by weather.
  const lapse = landFactor * 34;
  let temp = randRange(rng, planet.readingRanges.temp[0], planet.readingRanges.temp[1]) - lapse;
  if (weatherActive) {
    if (weatherType === 'rain') temp -= randRange(rng, 1, 4);
    if (weatherType === 'snow') temp -= randRange(rng, 0, 2);
    if (weatherType === 'ash') temp += randRange(rng, 6, 18);
    if (weatherType === 'dust') temp += randRange(rng, 1, 6);
  }

  // Pressure falls with altitude.
  const pressure =
    randRange(rng, planet.readingRanges.pressure[0], planet.readingRanges.pressure[1]) *
    (1 - landFactor * 0.55) *
    (1 - (elevation < sl ? (sl - elevation) * 0.2 : 0));

  // Wind picks up in active weather and at altitude.
  let wind = randRange(rng, planet.readingRanges.wind[0], planet.readingRanges.wind[1]) *
    (0.6 + landFactor * 0.6);
  if (weatherActive) wind *= 1.5;
  wind = Math.round(wind);

  const windDir = COMPASS[Math.floor(rng() * COMPASS.length) % COMPASS.length];

  // Humidity leans on moisture and active rain / mire climates.
  let humidity = randRange(rng, planet.readingRanges.humidity[0], planet.readingRanges.humidity[1]) *
    (0.55 + moisture * 0.6);
  if (weatherActive && (weatherType === 'rain' || weatherType === 'snow')) humidity += 10;
  humidity = Math.max(0, Math.min(100, humidity));

  // Visibility drops in active weather.
  let visibility = randRange(rng, planet.readingRanges.visibility[0], planet.readingRanges.visibility[1]);
  if (weatherActive) {
    if (weatherType === 'rain') visibility *= 0.55;
    if (weatherType === 'snow') visibility *= 0.6;
    if (weatherType === 'dust') visibility *= 0.4;
    if (weatherType === 'ash') visibility *= 0.5;
  }
  visibility = Math.max(0.2, visibility);

  // Composition: 3 named gases with a believable descending split + trace.
  const gasPool = planet.gases;
  const g0 = Math.round(randRange(rng, 52, 78));
  const g1 = Math.round(randRange(rng, 12, 28));
  const g2 = Math.max(2, 100 - g0 - g1 - Math.round(randRange(rng, 2, 6)));
  const gases: GasReading[] = [
    { name: gasPool[0] ?? 'Azurine', pct: g0 },
    { name: gasPool[1] ?? 'Vitalis', pct: g1 },
    { name: gasPool[2] ?? 'Lumen', pct: g2 }
  ];

  const lat = (Math.asin(Math.max(-1, Math.min(1, dir.y))) * 180) / Math.PI;
  const lon = (Math.atan2(dir.z, dir.x) * 180) / Math.PI;

  const notes = notesFor(weatherType, weatherActive);
  const note = notes[Math.floor(rng() * notes.length) % notes.length];

  return {
    id: index,
    elevation,
    moisture,
    biome: biomeLabel(planet, elevation),
    lat,
    lon,
    temp: Math.round(temp * 10) / 10,
    pressure: Math.round(pressure * 100) / 100,
    wind,
    windDir,
    humidity: Math.round(humidity),
    visibility: Math.round(visibility * 10) / 10,
    gases,
    weatherActive,
    weatherType,
    note,
    time
  };
}
