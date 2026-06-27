export interface ObservatoryState {
  seed: number;
  /** Bitmask of unlocked discoveries for the current planet (bits 0..4). */
  discoveries: number;
  /** Total readings collected on the current planet. */
  readingsCount: number;
  /** Number of fully catalogued worlds across the session. */
  worldsCatalogued: number;
  /** Planet spin enabled. */
  autoRotate: boolean;
  /** Soft ambient audio enabled (reserved for future use). */
  sound: boolean;
  version: number;
}

const KEY = 'awo.state.v1';
const CURRENT_VERSION = 1;

export function defaultState(seed: number): ObservatoryState {
  return {
    seed: seed >>> 0,
    discoveries: 0,
    readingsCount: 0,
    worldsCatalogued: 0,
    autoRotate: true,
    sound: false,
    version: CURRENT_VERSION
  };
}

export function loadState(): ObservatoryState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ObservatoryState>;
    if (
      typeof parsed.seed !== 'number' ||
      typeof parsed.discoveries !== 'number' ||
      typeof parsed.readingsCount !== 'number' ||
      typeof parsed.worldsCatalogued !== 'number'
    ) {
      return null;
    }
    return {
      seed: parsed.seed >>> 0,
      discoveries: Math.max(0, Math.min(31, parsed.discoveries | 0)),
      readingsCount: Math.max(0, parsed.readingsCount | 0),
      worldsCatalogued: Math.max(0, parsed.worldsCatalogued | 0),
      autoRotate: parsed.autoRotate !== false,
      sound: parsed.sound === true,
      version: CURRENT_VERSION
    };
  } catch {
    return null;
  }
}

export function saveState(state: ObservatoryState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Ignore quota / privacy-mode errors; the experience stays in-memory.
  }
}

export function clearState(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
