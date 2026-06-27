import { useEffect, useRef, useState } from 'react';
import { PlanetData } from '../lib/planet';
import { Reading } from '../lib/readings';
import { countUnlocked, DiscoveryDef, isUnlocked, TOTAL_DISCOVERIES } from '../lib/discoveries';
import { formatCoord, formatTemp, weatherIcon } from '../lib/ui';

interface Props {
  planet: PlanetData | null;
  discoveriesMask: number;
  discoveryDefs: DiscoveryDef[];
  readingsCount: number;
  readings: Reading[];
  onLaunch: () => void;
  onPickReading: (r: Reading) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function ControlDeck({
  planet,
  discoveriesMask,
  discoveryDefs,
  readingsCount,
  readings,
  onLaunch,
  onPickReading,
  collapsed,
  onToggleCollapse
}: Props) {
  const unlockedCount = countUnlocked(discoveriesMask);
  const complete = unlockedCount >= TOTAL_DISCOVERIES;
  const [flashIds, setFlashIds] = useState<Set<number>>(new Set());
  const prevMask = useRef(discoveriesMask);
  const triggerLaunch = () => {
    if (!complete) onLaunch();
  };

  useEffect(() => {
    const prev = prevMask.current;
    const next = discoveriesMask;
    const newly: number[] = [];
    for (let i = 0; i < TOTAL_DISCOVERIES; i++) {
      if (!isUnlocked(prev, i) && isUnlocked(next, i)) newly.push(i);
    }
    prevMask.current = next;
    if (newly.length) {
      setFlashIds(new Set(newly));
      const t = window.setTimeout(() => setFlashIds(new Set()), 750);
      return () => window.clearTimeout(t);
    }
  }, [discoveriesMask]);

  return (
    <div className={`deck ${collapsed ? 'collapsed' : ''}`}>
      <div className="deck-panel glass">
        <div className="deck-handle" onClick={onToggleCollapse} aria-label="Toggle panel" />

        <div className="launch-row">
          <button
            className="btn-primary"
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              triggerLaunch();
            }}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                triggerLaunch();
              }
            }}
            disabled={complete}
          >
            <i className="fa-solid fa-rocket" />
            {complete ? 'World Catalogued' : 'Launch Weather Probe'}
          </button>
          <div className="hint">
            <i className="fa-solid fa-hand-pointer" /> tap the planet
            <i className="fa-solid fa-circle" style={{ fontSize: 3, verticalAlign: 'middle' }} />
            or launch here
          </div>
        </div>

        <div>
          <div className="section-head">
            <span className="label">Discoveries</span>
            <span className="count">
              <span className="on">{unlockedCount}</span>/{TOTAL_DISCOVERIES}
            </span>
          </div>
          <div className="discoveries">
            {discoveryDefs.map((d) => {
              const on = isUnlocked(discoveriesMask, d.id);
              return (
                <div
                  key={d.id}
                  className={`disc-item ${on ? 'unlocked' : ''} ${flashIds.has(d.id) ? 'flash' : ''}`}
                >
                  <span className="disc-icon">
                    <i className={`fa-solid ${on ? d.icon : 'fa-lock'}`} />
                  </span>
                  <span className="disc-text">
                    <span className="disc-name">{on ? d.name(planet!) : 'Undiscovered'}</span>
                    <span className="disc-sub">{on ? 'Found' : 'Locked'}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <div className="section-head">
            <span className="label">Readings</span>
            <span className="count">{readingsCount}</span>
          </div>
          {readings.length === 0 ? (
            <div className="empty">No probes deployed yet.</div>
          ) : (
            <div className="readings-list">
              {readings.map((r) => (
                <div className="reading-row" key={r.id} onClick={() => onPickReading(r)}>
                  <div className="r-meta">
                    <span className="r-biome">{r.biome}</span>
                    <span className="r-coord">{formatCoord(r.lat, r.lon)}</span>
                  </div>
                  <div className="r-vals">
                    <i className={`fa-solid ${weatherIcon(r.weatherType)}`} />
                    <span className="r-temp">{formatTemp(r.temp)}</span>
                    <span>{r.wind} km/h</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
