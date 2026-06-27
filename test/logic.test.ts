import { encodeRecovery, decodeRecovery } from '../src/lib/recovery';
import { preparePlanet, climateIdForSeed, weatherAt } from '../src/lib/planet';
import { generateReading } from '../src/lib/readings';
import { DISCOVERY_DEFS, evaluateDiscoveries, countUnlocked, TOTAL_DISCOVERIES } from '../src/lib/discoveries';
import { CLIMATES } from '../src/lib/climates';

// Note: this is a manual smoke test run via node --experimental-strip-types.
let failures = 0;
function check(name: string, cond: boolean, extra = '') {
  if (!cond) {
    failures++;
    console.error('FAIL:', name, extra);
  } else {
    console.log('ok  :', name);
  }
}

// 1. Recovery round-trip.
for (const [s, d, w] of [
  [0, 0, 0],
  [0xffffffff, 31, 4095],
  [123456, 5, 7],
  [1, 31, 1],
  [999999999, 16, 2000]
] as const) {
  const code = encodeRecovery(s, d, w);
  const r = decodeRecovery(code);
  check(`recovery ${code}`, !!r && r.seed === (s >>> 0) && r.discoveries === d && r.worldsCatalogued === w, JSON.stringify(r));
}

// 2. Tamper detection.
const good = encodeRecovery(123456, 5, 7);
const tampered = good.slice(0, -1) + (good.slice(-1) === 'A' ? 'B' : 'A');
check('recovery tamper rejected', decodeRecovery(tampered) === null);
check('recovery bad length rejected', decodeRecovery('ABC') === null);

// 3. Planet determinism.
const { planet: p1, samplers: samp } = preparePlanet(42);
const p2 = preparePlanet(42).planet;
check('planet deterministic', p1.climateId === p2.climateId && p1.name === p2.name && p1.highThreshold === p2.highThreshold);
check('planet has climate', CLIMATES.some((c) => c.id === p1.climateId));
check('thresholds sane', p1.lowThreshold >= 0 && p1.lowThreshold < p1.highThreshold && p1.highThreshold > p1.terrain.seaLevel, `${p1.lowThreshold} ${p1.terrain.seaLevel} ${p1.highThreshold}`);

// 4. Samplers in range.
const dir = { x: 0.3, y: 0.7, z: -0.2 };
const e = samp.elevation(dir);
const m = samp.moisture(dir);
check('elevation in [0,1]', e >= 0 && e <= 1, String(e));
check('moisture in [0,1]', m >= 0 && m <= 1, String(m));

// 5. Reading plausible.
const reading = generateReading({ planet: p1, samplers: samp, dir, weatherActive: true, weatherType: p1.weather.type, index: 0, time: 1 });
check('reading has gases', reading.gases.length === 3);
check('reading temp finite', Number.isFinite(reading.temp));

// 6. Unlock all five with targeted readings.
let mask = 0;
const ctx = (readingsCount: number) => ({ readingsCount });
const rBaseline = generateReading({ planet: p1, samplers: samp, dir, weatherActive: false, weatherType: 'clear', index: 0, time: 1 });
const res1 = evaluateDiscoveries(mask, rBaseline, p1, ctx(1));
mask = res1.mask;
check('baseline unlocked', (mask & 1) === 1);

// weather reading
const rWeather = generateReading({ planet: p1, samplers: samp, dir, weatherActive: true, weatherType: p1.weather.type, index: 1, time: 2 });
const res2 = evaluateDiscoveries(mask, rWeather, p1, ctx(2));
mask = res2.mask;
check('weather unlocked', (mask & 2) === 2);

// highland: find a dir with high elevation
let highDir = dir;
for (let i = 0; i < 2000; i++) {
  const u = Math.random(), v = Math.random();
  const th = u * Math.PI * 2, ph = Math.acos(2 * v - 1);
  const d = { x: Math.sin(ph) * Math.cos(th), y: Math.cos(ph), z: Math.sin(ph) * Math.sin(th) };
  if (samp.elevation(d) >= p1.highThreshold) { highDir = d; break; }
}
const rHigh = generateReading({ planet: p1, samplers: samp, dir: highDir, weatherActive: false, weatherType: 'clear', index: 2, time: 3 });
const res3 = evaluateDiscoveries(mask, rHigh, p1, ctx(3));
mask = res3.mask;
check('highland unlocked', (mask & 4) === 4, 'elev=' + samp.elevation(highDir));

// lowland
let lowDir = dir;
for (let i = 0; i < 2000; i++) {
  const u = Math.random(), v = Math.random();
  const th = u * Math.PI * 2, ph = Math.acos(2 * v - 1);
  const d = { x: Math.sin(ph) * Math.cos(th), y: Math.cos(ph), z: Math.sin(ph) * Math.sin(th) };
  if (samp.elevation(d) <= p1.lowThreshold) { lowDir = d; break; }
}
const rLow = generateReading({ planet: p1, samplers: samp, dir: lowDir, weatherActive: false, weatherType: 'clear', index: 3, time: 4 });
const res4 = evaluateDiscoveries(mask, rLow, p1, ctx(4));
mask = res4.mask;
check('lowland unlocked', (mask & 8) === 8, 'elev=' + samp.elevation(lowDir));
check('signature unlocked at 4 readings', (mask & 16) === 16);
check('all five unlocked', countUnlocked(mask) === TOTAL_DISCOVERIES, 'mask=' + mask);

// 7. weatherAt cycles.
const active = weatherAt(p1, 0.5);
check('weatherAt returns shape', typeof active.active === 'boolean' && active.intensity >= 0);

// 8. advance-world finds a different climate.
let nextSeed = Math.floor(Math.random() * 0xffffffff) >>> 0;
let guard = 0;
while (climateIdForSeed(nextSeed) === p1.climateId && guard++ < 50) nextSeed = (nextSeed + 2654435761) >>> 0;
check('different climate exists for advance', climateIdForSeed(nextSeed) !== p1.climateId);

check('discovery defs count is 5', DISCOVERY_DEFS.length === 5);

if (failures === 0) {
  console.log('\nAll logic checks passed.');
} else {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
