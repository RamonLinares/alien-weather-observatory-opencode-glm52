import { useCallback, useEffect, useRef, useState } from 'react';
import { ObservatoryScene, WeatherState } from '../three/ObservatoryScene';
import { PlanetData, PlanetSamplers, climateIdForSeed, preparePlanet } from '../lib/planet';
import { generateReading, Reading } from '../lib/readings';
import {
  countUnlocked,
  DiscoveryDef,
  DISCOVERY_DEFS,
  evaluateDiscoveries,
  TOTAL_DISCOVERIES
} from '../lib/discoveries';
import { decodeRecovery, encodeRecovery } from '../lib/recovery';
import { defaultState, loadState, ObservatoryState, saveState } from '../lib/storage';
import { randomSeed } from '../lib/prng';

export interface CatalogueSummary {
  planet: PlanetData;
  mask: number;
  at: number;
}

function detectMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarse || window.innerWidth < 820;
}

function sameWeather(a: WeatherState, b: WeatherState): boolean {
  return a.active === b.active && a.type === b.type;
}

export function useObservatory() {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ObservatoryScene | null>(null);
  const samplersRef = useRef<PlanetSamplers | null>(null);
  const planetRef = useRef<PlanetData | null>(null);
  const stateRef = useRef<ObservatoryState>(defaultState(0));
  const readingsRef = useRef<Reading[]>([]);
  const unlockQueueRef = useRef<DiscoveryDef[]>([]);
  const displayingUnlockRef = useRef(false);

  const [booted, setBooted] = useState(false);
  const [planet, setPlanet] = useState<PlanetData | null>(null);
  const [discoveriesMask, setMask] = useState(0);
  const [readingsCount, setReadingsCount] = useState(0);
  const [worldsCatalogued, setWorlds] = useState(0);
  const [readings, setReadings] = useState<Reading[]>([]);
  const [lastReading, setLastReading] = useState<Reading | null>(null);
  const [newlyUnlocked, setNewlyUnlocked] = useState<DiscoveryDef | null>(null);
  const [catalogue, setCatalogue] = useState<CatalogueSummary | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [autoRotate, setAutoRotateState] = useState(true);
  const [sound, setSoundState] = useState(false);
  const [weather, setWeather] = useState<WeatherState>({ active: false, type: 'clear', intensity: 0 });

  // --- Boot ---------------------------------------------------------------
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const mobile = detectMobile();
    const scene = new ObservatoryScene(container, { mobile });
    sceneRef.current = scene;

    const loaded = loadState();
    const st = loaded ?? defaultState(randomSeed());
    stateRef.current = st;
    if (!loaded) saveState(st);

    const { planet: planetData, samplers: samp } = preparePlanet(st.seed);
    planetRef.current = planetData;
    samplersRef.current = samp;

    setPlanet(planetData);
    setMask(st.discoveries);
    setReadingsCount(st.readingsCount);
    setWorlds(st.worldsCatalogued);
    setAutoRotateState(st.autoRotate);
    setSoundState(st.sound);

    scene.setAutoRotate(st.autoRotate);
    scene.setPlanet(planetData, samp);
    scene.setTapHandler((dir) => runProbe(dir));
    setBooted(true);

    const wid = window.setInterval(() => {
      const w = scene.getWeatherState();
      setWeather((prev) => (sameWeather(prev, w) ? prev : w));
    }, 500);

    return () => {
      window.clearInterval(wid);
      scene.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Core actions -------------------------------------------------------
  const runProbe = useCallback((dir: import('three').Vector3 | null) => {
    const scene = sceneRef.current;
    const pl = planetRef.current;
    const samp = samplersRef.current;
    if (!scene || !pl || !samp) return;
    if (stateRef.current.discoveries === TOTAL_DISCOVERIES_MASK) return;
    const w = scene.getWeatherState();
    scene.launchProbe(dir, (landedDir) => {
      const st = stateRef.current;
      const nextCount = st.readingsCount + 1;
      const reading = generateReading({
        planet: pl,
        samplers: samp,
        dir: landedDir,
        weatherActive: w.active,
        weatherType: w.type,
        index: nextCount - 1,
        time: performance.now() / 1000
      });
      const { mask, newlyUnlocked } = evaluateDiscoveries(st.discoveries, reading, pl, {
        readingsCount: nextCount
      });

      const log = [reading, ...readingsRef.current].slice(0, 16);
      readingsRef.current = log;
      setReadings(log);
      setLastReading(reading);
      setReadingsCount(nextCount);

      const next: ObservatoryState = { ...st, discoveries: mask, readingsCount: nextCount };
      stateRef.current = next;
      saveState(next);
      setMask(mask);

      if (newlyUnlocked.length) {
        unlockQueueRef.current.push(...newlyUnlocked);
        if (!displayingUnlockRef.current) {
          displayingUnlockRef.current = true;
          setNewlyUnlocked(unlockQueueRef.current.shift() ?? null);
        }
      }

      if (countUnlocked(mask) === TOTAL_DISCOVERIES) {
        setCatalogue({ planet: pl, mask, at: Date.now() });
      }
    });
  }, []);

  const launchProbe = useCallback(() => runProbe(null), [runProbe]);

  const dismissUnlock = useCallback(() => {
    if (unlockQueueRef.current.length) {
      setNewlyUnlocked(unlockQueueRef.current.shift() ?? null);
    } else {
      displayingUnlockRef.current = false;
      setNewlyUnlocked(null);
    }
  }, []);

  const dismissReading = useCallback(() => setLastReading(null), []);

  const showReading = useCallback((r: Reading) => setLastReading(r), []);

  const advanceWorld = useCallback(() => {
    const cur = planetRef.current;
    let s = randomSeed();
    let guard = 0;
    while (cur && climateIdForSeed(s) === cur.climateId && guard++ < 24) s = randomSeed();
    const { planet: planetData, samplers: samp } = preparePlanet(s);
    planetRef.current = planetData;
    samplersRef.current = samp;

    const next: ObservatoryState = {
      ...stateRef.current,
      seed: s,
      discoveries: 0,
      readingsCount: 0,
      worldsCatalogued: stateRef.current.worldsCatalogued + 1
    };
    stateRef.current = next;
    saveState(next);

    setPlanet(planetData);
    setMask(0);
    setReadingsCount(0);
    setReadings([]);
    readingsRef.current = [];
    setWorlds(next.worldsCatalogued);
    setLastReading(null);
    setCatalogue(null);
    setNewlyUnlocked(null);
    unlockQueueRef.current = [];
    displayingUnlockRef.current = false;
    sceneRef.current?.setPlanet(planetData, samp);
  }, []);

  const enterRecoveryCode = useCallback((code: string): boolean => {
    const r = decodeRecovery(code);
    if (!r) return false;
    const { planet: planetData, samplers: samp } = preparePlanet(r.seed);
    planetRef.current = planetData;
    samplersRef.current = samp;

    const next: ObservatoryState = {
      ...stateRef.current,
      seed: r.seed,
      discoveries: r.discoveries,
      readingsCount: 0,
      worldsCatalogued: r.worldsCatalogued
    };
    stateRef.current = next;
    saveState(next);

    setPlanet(planetData);
    setMask(r.discoveries);
    setReadingsCount(0);
    setReadings([]);
    readingsRef.current = [];
    setWorlds(r.worldsCatalogued);
    setLastReading(null);
    setCatalogue(null);
    setNewlyUnlocked(null);
    unlockQueueRef.current = [];
    displayingUnlockRef.current = false;

    sceneRef.current?.setPlanet(planetData, samp);
    if (countUnlocked(r.discoveries) === TOTAL_DISCOVERIES) {
      setCatalogue({ planet: planetData, mask: r.discoveries, at: Date.now() });
    }
    setMenuOpen(false);
    return true;
  }, []);

  const getCurrentRecoveryCode = useCallback((): string => {
    const st = stateRef.current;
    return encodeRecovery(st.seed, st.discoveries, st.worldsCatalogued);
  }, []);

  const toggleAutoRotate = useCallback(() => {
    const v = !stateRef.current.autoRotate;
    const next = { ...stateRef.current, autoRotate: v };
    stateRef.current = next;
    saveState(next);
    setAutoRotateState(v);
    sceneRef.current?.setAutoRotate(v);
  }, []);

  const toggleSound = useCallback(() => {
    const v = !stateRef.current.sound;
    const next = { ...stateRef.current, sound: v };
    stateRef.current = next;
    saveState(next);
    setSoundState(v);
  }, []);

  const openMenu = useCallback(() => setMenuOpen(true), []);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  const closeCatalogue = useCallback(() => setCatalogue(null), []);

  return {
    containerRef,
    booted,
    planet,
    discoveriesMask,
    readingsCount,
    worldsCatalogued,
    readings,
    lastReading,
    newlyUnlocked,
    catalogue,
    menuOpen,
    autoRotate,
    sound,
    weather,
    discoveryDefs: DISCOVERY_DEFS,
    launchProbe,
    dismissReading,
    showReading,
    dismissUnlock,
    advanceWorld,
    enterRecoveryCode,
    getCurrentRecoveryCode,
    toggleAutoRotate,
    toggleSound,
    openMenu,
    closeMenu,
    closeCatalogue
  };
}

const TOTAL_DISCOVERIES_MASK = (1 << TOTAL_DISCOVERIES) - 1;
